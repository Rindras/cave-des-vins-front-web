import type {
  CashSessionStatus,
  DistributionStatus,
  ExpenseStatus,
  ManagerRemunerationType,
  PaymentMethod,
  SalaryPaymentStatus,
} from '../enums';
import type { BusinessDate, Identifiable, Money, UtcTimestamp } from './common';

export interface Expense extends Identifiable {
  readonly expenseNumber: string;
  readonly description: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly amount: Money;
  readonly expenseDate: BusinessDate;
  readonly dueDate?: BusinessDate;
  readonly paymentMethod?: PaymentMethod;
  readonly status: ExpenseStatus;
  readonly recurring: boolean;
  readonly notes?: string;
  readonly attachmentName?: string;
}

export interface RecurringExpense extends Identifiable {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly description: string;
  readonly expectedAmount: Money;
  readonly frequency: string;
  readonly startDate: BusinessDate;
  readonly endDate?: BusinessDate;
  readonly nextDueDate?: BusinessDate;
  readonly active: boolean;
}

export interface SalaryConfiguration extends Identifiable {
  readonly employeeId: string;
  readonly employeeName: string;
  readonly baseSalary: Money;
  readonly effectiveFrom: BusinessDate;
}

export interface SalaryPayment extends Identifiable {
  readonly employeeId: string;
  readonly employeeName: string;
  /** `YYYY-MM` */
  readonly period: string;
  readonly baseSalary: Money;
  readonly bonuses: Money;
  readonly deductions: Money;
  readonly netAmount: Money;
  readonly status: SalaryPaymentStatus;
  readonly paidAt?: UtcTimestamp;
}

export interface ManagerRemuneration extends Identifiable {
  readonly type: ManagerRemunerationType;
  readonly amount: Money;
  readonly date: BusinessDate;
  readonly reference?: string;
  readonly notes?: string;
}

export interface CashRegister extends Identifiable {
  readonly name: string;
  readonly type: string;
  readonly balance: Money;
  readonly active: boolean;
}

export interface CashSession extends Identifiable {
  readonly registerId: string;
  readonly registerName: string;
  readonly openedBy: string;
  readonly openedAt: UtcTimestamp;
  readonly closedAt?: UtcTimestamp;
  readonly openingBalance: Money;
  readonly expectedBalance: Money;
  readonly actualBalance?: Money;
  readonly difference?: Money;
  readonly closingNotes?: string;
  readonly status: CashSessionStatus;
}

export interface FinancialTransaction extends Identifiable {
  readonly createdAt: UtcTimestamp;
  readonly type: string;
  readonly amount: Money;
  readonly registerName: string;
  readonly reference?: string;
  readonly userName: string;
}

export interface Partner extends Identifiable {
  readonly name: string;
  /** Ownership in basis points: 5000 = 50%. */
  readonly ownershipBps: number;
  readonly totalContributions: Money;
  readonly active: boolean;
}

export interface CapitalContribution extends Identifiable {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly amount: Money;
  readonly date: BusinessDate;
  readonly contributionType: string;
  readonly paymentMethod: PaymentMethod;
  readonly reference?: string;
}

export interface PartnerShare {
  readonly partnerId: string;
  readonly partnerName: string;
  readonly amount: Money;
}

export interface ProfitDistribution extends Identifiable {
  readonly period: string;
  readonly netProfit: Money;
  readonly reinvestmentBps: number;
  readonly reinvestmentAmount: Money;
  readonly distributionAmount: Money;
  readonly shares: readonly PartnerShare[];
  readonly status: DistributionStatus;
}
