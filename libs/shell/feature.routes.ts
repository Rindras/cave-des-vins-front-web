import type { Route, Routes } from '@angular/router';
import { anonymousGuard, authGuard, requireConnection, requirePermission } from '@cave/core';
import { PERMISSIONS, type Permission } from '@cave/domain';

type Loader = Route['loadChildren'];

/** Screens whose data only exists on the server. */
const online = (path: string, permissions: Permission[], loadChildren: Loader): Route => ({
  path,
  canMatch: [requirePermission(...permissions), requireConnection],
  loadChildren,
});

/** Screens that keep working without a connection. */
const offlineCapable = (path: string, permissions: Permission[], loadChildren: Loader): Route => ({
  path,
  canMatch: [requirePermission(...permissions)],
  loadChildren,
});

const P = PERMISSIONS;

export const FEATURE_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  offlineCapable('dashboard', [], () => import('@cave/features/dashboard/dashboard.routes')),
  offlineCapable('sales', [P.saleCreate], () => import('@cave/features/sales/sales.routes')),
  offlineCapable('inventory', [P.inventoryManage], () => import('@cave/features/inventory/inventory.routes')),
  offlineCapable('sync', [], () => import('@cave/features/sync/sync.routes')),
  online('products', [P.productView], () => import('@cave/features/products/products.routes')),
  online(
    'categories',
    [P.productCreate, P.productUpdate],
    () => import('@cave/features/categories/categories.routes'),
  ),
  online('stock', [P.stockView], () => import('@cave/features/stock/stock.routes')),
  online(
    'suppliers',
    [P.productCreate, P.productUpdate],
    () => import('@cave/features/suppliers/suppliers.routes'),
  ),
  offlineCapable(
    'purchases',
    [P.productCreate, P.stockAdjust],
    () => import('@cave/features/purchases/purchases.routes'),
  ),
  online('employees', [P.userManage], () => import('@cave/features/employees/employees.routes')),
  offlineCapable('finance', [P.expenseView], () => import('@cave/features/expenses/finance.routes')),
  online('payroll', [P.payrollManage], () => import('@cave/features/payroll/payroll.routes')),
  online('cash', [P.expenseView], () => import('@cave/features/cash-management/cash.routes')),
  online('partnership', [P.partnershipManage], () => import('@cave/features/partnership/partnership.routes')),
  online('reports', [P.reportView], () => import('@cave/features/reports/reports.routes')),
  online('audit', [P.auditView], () => import('@cave/features/audit/audit.routes')),
  online('users', [P.userManage], () => import('@cave/features/users/users.routes')),
  online('settings', [P.userManage], () => import('@cave/features/settings/settings.routes')),
];

const message = (path: string, text: string, icon: string): Route => ({
  path,
  data: { message: text, icon },
  loadComponent: () => import('./message.page').then((module) => module.MessagePage),
});

/** Routes of an application, displayed inside its own layout. */
export function applicationRoutes(loadLayout: Route['loadComponent'], extra: Routes = []): Routes {
  return [
    {
      path: 'login',
      canActivate: [anonymousGuard],
      loadChildren: () => import('@cave/features/auth/auth.routes'),
    },
    {
      path: '',
      canActivate: [authGuard],
      loadComponent: loadLayout,
      children: [
        ...extra,
        message('forbidden', $localize`You do not have access to this page.`, 'lock'),
        message('offline', $localize`This page needs a connection to the server.`, 'cloud_off'),
        ...FEATURE_ROUTES,
        message('**', $localize`This page does not exist.`, 'search_off'),
      ],
    },
  ];
}
