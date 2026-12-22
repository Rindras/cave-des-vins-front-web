/** The backend's authorities. The UI only uses them for presentation: the backend decides. */
export const PERMISSIONS = {
  productView: 'PRODUCT_READ',
  productCreate: 'PRODUCT_CREATE',
  productUpdate: 'PRODUCT_UPDATE',
  /** Also covers reading sales: the backend has no separate authority for it. */
  saleCreate: 'SALE_CREATE',
  saleCancel: 'SALE_CANCEL',
  stockView: 'STOCK_READ',
  stockAdjust: 'STOCK_ADJUST',
  /** Counting and validating: the backend does not separate them. */
  inventoryManage: 'INVENTORY_MANAGE',
  expenseView: 'EXPENSE_READ',
  expenseCreate: 'EXPENSE_CREATE',
  payrollManage: 'PAYROLL_MANAGE',
  reportView: 'FINANCIAL_REPORT_READ',
  partnershipManage: 'PARTNERSHIP_MANAGE',
  auditView: 'AUDIT_READ',
  /** Accounts, roles, employees and settings. */
  userManage: 'USER_MANAGE',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
