import type { StockStatus } from '../enums';
import type { InventoryItem, InventorySummary, PendingOperation, Product } from '../models';

export function stockStatus(product: Pick<Product, 'availableStock' | 'minimumStock'>): StockStatus {
  if (product.availableStock <= 0) {
    return 'OUT_OF_STOCK';
  }
  return product.availableStock <= product.minimumStock ? 'LOW_STOCK' : 'AVAILABLE';
}

/** What an operation does to the stock of each product once the server has recorded it. */
export function stockEffect({ operationType, payload }: PendingOperation): ReadonlyMap<string, number> {
  const effect = new Map<string, number>();
  if (operationType !== 'SALE_CREATE' && operationType !== 'PURCHASE_RECEIVE') {
    return effect;
  }
  const sign = operationType === 'SALE_CREATE' ? -1 : 1;
  const { items } = payload as { items: readonly { productId: string; quantity: number }[] };
  for (const { productId, quantity } of items) {
    effect.set(productId, (effect.get(productId) ?? 0) + sign * quantity);
  }
  return effect;
}

/** A refused reception may already be in the server's stock, recorded by someone else. */
function changesStock({ operationType, status }: PendingOperation): boolean {
  return operationType === 'PURCHASE_RECEIVE'
    ? status === 'PENDING' || status === 'PROCESSING'
    : status !== 'SYNCED';
}

/**
 * Local stock projection: last known server stock, minus the sales and plus the receptions the server
 * has not acknowledged. Deriving it keeps it correct whatever order pulls and pushes land in.
 */
export function projectStock(
  products: readonly Product[],
  operations: readonly PendingOperation[],
): readonly Product[] {
  const pending = new Map<string, number>();
  for (const operation of operations.filter(changesStock)) {
    for (const [productId, change] of stockEffect(operation)) {
      pending.set(productId, (pending.get(productId) ?? 0) + change);
    }
  }
  if (pending.size === 0) {
    return products;
  }
  return products.map((product) => {
    const change = pending.get(product.id);
    return change ? { ...product, availableStock: product.availableStock + change } : product;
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
