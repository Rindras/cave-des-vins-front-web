import type {
  DateRange,
  Expense,
  FinancialSummary,
  Money,
  Partner,
  PartnerShare,
  Sale,
  SalaryPayment,
} from '../models';
import { BASIS_POINTS, assertMoney, multiplyMoney, shareOf, sumMoney } from './money';

export const DEFAULT_REINVESTMENT_BPS = 2_500;

export function netSalary(base: Money, bonuses: Money, deductions: Money): Money {
  return sumMoney([base, bonuses, -deductions]);
}

export interface FinancialRecords {
  readonly sales: readonly Sale[];
  readonly expenses: readonly Expense[];
  readonly salaryPayments: readonly SalaryPayment[];
}

export function within({ from, to }: DateRange, date: string | undefined): boolean {
  return date !== undefined && date >= from && date <= to;
}

export function completedSales(sales: readonly Sale[], range: DateRange): readonly Sale[] {
  return sales.filter(({ status, businessDate }) => status === 'COMPLETED' && within(range, businessDate));
}

export function validExpenses(expenses: readonly Expense[], range: DateRange): readonly Expense[] {
  return expenses.filter(({ status, expenseDate }) => status !== 'CANCELLED' && within(range, expenseDate));
}

export function saleCost({ items }: Sale): Money {
  return sumMoney(items.map(({ unitCost = 0, quantity }) => multiplyMoney(unitCost, quantity)));
}

export function summarizeFinances(records: FinancialRecords, range: DateRange): FinancialSummary {
  const sales = completedSales(records.sales, range);
  const expenses = validExpenses(records.expenses, range);
  const revenue = sumMoney(sales.map(({ total }) => total));
  const costOfGoodsSold = sumMoney(sales.map(saleCost));
  const totalExpenses = sumMoney(expenses.map(({ amount }) => amount));
  const salaries = sumMoney(
    records.salaryPayments
      .filter(({ status, paymentDate }) => status === 'PAID' && within(range, paymentDate))
      .map(({ netAmount }) => netAmount),
  );
  return {
    revenue,
    salesCount: sales.length,
    averageSale: sales.length ? Math.round(revenue / sales.length) : 0,
    costOfGoodsSold,
    grossMargin: revenue - costOfGoodsSold,
    expenses: totalExpenses,
    unpaidExpenses: sumMoney(expenses.filter(({ status }) => status !== 'PAID').map(({ amount }) => amount)),
    salaries,
    operatingResult: revenue - costOfGoodsSold - totalExpenses - salaries,
  };
}

export interface DistributionPreview {
  readonly reinvestmentAmount: Money;
  readonly distributionAmount: Money;
  readonly shares: readonly PartnerShare[];
}

/**
 * Splits a profit between reinvestment and partners. Ariary lost to rounding go to the first
 * partners one by one, so the parts always add up to the net profit.
 */
export function previewDistribution(
  netProfit: Money,
  reinvestmentBps: number,
  partners: readonly Partner[],
): DistributionPreview {
  const ownership = partners.reduce((total, partner) => total + partner.ownershipBps, 0);
  if (ownership !== BASIS_POINTS) {
    throw new RangeError('Partner ownership must add up to 100%');
  }
  if (reinvestmentBps < 0 || reinvestmentBps > BASIS_POINTS) {
    throw new RangeError('Reinvestment must be between 0% and 100%');
  }
  const distributable = Math.max(assertMoney(netProfit), 0);
  const reinvestmentAmount = shareOf(distributable, reinvestmentBps);
  const distributionAmount = distributable - reinvestmentAmount;
  const floors = partners.map((partner) => shareOf(distributionAmount, partner.ownershipBps));
  const remainder = distributionAmount - sumMoney(floors);
  return {
    reinvestmentAmount,
    distributionAmount,
    shares: partners.map((partner, index) => ({
      partnerId: partner.id,
      partnerName: partner.name,
      amount: floors[index] + (index < remainder ? 1 : 0),
    })),
  };
}
