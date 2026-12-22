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

export interface PurchaseOrderItem {
  readonly productId: string;
  readonly productName: string;
  readonly quantity: number;
  readonly receivedQuantity: number;
  readonly unitPrice: Money;
}

export interface PurchaseOrder extends Identifiable {
  readonly orderNumber: string;
  readonly supplierId: string;
  readonly supplierName: string;
  readonly orderDate: BusinessDate;
  readonly expectedDate?: BusinessDate;
  readonly items: readonly PurchaseOrderItem[];
  readonly total: Money;
  readonly status: PurchaseOrderStatus;
}
