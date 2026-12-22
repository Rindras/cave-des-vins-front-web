import type { StockStatus } from '../enums';
import type { InventoryItem, InventorySummary, PendingOperation, Product, SaleItem } from '../models';

export function stockStatus(product: Pick<Product, 'availableStock' | 'minimumStock'>): StockStatus {
  if (product.availableStock <= 0) {
    return 'OUT_OF_STOCK';
  }
  return product.availableStock <= product.minimumStock ? 'LOW_STOCK' : 'AVAILABLE';
}

/**
 * Local stock projection: last known server stock minus the quantities of sales the server
 * has not acknowledged. Deriving it keeps it correct whatever order pulls and pushes land in.
 */
export function projectStock(
  products: readonly Product[],
  operations: readonly PendingOperation[],
): readonly Product[] {
  const sold = new Map<string, number>();
  for (const operation of operations) {
    if (operation.operationType !== 'SALE_CREATE' || operation.status === 'SYNCED') {
      continue;
    }
    for (const item of (operation.payload as { items: readonly SaleItem[] }).items) {
      sold.set(item.productId, (sold.get(item.productId) ?? 0) + item.quantity);
    }
  }
  if (sold.size === 0) {
    return products;
  }
  return products.map((product) => {
    const quantity = sold.get(product.id);
    return quantity ? { ...product, availableStock: product.availableStock - quantity } : product;
  });
}

export function discrepancy(item: InventoryItem): number | null {
  return item.physicalQuantity === null ? null : item.physicalQuantity - item.theoreticalQuantity;
}

export function summarizeInventory(items: readonly InventoryItem[]): InventorySummary {
  const differences = items.map(discrepancy).filter((value) => value !== null);
  return {
    totalProducts: items.length,
    counted: differences.length,
    matching: differences.filter((value) => value === 0).length,
    shortages: differences.filter((value) => value < 0).length,
    surpluses: differences.filter((value) => value > 0).length,
    totalAdjustment: differences.reduce((total, value) => total + value, 0),
  };
}
