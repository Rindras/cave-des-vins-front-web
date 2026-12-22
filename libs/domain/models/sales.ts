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
  /** Purchase price at the time of the sale; only known for sales read from the server. */
  readonly unitCost?: Money;
  readonly subtotal: Money;
}

export interface Payment {
  readonly method: PaymentMethod;
  readonly amountReceived: Money;
}

export interface SalePayment extends Identifiable {
  readonly saleId: string;
  readonly paymentMethod: PaymentMethod;
  readonly amount: Money;
  readonly paymentDate: UtcTimestamp;
  readonly reference?: string;
  readonly status: string;
}

export interface Sale extends Identifiable {
  readonly saleNumber: string;
  readonly createdAt: UtcTimestamp;
  readonly businessDate: BusinessDate;
  readonly cashierId: string;
  readonly cashierName: string;
  readonly items: readonly SaleItem[];
  readonly total: Money;
  /** Payments are separate records on the server, so a list of sales does not carry them. */
  readonly paymentMethod?: PaymentMethod;
  readonly amountReceived?: Money;
  readonly changeDue?: Money;
  readonly status: SaleStatus;
  readonly syncStatus: SyncStatus;
  readonly cancellationReason?: string;
  /** Difference the server made, for example because a price had changed. */
  readonly syncWarning?: string;
}
