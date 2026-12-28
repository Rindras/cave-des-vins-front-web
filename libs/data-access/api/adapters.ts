import {
  type Expense,
  type Product,
  type RecurringExpense,
  isCreatedBy,
  recurringSchedule,
  stockStatus,
  uncreatedOccurrence,
} from '@cave/domain';
import { type Observable, from, map, mergeMap, reduce } from 'rxjs';
import { API_PATHS } from '@cave/core';
import type { ApiRow } from './api-client.service';
import { withoutReference } from './expense-reference';
import type { OfflineRecords } from './offline-records.service';
import type { NameKind, NameLookup } from './reference-names.service';
import type { StockedProducts } from './stocked-products.service';

export interface AdapterTools {
  readonly client: Pick<OfflineRecords, 'rows'>;
  readonly stock: StockedProducts;
}

/** Day of an instant in the shop's time zone. */
export type DayOf = (instant: unknown) => string | undefined;

type Fields = Readonly<Record<string, unknown>>;

/**
 * How one backend resource differs from what the application displays. Resources that need nothing
 * special have no entry. Everything specific to the backend's list and record formats belongs here.
 */
export interface ResourceAdapter {
  readonly names?: readonly NameKind[];
  readonly read?: (row: ApiRow, name: NameLookup, day: DayOf) => ApiRow;
  /** Body the backend expects, from the one the application sends. */
  readonly write?: (body: Fields, today: string) => Fields;
  /** Sort of the backend, written with the application's field name. */
  readonly serverSort?: string;
  /** Backend field that `serverSort` stands for, when it is a date: allows loading one period only. */
  readonly serverDate?: string;
  readonly dateKey?: string;
  readonly textFilters?: readonly string[];
  /** The backend has no address for a single record: it is taken from the list. */
  readonly listOnly?: boolean;
  /** Replaces the plain list when the rows come from somewhere else. */
  readonly load?: (tools: AdapterTools) => Observable<readonly ApiRow[]>;
  /** Last addition to the rows of the displayed page only. */
  readonly completePage?: (rows: readonly ApiRow[], tools: AdapterTools) => Observable<readonly ApiRow[]>;
  /** Last addition to a record shown on its own page. */
  readonly completeRecord?: (row: ApiRow, tools: AdapterTools) => Observable<ApiRow>;
}

const P = API_PATHS;

/** Ariary has no smaller unit in use, but the backend stores decimals. */
const amount = (value: unknown): number | undefined =>
  typeof value === 'number' ? Math.round(value) : undefined;
const basisPoints = (percentage: unknown): number => Math.round(Number(percentage) * 100);
const percentage = (bps: unknown): number => Number(bps) / 100;
const list = (value: unknown): readonly ApiRow[] => (Array.isArray(value) ? (value as ApiRow[]) : []);
const total = (values: readonly (number | undefined)[]): number =>
  values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

/** Sign and backend type of each kind of adjustment offered by the form. */
const ADJUSTMENTS: Readonly<Record<string, readonly [1 | -1, string]>> = {
  INCREASE: [1, 'MANUAL_ADJUSTMENT'],
  DECREASE: [-1, 'MANUAL_ADJUSTMENT'],
  DAMAGE: [-1, 'DAMAGE'],
  CUSTOMER_RETURN: [1, 'CUSTOMER_RETURN'],
};
const INVENTORY_STATUSES: Readonly<Record<string, string>> = {
  IN_PROGRESS: 'SUBMITTED',
  COMPLETED: 'VALIDATED',
};

const expenseAmounts = (row: ApiRow) => ({
  amount: amount(row['amount']),
  paidAmount: amount(row['paidAmount']) ?? 0,
  remainingAmount: amount(row['remainingAmount']) ?? 0,
});

function recurringDates(row: ApiRow, today = ''): Fields {
  const { active, nextDueDate } = row;
  const schedule = recurringSchedule(row as unknown as RecurringExpense, today);
  if (typeof nextDueDate !== 'string') {
    return { ...schedule };
  }
  return {
    ...schedule,
    // Later than the calculated one when occurrences are paid in advance.
    nextDueDate: nextDueDate > schedule.nextDueDate ? nextDueDate : schedule.nextDueDate,
    uncreated: active ? uncreatedOccurrence(nextDueDate, schedule.paymentDays, today) : undefined,
  };
}

const MOVEMENTS: ResourceAdapter = {
  names: ['product', 'user'],
  dateKey: 'movementDate',
  serverSort: 'movementDate,desc',
  serverDate: 'movementDate',
  read: (row, name) => ({
    ...row,
    productName: name('product', row['productId']),
    userName: name('user', row['userId']),
  }),
};

const readSalaryRecord = (row: ApiRow, name: NameLookup): ApiRow => ({
  ...row,
  employeeName: name('employee', row['employeeId']),
  baseSalary: amount(row['baseSalary']),
});

const PAYMENT: ResourceAdapter = {
  // The backend expects a time as well, and takes the current one when there is none.
  write: ({ paymentDate, ...body }, today) =>
    typeof paymentDate === 'string' && paymentDate !== today
      ? { ...body, paymentDate: `${paymentDate}T12:00:00` }
      : body,
};

