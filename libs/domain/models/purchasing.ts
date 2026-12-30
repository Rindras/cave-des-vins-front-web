import type { PurchaseOrderStatus } from '../enums';
import type { BusinessDate, Identifiable, Money } from './common';

export interface Supplier extends Identifiable {
  readonly name: string;
  readonly contactPerson?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly notes?: string;
  readonly active: boolean;
}

export interface PurchaseOrderItem extends Identifiable {
  readonly productId: string;
  readonly productName: string;
  readonly orderedQuantity: number;
  readonly receivedQuantity: number;
  readonly unitPurchasePrice: Money;
  readonly totalAmount: Money;
}

export interface PurchaseOrder extends Identifiable {
  readonly orderNumber: string;
  readonly supplierId: string;
  readonly supplierName: string;
  readonly orderDate: BusinessDate;
  readonly expectedDeliveryDate?: BusinessDate;
  readonly items: readonly PurchaseOrderItem[];
  readonly totalAmount: Money;
  readonly notes?: string;
  readonly status: PurchaseOrderStatus;
}

export interface ReceptionItem {
  readonly itemId: string;
  readonly productId: string;
  readonly productName: string;
  /** What this device knew to be received: anything else on the server needs a person's decision. */
  readonly receivedBefore: number;
  readonly quantity: number;
}

/** Delivery recorded on this device, not yet acknowledged by the server. */
export interface ReceptionDraft {
  readonly orderId: string;
  readonly orderNumber: string;
  readonly supplierName: string;
  /** Already sent once without an answer, so the server may have recorded it. */
  readonly attempted: boolean;
  readonly items: readonly ReceptionItem[];
}
