import type { Identifiable, Money, UtcTimestamp } from './common';

export interface Product extends Identifiable {
  readonly name: string;
  readonly sku: string;
  readonly barcode?: string;
  readonly description?: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly purchasePrice?: Money;
  readonly sellingPrice: Money;
  readonly unit: string;
  readonly minimumStock: number;
  readonly availableStock: number;
  readonly active: boolean;
  readonly lastMovementAt?: UtcTimestamp;
}

export interface Category extends Identifiable {
  readonly name: string;
  readonly description?: string;
  readonly active: boolean;
}

export interface PriceChange extends Identifiable {
  readonly changedAt: UtcTimestamp;
  readonly previousPurchasePrice?: Money;
  readonly newPurchasePrice?: Money;
  readonly previousSellingPrice?: Money;
  readonly newSellingPrice?: Money;
  readonly userName: string;
  readonly reason?: string;
}

export interface StockMovement extends Identifiable {
  readonly productId: string;
  readonly productName: string;
  readonly movementType: string;
  readonly quantity: number;
  readonly quantityBefore: number;
  readonly quantityAfter: number;
  readonly movementDate: UtcTimestamp;
  readonly userName: string;
  readonly referenceType?: string;
  readonly reason?: string;
}
