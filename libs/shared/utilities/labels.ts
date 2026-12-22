import type { PeriodPreset } from '@cave/domain';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusPresentation {
  readonly label: string;
  readonly tone: Tone;
}

/** One place maps backend codes to words and colours, so a status looks the same everywhere. */
const STATUSES: Readonly<Record<string, StatusPresentation>> = {
  true: { label: $localize`Active`, tone: 'success' },
  false: { label: $localize`Inactive`, tone: 'neutral' },
  ACTIVE: { label: $localize`Active`, tone: 'success' },
  ON_LEAVE: { label: $localize`On leave`, tone: 'warning' },
  TERMINATED: { label: $localize`Left the company`, tone: 'neutral' },
  AVAILABLE: { label: $localize`In stock`, tone: 'success' },
  LOW_STOCK: { label: $localize`Low stock`, tone: 'warning' },
  OUT_OF_STOCK: { label: $localize`Out of stock`, tone: 'danger' },
  PENDING: { label: $localize`Pending`, tone: 'warning' },
  PROCESSING: { label: $localize`In progress`, tone: 'info' },
  SYNCED: { label: $localize`Synchronized`, tone: 'success' },
  FAILED: { label: $localize`Failed`, tone: 'danger' },
  CONFLICT: { label: $localize`Conflict`, tone: 'danger' },
  COMPLETED: { label: $localize`Completed`, tone: 'success' },
  CANCELLED: { label: $localize`Cancelled`, tone: 'neutral' },
  IN_PROGRESS: { label: $localize`In progress`, tone: 'info' },
  SUBMITTED: { label: $localize`Submitted`, tone: 'warning' },
  VALIDATED: { label: $localize`Validated`, tone: 'success' },
  ORDERED: { label: $localize`Ordered`, tone: 'info' },
  PARTIALLY_RECEIVED: { label: $localize`Partly received`, tone: 'warning' },
  RECEIVED: { label: $localize`Received`, tone: 'success' },
  UNPAID: { label: $localize`Unpaid`, tone: 'warning' },
  OVERDUE: { label: $localize`Overdue`, tone: 'danger' },
  PAID: { label: $localize`Paid`, tone: 'success' },
  OPEN: { label: $localize`Open`, tone: 'success' },
  CLOSED: { label: $localize`Closed`, tone: 'neutral' },
  DRAFT: { label: $localize`Draft`, tone: 'neutral' },
  APPROVED: { label: $localize`Approved`, tone: 'info' },
};

const CODES: Readonly<Record<string, string>> = {
  CASH: $localize`Cash`,
  MOBILE_MONEY: $localize`Mobile money`,
  CARD: $localize`Card`,
  BANK_TRANSFER: $localize`Bank transfer`,
  MANAGER_SALARY: $localize`Manager salary`,
  PERSONAL_WITHDRAWAL: $localize`Personal withdrawal`,
  SALE: $localize`Sale`,
  PURCHASE: $localize`Purchase`,
  ADJUSTMENT: $localize`Adjustment`,
  INVENTORY: $localize`Inventory`,
  INCREASE: $localize`Increase`,
  DECREASE: $localize`Decrease`,
  DAMAGED: $localize`Damaged products`,
  CORRECTION: $localize`Correction`,
  EXPENSE: $localize`Expense`,
  MONTHLY: $localize`Monthly`,
  QUARTERLY: $localize`Quarterly`,
  YEARLY: $localize`Yearly`,
  SALE_CREATE: $localize`New sale`,
  INVENTORY_SUBMIT: $localize`Inventory`,
};

export function statusPresentation(value: unknown): StatusPresentation {
  return STATUSES[String(value)] ?? { label: codeLabel(String(value)), tone: 'neutral' };
}

/** Unknown codes stay readable: `STOCK_TRANSFER` becomes "Stock transfer". */
export function codeLabel(code: string): string {
  if (CODES[code]) {
    return CODES[code];
  }
  const words = code.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export const PERIOD_LABELS: Readonly<Record<PeriodPreset, string>> = {
  TODAY: $localize`Today`,
  WEEK: $localize`This week`,
  MONTH: $localize`This month`,
  YEAR: $localize`This year`,
  CUSTOM: $localize`Custom`,
};
