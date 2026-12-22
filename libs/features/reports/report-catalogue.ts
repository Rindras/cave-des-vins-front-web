import { PERMISSIONS, type Permission } from '@cave/domain';

export type ReportId =
  | 'sales-daily'
  | 'sales-monthly'
  | 'sales-by-product'
  | 'sales-by-category'
  | 'sales-by-cashier'
  | 'sales-by-payment-method'
  | 'stock-current'
  | 'stock-low'
  | 'stock-movements'
  | 'stock-valuation'
  | 'inventory-discrepancies'
  | 'operating-result'
  | 'expenses-by-category'
  | 'payroll'
  | 'profit-distribution';

export interface ReportGroup {
  readonly label: string;
  readonly permission: Permission;
  readonly reports: readonly { readonly id: ReportId; readonly label: string }[];
}

export const REPORT_GROUPS: readonly ReportGroup[] = [
  {
    label: $localize`Sales`,
    permission: PERMISSIONS.saleCreate,
    reports: [
      { id: 'sales-daily', label: $localize`Daily sales` },
      { id: 'sales-monthly', label: $localize`Monthly sales` },
      { id: 'sales-by-product', label: $localize`Sales by product` },
      { id: 'sales-by-category', label: $localize`Sales by category` },
      { id: 'sales-by-cashier', label: $localize`Sales by cashier` },
      { id: 'sales-by-payment-method', label: $localize`Sales by payment method` },
    ],
  },
  {
    label: $localize`Stock`,
    permission: PERMISSIONS.stockView,
    reports: [
      { id: 'stock-current', label: $localize`Current stock` },
      { id: 'stock-low', label: $localize`Low-stock products` },
      { id: 'stock-movements', label: $localize`Stock movements` },
      { id: 'stock-valuation', label: $localize`Stock valuation` },
    ],
  },
  {
    label: $localize`Inventory`,
    permission: PERMISSIONS.inventoryManage,
    reports: [{ id: 'inventory-discrepancies', label: $localize`Inventory discrepancies` }],
  },
  {
    label: $localize`Finance`,
    permission: PERMISSIONS.expenseView,
    reports: [
      { id: 'operating-result', label: $localize`Operating result` },
      { id: 'expenses-by-category', label: $localize`Expenses by category` },
    ],
  },
  {
    label: $localize`Payroll`,
    permission: PERMISSIONS.payrollManage,
    reports: [{ id: 'payroll', label: $localize`Payroll` }],
  },
  {
    label: $localize`Partnership`,
    permission: PERMISSIONS.partnershipManage,
    reports: [{ id: 'profit-distribution', label: $localize`Profit distribution` }],
  },
];
