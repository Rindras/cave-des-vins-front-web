import type { Routes } from '@angular/router';
import { API_PATHS, UPLOAD_TYPES } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  type Category,
  type Expense,
  PAYMENT_METHODS,
  PERMISSIONS,
  type RecurringExpense,
} from '@cave/domain';
import { type FieldDef, codeLabel, dateOrderValidator, statusPresentation } from '@cave/shared';

const permission = PERMISSIONS.financeManage;
const paymentMethods = PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) }));
const categoryField: FieldDef = {
  key: 'categoryId',
  label: $localize`Category`,
  type: 'select',
  optionsFrom: { path: API_PATHS.expenseCategories, label: 'name' },
};

const EXPENSES: ResourceDefinition<Expense> = {
  endpoint: API_PATHS.expenses,
  title: $localize`Expenses`,
  singular: $localize`expense`,
  searchable: true,
  defaultSort: 'expenseDate,desc',
  heading: ({ expenseNumber }) => expenseNumber,
  columns: [
    { key: 'expenseNumber', label: $localize`Number`, sortable: true },
    { key: 'description', label: $localize`Description` },
    { key: 'categoryName', label: $localize`Category` },
    { key: 'amount', label: $localize`Amount`, format: 'money', sortable: true },
    { key: 'expenseDate', label: $localize`Date`, format: 'date', sortable: true },
    { key: 'dueDate', label: $localize`Due date`, format: 'date', sortable: true },
    { key: 'status', label: $localize`Payment`, format: 'status' },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    categoryField,
    {
      key: 'status',
      label: $localize`Payment status`,
      type: 'select',
      options: ['UNPAID', 'OVERDUE', 'PAID'].map((value) => ({
        value,
        label: statusPresentation(value).label,
      })),
    },
    {
      key: 'recurring',
      label: $localize`Expense type`,
      type: 'select',
      options: [
        { value: 'true', label: $localize`Recurring` },
        { value: 'false', label: $localize`One-off` },
      ],
    },
  ],
  form: {
    createPermission: permission,
    editable: ({ status }) => status !== 'PAID',
    validators: [dateOrderValidator('expenseDate', 'dueDate')],
    fields: [
      { key: 'description', label: $localize`Description`, type: 'text', required: true },
      { ...categoryField, required: true },
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      { key: 'expenseDate', label: $localize`Expense date`, type: 'date', required: true },
      { key: 'dueDate', label: $localize`Due date`, type: 'date' },
      { key: 'paymentMethod', label: $localize`Payment method`, type: 'select', options: paymentMethods },
      { key: 'notes', label: $localize`Notes`, type: 'textarea' },
      { key: 'attachment', label: $localize`Attachment`, type: 'file', accept: UPLOAD_TYPES.document },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'description', label: $localize`Description` },
        { key: 'categoryName', label: $localize`Category` },
        { key: 'amount', label: $localize`Amount`, format: 'money' },
        { key: 'expenseDate', label: $localize`Expense date`, format: 'date' },
        { key: 'dueDate', label: $localize`Due date`, format: 'date' },
        { key: 'status', label: $localize`Payment`, format: 'status' },
        { key: 'attachmentName', label: $localize`Supporting document` },
        { key: 'notes', label: $localize`Notes` },
      ],
    },
  ],
  related: [
    {
      title: $localize`Payment history`,
      path: ({ id }) => `${API_PATHS.expenses}/${id}/payments`,
      columns: [
        { key: 'paidAt', label: $localize`Date`, format: 'datetime' },
        { key: 'amount', label: $localize`Amount`, format: 'money' },
        { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
        { key: 'userName', label: $localize`User` },
      ],
    },
    {
      title: $localize`Audit history`,
      permission: PERMISSIONS.auditView,
      path: ({ id }) => `${API_PATHS.expenses}/${id}/audit`,
      columns: [
        { key: 'serverTimestamp', label: $localize`Date`, format: 'datetime' },
        { key: 'userName', label: $localize`User` },
        { key: 'action', label: $localize`Action`, format: 'code' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Record payment`,
      icon: 'payments',
      path: 'pay',
      permission,
      visible: ({ status }) => status !== 'PAID',
      confirm: $localize`Once paid, the expense can no longer be changed.`,
      fields: [
        {
          key: 'paymentMethod',
          label: $localize`Payment method`,
          type: 'select',
          required: true,
          options: paymentMethods,
        },
        {
          key: 'registerId',
          label: $localize`Cash register`,
          type: 'select',
          optionsFrom: { path: API_PATHS.cashRegisters, label: 'name' },
        },
      ],
    },
  ],
};

const RECURRING: ResourceDefinition<RecurringExpense> = {
  endpoint: API_PATHS.recurringExpenses,
  title: $localize`Recurring expenses`,
  singular: $localize`recurring expense`,
  heading: ({ description }) => description,
  columns: [
    { key: 'description', label: $localize`Description` },
    { key: 'categoryName', label: $localize`Category` },
    { key: 'expectedAmount', label: $localize`Expected amount`, format: 'money' },
    { key: 'frequency', label: $localize`Frequency`, format: 'code' },
    { key: 'nextDueDate', label: $localize`Next due`, format: 'date' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    validators: [dateOrderValidator('startDate', 'endDate')],
    fields: [
      { key: 'description', label: $localize`Description`, type: 'text', required: true },
      { ...categoryField, required: true },
      { key: 'expectedAmount', label: $localize`Expected amount`, type: 'money', required: true, min: 1 },
      {
        key: 'frequency',
        label: $localize`Frequency`,
        type: 'select',
        required: true,
        options: ['MONTHLY', 'QUARTERLY', 'YEARLY'].map((value) => ({ value, label: codeLabel(value) })),
      },
      { key: 'startDate', label: $localize`Start date`, type: 'date', required: true },
      { key: 'endDate', label: $localize`End date`, type: 'date' },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`Schedule`,
      rows: [
        { key: 'expectedAmount', label: $localize`Expected amount`, format: 'money' },
        { key: 'frequency', label: $localize`Frequency`, format: 'code' },
        { key: 'startDate', label: $localize`Start date`, format: 'date' },
        { key: 'endDate', label: $localize`End date`, format: 'date' },
        { key: 'nextDueDate', label: $localize`Next due`, format: 'date' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Generated expenses`,
      path: ({ id }) => `${API_PATHS.recurringExpenses}/${id}/expenses`,
      columns: EXPENSES.columns,
    },
  ],
};

const EXPENSE_CATEGORIES: ResourceDefinition<Category> = {
  endpoint: API_PATHS.expenseCategories,
  title: $localize`Expense categories`,
  singular: $localize`expense category`,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [{ key: 'active', label: $localize`Status`, format: 'status' }],
    },
  ],
};

export default [
  {
    path: '',
    pathMatch: 'full',
    title: $localize`Finance`,
    loadComponent: () => import('./finance-dashboard.page').then((module) => module.FinanceDashboardPage),
  },
  { path: 'expenses', children: resourceRoutes(EXPENSES) },
  { path: 'recurring', children: resourceRoutes(RECURRING) },
  { path: 'categories', children: resourceRoutes(EXPENSE_CATEGORIES) },
] satisfies Routes;
