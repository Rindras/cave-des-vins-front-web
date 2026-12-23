/**
 * In-memory stand-in for the Spring Boot API: development and end-to-end tests only.
 *
 *   node tools/mock-api/server.mjs [--port 8090] [--static dist/web/browser]
 *
 * It answers in the format of the real API, including its limits: see docs/api-contract.md.
 */
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { PASSWORD, ROLE_PERMISSIONS, now, seed, today } from './data.mjs';

const { values: options } = parseArgs({
  options: { port: { type: 'string', default: '8090' }, static: { type: 'string' } },
});
const BASE = '/api/v1/';
const ACCESS_TOKEN_MS = 15 * 60_000;
const MAX_PAGE_SIZE = 200;
const db = seed();
const accessTokens = new Map();
const refreshTokens = new Map();
const counters = {};

class ApiError extends Error {
  constructor(status, code, message, details = null) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
const conflict = (code, message) => new ApiError(409, code, message);
const invalid = (details) => new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', details);

// ---------------------------------------------------------------- records
const nextId = (rows) => rows.reduce((highest, { id }) => Math.max(highest, id), 0) + 1;
const number = (prefix) =>
  `${prefix}-${today().slice(0, 4)}-${String((counters[prefix] = (counters[prefix] ?? 0) + 1)).padStart(6, '0')}`;
function add(name, row) {
  const created = { id: nextId(db[name]), ...row };
  db[name].push(created);
  return created;
}
function find(name, id) {
  const row = db[name].find((candidate) => candidate.id === Number(id));
  if (!row) throw new ApiError(404, 'RESOURCE_NOT_FOUND', `${name} not found with id: ${id}`);
  return row;
}
/** Like the backend's updates: `null` means "leave as it is". */
function update(row, body, keys) {
  keys.forEach((key) => {
    if (body[key] !== null && body[key] !== undefined) row[key] = body[key];
  });
  return row;
}
function required(body, ...keys) {
  const missing = keys.filter((key) => [null, undefined, ''].includes(body[key]));
  if (missing.length > 0) {
    throw invalid(Object.fromEntries(missing.map((key) => [key, 'must not be blank'])));
  }
}
const pick = (body, ...keys) => Object.fromEntries(keys.map((key) => [key, body[key] ?? null]));
function expectStatus(row, ...allowed) {
  if (!allowed.includes(row.status)) {
    throw conflict('INVALID_STATUS', `Operation not allowed in status ${row.status}`);
  }
}
const sum = (rows, value) => rows.reduce((total, row) => total + value(row), 0);

function moveStock(user, productId, quantity, movementType, referenceType, referenceId, reason = null) {
  const quantityBefore = db.balances.get(productId) ?? 0;
  const quantityAfter = quantityBefore + quantity;
  if (quantityAfter < 0) {
    throw conflict(
      'INSUFFICIENT_STOCK',
      `Insufficient stock for product id: ${productId}, available: ${quantityBefore}, requested: ${-quantity}`,
    );
  }
  db.balances.set(productId, quantityAfter);
  return add('movements', {
    productId,
    movementType,
    quantity,
    quantityBefore,
    quantityAfter,
    referenceType,
    referenceId,
    reason,
    userId: user.id,
    movementDate: now(),
  });
}

// ---------------------------------------------------------------- lists
const ORDER = {
  products: ['name', 1],
  suppliers: ['name', 1],
  sales: ['saleDate', -1],
  payments: ['paymentDate', -1],
  movements: ['movementDate', -1],
  expenses: ['expenseDate', -1],
};
/** Only `page` and `size` are read, as on the real API: other parameters have no effect. */
function page(rows, query, [key, direction] = ['id', -1]) {
  const size = Math.min(Number(query.get('size') ?? 20), MAX_PAGE_SIZE);
  const index = Number(query.get('page') ?? 0);
  const sorted = [...rows].sort(
    (a, b) => direction * (a[key] < b[key] ? -1 : a[key] > b[key] ? 1 : a.id - b.id),
  );
  const totalPages = Math.ceil(sorted.length / size);
  return {
    content: sorted.slice(index * size, (index + 1) * size),
    page: index,
    size,
    totalElements: sorted.length,
    totalPages,
    last: index + 1 >= totalPages,
  };
}
const paged =
  (name) =>
  ({ query }) =>
    page(db[name], query, ORDER[name]);
const one =
  (name) =>
  ({ params: [id] }) =>
    find(name, id);

// ---------------------------------------------------------------- business operations
function createSale({ body, user }) {
  required(body, 'items');
  if (db.sales.some(({ operationUuid }) => operationUuid && operationUuid === body.operationUuid)) {
    throw conflict('DUPLICATE_OPERATION', `Operation already processed: ${body.operationUuid}`);
  }
  const lines = body.items.map((item) => {
    const product = find('products', item.productId);
    if (!product.active) throw new ApiError(400, 'INACTIVE_PRODUCT', `Product is not active: ${product.id}`);
    const available = db.balances.get(product.id) ?? 0;
    if (available < item.quantity) {
      throw conflict(
        'INSUFFICIENT_STOCK',
        `Insufficient stock for product id: ${product.id}, available: ${available}, requested: ${item.quantity}`,
      );
    }
    const discountAmount = item.discountAmount ?? 0;
    return {
      productId: product.id,
      productNameSnapshot: product.name,
      quantity: item.quantity,
      unitPrice: product.sellingPrice,
      purchaseCostSnapshot: product.purchasePrice,
      discountAmount,
      totalAmount: product.sellingPrice * item.quantity - discountAmount,
    };
  });
  const subtotal = sum(lines, ({ totalAmount }) => totalAmount);
  const discountAmount = body.discountAmount ?? 0;
  const sale = add('sales', {
    saleNumber: number('SALE'),
    operationUuid: body.operationUuid ?? null,
    deviceId: body.deviceId ?? null,
    userId: user.id,
    saleDate: body.saleDate ?? now(),
    subtotal,
    discountAmount,
    totalAmount: subtotal - discountAmount,
    status: 'COMPLETED',
    cancellationReason: null,
    notes: body.notes ?? null,
    createdAt: now(),
    items: lines.map((line, index) => ({ id: index + 1, ...line })),
  });
  lines.forEach((line) => moveStock(user, line.productId, -line.quantity, 'SALE', 'SALE', sale.id));
  return sale;
}
function cancelSale({ params: [id], body, user }) {
  required(body, 'reason');
  const sale = find('sales', id);
  expectStatus(sale, 'COMPLETED');
  sale.items.forEach((item) =>
    moveStock(user, item.productId, item.quantity, 'SALE_CANCELLATION', 'SALE', sale.id, body.reason),
  );
  return Object.assign(sale, { status: 'CANCELLED', cancellationReason: body.reason });
}
function updateProduct({ params: [id], body, user }) {
  const product = find('products', id);
  const previous = { ...product };
  update(product, body, [
    'barcode',
    'name',
    'description',
    'categoryId',
    'unit',
    'minimumStock',
    'purchasePrice',
    'sellingPrice',
  ]);
  product.categoryId = Number(product.categoryId);
  if (body.purchasePrice != null || body.sellingPrice != null) {
    add('prices', {
      productId: product.id,
      previousPurchasePrice: previous.purchasePrice,
      newPurchasePrice: product.purchasePrice,
      previousSellingPrice: previous.sellingPrice,
      newSellingPrice: product.sellingPrice,
      changedBy: user.id,
      changedAt: now(),
      reason: body.priceChangeReason ?? null,
    });
  }
  return product;
}
function receive({ params: [id], body, user }) {
  const order = find('purchases', id);
  expectStatus(order, 'CONFIRMED', 'PARTIALLY_RECEIVED');
  body.items.forEach(({ itemId, receivedQuantity }) => {
    const item = order.items.find((candidate) => candidate.id === Number(itemId));
    item.receivedQuantity += receivedQuantity;
    moveStock(user, item.productId, receivedQuantity, 'PURCHASE_RECEIPT', 'PURCHASE_ORDER', order.id);
  });
  const complete = order.items.every((item) => item.receivedQuantity >= item.orderedQuantity);
  return Object.assign(order, { status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED' });
}
function recordCounts({ params: [id], body }) {
  const session = find('inventories', id);
  expectStatus(session, 'DRAFT', 'IN_PROGRESS');
  body.items.forEach(({ productId, countedQuantity, notes = null }) => {
    const theoreticalQuantity = db.balances.get(Number(productId)) ?? 0;
    const counted = {
      productId: Number(productId),
      theoreticalQuantity,
      countedQuantity,
      difference: countedQuantity - theoreticalQuantity,
      notes,
    };
    const existing = session.items.find((item) => item.productId === counted.productId);
    if (existing) Object.assign(existing, counted);
    else session.items.push({ id: session.items.length + 1, ...counted });
  });
  return session;
}
function validateInventory({ params: [id], user }) {
  const session = find('inventories', id);
  expectStatus(session, 'IN_PROGRESS');
  session.items.forEach(({ productId, countedQuantity }) => {
    const change = countedQuantity - (db.balances.get(productId) ?? 0);
    if (change) {
      moveStock(user, productId, change, 'INVENTORY_ADJUSTMENT', 'INVENTORY_SESSION', session.id);
    }
  });
  return Object.assign(session, { status: 'COMPLETED', completedAt: now(), validatedBy: user.id });
}
function prepareDistribution({ body }) {
  required(body, 'periodStart', 'periodEnd', 'netDistributableProfit', 'reinvestmentPercentage');
  const share = 100 - body.reinvestmentPercentage;
  const totalDistribution = (body.netDistributableProfit * share) / 100;
  return add('profit-distributions', {
    ...pick(body, 'periodStart', 'periodEnd', 'netDistributableProfit', 'reinvestmentPercentage'),
    distributionPercentage: share,
    totalReinvestment: body.netDistributableProfit - totalDistribution,
    totalDistribution,
    status: 'DRAFT',
    approvedBy: null,
    approvedAt: null,
    items: db.partners
      .filter(({ active }) => active)
      .map(({ id, ownershipPercentage }) => ({
        partnerId: id,
        ownershipPercentage,
        amount: (totalDistribution * ownershipPercentage) / 100,
      })),
  });
}
const DAY_MS = 86_400_000;
const MONTHS = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };
/** The real API does this every day at 06:00, or when the occurrence is paid; here, only when it is paid. */
function createOccurrence(series) {
  const { startDate, endDate, nextDueDate, frequency } = series;
  const iso = (time) => new Date(time).toISOString().slice(0, 10);
  const dueDate = endDate ? iso(Date.parse(nextDueDate) + Date.parse(endDate) - Date.parse(startDate)) : null;
  const expense = add('expenses', {
    expenseNumber: number('EXP'),
    recurringExpenseId: series.id,
    ...pick(series, 'categoryId', 'description', 'amount'),
    paidAmount: 0,
    remainingAmount: series.amount,
    expenseDate: nextDueDate,
    dueDate,
    status: dueDate && dueDate < today() ? 'OVERDUE' : 'PENDING',
    ...pick({}, 'paymentMethod', 'paymentDate', 'notes', 'attachmentUrl'),
    createdAt: now(),
  });
  const [year, month, day] = nextDueDate.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + MONTHS[frequency], 0)).getUTCDate();
  series.nextDueDate = iso(Date.UTC(year, month - 1 + MONTHS[frequency], Math.min(day, last)));
  return expense;
}

