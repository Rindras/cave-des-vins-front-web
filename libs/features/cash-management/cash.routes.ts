import type { Routes } from '@angular/router';
import { API_PATHS, requirePermission } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { type CashRegister, type CashSession, type FinancialTransaction, PERMISSIONS } from '@cave/domain';
import { codeLabel, type FieldDef } from '@cave/shared';

const TRANSACTION_TYPES = [
  'SALE_INCOME',
  'EXPENSE_PAYMENT',
  'SALARY_PAYMENT',
  'CUSTOMER_REFUND',
  'CASH_DEPOSIT',
  'CASH_WITHDRAWAL',
  'PARTNER_CONTRIBUTION',
  'PARTNER_WITHDRAWAL',
  'PROFIT_DISTRIBUTION',
  'MANUAL_ADJUSTMENT',
];
const registerField: FieldDef = {
  key: 'cashRegisterId',
  label: $localize`Cash register`,
  type: 'select',
  optionsFrom: { path: API_PATHS.cashRegisters, label: 'name' },
};

const REGISTERS: ResourceDefinition<CashRegister> = {
  endpoint: API_PATHS.cashRegisters,
  title: $localize`Cash registers`,
  singular: $localize`cash register`,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'registerType', label: $localize`Type`, format: 'code' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: PERMISSIONS.expenseCreate,
    updatePermission: null,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      {
        key: 'registerType',
        label: $localize`Type`,
        type: 'select',
        required: true,
        options: ['CASH_REGISTER', 'MOBILE_MONEY_ACCOUNT', 'BANK_ACCOUNT'].map((value) => ({
          value,
          label: codeLabel(value),
        })),
      },
    ],
  },
};

const SESSIONS: ResourceDefinition<CashSession> = {
  endpoint: API_PATHS.cashSessions,
  title: $localize`Cash sessions`,
  singular: $localize`cash session`,
  createLabel: $localize`Open a session`,
  defaultSort: 'openedAt,desc',
  heading: ({ registerName }) => registerName,
  columns: [
    { key: 'registerName', label: $localize`Register` },
    { key: 'openedAt', label: $localize`:Column with a date|:Opened`, format: 'datetime', sortable: true },
    { key: 'openedByName', label: $localize`Opened by` },
    { key: 'closedAt', label: $localize`:Column with a date|:Closed`, format: 'datetime' },
    { key: 'openingBalance', label: $localize`Opening balance`, format: 'money' },
    { key: 'closingBalance', label: $localize`Closing balance`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [...DATE_RANGE_FILTERS, registerField],
  form: {
    createPath: API_PATHS.openCashSession,
    createPermission: PERMISSIONS.saleCreate,
    updatePermission: null,
    fields: [
      { ...registerField, required: true },
      { key: 'openingBalance', label: $localize`Opening balance`, type: 'money', required: true },
    ],
  },
  sections: [
    {
      title: $localize`Session`,
      rows: [
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'openedByName', label: $localize`Opened by` },
        { key: 'openedAt', label: $localize`:Column with a date|:Opened`, format: 'datetime' },
        { key: 'closedByName', label: $localize`Closed by` },
        { key: 'closedAt', label: $localize`:Column with a date|:Closed`, format: 'datetime' },
        { key: 'openingBalance', label: $localize`Opening balance`, format: 'money' },
        { key: 'expectedBalance', label: $localize`Expected by the server`, format: 'money' },
        { key: 'closingBalance', label: $localize`Closing balance`, format: 'money' },
        { key: 'difference', label: $localize`Difference`, format: 'money' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Close session`,
      icon: 'lock',
      path: 'close',
      permission: PERMISSIONS.saleCreate,
      visible: ({ status }) => status === 'OPEN',
      confirm: $localize`Count the money, then enter the balance. This cannot be undone.`,
      fields: [{ key: 'closingBalance', label: $localize`Closing balance`, type: 'money', required: true }],
    },
  ],
};

const TRANSACTIONS: ResourceDefinition<FinancialTransaction> = {
  endpoint: API_PATHS.transactions,
  title: $localize`Financial transactions`,
  singular: $localize`transaction`,
  defaultSort: 'transactionDate,desc',
  columns: [
    { key: 'transactionDate', label: $localize`Date`, format: 'datetime', sortable: true },
    { key: 'transactionType', label: $localize`Type`, format: 'code' },
    { key: 'amount', label: $localize`Amount`, format: 'money', sortable: true },
    { key: 'registerName', label: $localize`Register` },
    { key: 'description', label: $localize`Description` },
    { key: 'userName', label: $localize`User` },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    registerField,
    {
      key: 'transactionType',
      label: $localize`Transaction type`,
      type: 'select',
      options: TRANSACTION_TYPES.map((value) => ({ value, label: codeLabel(value) })),
    },
    { key: 'userName', label: $localize`User`, type: 'text' },
  ],
};

export default [
  { path: 'registers', children: resourceRoutes(REGISTERS) },
  {
    path: 'transactions',
    canMatch: [requirePermission(PERMISSIONS.reportView)],
    children: resourceRoutes(TRANSACTIONS),
  },
  { path: '', children: resourceRoutes(SESSIONS) },
] satisfies Routes;
