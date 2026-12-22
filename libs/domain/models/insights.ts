import type { BusinessDate, Identifiable, Money, UtcTimestamp } from './common';

export interface DateRange {
  readonly from: BusinessDate;
  readonly to: BusinessDate;
}

export interface SeriesPoint {
  readonly label: string;
  readonly value: number;
}

/** Calculated from the records of a period: the backend leaves most of these amounts at zero. */
export interface FinancialSummary {
  readonly revenue: Money;
  readonly salesCount: number;
  readonly averageSale: Money;
  readonly costOfGoodsSold: Money;
  readonly grossMargin: Money;
  /** Every expense of the period that was not cancelled, paid or not. */
  readonly expenses: Money;
  readonly unpaidExpenses: Money;
  /** Salaries actually paid during the period. */
  readonly salaries: Money;
  readonly operatingResult: Money;
}

export type ReportCellFormat = 'text' | 'money' | 'number' | 'date' | 'datetime';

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
  readonly entityType?: string;
  readonly entityId?: string;
  readonly description?: string;
  readonly deviceId?: string;
  readonly operationUuid?: string;
  readonly clientTimestamp?: UtcTimestamp;
  readonly serverTimestamp: UtcTimestamp;
}

export interface AppNotification extends Identifiable {
  readonly severity: 'info' | 'warning' | 'danger';
  readonly message: string;
  readonly createdAt: UtcTimestamp;
  readonly read: boolean;
}