/** Neither the expense nor its bill can change once a payment is recorded. */
function expectUnpaid(expense) {
  if (['PAID', 'CANCELLED'].includes(expense.status) || expense.paidAmount > 0) {
    throw conflict('INVALID_STATUS', 'Expense cannot be edited after a payment has been made');
  }
}
const files = new Map();
const attach =
  (name, folder, check = () => undefined) =>
  ({ params: [id], body: { file } }) => {
    const row = find(name, id);
    check(row);
    const path = `files/${folder}/${id}/${randomUUID()}${extname(file.name)}`;
    files.set(path, file);
    return Object.assign(row, { attachmentUrl: BASE + path });
  };
const moveTo =
  (name, from, status, extra = () => ({})) =>
  (context) => {
    const row = find(name, context.params[0]);
    expectStatus(row, ...from);
    return Object.assign(row, { status }, extra(context));
  };
const toggle =
  (name) =>
  ({ params: [id], body }) =>
    Object.assign(find(name, id), { active: body.active });

/** Pays everything that remains, or only the amount given. */
function payExpense({ params: [id], body, user }) {
  required(body, 'paymentMethod');
  const expense = find('expenses', id);
  expectStatus(expense, 'PENDING', 'PARTIALLY_PAID', 'OVERDUE');
  const paying = Math.min(body.amount ?? expense.remainingAmount, expense.remainingAmount);
  const remainingAmount = expense.remainingAmount - paying;
  Object.assign(expense, {
    paidAmount: expense.paidAmount + paying,
    remainingAmount,
    status: remainingAmount ? 'PARTIALLY_PAID' : 'PAID',
    paymentMethod: body.paymentMethod,
    paymentDate: body.paymentDate ?? now(),
  });
  if (body.paymentMethod === 'CASH') {
    const description = `Expense payment: ${expense.expenseNumber}`;
    recordCash('EXPENSE_PAYMENT', -paying, 'EXPENSE', expense.id, description, user);
  }
  return expense;
}

