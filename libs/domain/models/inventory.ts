import type { InventoryStatus, SyncStatus } from '../enums';
import type { Identifiable, UtcTimestamp } from './common';

export interface InventoryItem {
  readonly productId: string;
  readonly productName: string;
  /** Only known while counting on the device. */
  readonly sku?: string;
  readonly barcode?: string;
  readonly theoreticalQuantity: number;
  /** `null` until the product has been counted. */
  readonly physicalQuantity: number | null;
}

export interface InventorySession extends Identifiable {
  readonly inventoryNumber: string;
  readonly createdAt: UtcTimestamp;
  readonly createdById: string;
  readonly createdBy: string;
  readonly status: InventoryStatus;
  readonly syncStatus: SyncStatus;
  readonly items: readonly InventoryItem[];
}

export interface InventorySummary {
  readonly totalProducts: number;
  readonly counted: number;
  readonly matching: number;
  readonly shortages: number;
  readonly surpluses: number;
  /** Net change that validation would apply to stock. */
  readonly totalAdjustment: number;
}
