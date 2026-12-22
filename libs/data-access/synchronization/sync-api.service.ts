import { Injectable, inject } from '@angular/core';
import { API_PATHS, AppError, silentContext, toAppError } from '@cave/core';
import type { InventorySession, PendingOperation, Sale, SyncAcknowledgment } from '@cave/domain';
import { firstValueFrom } from 'rxjs';
import { ApiClient, type ApiRow } from '../api/api-client.service';

interface ServerSale extends ApiRow {
  readonly saleNumber: string;
  readonly operationUuid: string | null;
  readonly saleDate: string;
  readonly totalAmount: number;
}
interface ServerInventory extends ApiRow {
  readonly inventoryNumber: string;
  readonly status: string;
  readonly notes: string | null;
}

/** Refusals that depend on the state of the shop, and that a manager can resolve. */
const CONFLICT_CODES = new Set(['INSUFFICIENT_STOCK', 'INACTIVE_PRODUCT']);
const DUPLICATE_CODE = 'DUPLICATE_OPERATION';

/**
 * Sends one queued operation through the ordinary endpoints. The backend's `sync/push` must not be
 * used: it answers SUCCESS without recording anything.
 *
 * Every step first looks for what an interrupted attempt may have left, so repeating is safe.
 */
@Injectable({ providedIn: 'root' })
export class SyncApiService {
  private readonly client = inject(ApiClient);
  private readonly context = silentContext();

  /** Rejects only when the connection or the session is lost: the outcome is then unknown. */
  async push(operation: PendingOperation): Promise<SyncAcknowledgment> {
    try {
      return operation.operationType === 'SALE_CREATE'
        ? await this.pushSale(operation, operation.payload as Sale)
        : await this.pushInventory(operation.payload as InventorySession);
    } catch (error) {
      return refusal(explain(toAppError(error), operation));
    }
  }

  private async pushSale(operation: PendingOperation, sale: Sale): Promise<SyncAcknowledgment> {
    const { recorded, duplicate } = await this.recordSale(operation, sale);
    try {
      await this.recordPayment(recorded, sale);
    } catch (error) {
      const appError = toAppError(error);
      if (appError.transient || appError.kind === 'authentication') {
        throw appError;
      }
      return {
        outcome: 'CONFLICT',
        reference: recorded.saleNumber,
        message: $localize`Sale ${recorded.saleNumber}:number: is recorded, but its payment was refused: ${appError.message}:reason:`,
      };
    }
    return {
      outcome: duplicate ? 'DUPLICATE' : 'APPLIED',
      reference: recorded.saleNumber,
      message:
        Math.round(recorded.totalAmount) === sale.total
          ? undefined
          : $localize`The server recorded a total of ${Math.round(recorded.totalAmount)}:serverTotal: Ar, but ${sale.total}:localTotal: Ar was collected. A price has probably changed.`,
    };
  }

  private async recordSale(
    { operationUuid, deviceId }: PendingOperation,
    sale: Sale,
  ): Promise<{ recorded: ServerSale; duplicate: boolean }> {
    const body = {
      operationUuid,
      deviceId,
      saleDate: sale.createdAt,
      items: sale.items.map(({ productId, quantity, discount }) => ({
        productId,
        quantity,
        discountAmount: discount,
      })),
    };
    try {
      return { recorded: await this.post<ServerSale>(API_PATHS.sales, body), duplicate: false };
    } catch (error) {
      const appError = toAppError(error);
      const recorded =
        appError.code === DUPLICATE_CODE ? await this.findSale(operationUuid, sale.createdAt) : undefined;
      if (!recorded) {
        throw appError;
      }
      return { recorded, duplicate: true };
    }
  }

  /** Sales are listed most recent first, so the search stops at the date of the wanted one. */
  private async findSale(operationUuid: string, createdAt: string): Promise<ServerSale | undefined> {
    const oldest = new Date(Date.parse(createdAt) - 1000).toISOString();
    const sales = await firstValueFrom(
      this.client.rows<ServerSale>(API_PATHS.sales, {
        until: ({ saleDate, operationUuid: uuid }) => uuid === operationUuid || saleDate < oldest,
        context: this.context,
      }),
    );
    return sales.find((sale) => sale.operationUuid === operationUuid);
  }

  /** Payments have no duplicate protection on the server: check before creating one. */
  private async recordPayment(recorded: ServerSale, sale: Sale): Promise<void> {
    if (sale.total === 0) {
      return;
    }
    const payments = await firstValueFrom(
      this.client.rows<ApiRow>(`${API_PATHS.sales}/${recorded.id}/payments`, { context: this.context }),
    );
    if (payments.length === 0) {
      await this.post(API_PATHS.payments, {
        saleId: recorded.id,
        paymentMethod: sale.paymentMethod,
        amount: sale.total,
        paymentDate: sale.createdAt,
      });
    }
  }

  /** The local identifier travels in the notes, the only free field of an inventory. */
  private async pushInventory({ id, items }: InventorySession): Promise<SyncAcknowledgment> {
    const existing = await firstValueFrom(
      this.client.rows<ServerInventory>(API_PATHS.inventories, {
        until: ({ notes }) => Boolean(notes?.includes(id)),
        context: this.context,
      }),
    );
    const found = existing.find(({ notes }) => notes?.includes(id));
    const session =
      found ?? (await this.post<ServerInventory>(API_PATHS.inventories, { notes: `Device count ${id}` }));
    if (session.status === 'DRAFT') {
      await this.post(`${API_PATHS.inventories}/${session.id}/items`, {
        items: items.map(({ productId, physicalQuantity }) => ({
          productId,
          countedQuantity: physicalQuantity,
        })),
      });
      await this.post(`${API_PATHS.inventories}/${session.id}/start`, {});
    }
    return { outcome: found ? 'DUPLICATE' : 'APPLIED', reference: session.inventoryNumber };
  }

  private post<T>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.client.send<T>('POST', path, body, this.context));
  }
}

/** The backend names products by number only, which means nothing to the person who has to decide. */
function explain(error: AppError, { payload }: PendingOperation): AppError {
  const [, id] = /(?:product id|not active): (\d+)/.exec(error.serverMessage) ?? [];
  const items = (payload as { readonly items: readonly { productId: string; productName: string }[] }).items;
  const name = items.find(({ productId }) => productId === id)?.productName;
  if (!name) {
    return error;
  }
  return new AppError(
    error.kind,
    error.code === 'INACTIVE_PRODUCT'
      ? $localize`${name}:product: is no longer for sale.`
      : $localize`Not enough stock of ${name}:product:.`,
    error.code,
  );
}

function refusal(error: AppError): SyncAcknowledgment {
  if (error.kind === 'network' || error.kind === 'authentication') {
    throw error;
  }
  const { message } = error;
  if (error.kind === 'server') {
    return { outcome: 'RETRY', message };
  }
  return {
    outcome:
      error.kind === 'conflict' || (error.code && CONFLICT_CODES.has(error.code)) ? 'CONFLICT' : 'REJECTED',
    message,
  };
}
