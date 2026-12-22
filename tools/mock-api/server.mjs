/**
 * In-memory stand-in for the Spring Boot API: development and end-to-end tests only.
 *
 *   node tools/mock-api/server.mjs [--port 8080] [--static dist/web/browser]
 *
 * It documents, in executable form, the contract described in docs/api-contract.md.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { PASSWORD, ROLE_PERMISSIONS, seed } from './data.mjs';

const { values: options } = parseArgs({
  options: { port: { type: 'string', default: '8080' }, static: { type: 'string' } },
});
const BASE = '/api/v1/';
const ACCESS_TOKEN_MS = 5 * 60_000;
const db = seed();
const accessTokens = new Map();
const refreshTokens = new Map();
const idempotent = new Map();
const operations = new Map();
const counters = {};
let version = 1;
db.products.forEach((row) => (row.version = version));
db.categories.forEach((row) => (row.version = version));

class ApiError extends Error {
  constructor(status, code, message, fieldErrors) {
    super(message);
    Object.assign(this, { status, code, fieldErrors });
  }
}
const now = () => new Date().toISOString();
const number = (prefix) =>
  `${prefix}-${String((counters[prefix] = (counters[prefix] ?? 0) + 1)).padStart(5, '0')}`;
const byId = (collection, id) => {
  const row = db[collection].find((candidate) => candidate.id === id);
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'This record no longer exists.');
  return row;
};
const touch = (row) => Object.assign(row, { version: ++version });
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const permissionsOf = (user) => [...new Set(user.roles.flatMap((role) => ROLE_PERMISSIONS[role] ?? []))];

function audit(context, action, entityType, entityId, extra = {}) {
  db['audit-logs'].unshift({
    id: randomUUID(),
    userName: context.user.fullName,
    action,
    entityType,
    entityId,
    deviceName: context.device?.name,
    serverTimestamp: now(),
    syncStatus: 'SYNCED',
    ...extra,
  });
}
function moveStock(context, product, quantity, type, reference, reason) {
  const previousStock = product.availableStock;
  touch(Object.assign(product, { availableStock: previousStock + quantity, lastMovementAt: now() }));
  db['stock/movements'].unshift({
    id: randomUUID(),
    productId: product.id,
    productName: product.name,
    type,
    quantity,
    previousStock,
    newStock: product.availableStock,
    createdAt: now(),
    userName: context.user.fullName,
    reference,
    reason,
  });
}
function moveCash(context, amount, type, reference, registerId) {
  const register = registerId ? byId('cash/registers', registerId) : db['cash/registers'][0];
  register.balance += amount;
  db['cash/transactions'].unshift({
    id: randomUUID(),
    createdAt: now(),
    type,
    amount,
    registerId: register.id,
    registerName: register.name,
    reference,
    userName: context.user.fullName,
  });
}

// ---------------------------------------------------------------- permissions
const MANAGE = {
  products: 'PRODUCT_MANAGE',
  categories: 'PRODUCT_MANAGE',
  suppliers: 'PURCHASE_MANAGE',
  'purchase-orders': 'PURCHASE_MANAGE',
  employees: 'EMPLOYEE_MANAGE',
  expenses: 'FINANCE_MANAGE',
  'expense-categories': 'FINANCE_MANAGE',
  'recurring-expenses': 'FINANCE_MANAGE',
  'payroll/salaries': 'PAYROLL_MANAGE',
  'payroll/payments': 'PAYROLL_MANAGE',
  'payroll/manager-remuneration': 'PAYROLL_MANAGE',
  'cash/registers': 'CASH_MANAGE',
  'cash/sessions': 'CASH_MANAGE',
  'cash/transactions': 'CASH_MANAGE',
  partners: 'PARTNERSHIP_MANAGE',
  'capital-contributions': 'PARTNERSHIP_MANAGE',
  'profit-distributions': 'PARTNERSHIP_MANAGE',
  users: 'USER_MANAGE',
  roles: 'USER_MANAGE',
  devices: 'USER_MANAGE',
  'audit-logs': 'AUDIT_VIEW',
  sales: 'SALE_VIEW',
  inventories: 'INVENTORY_MANAGE',
  'stock/movements': 'STOCK_ADJUST',
};
const READ = { products: 'PRODUCT_VIEW', categories: 'PRODUCT_VIEW' };
function need(context, permission) {
  if (permission && !permissionsOf(context.user).includes(permission)) {
    throw new ApiError(403, 'FORBIDDEN', 'You are not allowed to do this.');
  }
}

// ---------------------------------------------------------------- generic lists
const RESERVED = new Set(['page', 'size', 'sort', 'search', 'from', 'to']);
const DATE_KEYS = [
  'businessDate',
  'expenseDate',
  'orderDate',
  'date',
  'createdAt',
  'openedAt',
  'serverTimestamp',
];
const ALIASES = { cashier: 'cashierName', user: 'userName', device: 'deviceName' };
const TEXT_FILTERS = new Set(['cashier', 'user', 'device', 'action', 'entityType']);
function list(rows, query) {
  const search = query.get('search')?.toLowerCase();
  let result = rows.filter((row) => {
    if (search && !JSON.stringify(Object.values(row)).toLowerCase().includes(search)) return false;
    const date = String(row[DATE_KEYS.find((key) => row[key])] ?? '').slice(0, 10);
    if (query.get('from') && date < query.get('from')) return false;
    if (query.get('to') && date > query.get('to')) return false;
    return [...query].every(([key, value]) => {
      if (RESERVED.has(key)) return true;
      const actual = String(row[ALIASES[key] ?? key] ?? '');
      return TEXT_FILTERS.has(key) ? actual.toLowerCase().includes(value.toLowerCase()) : actual === value;
    });
  });
  const [key, direction] = query.get('sort')?.split(',') ?? [];
  if (key) {
    const order = direction === 'desc' ? -1 : 1;
    result = [...result].sort((a, b) =>
      typeof a[key] === 'number'
        ? order * (a[key] - b[key])
        : order * String(a[key] ?? '').localeCompare(String(b[key] ?? '')),
    );
  }
  const size = Number(query.get('size') ?? 20);
  const page = Number(query.get('page') ?? 0);
  return { content: result.slice(page * size, (page + 1) * size), totalElements: result.length };
}
const stockRow = (row) => ({
  ...row,
  stockStatus:
    row.availableStock <= 0
      ? 'OUT_OF_STOCK'
      : row.availableStock <= row.minimumStock
        ? 'LOW_STOCK'
        : 'AVAILABLE',
});
const visibleProduct = (context, row) => {
  const { purchasePrice, ...rest } = row;
  return permissionsOf(context.user).includes('COST_VIEW') ? { ...rest, purchasePrice } : rest;
};

// ---------------------------------------------------------------- creation rules
const CREATE = {
  products(body) {
    if (db.products.some(({ sku }) => sku === body.sku)) {
      throw new ApiError(422, 'VALIDATION', 'Please check the form.', { sku: 'This SKU is already used.' });
    }
    const { image, ...row } = body;
    return {
      ...row,
      categoryName: byId('categories', body.categoryId).name,
      availableStock: 0,
      active: true,
      imageUrl: image ? `data:${image.contentType};base64,${image.contentBase64}` : undefined,
    };
  },
  employees: (body) => ({ ...body, fullName: `${body.firstName} ${body.lastName}` }),
  users({ password, ...body }) {
    if (!password || password.length < 12) {
      throw new ApiError(422, 'VALIDATION', 'Please check the form.', { password: 'Too short.' });
    }
    return body;
  },
  expenses: ({ attachment, ...body }) => ({
    ...body,
    expenseNumber: number('EXP'),
    categoryName: byId('expense-categories', body.categoryId).name,
    attachmentName: attachment?.fileName,
    status: 'UNPAID',
    recurring: false,
  }),
  'recurring-expenses': (body) => ({
    ...body,
    categoryName: byId('expense-categories', body.categoryId).name,
    nextDueDate: body.startDate,
  }),
  'payroll/salaries': (body) => ({ ...body, employeeName: byId('employees', body.employeeId).fullName }),
  'payroll/payments'(body) {
    const salary = db['payroll/salaries'].find(({ employeeId }) => employeeId === body.employeeId);
    if (
      db['payroll/payments'].some((row) => row.employeeId === body.employeeId && row.period === body.period)
    ) {
      throw new ApiError(409, 'ALREADY_PAID', 'This salary was already paid for this period.');
    }
    return {
      ...body,
      employeeName: salary.employeeName,
      baseSalary: salary.baseSalary,
      netAmount: salary.baseSalary + body.bonuses - body.deductions,
      status: 'PAID',
      paidAt: now(),
    };
  },
  'cash/registers': (body) => ({ ...body, balance: 0 }),
  'cash/sessions'(body, context) {
    if (db['cash/sessions'].some((row) => row.registerId === body.registerId && row.status === 'OPEN')) {
      throw new ApiError(409, 'SESSION_OPEN', 'A session is already open for this register.');
    }
    return {
      ...body,
      registerName: byId('cash/registers', body.registerId).name,
      openedBy: context.user.fullName,
      openedAt: now(),
      expectedBalance: body.openingBalance,
      status: 'OPEN',
    };
  },
  partners: (body) => ({ ...body, totalContributions: 0 }),
  'capital-contributions'(body) {
    const partner = byId('partners', body.partnerId);
    partner.totalContributions += body.amount;
    return { ...body, partnerName: partner.name };
  },
  'profit-distributions'({ period, reinvestmentBps }) {
    const netProfit = Math.max(finance().operatingResult, 0);
    const reinvestmentAmount = Math.floor((netProfit * reinvestmentBps) / 10000);
    const distributionAmount = netProfit - reinvestmentAmount;
    const partners = db.partners.filter(({ active }) => active);
    const amounts = partners.map((row) => Math.floor((distributionAmount * row.ownershipBps) / 10000));
    const rest = distributionAmount - amounts.reduce((a, b) => a + b, 0);
    return {
      period,
      netProfit,
      reinvestmentBps,
      reinvestmentAmount,
      distributionAmount,
      status: 'DRAFT',
      shares: partners.map(({ id, name }, index) => ({
        partnerId: id,
        partnerName: name,
        amount: amounts[index] + (index < rest ? 1 : 0),
      })),
    };
  },
  'purchase-orders': (body) => ({
    ...body,
    orderNumber: number('PO'),
    supplierName: byId('suppliers', body.supplierId).name,
    items: body.items.map((item) => ({
      ...item,
      productName: byId('products', item.productId).name,
      receivedQuantity: 0,
    })),
    total: body.items.reduce((total, item) => total + item.quantity * item.unitPrice, 0),
    status: 'ORDERED',
  }),
  'stock/movements'(body, context) {
    const product = byId('products', body.productId);
    const delta = {
      INCREASE: body.quantity,
      DECREASE: -body.quantity,
      DAMAGED: -body.quantity,
      CORRECTION: body.quantity - product.availableStock,
    }[body.type];
    if (product.availableStock + delta < 0) {
      throw new ApiError(409, 'INSUFFICIENT_STOCK', 'There is not enough stock for this adjustment.');
    }
    moveStock(context, product, delta, body.type, undefined, body.reason);
    return null;
  },
};
const READ_ONLY = new Set(['sales', 'inventories', 'audit-logs', 'roles', 'devices', 'cash/transactions']);

// ---------------------------------------------------------------- record actions
const ACTIONS = {
  'products/activate': (row) => touch(Object.assign(row, { active: true })),
  'products/deactivate': (row) => touch(Object.assign(row, { active: false })),
  'users/activate': (row) => Object.assign(row, { active: true }),
  'users/deactivate': (row) => Object.assign(row, { active: false }),
  'devices/revoke': (row) => Object.assign(row, { revoked: true }),
  'expenses/pay'(row, body, context) {
    if (row.status === 'PAID') throw new ApiError(409, 'ALREADY_PAID', 'This expense is already paid.');
    Object.assign(row, { status: 'PAID', paymentMethod: body.paymentMethod, paidAt: now() });
    moveCash(context, -row.amount, 'EXPENSE', row.expenseNumber, body.registerId);
  },
  'cash/sessions/close'(row, body) {
    if (row.status !== 'OPEN') throw new ApiError(409, 'CLOSED', 'This session is already closed.');
    Object.assign(row, {
      status: 'CLOSED',
      closedAt: now(),
      actualBalance: body.actualBalance,
      closingNotes: body.closingNotes,
      difference: body.actualBalance - row.expectedBalance,
    });
  },
  'profit-distributions/approve': (row) => Object.assign(row, { status: 'APPROVED' }),
  'profit-distributions/pay': (row) => Object.assign(row, { status: 'PAID' }),
  'sales/cancel'(row, body, context) {
    need(context, 'SALE_CANCEL');
    if (row.status === 'CANCELLED') throw new ApiError(409, 'CANCELLED', 'This sale is already cancelled.');
    Object.assign(row, { status: 'CANCELLED', cancellationReason: body.reason });
    row.items.forEach((item) =>
      moveStock(
        context,
        byId('products', item.productId),
        item.quantity,
        'CORRECTION',
        row.saleNumber,
        body.reason,
      ),
    );
  },
  'inventories/validate'(row, _body, context) {
    need(context, 'INVENTORY_VALIDATE');
    if (row.status !== 'SUBMITTED') throw new ApiError(409, 'VALIDATED', 'Already validated.');
    row.status = 'VALIDATED';
    row.items.forEach((item) => {
      const difference = item.physicalQuantity - item.theoreticalQuantity;
      if (difference) {
        moveStock(context, byId('products', item.productId), difference, 'INVENTORY', row.inventoryNumber);
      }
    });
  },
  'purchase-orders/receptions'(row, body, context) {
    for (const { productId, quantity } of body.items) {
      const item = row.items.find((candidate) => candidate.productId === productId);
      if (!item || quantity > item.quantity - item.receivedQuantity) {
        throw new ApiError(422, 'TOO_MANY', 'More products received than ordered.');
      }
      item.receivedQuantity += quantity;
      moveStock(context, byId('products', productId), quantity, 'PURCHASE', row.orderNumber);
    }
    row.status = row.items.every((item) => item.receivedQuantity === item.quantity)
      ? 'RECEIVED'
      : 'PARTIALLY_RECEIVED';
  },
};

// ---------------------------------------------------------------- aggregates
function finance() {
  const sales = db.sales.filter(({ status }) => status === 'COMPLETED');
  const revenue = sum(sales, 'total');
  const costOfGoodsSold = sales
    .flatMap(({ items }) => items)
    .reduce((total, item) => total + byId('products', item.productId).purchasePrice * item.quantity, 0);
  const category = (name) =>
    sum(
      db.expenses.filter((row) => row.categoryName === name),
      'amount',
    );
  const operatingExpenses = sum(db.expenses, 'amount');
  const employeeSalaries = sum(db['payroll/payments'], 'netAmount');
  const managerRemuneration = sum(
    db['payroll/manager-remuneration'].filter(({ type }) => type === 'MANAGER_SALARY'),
    'amount',
  );
  return {
    revenue,
    costOfGoodsSold,
    grossMargin: revenue - costOfGoodsSold,
    operatingExpenses,
    electricity: category('Electricity'),
    rent: category('Rent'),
    otherExpenses: operatingExpenses - category('Electricity') - category('Rent'),
    employeeSalaries,
    managerRemuneration,
    operatingResult: revenue - costOfGoodsSold - operatingExpenses - employeeSalaries - managerRemuneration,
    cashBalance: sum(db['cash/registers'], 'balance'),
    unpaidExpenses: sum(
      db.expenses.filter(({ status }) => status !== 'PAID'),
      'amount',
    ),
  };
}
function group(rows, label, value) {
  const totals = new Map();
  rows.forEach((row) => totals.set(label(row), (totals.get(label(row)) ?? 0) + value(row)));
  return [...totals].map(([key, total]) => ({ label: key, value: total })).sort((a, b) => b.value - a.value);
}
function dashboard() {
  const sales = db.sales.filter(({ status }) => status === 'COMPLETED');
  const summary = finance();
  const daily = group(
    sales,
    (row) => row.businessDate,
    (row) => row.total,
  ).sort((a, b) => a.label.localeCompare(b.label));
  return {
    commercial: {
      todayRevenue: summary.revenue,
      monthRevenue: summary.revenue,
      salesCount: sales.length,
      averageSale: sales.length ? Math.round(summary.revenue / sales.length) : 0,
    },
    stock: {
      totalProducts: db.products.length,
      lowStock: db.products.map(stockRow).filter((row) => row.stockStatus === 'LOW_STOCK').length,
      outOfStock: db.products.map(stockRow).filter((row) => row.stockStatus === 'OUT_OF_STOCK').length,
      valuation: db.products.reduce(
        (total, row) => total + row.purchasePrice * Math.max(row.availableStock, 0),
        0,
      ),
    },
    financial: summary,
    charts: {
      salesEvolution: daily,
      expensesByCategory: group(
        db.expenses,
        (row) => row.categoryName,
        (row) => row.amount,
      ),
      revenueVsExpenses: [
        { label: now().slice(0, 7), revenue: summary.revenue, expenses: summary.operatingExpenses },
      ],
      salesByPaymentMethod: group(
        sales,
        (row) => row.paymentMethod,
        (row) => row.total,
      ),
      bestSellers: group(
        sales.flatMap(({ items }) => items),
        (row) => row.productName,
        (row) => row.quantity,
      ),
    },
  };
}
function report(id) {
  if (id.startsWith('stock')) {
    return {
      columns: [
        { key: 'name', label: 'Product', format: 'text' },
        { key: 'availableStock', label: 'Stock', format: 'number' },
      ],
      rows: db.products.map(({ name, availableStock }) => ({ name, availableStock })),
    };
  }
  return {
    columns: [
      { key: 'date', label: 'Date', format: 'date' },
      { key: 'reference', label: 'Reference', format: 'text' },
      { key: 'total', label: 'Total', format: 'money' },
    ],
    rows: db.sales.map((row) => ({ date: row.businessDate, reference: row.saleNumber, total: row.total })),
  };
}

// ---------------------------------------------------------------- synchronization
function applyOperation(context, operation) {
  const { operationUuid, operationType, payload } = operation;
  const base = { operationUuid };
  const known = operations.get(operationUuid);
  if (known) return { ...base, outcome: 'DUPLICATE', reference: known };
  let reference;
  if (operationType === 'SALE_CREATE') {
    const short = payload.items.find(
      (item) => byId('products', item.productId).availableStock < item.quantity,
    );
    if (short) {
      const message = `Insufficient stock for ${short.productName}.`;
      return { ...base, outcome: 'CONFLICT', code: 'INSUFFICIENT_STOCK', message };
    }
    reference = number('S');
    db.sales.unshift({
      ...payload,
      // Identity comes from the token, never from the payload.
      cashierId: context.user.id,
      cashierName: context.user.fullName,
      saleNumber: reference,
      syncStatus: 'SYNCED',
    });
    payload.items.forEach((item) =>
      moveStock(context, byId('products', item.productId), -item.quantity, 'SALE', reference),
    );
    if (payload.paymentMethod === 'CASH') moveCash(context, payload.total, 'SALE', reference);
  } else if (operationType === 'INVENTORY_SUBMIT') {
    reference = number('INV');
    db.inventories.unshift({ ...payload, inventoryNumber: reference, syncStatus: 'SYNCED' });
  } else {
    return { ...base, outcome: 'REJECTED', message: 'Unknown operation.' };
  }
  operations.set(operationUuid, reference);
  audit(context, operationType, operation.entityType, operation.entityId, {
    operationUuid,
    clientTimestamp: operation.clientTimestamp,
    newValues: { reference, total: payload.total },
  });
  return { ...base, outcome: 'APPLIED', reference };
}
function pull(context, cursor) {
  const since = Number(cursor ?? 0);
  return {
    cursor: String(version),
    hasMore: false,
    products: db.products.filter((row) => row.version > since).map((row) => visibleProduct(context, row)),
    categories: db.categories.filter((row) => row.version > since),
    deletedProductIds: [],
    deletedCategoryIds: [],
  };
}

// ---------------------------------------------------------------- authentication
function issue(user, device, transport) {
  const accessToken = randomUUID();
  const refreshToken = randomUUID();
  accessTokens.set(accessToken, { user, device, expires: Date.now() + ACCESS_TOKEN_MS });
  refreshTokens.set(refreshToken, { user, device, transport });
  return transport === 'body'
    ? { body: { accessToken, refreshToken } }
    : {
        body: { accessToken },
        cookie: `refresh=${refreshToken}; HttpOnly; SameSite=Strict; Path=${BASE}auth`,
      };
}
function assertTrusted({ user, device }) {
  if (device.revoked) throw new ApiError(401, 'DEVICE_REVOKED', 'This device is no longer authorized.');
  if (!user.active) throw new ApiError(401, 'USER_DISABLED', 'This account is disabled.');
}
function authenticate(path, body, request) {
  const cookie = /refresh=([\w-]+)/.exec(request.headers.cookie ?? '')?.[1];
  if (path === 'auth/login') {
    const user = db.users.find((row) => [row.username, row.email].includes(body.username));
    if (!user || body.password !== PASSWORD) {
      throw new ApiError(401, 'BAD_CREDENTIALS', 'Wrong username or password.');
    }
    let device = db.devices.find(({ id }) => id === body.deviceId);
    if (!device) {
      device = { id: body.deviceId, name: `Device ${body.deviceId.slice(0, 8)}`, revoked: false };
      db.devices.push(device);
    }
    Object.assign(device, { userId: user.id, userName: user.fullName, lastSeenAt: now() });
    assertTrusted({ user, device });
    return issue(user, device, body.refreshTokenTransport);
  }
  const token = body.refreshToken ?? cookie;
  const session = refreshTokens.get(token);
  refreshTokens.delete(token);
  if (path === 'auth/logout') return { status: 204, cookie: `refresh=; Max-Age=0; Path=${BASE}auth` };
  if (!session) throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has ended.');
  assertTrusted(session);
  return issue(session.user, session.device, session.transport);
}

// ---------------------------------------------------------------- routing
const COLLECTIONS = Object.keys(db)
  .filter((name) => Array.isArray(db[name]))
  .sort((a, b) => b.length - a.length);
function related(context, collection, id, name) {
  const page = (rows) => list(rows, new URLSearchParams({ size: '500' }));
  switch (`${collection}/${name}`) {
    case 'products/movements':
      return page(db['stock/movements'].filter((row) => row.productId === id));
    case 'products/sales':
      return page(
        db.sales.flatMap((sale) =>
          sale.items
            .filter((item) => item.productId === id)
            .map((item) => ({
              ...item,
              id: sale.id,
              saleNumber: sale.saleNumber,
              createdAt: sale.createdAt,
            })),
        ),
      );
    case 'employees/salaries':
      need(context, 'PAYROLL_MANAGE');
      return page(db['payroll/salaries'].filter((row) => row.employeeId === id));
    case 'employees/payments':
      need(context, 'PAYROLL_MANAGE');
      return page(db['payroll/payments'].filter((row) => row.employeeId === id));
    case 'expenses/payments':
      return page(
        db.expenses
          .filter((row) => row.id === id && row.status === 'PAID')
          .map((row) => ({ ...row, userName: context.user.fullName })),
      );
    case 'users/devices':
      return page(db.devices.filter((row) => row.userId === id));
    case 'sales/audit':
    case 'expenses/audit':
      return page(db['audit-logs'].filter((row) => row.entityId === id));
    default:
      return page([]);
  }
}
function handle(context, method, path, query, body) {
  switch (`${method} ${path}`) {
    case 'GET auth/me':
      return { ...context.user, permissions: permissionsOf(context.user) };
    case 'GET dashboard':
      need(context, 'DASHBOARD_VIEW');
      return dashboard();
    case 'GET finance/summary':
      need(context, 'FINANCE_MANAGE');
      return finance();
    case 'GET payroll/summary': {
      need(context, 'PAYROLL_MANAGE');
      const { employeeSalaries, managerRemuneration } = finance();
      return {
        totalPayroll: employeeSalaries + managerRemuneration,
        employeeSalaries,
        managerRemuneration,
        pendingPayments: db.employees.length - db['payroll/payments'].length,
        completedPayments: db['payroll/payments'].length,
      };
    }
    case 'GET stock':
      need(context, 'STOCK_VIEW');
      return list(
        db.products.map((row) => stockRow(visibleProduct(context, row))),
        query,
      );
    case 'GET settings':
      return db.settings;
    case 'PUT settings':
      need(context, 'SETTINGS_MANAGE');
      return Object.assign(db.settings, body);
    case 'POST sync/push':
      need(context, 'SALE_CREATE');
      return body.operations.map((operation) => applyOperation(context, operation));
    case 'GET sync/pull':
      return pull(context, query.get('cursor'));
  }
  const exportMatch = /^reports\/exports\/([\w-]+)(\/file)?$/.exec(path);
  if (exportMatch) return exportMatch[2] ? 'Mock export' : { id: exportMatch[1], status: 'READY' };
  if (path.startsWith('reports/')) {
    need(context, 'REPORT_VIEW');
    return path.endsWith('/exports') ? { id: randomUUID(), status: 'RUNNING' } : report(path.split('/')[1]);
  }

  const collection = COLLECTIONS.find((name) => path === name || path.startsWith(`${name}/`));
  if (!collection) throw new ApiError(404, 'NOT_FOUND', 'Unknown address.');
  const [id, sub] = path.slice(collection.length + 1).split('/');
  need(context, method === 'GET' ? (READ[collection] ?? MANAGE[collection]) : MANAGE[collection]);
  const show = (row) => (collection === 'products' ? visibleProduct(context, row) : row);

  if (method === 'GET') {
    if (sub) return related(context, collection, id, sub);
    if (id) return show(byId(collection, id));
    const page = list(db[collection], query);
    return { ...page, content: page.content.map(show) };
  }
  if (id && sub) {
    const action = ACTIONS[`${collection}/${sub}`];
    if (!action || method !== 'POST') throw new ApiError(404, 'NOT_FOUND', 'Unknown action.');
    const row = byId(collection, id);
    action(row, body, context);
    audit(context, `${collection}_${sub}`.toUpperCase().replace(/\W/g, '_'), collection.toUpperCase(), id, {
      newValues: body,
    });
    return row;
  }
  if (READ_ONLY.has(collection)) throw new ApiError(405, 'READ_ONLY', 'This data is read-only.');
  if (method === 'PUT') {
    const row = byId(collection, id);
    const previousValues = Object.fromEntries(Object.keys(body).map((key) => [key, row[key]]));
    touch(Object.assign(row, body));
    if (body.categoryId) {
      row.categoryName = [...db.categories, ...db['expense-categories']].find(
        (category) => category.id === body.categoryId,
      )?.name;
    }
    audit(context, 'UPDATE', collection.toUpperCase(), id, { previousValues, newValues: body });
    return show(row);
  }
  const created = CREATE[collection] ? CREATE[collection](body, context) : body;
  if (created === null) return db[collection][0];
  const row = touch({ id: randomUUID(), ...created });
  db[collection].unshift(row);
  audit(context, 'CREATE', collection.toUpperCase(), row.id, { newValues: { ...created } });
  return show(row);
}

// ---------------------------------------------------------------- HTTP
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
async function serveStatic(pathname, response) {
  if (!options.static) return response.writeHead(404).end();
  const root = resolve(options.static);
  const wanted = normalize(join(root, decodeURIComponent(pathname)));
  const file = wanted.startsWith(root) && extname(wanted) ? wanted : join(root, 'index.html');
  try {
    const content = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    response.end(content);
  } catch {
    response.writeHead(404).end();
  }
}
async function readBody(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
}
function send(response, { status = 200, body, cookie }) {
  const headers = { 'Content-Type': 'application/json', ...(cookie ? { 'Set-Cookie': cookie } : {}) };
  response.writeHead(status, headers).end(body === undefined ? undefined : JSON.stringify(body));
}

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (!pathname.startsWith(BASE)) return serveStatic(pathname, response);
  const path = pathname.slice(BASE.length);
  try {
    const body = await readBody(request);
    if (['auth/login', 'auth/refresh', 'auth/logout'].includes(path)) {
      return send(response, authenticate(path, body, request));
    }
    const context = accessTokens.get(request.headers.authorization?.replace('Bearer ', ''));
    if (!context || context.expires < Date.now()) {
      throw new ApiError(401, 'TOKEN_EXPIRED', 'Your session has ended.');
    }
    assertTrusted(context);
    const key = request.headers['idempotency-key'];
    if (key && idempotent.has(key)) return send(response, { body: idempotent.get(key) });
    const result = handle(context, request.method, path, searchParams, body);
    if (key) idempotent.set(key, structuredClone(result));
    return send(response, { body: result });
  } catch (error) {
    const known = error instanceof ApiError;
    if (!known) console.error(error);
    return send(response, {
      status: known ? error.status : 500,
      body: {
        code: error.code,
        message: known ? error.message : 'Internal error',
        fieldErrors: error.fieldErrors,
      },
    });
  }
}).listen(Number(options.port), '127.0.0.1', () =>
  console.log(`Mock API on http://localhost:${options.port} (admin, manager, cashier / ${PASSWORD})`),
);
