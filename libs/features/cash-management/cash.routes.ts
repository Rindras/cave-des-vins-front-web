import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { type CashRegister, type CashSession, type FinancialTransaction, PERMISSIONS } from '@cave/domain';
import { codeLabel, type FieldDef } from '@cave/shared';

const permission = PERMISSIONS.cashManage;
const registerField: FieldDef = {
  key: 'registerId',
  label: $localize`Cash register`,
  type: 'select',
  optionsFrom: { path: API_PATHS.cashRegisters, label: 'name' },
};

const REGISTERS: ResourceDefinition<CashRegister> = {
  endpoint: API_PATHS.cashRegisters,
  title: $localize`Cash registers`,
  singular: $localize`cash register`,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'type', label: $localize`Type`, format: 'code' },
    { key: 'balance', label: $localize`Current balance`, format: 'money' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      {
        key: 'type',
        label: $localize`Type`,
        type: 'select',
        required: true,
        options: ['CASH', 'MOBILE_MONEY', 'BANK_TRANSFER'].map((value) => ({
          value,
          label: codeLabel(value),
        })),
      },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'type', label: $localize`Type`, format: 'code' },
        { key: 'balance', label: $localize`Current balance`, format: 'money' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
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
    { key: 'openedAt', label: $localize`Opened`, format: 'datetime', sortable: true },
    { key: 'openedBy', label: $localize`Opened by` },
    { key: 'closedAt', label: $localize`Closed`, format: 'datetime' },
    { key: 'expectedBalance', label: $localize`Expected`, format: 'money' },
    { key: 'actualBalance', label: $localize`Counted`, format: 'money' },
    { key: 'difference', label: $localize`Difference`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [...DATE_RANGE_FILTERS, registerField],
  form: {
    createPermission: permission,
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
        { key: 'openedBy', label: $localize`Opened by` },
        { key: 'openedAt', label: $localize`Opened`, format: 'datetime' },
        { key: 'closedAt', label: $localize`Closed`, format: 'datetime' },
        { key: 'openingBalance', label: $localize`Opening balance`, format: 'money' },
        { key: 'expectedBalance', label: $localize`Expected balance`, format: 'money' },
        { key: 'actualBalance', label: $localize`Actual balance`, format: 'money' },
        { key: 'difference', label: $localize`Difference`, format: 'money' },
        { key: 'closingNotes', label: $localize`Closing notes` },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Close session`,
      icon: 'lock',
      path: 'close',
      permission,
      visible: ({ status }) => status === 'OPEN',
      confirm: $localize`Count the money, then enter the actual balance. The difference is calculated by the server.`,
      fields: [
        { key: 'actualBalance', label: $localize`Actual balance`, type: 'money', required: true },
        { key: 'closingNotes', label: $localize`Closing notes`, type: 'textarea' },
      ],
    },
  ],
};

const TRANSACTIONS: ResourceDefinition<FinancialTransaction> = {
  endpoint: API_PATHS.transactions,
  title: $localize`Financial transactions`,
  singular: $localize`transaction`,
  defaultSort: 'createdAt,desc',
  columns: [
    { key: 'createdAt', label: $localize`Date`, format: 'datetime', sortable: true },
    { key: 'type', label: $localize`Type`, format: 'code' },
    { key: 'amount', label: $localize`Amount`, format: 'money', sortable: true },
    { key: 'registerName', label: $localize`Register` },
    { key: 'reference', label: $localize`Reference` },
    { key: 'userName', label: $localize`User` },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    registerField,
    {
      key: 'type',
      label: $localize`Transaction type`,
      type: 'select',
      options: ['SALE', 'EXPENSE'].map((value) => ({ value, label: codeLabel(value) })),
    },
    { key: 'user', label: $localize`User`, type: 'text' },
  ],
};

export default [
  { path: 'registers', children: resourceRoutes(REGISTERS) },
  { path: 'transactions', children: resourceRoutes(TRANSACTIONS) },
  { path: '', children: resourceRoutes(SESSIONS) },
] satisfies Routes;
