import type { BusinessDate, Identifiable, Money, UtcTimestamp } from './common';
import type { SyncStatus } from '../enums';

export interface DateRange {
  readonly from: BusinessDate;
  readonly to: BusinessDate;
}

export interface SeriesPoint {
  readonly label: string;
  readonly value: number;
}

/** Aggregates computed by the backend. Sections the user may not see are omitted. */
export interface DashboardSummary {
  readonly commercial?: {
    readonly todayRevenue: Money;
    readonly monthRevenue: Money;
    readonly salesCount: number;
    readonly averageSale: Money;
  };
  readonly stock?: {
    readonly totalProducts: number;
    readonly lowStock: number;
    readonly outOfStock: number;
    readonly valuation: Money;
  };
  readonly financial?: FinancialSummary;
  readonly charts?: {
    readonly salesEvolution: readonly SeriesPoint[];
    readonly expensesByCategory: readonly SeriesPoint[];
    readonly revenueVsExpenses: readonly {
      readonly label: string;
      readonly revenue: Money;
      readonly expenses: Money;
    }[];
    readonly salesByPaymentMethod: readonly SeriesPoint[];
    readonly bestSellers: readonly SeriesPoint[];
  };
}

export interface FinancialSummary {
  readonly revenue: Money;
  readonly costOfGoodsSold: Money;
  readonly grossMargin: Money;
  readonly operatingExpenses: Money;
  readonly electricity: Money;
  readonly rent: Money;
  readonly otherExpenses: Money;
  readonly employeeSalaries: Money;
  readonly managerRemuneration: Money;
  readonly operatingResult: Money;
  readonly cashBalance: Money;
  readonly unpaidExpenses: Money;
}

export interface PayrollSummary {
  readonly totalPayroll: Money;
  readonly employeeSalaries: Money;
  readonly managerRemuneration: Money;
  readonly pendingPayments: number;
  readonly completedPayments: number;
}

export type ReportCellFormat = 'text' | 'money' | 'number' | 'date';

export interface Report {
  readonly columns: readonly {
    readonly key: string;
    readonly label: string;
    readonly format: ReportCellFormat;
  }[];
  readonly rows: readonly Readonly<Record<string, string | number | null>>[];
}

export interface AuditLog extends Identifiable {
  readonly userName: string;
  readonly action: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly deviceName?: string;
  readonly operationUuid?: string;
  readonly clientTimestamp?: UtcTimestamp;
  readonly serverTimestamp: UtcTimestamp;
  readonly syncStatus?: SyncStatus;
  readonly previousValues?: Readonly<Record<string, unknown>>;
  readonly newValues?: Readonly<Record<string, unknown>>;
}

export interface AppNotification extends Identifiable {
  readonly severity: 'info' | 'warning' | 'danger';
  readonly message: string;
  readonly createdAt: UtcTimestamp;
  readonly read: boolean;
}
