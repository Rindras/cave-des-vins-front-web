import { PERMISSIONS, type Permission } from '@cave/domain';

export interface NavigationItem {
  readonly label: string;
  readonly icon: string;
  readonly path: string;
  /** Visible to anyone holding at least one of these; empty means everyone. */
  readonly permissions: readonly Permission[];
}

const P = PERMISSIONS;

export const NAVIGATION: readonly NavigationItem[] = [
  { label: $localize`Dashboard`, icon: 'dashboard', path: '/dashboard', permissions: [] },
  { label: $localize`Point of sale`, icon: 'point_of_sale', path: '/sales/pos', permissions: [P.saleCreate] },
  { label: $localize`Sales`, icon: 'receipt_long', path: '/sales', permissions: [P.saleView] },
  { label: $localize`Products`, icon: 'wine_bar', path: '/products', permissions: [P.productView] },
  { label: $localize`Categories`, icon: 'category', path: '/categories', permissions: [P.productManage] },
  { label: $localize`Stock`, icon: 'inventory_2', path: '/stock', permissions: [P.stockView] },
  {
    label: $localize`Stock movements`,
    icon: 'swap_vert',
    path: '/stock/movements',
    permissions: [P.stockAdjust],
  },
  { label: $localize`Inventory`, icon: 'fact_check', path: '/inventory', permissions: [P.inventoryManage] },
  {
    label: $localize`Suppliers`,
    icon: 'local_shipping',
    path: '/suppliers',
    permissions: [P.purchaseManage],
  },
  { label: $localize`Purchases`, icon: 'shopping_bag', path: '/purchases', permissions: [P.purchaseManage] },
  { label: $localize`Employees`, icon: 'badge', path: '/employees', permissions: [P.employeeManage] },
  { label: $localize`Finance`, icon: 'account_balance', path: '/finance', permissions: [P.financeManage] },
  { label: $localize`Payroll`, icon: 'payments', path: '/payroll', permissions: [P.payrollManage] },
  { label: $localize`Cash management`, icon: 'savings', path: '/cash', permissions: [P.cashManage] },
  {
    label: $localize`Cash registers`,
    icon: 'countertops',
    path: '/cash/registers',
    permissions: [P.cashManage],
  },
  {
    label: $localize`Transactions`,
    icon: 'sync_alt',
    path: '/cash/transactions',
    permissions: [P.cashManage],
  },
  {
    label: $localize`Profit distribution`,
    icon: 'handshake',
    path: '/partnership',
    permissions: [P.partnershipManage],
  },
  {
    label: $localize`Partners`,
    icon: 'groups',
    path: '/partnership/partners',
    permissions: [P.partnershipManage],
  },
  {
    label: $localize`Contributions`,
    icon: 'volunteer_activism',
    path: '/partnership/contributions',
    permissions: [P.partnershipManage],
  },
  { label: $localize`Reports`, icon: 'bar_chart', path: '/reports', permissions: [P.reportView] },
  { label: $localize`Audit logs`, icon: 'policy', path: '/audit', permissions: [P.auditView] },
  { label: $localize`Users`, icon: 'manage_accounts', path: '/users', permissions: [P.userManage] },
  { label: $localize`Devices`, icon: 'devices', path: '/users/devices', permissions: [P.userManage] },
  { label: $localize`Settings`, icon: 'settings', path: '/settings', permissions: [P.settingsManage] },
  { label: $localize`Synchronization`, icon: 'sync', path: '/sync', permissions: [] },
];

/** Most specific entry containing the URL, so `/sales/pos` does not also highlight `/sales`. */
export function activeItem(url: string): NavigationItem | undefined {
  const path = url.split(/[?#]/)[0];
  return NAVIGATION.filter((item) => path === item.path || path.startsWith(`${item.path}/`)).sort(
    (a, b) => b.path.length - a.path.length,
  )[0];
}
