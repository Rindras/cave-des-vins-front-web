import { Injectable, inject } from '@angular/core';
import { API_PATHS, AppError, NetworkMonitor, SessionStore, toAppError } from '@cave/core';
import { OperationQueueService, ResourceApiService } from '@cave/data-access';
import type { PurchaseOrder, ReceptionDraft } from '@cave/domain';
import { firstValueFrom } from 'rxjs';

/** Records deliveries on the server, or on this device until the server can be reached. */
@Injectable({ providedIn: 'root' })
export class ReceptionService {
  private readonly api = inject(ResourceApiService);
  private readonly queue = inject(OperationQueueService);
  private readonly network = inject(NetworkMonitor);
  private readonly session = inject(SessionStore);

  /** `quantities` are the ones received now, by order item. */
  async record(
    order: PurchaseOrder,
    quantities: ReadonlyMap<string, number>,
  ): Promise<'recorded' | 'queued'> {
    const disconnected = !this.network.online() || this.session.mode() === 'offline';
    this.expectNothingUnsettled(order, disconnected);
    const draft: Omit<ReceptionDraft, 'attempted'> = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      supplierName: order.supplierName,
      items: order.items
        .map(({ id, productId, productName, receivedQuantity }) => ({
          itemId: id,
          productId,
          productName,
          receivedBefore: receivedQuantity,
          quantity: quantities.get(id) ?? 0,
        }))
        .filter(({ quantity }) => quantity > 0),
    };
    if (disconnected) {
      await this.enqueue({ ...draft, attempted: false });
      return 'queued';
    }
    try {
      const items = draft.items.map(({ itemId, quantity }) => ({ itemId, receivedQuantity: quantity }));
      await firstValueFrom(this.api.post(`${API_PATHS.purchases}/${order.id}/receive`, { items }));
      return 'recorded';
    } catch (error) {
      if (toAppError(error).kind !== 'network') {
        throw error;
      }
      // Unknown outcome: the queue compares with the server before sending again.
      await this.enqueue({ ...draft, attempted: true });
      return 'queued';
    }
  }

  /**
   * The quantities on screen leave out a refused reception and, with a connection, a waiting one.
   * Recording another on top of them could count the same bottles twice.
   */
  private expectNothingUnsettled({ id }: PurchaseOrder, disconnected: boolean): void {
    const unsettled = this.queue
      .operations()
      .some(
        ({ operationType, entityId, status }) =>
          operationType === 'PURCHASE_RECEIVE' &&
          entityId === id &&
          (!disconnected || status === 'FAILED' || status === 'CONFLICT'),
      );
    if (unsettled) {
      throw new AppError(
        'validation',
        $localize`Another reception of this order has not been sent yet. Open the synchronization page to send it or give it up, then try again.`,
      );
    }
  }

  private enqueue(payload: ReceptionDraft): Promise<void> {
    return this.queue.enqueue({
      operationType: 'PURCHASE_RECEIVE',
      entityType: 'PURCHASE_ORDER',
      entityId: payload.orderId,
      payload,
    });
  }
}
