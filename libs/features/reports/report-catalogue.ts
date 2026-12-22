import { PERMISSIONS, type Permission } from '@cave/domain';

export interface ReportGroup {
  readonly label: string;
  readonly permission: Permission;
  readonly reports: readonly { readonly id: string; readonly label: string }[];
}

export const REPORT_GROUPS: readonly ReportGroup[] = [
  {
    label: $localize`Sales`,
    permission: PERMISSIONS.reportView,
    reports: [
      { id: 'sales-daily', label: $localize`Daily sales` },
      { id: 'sales-weekly', label: $localize`Weekly sales` },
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
      { id: 'inventory-discrepancies', label: $localize`Inventory discrepancies` },
      { id: 'stock-valuation', label: $localize`Stock valuation` },
    ],
  },
  {
    label: $localize`Finance`,
    permission: PERMISSIONS.financeManage,
    reports: [
      { id: 'revenue', label: $localize`Revenue` },
      { id: 'cost-of-goods-sold', label: $localize`Cost of goods sold` },
      { id: 'gross-margin', label: $localize`Gross margin` },
      { id: 'expenses-by-category', label: $localize`Expenses by category` },
      { id: 'payroll', label: $localize`Payroll` },
      { id: 'manager-remuneration', label: $localize`Manager remuneration` },
      { id: 'operating-result', label: $localize`Operating result` },
      { id: 'cash-flow', label: $localize`Cash flow` },
      { id: 'profit-distribution', label: $localize`Profit distribution` },
    ],
  },
];
