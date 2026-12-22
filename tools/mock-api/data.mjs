/** Demonstration data. None of it is real. */
import { randomUUID } from 'node:crypto';

export const PASSWORD = 'demo-password';

const ALL = [
  'DASHBOARD_VIEW',
  'PRODUCT_VIEW',
  'PRODUCT_MANAGE',
  'COST_VIEW',
  'SALE_CREATE',
  'SALE_VIEW',
  'SALE_CANCEL',
  'STOCK_VIEW',
  'STOCK_ADJUST',
  'INVENTORY_MANAGE',
  'INVENTORY_VALIDATE',
  'PURCHASE_MANAGE',
  'EMPLOYEE_MANAGE',
  'FINANCE_MANAGE',
  'PAYROLL_MANAGE',
  'CASH_MANAGE',
  'PARTNERSHIP_MANAGE',
  'REPORT_VIEW',
  'AUDIT_VIEW',
  'USER_MANAGE',
  'SETTINGS_MANAGE',
  'SYNC_RESOLVE',
];
export const ROLE_PERMISSIONS = {
  ADMIN: ALL,
  MANAGER: ALL.filter((code) => !['USER_MANAGE', 'SETTINGS_MANAGE'].includes(code)),
  CASHIER: ['PRODUCT_VIEW', 'SALE_CREATE', 'SALE_VIEW', 'STOCK_VIEW', 'INVENTORY_MANAGE'],
};

const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const user = (username, fullName, role) => ({
  id: randomUUID(),
  username,
  fullName,
  email: `${username}@example.com`,
  roles: [role],
  active: true,
});

export function seed() {
  const categories = ['Red wine', 'White wine', 'Rosé', 'Spirits', 'Beer'].map((name) => ({
    id: randomUUID(),
    name,
    description: null,
    active: true,
  }));
  const names = [
    ['Château Demo Rouge', 0, 32000, 45000, 24],
    ['Merlot Démonstration', 0, 21000, 30000, 4],
    ['Chardonnay Exemple', 1, 24000, 36000, 18],
    ['Sauvignon Test', 1, 19000, 28000, 0],
    ['Rosé des Essais', 2, 16000, 25000, 30],
    ['Rhum Échantillon', 3, 28000, 42000, 12],
    ['Whisky Specimen', 3, 90000, 130000, 6],
    ['Bière Blonde Type', 4, 3500, 5000, 120],
  ];
  const products = names.map(([name, category, purchasePrice, sellingPrice, availableStock], index) => ({
    id: randomUUID(),
    name,
    sku: `SKU-${String(index + 1).padStart(3, '0')}`,
    barcode: `20000000000${index + 10}`,
    description: null,
    categoryId: categories[category].id,
    categoryName: categories[category].name,
    purchasePrice,
    sellingPrice,
    unit: 'bottle',
    minimumStock: 5,
    availableStock,
    active: true,
    lastMovementAt: now(),
  }));
  const employees = [
    ['Employee', 'One', 'Cashier'],
    ['Employee', 'Two', 'Storekeeper'],
  ].map(([firstName, lastName, position]) => ({
    id: randomUUID(),
    firstName,
    lastName,
    fullName: `${firstName} ${lastName}`,
    position,
    hireDate: '2025-01-15',
    employmentStatus: 'ACTIVE',
  }));
  const expenseCategories = [
    'Employee salaries',
    'Manager salary',
    'Electricity',
    'Water',
    'Internet',
    'Rent',
    'Transportation',
    'Maintenance',
    'Bank fees',
    'Equipment',
    'Other',
  ].map((name) => ({ id: randomUUID(), name, active: true }));

  return {
    products,
    categories,
    employees,
    'expense-categories': expenseCategories,
    users: [
      user('admin', 'Demo Admin', 'ADMIN'),
      user('manager', 'Demo Manager', 'MANAGER'),
      user('cashier', 'Demo Cashier', 'CASHIER'),
    ],
    roles: Object.keys(ROLE_PERMISSIONS).map((name) => ({ id: name, name })),
    devices: [],
    sales: [],
    inventories: [],
    'stock/movements': [],
    suppliers: [{ id: randomUUID(), name: 'Demo Supplier', contactPerson: 'Contact', active: true }],
    'purchase-orders': [],
    expenses: [],
    'recurring-expenses': [],
    'payroll/salaries': employees.map(({ id, fullName }) => ({
      id: randomUUID(),
      employeeId: id,
      employeeName: fullName,
      baseSalary: 400000,
      effectiveFrom: '2025-01-15',
    })),
    'payroll/payments': [],
    'payroll/manager-remuneration': [],
    'cash/registers': [
      { id: randomUUID(), name: 'Main register', type: 'CASH', balance: 200000, active: true },
    ],
    'cash/sessions': [],
    'cash/transactions': [],
    partners: ['A', 'B'].map((letter) => ({
      id: randomUUID(),
      name: `Partner ${letter}`,
      ownershipBps: 5000,
      totalContributions: 0,
      active: true,
    })),
    'capital-contributions': [],
    'profit-distributions': [],
    'audit-logs': [],
    notifications: [
      {
        id: randomUUID(),
        severity: 'warning',
        message: 'Some products are low on stock.',
        createdAt: now(),
        read: false,
      },
    ],
    settings: { shopName: 'La Cave des Vins', defaultReinvestmentBps: 2500, today: today() },
  };
}