/** The date protects from paying the following occurrence when a request is repeated. */
function payOccurrence({ params: [id, date], body, user }) {
  required(body, 'paymentMethod');
  const series = find('recurring-expenses', id);
  if (!series.active || series.nextDueDate !== date) {
    throw conflict(
      'OCCURRENCE_NOT_AVAILABLE',
      'This occurrence already has an expense, or the series is inactive',
    );
  }
  return payExpense({ params: [createOccurrence(series).id], body, user });
}

/** As in the backend, cash counts only while a session is open, and always at the current time. */
function recordCash(transactionType, amount, referenceType, referenceId, description, user) {
  const session = db['cash-sessions'].find(({ status }) => status === 'OPEN');
  if (session) {
    add('cash/transactions', {
      cashRegisterId: session.cashRegisterId,
      transactionType,
      amount,
      transactionDate: now(),
      referenceType,
      referenceId,
      description,
      userId: user.id,
    });
  }
}

// ---------------------------------------------------------------- routes
/** Method and path, required authority (or none), and what it does. `:id` matches a number. */
const ROUTES = [
  ['GET users/me', null, ({ user }) => user],
  ['POST auth/logout', null, ({ user }) => revokeAll(user)],

  ['GET products', 'PRODUCT_READ', paged('products')],
  ['GET products/:id', 'PRODUCT_READ', one('products')],
  [
    'POST products',
    'PRODUCT_CREATE',
    ({ body }) => {
      required(body, 'sku', 'name', 'purchasePrice', 'sellingPrice');
      if (db.products.some(({ sku }) => sku === body.sku)) {
        throw conflict('SKU_TAKEN', `SKU already in use: ${body.sku}`);
      }
      const product = add('products', {
        ...pick(body, 'sku', 'barcode', 'name', 'description'),
        ...pick(body, 'purchasePrice', 'sellingPrice', 'unit'),
        categoryId: Number(body.categoryId),
        minimumStock: body.minimumStock ?? 0,
        active: true,
        version: 0,
        createdAt: now(),
        updatedAt: now(),
      });
      db.balances.set(product.id, 0);
      return product;
    },
  ],
  ['PUT products/:id', 'PRODUCT_UPDATE', updateProduct],
  ['PATCH products/:id/status', 'PRODUCT_UPDATE', toggle('products')],
  [
    'GET products/:id/price-history',
    'PRODUCT_READ',
    ({ params: [id] }) => db.prices.filter(({ productId }) => productId === Number(id)).reverse(),
  ],

  ['GET categories', null, () => db.categories],
  ['GET categories/:id', null, one('categories')],
  [
    'POST categories',
    'PRODUCT_CREATE',
    ({ body }) => {
      required(body, 'name');
      return add('categories', {
        ...pick(body, 'name', 'description', 'parentCategoryId'),
        active: true,
        createdAt: now(),
      });
    },
  ],
  [
    'PUT categories/:id',
    'PRODUCT_UPDATE',
    ({ params: [id], body }) => update(find('categories', id), body, ['name', 'description', 'active']),
  ],

  ['GET suppliers', 'PRODUCT_READ', paged('suppliers')],
  ['GET suppliers/:id', 'PRODUCT_READ', one('suppliers')],
  [
    'POST suppliers',
    'PRODUCT_CREATE',
    ({ body }) => {
      required(body, 'name');
      return add('suppliers', {
        ...pick(body, 'name', 'contactPerson', 'phone', 'email', 'address', 'notes'),
        active: true,
        createdAt: now(),
      });
    },
  ],
  [
    'PUT suppliers/:id',
    'PRODUCT_UPDATE',
    ({ params: [id], body }) =>
      update(find('suppliers', id), body, [
        'name',
        'contactPerson',
        'phone',
        'email',
        'address',
        'notes',
        'active',
      ]),
  ],

  ['GET purchases', 'PRODUCT_READ', paged('purchases')],
  ['GET purchases/:id', 'PRODUCT_READ', one('purchases')],
  [
    'POST purchases',
    'PRODUCT_CREATE',
    ({ body, user }) => {
      required(body, 'supplierId', 'orderDate', 'items');
      const items = body.items.map((item, index) => ({
        id: index + 1,
        productId: Number(item.productId),
        orderedQuantity: item.orderedQuantity,
        receivedQuantity: 0,
        unitPurchasePrice: item.unitPurchasePrice,
        totalAmount: item.orderedQuantity * item.unitPurchasePrice,
      }));
      return add('purchases', {
        orderNumber: number('PO'),
        supplierId: Number(body.supplierId),
        ...pick(body, 'orderDate', 'expectedDeliveryDate', 'notes'),
        status: 'DRAFT',
        totalAmount: sum(items, ({ totalAmount }) => totalAmount),
        createdBy: user.id,
        createdAt: now(),
        items,
      });
    },
  ],
  ['POST purchases/:id/confirm', 'PRODUCT_CREATE', moveTo('purchases', ['DRAFT'], 'CONFIRMED')],
  ['POST purchases/:id/cancel', 'PRODUCT_UPDATE', moveTo('purchases', ['DRAFT', 'CONFIRMED'], 'CANCELLED')],
  ['POST purchases/:id/receive', 'STOCK_ADJUST', receive],

  ['GET sales', 'SALE_CREATE', paged('sales')],
  ['GET sales/:id', 'SALE_CREATE', one('sales')],
  ['POST sales', 'SALE_CREATE', createSale],
  ['POST sales/:id/cancel', 'SALE_CANCEL', cancelSale],
  [
    'GET sales/:id/payments',
    'SALE_CREATE',
    ({ params: [id] }) => db.payments.filter(({ saleId }) => saleId === Number(id)),
  ],
  ['GET payments', 'SALE_CREATE', paged('payments')],
  [
    'POST payments',
    'SALE_CREATE',
    ({ body, user }) => {
      required(body, 'saleId', 'paymentMethod', 'amount');
      const payment = add('payments', {
        saleId: Number(body.saleId),
        ...pick(body, 'paymentMethod', 'amount', 'reference'),
        paymentDate: body.paymentDate ?? now(),
        status: 'CONFIRMED',
        createdBy: user.id,
        createdAt: now(),
      });
      if (body.paymentMethod === 'CASH') {
        recordCash('SALE_INCOME', body.amount, 'PAYMENT', payment.id, 'Sale payment', user);
      }
      return payment;
    },
  ],

  [
    'GET stock/:id',
    'STOCK_READ',
    ({ params: [id] }) => ({
      productId: Number(id),
      quantity: db.balances.get(Number(id)) ?? 0,
      updatedAt: null,
    }),
  ],
  ['GET stock/movements', 'STOCK_READ', paged('movements')],
  [
    'GET stock/movements/:id',
    'STOCK_READ',
    ({ params: [id], query }) =>
      page(
        db.movements.filter(({ productId }) => productId === Number(id)),
        query,
        ORDER.movements,
      ),
  ],
  [
    'POST stock/adjustments',
    'STOCK_ADJUST',
    ({ body, user }) => {
      required(body, 'productId', 'quantity', 'movementType');
      return moveStock(
        user,
        Number(body.productId),
        body.quantity,
        body.movementType,
        'MANUAL',
        null,
        body.reason,
      );
    },
  ],

  ['GET inventories', 'INVENTORY_MANAGE', paged('inventories')],
  ['GET inventories/:id', 'INVENTORY_MANAGE', one('inventories')],
  [
    'POST inventories',
    'INVENTORY_MANAGE',
    ({ body, user }) =>
      add('inventories', {
        inventoryNumber: number('INV'),
        status: 'DRAFT',
        startedAt: null,
        completedAt: null,
        createdBy: user.id,
        validatedBy: null,
        notes: body.notes ?? null,
        createdAt: now(),
        items: [],
      }),
  ],
  ['POST inventories/:id/items', 'INVENTORY_MANAGE', recordCounts],
  [
    'POST inventories/:id/start',
    'INVENTORY_MANAGE',
    moveTo('inventories', ['DRAFT'], 'IN_PROGRESS', () => ({ startedAt: now() })),
  ],
  ['POST inventories/:id/validate', 'INVENTORY_MANAGE', validateInventory],
  [
    'POST inventories/:id/cancel',
    'INVENTORY_MANAGE',
    moveTo('inventories', ['DRAFT', 'IN_PROGRESS'], 'CANCELLED'),
  ],

  ['GET expenses', 'EXPENSE_READ', paged('expenses')],
  ['GET expenses/:id', 'EXPENSE_READ', one('expenses')],
  [
    'POST expenses',
    'EXPENSE_CREATE',
    ({ body }) => {
      required(body, 'categoryId', 'description', 'amount', 'expenseDate');
      return add('expenses', {
        expenseNumber: number('EXP'),
        categoryId: Number(body.categoryId),
        ...pick(body, 'description', 'amount', 'expenseDate', 'dueDate', 'notes', 'attachmentUrl'),
        paidAmount: 0,
        remainingAmount: body.amount,
        status: 'PENDING',
        paymentMethod: null,
        paymentDate: null,
        createdAt: now(),
      });
    },
  ],
  [
    'PUT expenses/:id',
    'EXPENSE_CREATE',
    ({ params: [id], body }) => {
      const expense = find('expenses', id);
      expectUnpaid(expense);
      const changes = body.categoryId ? { ...body, categoryId: Number(body.categoryId) } : body;
      const fields = [
        'categoryId',
        'description',
        'amount',
        'expenseDate',
        'dueDate',
        'notes',
        'attachmentUrl',
      ];
      return Object.assign(update(expense, changes, fields), { remainingAmount: expense.amount });
    },
  ],
  ['POST expenses/:id/attachment', 'EXPENSE_CREATE', attach('expenses', 'expenses', expectUnpaid)],
  ['POST recurring-expenses/:id/attachment', 'EXPENSE_CREATE', attach('recurring-expenses', 'recurring')],
  ['POST expenses/:id/pay', 'EXPENSE_CREATE', payExpense],
  ['POST recurring-expenses/:id/occurrences/:date/pay', 'EXPENSE_CREATE', payOccurrence],
  [
    'POST expenses/:id/cancel',
    'EXPENSE_CREATE',
    moveTo('expenses', ['PENDING', 'PARTIALLY_PAID', 'OVERDUE'], 'CANCELLED'),
  ],
  ['GET expense-categories', 'EXPENSE_READ', () => db['expense-categories']],
  [
    'POST expense-categories',
    'EXPENSE_CREATE',
    ({ body }) => {
      required(body, 'name', 'expenseType');
      return add('expense-categories', { ...pick(body, 'name', 'description', 'expenseType'), active: true });
    },
  ],
  ['GET recurring-expenses', 'EXPENSE_READ', paged('recurring-expenses')],
  [
    'POST recurring-expenses',
    'EXPENSE_CREATE',
    ({ body }) => {
      required(body, 'categoryId', 'description', 'amount', 'frequency', 'startDate');
      return add('recurring-expenses', {
        categoryId: Number(body.categoryId),
        ...pick(body, 'description', 'amount', 'frequency', 'startDate', 'endDate', 'attachmentUrl'),
        nextDueDate: body.startDate,
        active: true,
      });
    },
  ],
  [
    'PUT recurring-expenses/:id',
    'EXPENSE_CREATE',
    ({ params: [id], body }) =>
      update(find('recurring-expenses', id), body, ['description', 'amount', 'endDate', 'attachmentUrl']),
  ],
  [
    'PATCH recurring-expenses/:id/status',
    'EXPENSE_CREATE',
    ({ params: [id] }) => {
      const row = find('recurring-expenses', id);
      return Object.assign(row, { active: !row.active });
    },
  ],

  ['GET employees', 'USER_MANAGE', paged('employees')],
  ['GET employees/:id', 'USER_MANAGE', one('employees')],
  [
    'POST employees',
    'USER_MANAGE',
    ({ body }) => {
      required(body, 'firstName', 'lastName');
      return add('employees', {
        ...pick(body, 'firstName', 'lastName', 'phone', 'email', 'address', 'hireDate', 'notes'),
        terminationDate: null,
        employmentStatus: 'ACTIVE',
        createdAt: now(),
        updatedAt: now(),
      });
    },
  ],
  [
    'PUT employees/:id',
    'USER_MANAGE',
    ({ params: [id], body }) =>
      update(find('employees', id), body, [
        'firstName',
        'lastName',
        'phone',
        'email',
        'address',
        'hireDate',
        'terminationDate',
        'employmentStatus',
        'notes',
      ]),
  ],
  ['GET payroll', 'PAYROLL_MANAGE', paged('payroll')],
  ['GET payroll/:id', 'PAYROLL_MANAGE', one('payroll')],
  [
    'POST payroll',
    'PAYROLL_MANAGE',
    ({ body }) => {
      required(body, 'employeeId', 'periodMonth', 'periodYear', 'paymentMethod');
      const employeeId = Number(body.employeeId);
      const { periodMonth, periodYear } = body;
      const same = (row) =>
        row.employeeId === employeeId && row.periodMonth === periodMonth && row.periodYear === periodYear;
      if (db.payroll.some(same)) {
        throw conflict('DUPLICATE_PAYROLL', 'Payroll already exists for this period');
      }
      const record = db.salaryRecords.find((row) => row.employeeId === employeeId && row.active);
      if (!record) throw new ApiError(400, 'NO_SALARY', 'No active salary record');
      const [bonuses, deductions] = [body.bonuses ?? 0, body.deductions ?? 0];
      return add('payroll', {
        employeeId,
        periodMonth,
        periodYear,
        baseAmount: record.baseSalary,
        bonuses,
        deductions,
        netAmount: record.baseSalary + bonuses - deductions,
        paymentDate: null,
        status: 'PENDING',
        ...pick(body, 'paymentMethod', 'notes'),
        createdAt: now(),
      });
    },
  ],
  [
    'POST payroll/:id/pay',
    'PAYROLL_MANAGE',
    moveTo('payroll', ['PENDING'], 'PAID', () => ({ paymentDate: today() })),
  ],
  [
    'GET payroll/salary-records/:id',
    'PAYROLL_MANAGE',
    ({ params: [id] }) => db.salaryRecords.filter(({ employeeId }) => employeeId === Number(id)).reverse(),
  ],
  [
    'POST payroll/salary-records',
    'PAYROLL_MANAGE',
    ({ body }) => {
      required(body, 'employeeId', 'baseSalary', 'effectiveFrom');
      const employeeId = Number(body.employeeId);
      db.salaryRecords
        .filter((row) => row.employeeId === employeeId && row.active)
        .forEach((row) => Object.assign(row, { active: false, effectiveUntil: body.effectiveFrom }));
      return add('salaryRecords', {
        employeeId,
        ...pick(body, 'baseSalary', 'effectiveFrom'),
        effectiveUntil: null,
        active: true,
        createdAt: now(),
      });
    },
  ],

  ['GET cash-registers', 'EXPENSE_READ', () => db['cash-registers']],
  [
    'POST cash-registers',
    'EXPENSE_CREATE',
    ({ body }) => {
      required(body, 'name', 'registerType');
      return add('cash-registers', { ...pick(body, 'name', 'registerType'), active: true });
    },
  ],
  ['GET cash-sessions', 'EXPENSE_READ', paged('cash-sessions')],
  [
    'POST cash-sessions/open',
    'SALE_CREATE',
    ({ body, user }) => {
      required(body, 'cashRegisterId', 'openingBalance');
      const cashRegisterId = Number(body.cashRegisterId);
      const busy = (row) => row.cashRegisterId === cashRegisterId && row.status === 'OPEN';
      if (db['cash-sessions'].some(busy)) {
        throw conflict('SESSION_ALREADY_OPEN', 'Cash register already has an open session');
      }
      return add('cash-sessions', {
        cashRegisterId,
        openedBy: user.id,
        openingBalance: body.openingBalance,
        openedAt: now(),
        ...pick({}, 'closingBalance', 'expectedBalance', 'difference', 'closedBy', 'closedAt'),
        status: 'OPEN',
      });
    },
  ],
  [
    'POST cash-sessions/:id/close',
    'SALE_CREATE',
    ({ params: [id], body, user }) => {
      required(body, 'closingBalance');
      const session = find('cash-sessions', id);
      expectStatus(session, 'OPEN');
      const expectedBalance = db['cash/transactions']
        .filter(
          ({ cashRegisterId, transactionDate }) =>
            cashRegisterId === session.cashRegisterId && transactionDate >= session.openedAt,
        )
        .reduce((sum, { amount }) => sum + amount, session.openingBalance);
      return Object.assign(session, {
        closingBalance: body.closingBalance,
        expectedBalance,
        difference: body.closingBalance - expectedBalance,
        closedBy: user.id,
        closedAt: now(),
        status: 'CLOSED',
      });
    },
  ],
  ['GET cash/transactions', 'FINANCIAL_REPORT_READ', paged('cash/transactions')],

  ['GET partners', 'PARTNERSHIP_MANAGE', () => db.partners],
  [
    'POST partners',
    'PARTNERSHIP_MANAGE',
    ({ body }) => {
      required(body, 'name', 'ownershipPercentage');
      return add('partners', {
        ...pick(body, 'name', 'contactInformation', 'ownershipPercentage'),
        active: true,
      });
    },
  ],
  [
    'POST partners/:id/contributions',
    'PARTNERSHIP_MANAGE',
    ({ params: [id], body }) => {
      required(body, 'amount', 'contributionDate', 'contributionType', 'paymentMethod');
      add('contributions', { partnerId: Number(id), ...body });
      return null;
    },
  ],
  ['GET profit-distributions', 'PARTNERSHIP_MANAGE', paged('profit-distributions')],
  ['POST profit-distributions', 'PARTNERSHIP_MANAGE', prepareDistribution],
  [
    'POST profit-distributions/:id/approve',
    'PARTNERSHIP_MANAGE',
    moveTo('profit-distributions', ['DRAFT'], 'APPROVED'),
  ],
  [
    'POST profit-distributions/:id/pay',
    'PARTNERSHIP_MANAGE',
    moveTo('profit-distributions', ['APPROVED'], 'PAID'),
  ],

  ['GET audit-logs', 'AUDIT_READ', paged('audit-logs')],
  ['GET audit-logs/:id', 'AUDIT_READ', one('audit-logs')],
  ['GET users', 'USER_MANAGE', paged('users')],
  ['GET users/:id', 'USER_MANAGE', one('users')],
  [
    'POST users',
    'USER_MANAGE',
    ({ body }) => {
      required(body, 'username', 'password');
      if (body.password.length < 8) throw invalid({ password: 'size must be between 8 and 2147483647' });
      if (db.users.some(({ username }) => username === body.username)) {
        throw conflict('USERNAME_TAKEN', `Username already in use: ${body.username}`);
      }
      return add('users', {
        ...pick(body, 'username', 'email'),
        employeeId: body.employeeId ? Number(body.employeeId) : null,
        active: true,
        lastLoginAt: null,
        roles: body.roleNames ?? [],
        createdAt: now(),
      });
    },
  ],
  [
    'PUT users/:id',
    'USER_MANAGE',
    ({ params: [id], body }) => update(find('users', id), body, ['email', 'employeeId']),
  ],
  ['PATCH users/:id/status', 'USER_MANAGE', toggle('users')],
  [
    'PUT users/:id/roles',
    'USER_MANAGE',
    ({ params: [id], body }) => Object.assign(find('users', id), { roles: body.roleNames }),
  ],
  ['GET roles', 'USER_MANAGE', () => db.roles],
  ['GET settings', 'USER_MANAGE', () => db.settings],
].map(([route, permission, handle]) => {
  const [method, path] = route.split(' ');
  return {
    method,
    permission,
    handle,
    pattern: new RegExp(`^${path.replaceAll(':id', '(\\d+)').replace(':date', '([\\d-]+)')}$`),
  };
});
ROUTES.push({
  method: 'PUT',
  permission: 'USER_MANAGE',
  pattern: /^settings\/([\w.]+)$/,
  handle({ params: [key], body }) {
    const setting = db.settings.find(({ settingKey }) => settingKey === key);
    return Object.assign(setting, { settingValue: body.value });
  },
});

