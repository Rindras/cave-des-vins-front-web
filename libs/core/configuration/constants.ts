/** Every backend path, relative to `AppConfig.apiBaseUrl`. */
export const API_PATHS = {
  login: 'auth/login',
  refresh: 'auth/refresh',
  logout: 'auth/logout',
  me: 'users/me',
  products: 'products',
  categories: 'categories',
  sales: 'sales',
  payments: 'payments',
  stock: 'stock',
  stockMovements: 'stock/movements',
  stockAdjustments: 'stock/adjustments',
  inventories: 'inventories',
  suppliers: 'suppliers',
  purchases: 'purchases',
  employees: 'employees',
  files: 'files',
  expenses: 'expenses',
  expenseCategories: 'expense-categories',
  recurringExpenses: 'recurring-expenses',
  salaryPayments: 'payroll',
  salaryRecords: 'payroll/salary-records',
  cashRegisters: 'cash-registers',
  cashSessions: 'cash-sessions',
  openCashSession: 'cash-sessions/open',
  transactions: 'cash/transactions',
  partners: 'partners',
  distributions: 'profit-distributions',
  auditLogs: 'audit-logs',
  users: 'users',
  roles: 'roles',
  settings: 'settings',
} as const;

export const HEADERS = {
  correlationId: 'X-Correlation-Id',
} as const;

export const METADATA_KEYS = {
  deviceId: 'device-id',
  stockCursor: 'stock-cursor',
  lastSync: 'last-sync',
  offlineEnvelopes: 'offline-envelopes',
  restart: 'restart',
} as const;

/** Without a limit, a server that accepts connections but never answers would block the app. */
export const REQUEST_TIMEOUT_MS = 60_000;
/** Longer: a photo can take minutes on a slow connection. */
export const FILE_TIMEOUT_MS = 300_000;
/** Shorter: starting the app and falling back to offline sign-in both wait for these requests. */
export const AUTH_TIMEOUT_MS = 10_000;

export const PAGE_SIZES = [20, 50, 100] as const;
/** Largest page the backend accepts. */
export const API_MAX_PAGE_SIZE = 200;
/** Beyond this, a list is refused with a clear message rather than silently shortened. */
export const API_MAX_ROWS = 10_000;
export const SYNC_MAX_RETRIES = 5;
