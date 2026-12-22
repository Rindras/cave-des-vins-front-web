import { Injectable, inject } from '@angular/core';
import { AppError, Clock, LocalDatabase, SessionStore } from '@cave/core';
import { OperationQueueService, PROVISIONAL_PREFIX } from '@cave/data-access';
import {
  type CartLine,
  PERMISSIONS,
  type Payment,
  type Sale,
  cartTotal,
  lineSubtotal,
  settle,
} from '@cave/domain';

@Injectable({ providedIn: 'root' })
export class SalesService {
  private readonly queue = inject(OperationQueueService);
  private readonly repository = inject(LocalDatabase).repository('sales');
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);

  /**
   * Saves the sale and its pending operation on the device, online or not. When this resolves the
   * sale cannot be lost; it is centrally confirmed only once the backend acknowledges it.
   */
  async register(lines: readonly CartLine[], payment: Payment): Promise<Sale> {
    const user = this.session.user();
    if (!user || !this.session.can(PERMISSIONS.saleCreate)) {
      throw new AppError('authorization', $localize`You are not allowed to register sales.`);
    }
    const total = cartTotal(lines);
    const { settled, change } = settle(total, payment);
    if (lines.length === 0 || !settled) {
      throw new AppError('validation', $localize`The payment does not match the total.`);
    }
    const id = this.clock.uuid();
    const sale: Sale = {
      id,
      saleNumber: `${PROVISIONAL_PREFIX}${id.slice(0, 8).toUpperCase()}`,
      createdAt: this.clock.now(),
      businessDate: this.clock.today(),
      cashierId: user.id,
      cashierName: user.fullName,
      items: lines.map((line) => ({ ...line, subtotal: lineSubtotal(line) })),
      total,
      paymentMethod: payment.method,
      amountReceived: payment.amountReceived,
      changeDue: change,
      status: 'COMPLETED',
      syncStatus: 'PENDING',
    };
    await this.queue.enqueue(
      { operationType: 'SALE_CREATE', entityType: 'SALE', entityId: id, payload: sale },
      { store: 'sales', type: 'put', value: sale },
    );
    return sale;
  }

  async deviceSales(): Promise<readonly Sale[]> {
    return (await this.repository.getAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  find(id: string): Promise<Sale | null> {
    return this.repository.getById(id);
  }
}