ROUTES.push({
  method: 'GET',
  permission: 'EXPENSE_READ',
  pattern: /^(files\/\w+\/\d+\/[\w.-]+)$/,
  handle({ params: [path] }) {
    const file = files.get(path);
    if (!file) throw new ApiError(404, null, null);
    return file;
  },
});

// ---------------------------------------------------------------- authentication
const permissionsOf = ({ roles }) => [...new Set(roles.flatMap((role) => ROLE_PERMISSIONS[role] ?? []))];
function issue(user) {
  const [accessToken, refreshToken] = [randomUUID(), randomUUID()];
  accessTokens.set(accessToken, { user, expires: Date.now() + ACCESS_TOKEN_MS });
  refreshTokens.set(refreshToken, user);
  return {
    accessToken,
    refreshToken,
    tokenType: 'Bearer',
    expiresIn: ACCESS_TOKEN_MS / 1000,
    userId: user.id,
    username: user.username,
    permissions: permissionsOf(user),
  };
}
function revokeAll(user) {
  for (const [token, owner] of refreshTokens) if (owner === user) refreshTokens.delete(token);
  return null;
}
function login({ username, password }) {
  const user = db.users.find((row) => row.username === username && row.active);
  if (!user || password !== PASSWORD) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid username or password');
  }
  user.lastLoginAt = now();
  return issue(user);
}
/** Each refresh token works once. */
function refresh({ refreshToken }) {
  required({ refreshToken }, 'refreshToken');
  const user = refreshTokens.get(refreshToken);
  if (!user) throw new ApiError(401, 'INVALID_TOKEN', 'Refresh token not found');
  refreshTokens.delete(refreshToken);
  return issue(user);
}

