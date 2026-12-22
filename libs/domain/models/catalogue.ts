import type { Identifiable, Money, UtcTimestamp } from './common';

export interface Product extends Identifiable {
  readonly name: string;
  readonly sku: string;
  readonly barcode?: string;
  readonly description?: string;
  readonly categoryId: string;
  readonly categoryName: string;
  /** Omitted by the backend when the user may not see costs. */
  readonly purchasePrice?: Money;
  readonly sellingPrice: Money;
  readonly unit: string;
  readonly minimumStock: number;
  readonly availableStock: number;
  readonly imageUrl?: string;
  readonly active: boolean;
  readonly lastMovementAt?: UtcTimestamp;
}

export interface Category extends Identifiable {
  readonly name: string;
  readonly description?: string;
  readonly active: boolean;
}

export interface StockMovement extends Identifiable {
  readonly productName: string;
  readonly type: string;
  readonly quantity: number;
  readonly previousStock: number;
  readonly newStock: number;
  readonly createdAt: UtcTimestamp;
  readonly userName: string;
  readonly reference?: string;
  readonly reason?: string;
}
