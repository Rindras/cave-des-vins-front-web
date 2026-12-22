/** Mirrors the backend RBAC authorities. The UI only uses them for presentation. */
export const PERMISSIONS = {
  dashboardView: 'DASHBOARD_VIEW',
  productView: 'PRODUCT_VIEW',
  productManage: 'PRODUCT_MANAGE',
  costView: 'COST_VIEW',
  saleCreate: 'SALE_CREATE',
  saleView: 'SALE_VIEW',
  saleCancel: 'SALE_CANCEL',
  stockView: 'STOCK_VIEW',
  stockAdjust: 'STOCK_ADJUST',
  inventoryManage: 'INVENTORY_MANAGE',
  inventoryValidate: 'INVENTORY_VALIDATE',
  purchaseManage: 'PURCHASE_MANAGE',
  employeeManage: 'EMPLOYEE_MANAGE',
  financeManage: 'FINANCE_MANAGE',
  payrollManage: 'PAYROLL_MANAGE',
  cashManage: 'CASH_MANAGE',
  partnershipManage: 'PARTNERSHIP_MANAGE',
  reportView: 'REPORT_VIEW',
  auditView: 'AUDIT_VIEW',
  userManage: 'USER_MANAGE',
  settingsManage: 'SETTINGS_MANAGE',
  syncResolve: 'SYNC_RESOLVE',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
