import { Injectable, inject } from '@angular/core';
import { API_PATHS, AppError, silentContext, toAppError } from '@cave/core';
import type {
  ExpenseDraft,
  ExpensePaymentDraft,
  InventorySession,
  PendingOperation,
  PurchaseOrderStatus,
  ReceptionDraft,
  Sale,
  SyncAcknowledgment,
} from '@cave/domain';
import { firstValueFrom } from 'rxjs';
import { ApiClient, type ApiRow } from '../api/api-client.service';
import { isLocalId, referenceIn, withReference } from '../api/expense-reference';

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

interface ServerExpense extends ApiRow {
  readonly expenseNumber: string;
  readonly expenseDate: string;
  readonly paidAmount: number;
  readonly status: string;
  readonly paymentMethod?: string | null;
  readonly paymentDate?: string | null;
  readonly notes?: string | null;
}

interface ServerPurchase extends ApiRow {
  readonly orderNumber: string;
  readonly status: PurchaseOrderStatus;
  readonly items: readonly { readonly id: string; readonly receivedQuantity: number }[];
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
      return await this.send(operation);
    } catch (error) {
      return refusal(explain(toAppError(error), operation));
    }
  }

  private send(operation: PendingOperation): Promise<SyncAcknowledgment> {
    const { operationType, payload } = operation;
    switch (operationType) {
      case 'SALE_CREATE':
        return this.pushSale(operation, payload as Sale);
      case 'INVENTORY_SUBMIT':
        return this.pushInventory(payload as InventorySession);
      case 'EXPENSE_CREATE':
        return this.pushExpense(payload as ExpenseDraft);
      case 'EXPENSE_PAY':
        return this.pushExpensePayment(payload as ExpensePaymentDraft);
      case 'PURCHASE_RECEIVE':
        return this.pushReception(operation, payload as ReceptionDraft);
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

  private async pushExpense({
    id,
    notes,
    description,
    categoryId,
    amount,
    expenseDate,
    dueDate,
  }: ExpenseDraft): Promise<SyncAcknowledgment> {
    const found = await this.findExpense(id, expenseDate);
    const { expenseNumber } =
      found ??
      (await this.post<ServerExpense>(API_PATHS.expenses, {
        description,
        categoryId,
        amount,
        expenseDate,
        dueDate,
        notes: withReference(notes, id),
      }));
    return { outcome: found ? 'DUPLICATE' : 'APPLIED', reference: expenseNumber };
  }

  /** The exact time of the payment tells whether an interrupted attempt has recorded it. */
  private async pushExpensePayment(payment: ExpensePaymentDraft): Promise<SyncAcknowledgment> {
    const { expenseId, expenseDate, paidBefore, amount, full, paymentMethod, paymentDate } = payment;
    const expense = isLocalId(expenseId)
      ? await this.findExpense(expenseId, expenseDate)
      : await firstValueFrom(
          this.client.get<ServerExpense>(`${API_PATHS.expenses}/${expenseId}`, this.context),
        );
    if (!expense) {
      throw new AppError('conflict', $localize`The expense to pay is not on the server.`);
    }
    const { id, expenseNumber: reference, status } = expense;
    const elapsed = Math.abs(Date.parse(expense.paymentDate ?? '') - Date.parse(paymentDate));
    if (elapsed <= 1000 && expense.paymentMethod === paymentMethod) {
      return { outcome: 'DUPLICATE', reference };
    }
    if (Math.round(expense.paidAmount) !== paidBefore || status === 'PAID' || status === 'CANCELLED') {
      return {
        outcome: 'CONFLICT',
        reference,
        message: $localize`Expense ${reference}:number: has changed on the server: this payment was not recorded. Give it up, then record it again if it is still due.`,
      };
    }
    await this.post(`${API_PATHS.expenses}/${id}/pay`, {
      amount: full ? undefined : amount,
      paymentMethod,
      paymentDate,
    });
    return { outcome: 'APPLIED', reference };
  }

  /**
   * The server adds whatever it receives, so a repeated reception would count the bottles twice. The
   * quantities it already has tell whether an interrupted attempt was recorded.
   */
  private async pushReception(
    { status, lastError }: PendingOperation,
    { orderId, items, attempted }: ReceptionDraft,
  ): Promise<SyncAcknowledgment> {
    const path = `${API_PATHS.purchases}/${orderId}`;
    const order = await firstValueFrom(this.client.get<ServerPurchase>(path, this.context));
    const reference = order.orderNumber;
    const received = new Map(order.items.map(({ id, receivedQuantity }) => [id, receivedQuantity]));
    const interrupted = attempted || status === 'PROCESSING' || Boolean(lastError);
    if (
      interrupted &&
      items.every(
        ({ itemId, receivedBefore, quantity }) => received.get(itemId) === receivedBefore + quantity,
      )
    ) {
      return {
        outcome: 'DUPLICATE',
        reference,
        message: $localize`This reception was already on the server, so it was not added again.`,
      };
    }
    const receivable = order.status === 'CONFIRMED' || order.status === 'PARTIALLY_RECEIVED';
    if (!receivable || items.some(({ itemId, receivedBefore }) => received.get(itemId) !== receivedBefore)) {
      return {
        outcome: 'CONFLICT',
        reference,
        message: $localize`Order ${reference}:number: has changed on the server: this reception was not recorded. Give it up, then record again what is still missing.`,
      };
    }
    await this.post(`${path}/receive`, {
      items: items.map(({ itemId, quantity }) => ({ itemId, receivedQuantity: quantity })),
    });
    return { outcome: 'APPLIED', reference };
  }

  /** Expenses are listed most recent first, so the search stops at the date of the wanted one. */
  private async findExpense(localId: string, expenseDate: string): Promise<ServerExpense | undefined> {
    const isWanted = ({ notes }: ServerExpense) => referenceIn(notes) === localId;
    const expenses = await firstValueFrom(
      this.client.rows<ServerExpense>(API_PATHS.expenses, {
        until: (expense) => isWanted(expense) || expense.expenseDate < expenseDate,
        context: this.context,
      }),
    );
    return expenses.find(isWanted);
  }

  private post<T>(path: string, body: object): Promise<T> {
    return firstValueFrom(this.client.send<T>('POST', path, body, this.context));
  }
}

/** The backend names products by number only, which means nothing to the person who has to decide. */
function explain(error: AppError, { payload }: PendingOperation): AppError {
  const [, id] = /(?:product id|not active): (\d+)/.exec(error.serverMessage) ?? [];
  const { items } = payload as { readonly items?: readonly { productId: string; productName: string }[] };
  const name = items?.find(({ productId }) => productId === id)?.productName;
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
