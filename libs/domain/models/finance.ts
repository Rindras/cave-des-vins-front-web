import type {
  CashSessionStatus,
  DistributionStatus,
  ExpenseStatus,
  PaymentMethod,
  SalaryPaymentStatus,
} from '../enums';
import type { BusinessDate, Identifiable, Money, UtcTimestamp } from './common';

export interface Expense extends Identifiable {
  /** Series that created it. Missing altogether while the backend does not send it. */
  readonly recurringExpenseId?: string | null;
  readonly expenseNumber: string;
  readonly description: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly amount: Money;
  readonly paidAmount: Money;
  readonly remainingAmount: Money;
  readonly expenseDate: BusinessDate;
  readonly dueDate?: BusinessDate;
  readonly paymentMethod?: PaymentMethod;
  /** Day of the last payment. */
  readonly paymentDate?: BusinessDate;
  readonly status: ExpenseStatus;
  readonly notes?: string;
  readonly attachmentUrl?: string;
  readonly createdAt?: UtcTimestamp;
}

/** Expense recorded on this device, before the server gives it a number. */
export interface ExpenseDraft extends Identifiable {
  readonly description: string;
  readonly categoryId: string;
  readonly amount: Money;
  readonly expenseDate: BusinessDate;
  readonly dueDate?: BusinessDate | null;
  readonly notes?: string | null;
  readonly createdAt: UtcTimestamp;
}

/** Payment recorded on this device, for an expense of the server or for a draft. */
export interface ExpensePaymentDraft {
  readonly expenseId: string;
  readonly description: string;
  readonly expenseDate: BusinessDate;
  /** What this device knew to be paid: anything else on the server needs a person's decision. */
  readonly paidBefore: Money;
  readonly amount: Money;
  /** Pays everything that remains. */
  readonly full: boolean;
  readonly paymentMethod: PaymentMethod;
  readonly paymentDate: UtcTimestamp;
}

export interface ExpenseCategory extends Identifiable {
  readonly name: string;
  readonly description?: string;
  readonly expenseType: string;
  readonly active: boolean;
}

export interface UncreatedOccurrence {
  readonly date: BusinessDate;
  readonly dueDate?: BusinessDate;
  /** `UPCOMING` when it has not begun: it can only be paid in advance. */
  readonly status: 'UPCOMING' | 'PENDING' | 'OVERDUE';
}

export interface RecurringExpense extends Identifiable {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly description: string;
  readonly amount: Money;
  readonly frequency: string;
  /** First occurrence. The series then goes on until it is deactivated. */
  readonly startDate: BusinessDate;
  /** Payment deadline of the first occurrence, not the end of the series. */
  readonly endDate?: BusinessDate;
  /** Days between an occurrence and its payment deadline, the same for all of them. */
  readonly paymentDays?: number;
  /** First occurrence after today that is not paid in advance. */
  readonly nextDueDate: BusinessDate;
  /** Payment deadline of the occurrence that has already begun. */
  readonly currentDeadline?: BusinessDate;
  /** Next occurrence whose expense does not exist yet. Paying it creates the expense. */
  readonly uncreated?: UncreatedOccurrence;
  readonly attachmentUrl?: string;
  readonly active: boolean;
  /** Expenses it created, most recent first. Only on the record's own page. */
  readonly expenses?: readonly Expense[];
}

/** One occurrence of a recurring expense that remains to be paid. */
export interface RecurringPayment extends Identifiable {
  readonly description: string;
  readonly expenseDate: BusinessDate;
  readonly dueDate?: BusinessDate;
  readonly remainingAmount: Money;
  readonly status: ExpenseStatus | UncreatedOccurrence['status'];
  /** The expense to pay, or the series when the expense does not exist yet. */
  readonly source: { readonly expenseId: string } | { readonly seriesId: string };
}

export interface SalaryRecord extends Identifiable {
  readonly employeeId: string;
  readonly employeeName: string;
  readonly baseSalary: Money;
  readonly effectiveFrom: BusinessDate;
  readonly effectiveUntil?: BusinessDate;
  readonly active: boolean;
}

export interface SalaryPayment extends Identifiable {
  readonly employeeId: string;
  readonly employeeName: string;
  /** `YYYY-MM` */
  readonly period: string;
  readonly baseAmount: Money;
  readonly bonuses: Money;
  readonly deductions: Money;
  readonly netAmount: Money;
  readonly paymentMethod?: PaymentMethod;
  readonly paymentDate?: BusinessDate;
  readonly status: SalaryPaymentStatus;
  readonly notes?: string;
}

export interface CashRegister extends Identifiable {
  readonly name: string;
  readonly registerType: string;
  readonly active: boolean;
}

export interface CashSession extends Identifiable {
  readonly cashRegisterId: string;
  readonly registerName: string;
  readonly openedByName: string;
  readonly openedAt: UtcTimestamp;
  readonly closedByName?: string;
  readonly closedAt?: UtcTimestamp;
  readonly openingBalance: Money;
  readonly expectedBalance?: Money;
  readonly closingBalance?: Money;
  readonly difference?: Money;
  readonly status: CashSessionStatus;
}

export interface FinancialTransaction extends Identifiable {
  readonly transactionDate: UtcTimestamp;
  readonly transactionType: string;
  readonly amount: Money;
  readonly cashRegisterId?: string;
  readonly registerName: string;
  readonly description?: string;
  readonly userName: string;
}

export interface Partner extends Identifiable {
  readonly name: string;
  readonly contactInformation?: string;
  /** Ownership in basis points: 5000 = 50%. */
  readonly ownershipBps: number;
  readonly active: boolean;
}

export interface PartnerShare {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly amount: Money;
}

export interface ProfitDistribution extends Identifiable {
  readonly periodStart: BusinessDate;
  readonly periodEnd: BusinessDate;
  readonly netProfit: Money;
  readonly reinvestmentBps: number;
  readonly reinvestmentAmount: Money;
  readonly distributionAmount: Money;
  readonly shares: readonly PartnerShare[];
  readonly status: DistributionStatus;
}
