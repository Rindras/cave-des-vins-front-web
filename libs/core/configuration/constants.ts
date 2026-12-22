/** Every backend path, relative to `AppConfig.apiBaseUrl`. */
export const API_PATHS = {
  login: 'auth/login',
  refresh: 'auth/refresh',
  logout: 'auth/logout',
  me: 'auth/me',
  dashboard: 'dashboard',
  products: 'products',
  categories: 'categories',
  sales: 'sales',
  stock: 'stock',
  stockMovements: 'stock/movements',
  inventories: 'inventories',
  suppliers: 'suppliers',
  purchaseOrders: 'purchase-orders',
  employees: 'employees',
  financeSummary: 'finance/summary',
  expenses: 'expenses',
  expenseCategories: 'expense-categories',
  recurringExpenses: 'recurring-expenses',
  payrollSummary: 'payroll/summary',
  salaries: 'payroll/salaries',
  salaryPayments: 'payroll/payments',
  managerRemuneration: 'payroll/manager-remuneration',
  cashRegisters: 'cash/registers',
  cashSessions: 'cash/sessions',
  transactions: 'cash/transactions',
  partners: 'partners',
  contributions: 'capital-contributions',
  distributions: 'profit-distributions',
  reports: 'reports',
  auditLogs: 'audit-logs',
  users: 'users',
  roles: 'roles',
  devices: 'devices',
  settings: 'settings',
  notifications: 'notifications',
  syncPush: 'sync/push',
  syncPull: 'sync/pull',
} as const;

export const HEADERS = {
  correlationId: 'X-Correlation-Id',
  idempotencyKey: 'Idempotency-Key',
} as const;

export const METADATA_KEYS = {
  deviceId: 'device-id',
  syncCursor: 'sync-cursor',
  lastSync: 'last-sync',
  offlineEnvelopes: 'offline-envelopes',
} as const;

export const PAGE_SIZES = [20, 50, 100] as const;
export const SYNC_BATCH_SIZE = 25;
export const SYNC_MAX_RETRIES = 5;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const UPLOAD_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  document: ['application/pdf', 'image/jpeg', 'image/png'],
} as const;