/** Keys are backend paths, with `:id` in place of identifiers. */
export const ADAPTERS: Readonly<Record<string, ResourceAdapter>> = {
  [P.products]: {
    names: ['category'],
    serverSort: 'name,asc',
    read: (row, name) => ({
      ...row,
      categoryName: name('category', row['categoryId']),
      purchasePrice: amount(row['purchasePrice']),
      sellingPrice: amount(row['sellingPrice']),
    }),
    completePage: (rows, { stock }) => stock.complete(rows),
    completeRecord: (row, { stock }) => stock.refresh(row),
  },
  [`${P.products}/:id/price-history`]: {
    names: ['user'],
    read: (row, name) => ({ ...row, userName: name('user', row['changedBy']) }),
  },
  [P.suppliers]: { serverSort: 'name,asc' },
  [P.stock]: {
    load: ({ stock }) => stock.all(),
    read: (row) => ({
      ...row,
      stockStatus: typeof row['availableStock'] === 'number' ? stockStatus(row as unknown as Product) : null,
    }),
  },
  [P.stockMovements]: MOVEMENTS,
  [`${P.stockMovements}/:id`]: MOVEMENTS,
  [P.stockAdjustments]: {
    write: ({ productId, movementType, quantity, reason }) => {
      const [sign, type] = ADJUSTMENTS[String(movementType)];
      return { productId, movementType: type, quantity: sign * Number(quantity), reason };
    },
  },
  [P.sales]: {
    names: ['user'],
    dateKey: 'createdAt',
    serverSort: 'createdAt,desc',
    serverDate: 'saleDate',
    textFilters: ['cashierName'],
    read: (row, name, day) => ({
      id: row.id,
      saleNumber: row['saleNumber'],
      operationUuid: row['operationUuid'],
      createdAt: row['saleDate'],
      businessDate: day(row['saleDate']),
      cashierId: row['userId'],
      cashierName: name('user', row['userId']),
      items: list(row['items']).map((item) => ({
        productId: item['productId'],
        productName: item['productNameSnapshot'],
        quantity: item['quantity'],
        unitPrice: amount(item['unitPrice']),
        unitCost: amount(item['purchaseCostSnapshot']),
        discount: amount(item['discountAmount']) ?? 0,
        subtotal: amount(item['totalAmount']),
      })),
      total: amount(row['totalAmount']),
      status: row['status'],
      syncStatus: 'SYNCED',
      cancellationReason: row['cancellationReason'],
    }),
    completeRecord: (row, { client }) =>
      client.rows(`${P.sales}/${row.id}/payments`).pipe(
        map((payments) => ({
          ...row,
          paymentMethod: payments[0]?.['paymentMethod'],
          amountReceived: payments.length
            ? total(payments.map((payment) => amount(payment['amount'])))
            : undefined,
        })),
      ),
  },
  [P.payments]: {
    dateKey: 'paymentDate',
    serverSort: 'paymentDate,desc',
    serverDate: 'paymentDate',
    read: (row) => ({ ...row, amount: amount(row['amount']) }),
  },
  [P.purchases]: {
    names: ['supplier', 'product'],
    dateKey: 'orderDate',
    read: (row, name) => ({
      ...row,
      supplierName: name('supplier', row['supplierId']),
      totalAmount: amount(row['totalAmount']),
      items: list(row['items']).map((item) => ({ ...item, productName: name('product', item['productId']) })),
    }),
  },
  [P.inventories]: {
    names: ['product', 'user'],
    dateKey: 'createdAt',
    serverSort: 'createdAt,desc',
    serverDate: 'createdAt',
    read: (row, name) => ({
      ...row,
      createdById: row['createdBy'],
      createdBy: name('user', row['createdBy']),
      status: INVENTORY_STATUSES[String(row['status'])] ?? row['status'],
      syncStatus: 'SYNCED',
      items: list(row['items']).map((item) => ({
        productId: item['productId'],
        productName: name('product', item['productId']),
        theoreticalQuantity: item['theoreticalQuantity'],
        physicalQuantity: item['countedQuantity'],
      })),
    }),
  },
  [P.employees]: {
    read: (row) => ({ ...row, fullName: `${String(row['firstName'])} ${String(row['lastName'])}` }),
  },
  [P.users]: {
    names: ['employee'],
    read: (row, name) => ({ ...row, employeeName: name('employee', row['employeeId']) }),
  },
  [P.expenses]: {
    names: ['expenseCategory'],
    dateKey: 'expenseDate',
    serverSort: 'expenseDate,desc',
    serverDate: 'expenseDate',
    read: (row, name, day) => ({
      ...row,
      ...expenseAmounts(row),
      categoryName: name('expenseCategory', row['categoryId']),
      notes: withoutReference(row['notes']),
      paymentDate: day(row['paymentDate']),
    }),
  },
  [`${P.recurringExpenses}/:id/occurrences/:id/pay`]: PAYMENT,
  [P.expenseCategories]: { listOnly: true },
  [P.recurringExpenses]: {
    names: ['expenseCategory'],
    listOnly: true,
    // The date the backend stores moves at 06:00 or with a payment, one occurrence at a time.
    read: (row, name, day) => ({
      ...row,
      ...recurringDates(row, day(new Date().toISOString())),
      amount: amount(row['amount']),
      categoryName: name('expenseCategory', row['categoryId']),
    }),
    completeRecord: (row, { client }) => {
      const series = row as unknown as RecurringExpense;
      const until = ({ expenseDate }: ApiRow) => String(expenseDate) < series.startDate;
      return client.rows(P.expenses, { until }).pipe(
        map((rows) => ({
          ...row,
          expenses: rows
            .map((expense) => ({ ...expense, ...expenseAmounts(expense) }))
            .filter((expense) => isCreatedBy(series, expense as unknown as Expense)),
        })),
      );
    },
  },
  [P.salaryPayments]: {
    names: ['employee'],
    read: ({ periodMonth, periodYear, ...row }, name) => ({
      ...row,
      period: `${String(periodYear)}-${String(periodMonth).padStart(2, '0')}`,
      employeeName: name('employee', row['employeeId']),
      baseAmount: amount(row['baseAmount']),
      bonuses: amount(row['bonuses']) ?? 0,
      deductions: amount(row['deductions']) ?? 0,
      netAmount: amount(row['netAmount']),
    }),
    write: ({ period, ...body }) => {
      const [periodYear, periodMonth] = String(period).split('-').map(Number);
      return { ...body, periodYear, periodMonth };
    },
  },
  [P.salaryRecords]: {
    names: ['employee'],
    read: readSalaryRecord,
    // The backend lists salaries one employee at a time.
    load: ({ client }) =>
      client.rows(P.employees).pipe(
        mergeMap((employees) => from(employees)),
        mergeMap(({ id }) => client.rows(`${P.salaryRecords}/${id}`), 4),
        reduce<readonly ApiRow[], readonly ApiRow[]>((all, rows) => [...all, ...rows], []),
        map((rows) => rows.filter(({ active }) => active)),
      ),
  },
  [`${P.salaryRecords}/:id`]: { names: ['employee'], read: readSalaryRecord },
  [P.cashRegisters]: { listOnly: true },
  [P.cashSessions]: {
    names: ['register', 'user'],
    listOnly: true,
    dateKey: 'openedAt',
    serverSort: 'openedAt,desc',
    serverDate: 'openedAt',
    read: (row, name) => ({
      ...row,
      registerName: name('register', row['cashRegisterId']),
      openedByName: name('user', row['openedBy']),
      closedByName: name('user', row['closedBy']),
    }),
  },
  [P.transactions]: {
    names: ['register', 'user'],
    dateKey: 'transactionDate',
    serverSort: 'transactionDate,desc',
    serverDate: 'transactionDate',
    textFilters: ['userName'],
    read: (row, name) => ({
      ...row,
      registerName: name('register', row['cashRegisterId']),
      userName: name('user', row['userId']),
    }),
  },
  [P.partners]: {
    listOnly: true,
    read: ({ ownershipPercentage, ...row }) => ({ ...row, ownershipBps: basisPoints(ownershipPercentage) }),
    write: ({ ownershipBps, ...body }) => ({ ...body, ownershipPercentage: percentage(ownershipBps) }),
  },
  [P.distributions]: {
    names: ['partner'],
    listOnly: true,
    read: (row, name) => ({
      id: row.id,
      periodStart: row['periodStart'],
      periodEnd: row['periodEnd'],
      status: row['status'],
      netProfit: amount(row['netDistributableProfit']),
      reinvestmentBps: basisPoints(row['reinvestmentPercentage']),
      reinvestmentAmount: amount(row['totalReinvestment']),
      distributionAmount: amount(row['totalDistribution']),
      shares: list(row['items']).map((item) => ({
        partnerId: item['partnerId'],
        partnerName: name('partner', item['partnerId']),
        amount: amount(item['amount']),
      })),
    }),
    write: ({ reinvestmentBps, ...body }) => ({
      ...body,
      reinvestmentPercentage: percentage(reinvestmentBps),
    }),
  },
  [P.auditLogs]: {
    names: ['user'],
    dateKey: 'serverTimestamp',
    serverSort: 'serverTimestamp,desc',
    serverDate: 'serverTimestamp',
    textFilters: ['userName', 'action', 'entityType'],
    read: (row, name) => ({ ...row, userName: name('user', row['userId']) }),
  },
};

const NONE: ResourceAdapter = {};

export function adapterFor(path: string): ResourceAdapter {
  return ADAPTERS[keyOf(path)] ?? NONE;
}

/** Splits `sales/12` into its list and identifier; `null` when the path is not a single record. */
export function recordOf(path: string): { readonly list: string; readonly id: string } | null {
  const [, listPath, id] = /^(.+)\/(\d+|[\da-f-]{36})$/.exec(path) ?? [];
  return listPath ? { list: listPath, id } : null;
}

function keyOf(path: string): string {
  return path.replace(/\/(?:[\d-]+|[\da-f-]{36})(?=\/|$)/g, '/:id');
}
