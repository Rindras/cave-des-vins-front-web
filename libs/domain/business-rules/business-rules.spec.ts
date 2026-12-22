import {
  type Partner,
  type PendingOperation,
  addProduct,
  assertMoney,
  cartTotal,
  netSalary,
  presetRange,
  previewDistribution,
  projectStock,
  setDiscount,
  setQuantity,
  settle,
  shareOf,
  stockStatus,
  summarizeInventory,
  toBusinessDate,
} from '@cave/domain';
import { aProduct } from '@cave/testing';

describe('money', () => {
  it('refuses fractions and unsafe amounts', () => {
    expect(() => assertMoney(0.1 + 0.2)).toThrow(RangeError);
    expect(() => assertMoney(2 ** 53)).toThrow(RangeError);
  });

  it('computes shares without losing precision on large amounts', () => {
    expect(shareOf(9_007_199_254_740_991, 5_000)).toBe(4_503_599_627_370_495);
  });
});

describe('cart', () => {
  const wine = aProduct({ sellingPrice: 45_000 });

  it('groups the same product on one line', () => {
    const lines = addProduct(addProduct([], wine), wine);
    expect(lines).toHaveLength(1);
    expect(cartTotal(lines)).toBe(90_000);
  });

  it('removes a line when its quantity reaches zero', () => {
    expect(setQuantity(addProduct([], wine), wine.id, 0)).toEqual([]);
  });

  it('never lets a discount exceed the line, even after the quantity drops', () => {
    const two = setQuantity(addProduct([], wine), wine.id, 2);
    const discounted = setDiscount(two, wine.id, 80_000);
    expect(cartTotal(discounted)).toBe(10_000);
    expect(cartTotal(setQuantity(discounted, wine.id, 1))).toBe(0);
    expect(cartTotal(setDiscount(two, wine.id, -5_000))).toBe(90_000);
  });

  it('gives change for cash only', () => {
    expect(settle(10_000, { method: 'CASH', amountReceived: 15_000 })).toEqual({
      remaining: 0,
      change: 5_000,
      settled: true,
    });
    expect(settle(10_000, { method: 'CASH', amountReceived: 4_000 })).toMatchObject({
      remaining: 6_000,
      settled: false,
    });
    expect(settle(10_000, { method: 'CARD', amountReceived: 15_000 }).settled).toBe(false);
  });
});

describe('stock', () => {
  it('derives the status from the quantity and the minimum', () => {
    expect(stockStatus({ availableStock: 6, minimumStock: 5 })).toBe('AVAILABLE');
    expect(stockStatus({ availableStock: 5, minimumStock: 5 })).toBe('LOW_STOCK');
    expect(stockStatus({ availableStock: 0, minimumStock: 0 })).toBe('OUT_OF_STOCK');
  });

  it('subtracts sales the server has not acknowledged, including conflicts', () => {
    const operation = (status: PendingOperation['status'], quantity: number) =>
      ({
        operationType: 'SALE_CREATE',
        status,
        payload: { items: [{ productId: 'product-1', quantity }] },
      }) as unknown as PendingOperation;
    const [product] = projectStock(
      [aProduct({ availableStock: 10 })],
      [operation('PENDING', 2), operation('CONFLICT', 1), operation('SYNCED', 5)],
    );
    expect(product.availableStock).toBe(7);
  });

  it('summarizes counted products only', () => {
    const item = (theoreticalQuantity: number, physicalQuantity: number | null) => ({
      productId: 'p',
      productName: 'p',
      sku: 'p',
      theoreticalQuantity,
      physicalQuantity,
    });
    expect(summarizeInventory([item(5, 5), item(5, 3), item(5, 6), item(5, null)])).toEqual({
      totalProducts: 4,
      counted: 3,
      matching: 1,
      shortages: 1,
      surpluses: 1,
      totalAdjustment: -1,
    });
  });
});

describe('finance', () => {
  const partner = (id: string, ownershipBps: number): Partner => ({
    id,
    name: id,
    ownershipBps,
    totalContributions: 0,
    active: true,
  });

  it('computes a net salary', () => {
    expect(netSalary(400_000, 50_000, 20_000)).toBe(430_000);
  });

  it('distributes every Ariary: 25% reinvested, the rest split between partners', () => {
    const preview = previewDistribution(1_000_001, 2_500, [partner('a', 5_000), partner('b', 5_000)]);
    expect(preview.reinvestmentAmount).toBe(250_000);
    expect(preview.distributionAmount).toBe(750_001);
    expect(preview.shares.map(({ amount }) => amount)).toEqual([375_001, 375_000]);
  });

  it('distributes nothing after a loss', () => {
    expect(previewDistribution(-500, 2_500, [partner('a', 10_000)]).distributionAmount).toBe(0);
  });

  it('refuses inconsistent ownership and percentages', () => {
    expect(() => previewDistribution(100, 2_500, [partner('a', 5_000)])).toThrow(RangeError);
    expect(() => previewDistribution(100, 10_001, [partner('a', 10_000)])).toThrow(RangeError);
  });
});

describe('business dates', () => {
  it('uses the shop timezone rather than UTC', () => {
    // 22:30 UTC is already the next day in Antananarivo (UTC+3).
    expect(toBusinessDate(new Date('2026-03-31T22:30:00Z'), 'Indian/Antananarivo')).toBe('2026-04-01');
  });

  it('computes periods to date, with weeks starting on Monday', () => {
    expect(presetRange('WEEK', '2026-03-01')).toEqual({ from: '2026-02-23', to: '2026-03-01' });
    expect(presetRange('MONTH', '2026-03-15').from).toBe('2026-03-01');
    expect(presetRange('YEAR', '2026-03-15').from).toBe('2026-01-01');
  });
});
