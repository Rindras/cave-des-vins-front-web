import {
  type Expense,
  type Partner,
  type PendingOperation,
  type RecurringExpense,
  type Sale,
  type SalaryPayment,
  addProduct,
  assertMoney,
  cartTotal,
  netSalary,
  presetRange,
  previewDistribution,
  nextPayment,
  oldestUnpaid,
  recurringSchedule,
  projectStock,
  setDiscount,
  setQuantity,
  settle,
  shareOf,
  stockStatus,
  summarizeFinances,
  summarizeInventory,
  toBusinessDate,
  uncreatedOccurrence,
  unpaidRecurring,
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
    expect(settle(10_000, { method: 'BANK_CARD', amountReceived: 15_000 }).settled).toBe(false);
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

  it('adds receptions waiting to be sent, but not refused ones', () => {
    const reception = (status: PendingOperation['status'], quantity: number) =>
      ({
        operationType: 'PURCHASE_RECEIVE',
        status,
        payload: { items: [{ productId: 'product-1', quantity }] },
      }) as unknown as PendingOperation;
    const [product] = projectStock(
      [aProduct({ availableStock: 10 })],
      [reception('PENDING', 6), reception('PROCESSING', 1), reception('CONFLICT', 4)],
    );
    expect(product.availableStock).toBe(17);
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

describe('financial summary', () => {
  const sale = (total: number, unitCost: number, changes: Partial<Sale> = {}) =>
    ({
      total,
      status: 'COMPLETED',
      businessDate: '2026-03-10',
      items: [{ quantity: 2, unitCost }],
      ...changes,
    }) as unknown as Sale;
  const expense = (amount: number, status: string, remainingAmount = 0) =>
    ({ amount, remainingAmount, status, expenseDate: '2026-03-05' }) as unknown as Expense;
  const salary = (netAmount: number, status: string, paymentDate?: string) =>
    ({ netAmount, status, paymentDate }) as unknown as SalaryPayment;

  it('counts valid records of the period only', () => {
    const records = {
      sales: [
        sale(10_000, 3_000),
        sale(5_001, 1_000),
        sale(9_999, 1, { status: 'CANCELLED' }),
        sale(9_999, 1, { businessDate: '2026-04-01' }),
      ],
      expenses: [
        expense(1_000, 'PAID'),
        expense(500, 'PARTIALLY_PAID', 300),
        expense(9_999, 'CANCELLED', 9_999),
      ],
      salaryPayments: [salary(2_000, 'PAID', '2026-03-31'), salary(9_999, 'PENDING')],
    };
    expect(summarizeFinances(records, { from: '2026-03-01', to: '2026-03-31' })).toEqual({
      revenue: 15_001,
      salesCount: 2,
      averageSale: 7_501,
      costOfGoodsSold: 8_000,
      grossMargin: 7_001,
      expenses: 1_500,
      unpaidExpenses: 300,
      salaries: 2_000,
      operatingResult: 3_501,
    });
  });
});

describe('recurring expenses', () => {
  const rent = { startDate: '2026-12-01', endDate: '2026-12-15', frequency: 'MONTHLY' };

  it.each([
    ['2026-11-20', '2026-12-15', '2026-12-01'],
    ['2026-12-01', '2026-12-15', '2027-01-01'],
    ['2026-12-23', '2026-12-15', '2027-01-01'],
    ['2027-01-01', '2027-01-15', '2027-02-01'],
  ])('on %s, asks to pay by %s and announces %s', (today, currentDeadline, nextDueDate) => {
    expect(recurringSchedule(rent, today)).toEqual({ paymentDays: 14, currentDeadline, nextDueDate });
  });

  it('finds what remains to be paid, most urgent first', () => {
    const series = (id: string, more: object = {}) =>
      ({
        ...rent,
        id,
        categoryId: '1',
        description: 'Rent',
        amount: 9,
        paymentDays: 14,
        ...more,
      }) as RecurringExpense;
    const expense = (id: string, expenseDate: string, more: object = {}) =>
      ({
        id,
        expenseDate,
        categoryId: '1',
        description: 'Rent',
        remainingAmount: 5,
        status: 'PENDING',
        ...more,
      }) as Expense;
    const ids = (all: readonly RecurringExpense[], expenses: readonly Expense[]) =>
      unpaidRecurring(all, expenses).map(({ id }) => id);
    const expenses = [
      expense('february', '2027-02-01', { dueDate: '2027-02-15' }),
      expense('january', '2027-01-01', { dueDate: '2027-01-15', status: 'OVERDUE' }),
      expense('paid', '2026-12-01', { status: 'PAID' }),
      expense('other day', '2027-01-02'),
      expense('other category', '2027-01-01', { categoryId: '2' }),
    ];
    expect(ids([series('1')], expenses)).toEqual(['january', 'february']);
    expect(oldestUnpaid(expenses.slice(0, 3))?.id).toBe('january');
    // Not created by the backend yet: paid through the series.
    const on = (today: string) => series('1', { uncreated: uncreatedOccurrence('2027-01-01', 14, today) });
    const payment = { dueDate: '2027-01-15', remainingAmount: 9, source: { seriesId: '1' } };
    expect(unpaidRecurring([on('2027-01-01')], [])).toMatchObject([{ ...payment, status: 'PENDING' }]);
    expect(unpaidRecurring([on('2027-01-16')], [])).toMatchObject([{ ...payment, status: 'OVERDUE' }]);
    // Before its date it is not due, but can be paid in advance, after the expenses that are due.
    const early = on('2026-12-31');
    expect(unpaidRecurring([early], [])).toEqual([]);
    expect(nextPayment(early)).toMatchObject({ ...payment, status: 'UPCOMING' });
    expect(nextPayment({ ...early, expenses })?.source).toEqual({ expenseId: 'january' });
    expect(nextPayment(series('1'))).toBeUndefined();
    // The link sent by the backend decides alone.
    const linked = [
      expense('mine', '2027-01-02', { recurringExpenseId: '1', description: 'Renamed' }),
      expense('manual', '2027-01-01', { recurringExpenseId: null }),
    ];
    expect(ids([series('1')], linked)).toEqual(['mine']);
  });

  it('follows the frequency, short months and a missing deadline', () => {
    const next = (startDate: string, frequency: string, today: string) =>
      recurringSchedule({ startDate, frequency }, today);
    expect(next('2026-12-01', 'QUARTERLY', '2026-12-23')).toEqual({ nextDueDate: '2027-03-01' });
    expect(next('2026-12-01', 'YEARLY', '2026-12-23').nextDueDate).toBe('2027-12-01');
    expect(next('2027-01-31', 'MONTHLY', '2027-02-10').nextDueDate).toBe('2027-02-28');
    expect(next('2027-01-31', 'MONTHLY', '2027-03-10').nextDueDate).toBe('2027-03-28');
  });
});
