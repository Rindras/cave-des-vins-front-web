import type { PaymentMethod, SaleStatus, SyncStatus } from '../enums';
import type { BusinessDate, Identifiable, Money, UtcTimestamp } from './common';

export interface CartLine {
  readonly productId: string;
  readonly productName: string;
  readonly unitPrice: Money;
  readonly quantity: number;
  /** Absolute discount applied to the whole line. */
  readonly discount: Money;
}

export interface SaleItem extends CartLine {
  readonly subtotal: Money;
}

export interface Payment {
  readonly method: PaymentMethod;
  readonly amountReceived: Money;
}

export interface Sale extends Identifiable {
  readonly saleNumber: string;
  readonly createdAt: UtcTimestamp;
  readonly businessDate: BusinessDate;
  readonly cashierId: string;
  readonly cashierName: string;
  readonly items: readonly SaleItem[];
  readonly total: Money;
  readonly paymentMethod: PaymentMethod;
  readonly amountReceived: Money;
  readonly changeDue: Money;
  readonly status: SaleStatus;
  readonly syncStatus: SyncStatus;
  readonly cancellationReason?: string;
}
