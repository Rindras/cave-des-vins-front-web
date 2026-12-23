import type {
  BusinessDate,
  DateRange,
  Expense,
  FinancialSummary,
  Money,
  Partner,
  PartnerShare,
  RecurringExpense,
  RecurringPayment,
  Sale,
  SalaryPayment,
  UncreatedOccurrence,
} from '../models';
import { addDays, addMonths, daysBetween } from './dates';
import { BASIS_POINTS, assertMoney, multiplyMoney, shareOf, sumMoney } from './money';

export const DEFAULT_REINVESTMENT_BPS = 2_500;
const MONTHS_BETWEEN: Readonly<Record<string, number>> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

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
    unpaidExpenses: sumMoney(expenses.map(({ remainingAmount }) => remainingAmount)),
    salaries,
    operatingResult: revenue - costOfGoodsSold - totalExpenses - salaries,
  };
}

export interface RecurringSchedule {
  readonly paymentDays?: number;
  readonly nextDueDate: BusinessDate;
  readonly currentDeadline?: BusinessDate;
}

/**
 * Where a series stands today: the first occurrence still to come, and the payment deadline of the
 * one that has already begun (of the first one, before the series begins). `endDate` is the deadline
 * of the first occurrence; the others get as many days.
 */
export function recurringSchedule(
  { startDate, endDate, frequency }: Pick<RecurringExpense, 'startDate' | 'endDate' | 'frequency'>,
  today: BusinessDate,
): RecurringSchedule {
  const months = MONTHS_BETWEEN[frequency] ?? 1;
  let current = startDate;
  let nextDueDate = startDate;
  // One step at a time, like the backend: after a short month, the day stays the shorter one.
  while (nextDueDate <= today) {
    current = nextDueDate;
    nextDueDate = addMonths(current, months);
  }
  if (!endDate) {
    return { nextDueDate };
  }
  const paymentDays = daysBetween(startDate, endDate);
  return { nextDueDate, paymentDays, currentDeadline: addDays(current, paymentDays) };
}

/**
 * Whether a series created this expense. Without the link itself, an expense of the same category
 * and description, on the day of an occurrence, is taken as one of the series.
 */
export function isCreatedBy(series: RecurringExpense, expense: Expense): boolean {
  if (expense.recurringExpenseId !== undefined) {
    return expense.recurringExpenseId === series.id;
  }
  if (expense.categoryId !== series.categoryId || expense.description !== series.description) {
    return false;
  }
  let date = series.startDate;
  while (date < expense.expenseDate) {
    date = addMonths(date, MONTHS_BETWEEN[series.frequency] ?? 1);
  }
  return date === expense.expenseDate;
}

export const isUnpaid = ({ status }: Expense): boolean => status !== 'PAID' && status !== 'CANCELLED';

/** The one to pay first. */
export function oldestUnpaid(expenses: readonly Expense[] = []): Expense | undefined {
  return expenses
    .filter(isUnpaid)
    .reduce<Expense | undefined>(
      (oldest, expense) => (oldest && oldest.expenseDate <= expense.expenseDate ? oldest : expense),
      undefined,
    );
}

/** The next occurrence whose expense does not exist yet, `date` being the one the backend stores. */
export function uncreatedOccurrence(
  date: BusinessDate,
  paymentDays: number | undefined,
  today: BusinessDate,
): UncreatedOccurrence {
  const dueDate = paymentDays === undefined ? undefined : addDays(date, paymentDays);
  const begun = dueDate !== undefined && dueDate < today ? 'OVERDUE' : 'PENDING';
  return { date, dueDate, status: date > today ? 'UPCOMING' : begun };
}

const expensePayment = (expense: Expense): RecurringPayment => ({
  ...expense,
  source: { expenseId: expense.id },
});

const uncreatedPayments = ({ id, description, amount, uncreated }: RecurringExpense): RecurringPayment[] =>
  uncreated
    ? [
        {
          id: `uncreated-${id}`,
          description,
          expenseDate: uncreated.date,
          dueDate: uncreated.dueDate,
          remainingAmount: amount,
          status: uncreated.status,
          source: { seriesId: id },
        },
      ]
    : [];

/** What to pay first for one series: its oldest unpaid expense, otherwise its next occurrence. */
export function nextPayment(series: RecurringExpense): RecurringPayment | undefined {
  const oldest = oldestUnpaid(series.expenses);
  return oldest ? expensePayment(oldest) : uncreatedPayments(series)[0];
}

/** Most urgent first. A deactivated series creates nothing more, but what it created is still due. */
export function unpaidRecurring(
  series: readonly RecurringExpense[],
  expenses: readonly Expense[],
): readonly RecurringPayment[] {
  const created = expenses
    .filter((expense) => isUnpaid(expense) && series.some((item) => isCreatedBy(item, expense)))
    .map(expensePayment);
  const begun = series.flatMap(uncreatedPayments).filter(({ status }) => status !== 'UPCOMING');
  const urgency = ({ dueDate, expenseDate }: RecurringPayment) => dueDate ?? expenseDate;
  return [...created, ...begun].sort((a, b) => urgency(a).localeCompare(urgency(b)));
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
