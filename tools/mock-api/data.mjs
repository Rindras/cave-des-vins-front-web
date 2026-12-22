/** Demonstration data, in the format of the real API. None of it is real. */
export const PASSWORD = 'demo-password';

const ALL = [
  'PRODUCT_READ',
  'PRODUCT_CREATE',
  'PRODUCT_UPDATE',
  'SALE_CREATE',
  'SALE_CANCEL',
  'STOCK_READ',
  'STOCK_ADJUST',
  'INVENTORY_MANAGE',
  'EXPENSE_READ',
  'EXPENSE_CREATE',
  'PAYROLL_MANAGE',
  'FINANCIAL_REPORT_READ',
  'USER_MANAGE',
  'AUDIT_READ',
  'PARTNERSHIP_MANAGE',
];
export const ROLE_PERMISSIONS = {
  ADMIN: ALL,
  MANAGER: ALL.filter((code) => code !== 'USER_MANAGE'),
  CASHIER: ['PRODUCT_READ', 'SALE_CREATE', 'STOCK_READ'],
  INVENTORY_MANAGER: ['PRODUCT_READ', 'STOCK_READ', 'STOCK_ADJUST', 'INVENTORY_MANAGE'],
};

/** The backend sends date-times in its own local time, without a zone: here UTC+3. */
export const now = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, -1);
export const today = () => now().slice(0, 10);

const numbered = (rows) => rows.map((row, index) => ({ id: index + 1, ...row }));

export function seed() {
  const createdAt = now();
  const products = [
    ['Château Demo Rouge', 1, 32000, 45000, 24],
    ['Merlot Démonstration', 1, 21000, 30000, 4],
    ['Chardonnay Exemple', 2, 24000, 36000, 18],
    ['Sauvignon Test', 2, 19000, 28000, 0],
    ['Rosé des Essais', 3, 16000, 25000, 30],
    ['Rhum Échantillon', 4, 28000, 42000, 12],
    ['Whisky Specimen', 4, 90000, 130000, 6],
    ['Bière Blonde Type', 5, 3500, 5000, 120],
  ];
  const user = (username, role) => ({
    username,
    email: `${username}@example.com`,
    employeeId: null,
    active: true,
    lastLoginAt: null,
    roles: [role],
    createdAt,
  });
  return {
    products: numbered(
      products.map(([name, categoryId, purchasePrice, sellingPrice], index) => ({
        sku: `SKU-${String(index + 1).padStart(3, '0')}`,
        barcode: `20000000000${index + 10}`,
        name,
        description: null,
        categoryId,
        purchasePrice,
        sellingPrice,
        unit: 'bottle',
        minimumStock: 5,
        active: true,
        version: 0,
        createdAt,
        updatedAt: createdAt,
      })),
    ),
    balances: new Map(products.map((row, index) => [index + 1, row[4]])),
    categories: numbered(
      ['Red wine', 'White wine', 'Rosé', 'Spirits', 'Beer'].map((name) => ({
        name,
        description: null,
        parentCategoryId: null,
        active: true,
        createdAt,
      })),
    ),
    suppliers: numbered([
      {
        name: 'Demo Supplier',
        contactPerson: 'Contact',
        phone: null,
        email: null,
        address: null,
        notes: null,
        active: true,
        createdAt,
      },
    ]),
    employees: numbered(
      ['One', 'Two'].map((lastName) => ({
        firstName: 'Employee',
        lastName,
        phone: null,
        email: null,
        address: null,
        hireDate: '2025-01-15',
        terminationDate: null,
        employmentStatus: 'ACTIVE',
        notes: null,
        createdAt,
        updatedAt: createdAt,
      })),
    ),
    users: numbered([user('admin', 'ADMIN'), user('manager', 'MANAGER'), user('cashier', 'CASHIER')]),
    roles: numbered(
      Object.entries(ROLE_PERMISSIONS).map(([name, permissions]) => ({
        name,
        description: null,
        permissions,
        createdAt,
      })),
    ),
    'expense-categories': numbered(
      ['Electricity', 'Water', 'Internet', 'Rent', 'Transportation', 'Maintenance'].map((name) => ({
        name,
        description: null,
        expenseType: name === 'Rent' ? 'FIXED' : 'VARIABLE',
        active: true,
      })),
    ),
    'cash-registers': numbered([{ name: 'Main register', registerType: 'CASH_REGISTER', active: true }]),
    partners: numbered(
      ['A', 'B'].map((letter) => ({
        name: `Partner ${letter}`,
        contactInformation: null,
        ownershipPercentage: 50,
        active: true,
      })),
    ),
    salaryRecords: numbered(
      [1, 2].map((employeeId) => ({
        employeeId,
        baseSalary: 400000,
        effectiveFrom: '2025-01-15',
        effectiveUntil: null,
        active: true,
        createdAt,
      })),
    ),
    settings: numbered([
      { settingKey: 'business.name', settingValue: 'La Cave des Vins', description: 'Business name' },
      {
        settingKey: 'payroll.reinvestment_pct',
        settingValue: '25',
        description: 'Share of profit reinvested',
      },
    ]),
    movements: [],
    prices: [],
    sales: [],
    payments: [],
    purchases: [],
    inventories: [],
    expenses: [],
    'recurring-expenses': [],
    payroll: [],
    'cash-sessions': [],
    'cash/transactions': [],
    contributions: [],
    'profit-distributions': [],
    'audit-logs': [],
  };
}