function answer(request, path, query, body) {
  if (request.method === 'POST' && path === 'auth/login') return login(body);
  if (request.method === 'POST' && path === 'auth/refresh') return refresh(body);
  const session = accessTokens.get(request.headers.authorization?.replace('Bearer ', ''));
  // The real API refuses a missing or expired token with 403 and nothing else.
  if (!session || session.expires < Date.now()) throw new ApiError(403, null, null);
  for (const { method, permission, pattern, handle } of ROUTES) {
    const match = method === request.method && pattern.exec(path);
    if (match) {
      if (permission && !permissionsOf(session.user).includes(permission)) {
        throw new ApiError(403, 'ACCESS_DENIED', 'You do not have permission to perform this action');
      }
      return handle({ user: session.user, params: match.slice(1), query, body });
    }
  }
  throw new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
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
  const type = request.headers['content-type'] ?? '';
  if (type.startsWith('multipart/form-data')) {
    const form = new Response(Buffer.concat(chunks), { headers: { 'Content-Type': type } }).formData();
    return Object.fromEntries(await form);
  }
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
}

createServer(async (request, response) => {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (!pathname.startsWith(BASE)) return serveStatic(pathname, response);
  const send = (status, body) =>
    response
      .writeHead(status, { 'Content-Type': 'application/json' })
      .end(body && JSON.stringify({ ...body, timestamp: now() }));
  try {
    const data = answer(request, pathname.slice(BASE.length), searchParams, await readBody(request));
    if (data instanceof File) {
      const headers = { 'Content-Type': 'application/octet-stream' };
      return response.writeHead(200, headers).end(Buffer.from(await data.arrayBuffer()));
    }
    return send(200, { success: true, data });
  } catch (error) {
    if (!(error instanceof ApiError)) {
      console.error(error);
      return send(500, { success: false, error: { code: 'INTERNAL_ERROR', message: 'Internal error' } });
    }
    const { status, code, message, details } = error;
    return send(status, code && { success: false, error: { code, message, details } });
  }
}).listen(Number(options.port), '127.0.0.1', () =>
  console.log(`Mock API on http://localhost:${options.port} (admin, manager, cashier / ${PASSWORD})`),
);
