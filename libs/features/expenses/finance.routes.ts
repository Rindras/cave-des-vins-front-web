import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  EXPENSE_STATUSES,
  type Expense,
  type ExpenseCategory,
  PAYMENT_METHODS,
  PERMISSIONS,
  type RecurringExpense,
} from '@cave/domain';
import { type FieldDef, codeLabel, dateOrderValidator, statusPresentation } from '@cave/shared';

const permission = PERMISSIONS.expenseCreate;
const settled = ({ status }: Expense) => status === 'PAID' || status === 'CANCELLED';
const paymentMethods = PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) }));
const categoryField: FieldDef = {
  key: 'categoryId',
  label: $localize`Category`,
  type: 'select',
  optionsFrom: { path: API_PATHS.expenseCategories, label: 'name' },
};

const requiredCategory: FieldDef = {
  ...categoryField,
  required: true,
  hint: $localize`To add one: Finance, then Categories.`,
};

/** The backend stores the address of a document, not the document itself. */
const attachmentField: FieldDef = {
  key: 'attachmentUrl',
  label: $localize`Link to the bill or receipt`,
  type: 'url',
  maxLength: 1000,
  hint: $localize`Address of the document, starting with https://`,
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
      options: EXPENSE_STATUSES.map((value) => ({
        value,
        label: statusPresentation(value).label,
      })),
    },
  ],
  form: {
    createPermission: permission,
    editable: ({ status }) => status === 'PENDING' || status === 'OVERDUE',
    validators: [dateOrderValidator('expenseDate', 'dueDate')],
    fields: [
      { key: 'description', label: $localize`Description`, type: 'text', required: true, maxLength: 500 },
      requiredCategory,
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      { key: 'expenseDate', label: $localize`Expense date`, type: 'date', required: true },
      { key: 'dueDate', label: $localize`Due date`, type: 'date' },
      attachmentField,
      { key: 'notes', label: $localize`Notes`, type: 'textarea' },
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
        { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
        { key: 'paymentDate', label: $localize`Paid on`, format: 'datetime' },
        { key: 'attachmentUrl', label: $localize`Bill or receipt`, format: 'link' },
        { key: 'notes', label: $localize`Notes` },
        { key: 'createdAt', label: $localize`Recorded on`, format: 'datetime' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Record payment`,
      icon: 'payments',
      path: 'pay',
      permission,
      visible: (expense) => !settled(expense),
      confirm: $localize`Once paid, the expense can no longer be cancelled. A cash payment is deducted from the open cash session; if none is open, it is missing from the cash balance.`,
      fields: [
        {
          key: 'paymentMethod',
          label: $localize`Payment method`,
          type: 'select',
          required: true,
          options: paymentMethods,
        },
        {
          key: 'paymentDate',
          label: $localize`Payment date`,
          type: 'date',
          hint: $localize`Today if left empty.`,
        },
      ],
    },
    {
      label: $localize`Cancel expense`,
      icon: 'cancel',
      path: 'cancel',
      permission,
      visible: (expense) => !settled(expense),
      confirm: $localize`This cannot be undone.`,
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
    { key: 'amount', label: $localize`Amount`, format: 'money' },
    { key: 'frequency', label: $localize`Frequency`, format: 'code' },
    { key: 'nextDueDate', label: $localize`Next due`, format: 'date' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    validators: [dateOrderValidator('startDate', 'endDate')],
    fields: [
      { key: 'description', label: $localize`Description`, type: 'text', required: true, maxLength: 500 },
      { ...requiredCategory, createOnly: true },
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      {
        key: 'frequency',
        label: $localize`Frequency`,
        type: 'select',
        required: true,
        createOnly: true,
        options: ['MONTHLY', 'QUARTERLY', 'YEARLY'].map((value) => ({ value, label: codeLabel(value) })),
      },
      { key: 'startDate', label: $localize`Start date`, type: 'date', required: true, createOnly: true },
      { key: 'endDate', label: $localize`End date`, type: 'date' },
      attachmentField,
    ],
  },
  sections: [
    {
      title: $localize`Schedule`,
      rows: [
        { key: 'amount', label: $localize`Amount`, format: 'money' },
        { key: 'frequency', label: $localize`Frequency`, format: 'code' },
        { key: 'startDate', label: $localize`Start date`, format: 'date' },
        { key: 'endDate', label: $localize`End date`, format: 'date' },
        { key: 'nextDueDate', label: $localize`Next due`, format: 'date' },
        { key: 'attachmentUrl', label: $localize`Bill or receipt`, format: 'link' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Deactivate`,
      icon: 'pause',
      path: 'status',
      method: 'patch',
      permission,
      visible: ({ active }) => active,
      confirm: $localize`This expense is no longer expected.`,
    },
    {
      label: $localize`Activate`,
      icon: 'play_arrow',
      path: 'status',
      method: 'patch',
      permission,
      visible: ({ active }) => !active,
      confirm: $localize`This expense is expected again.`,
    },
  ],
};

const EXPENSE_CATEGORIES: ResourceDefinition<ExpenseCategory> = {
  endpoint: API_PATHS.expenseCategories,
  title: $localize`Expense categories`,
  singular: $localize`expense category`,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'expenseType', label: $localize`Type`, format: 'code' },
    { key: 'description', label: $localize`Description` },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    updatePermission: null,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true, maxLength: 150 },
      {
        key: 'expenseType',
        label: $localize`Type`,
        type: 'select',
        required: true,
        options: ['FIXED', 'VARIABLE', 'EXCEPTIONAL'].map((value) => ({ value, label: codeLabel(value) })),
      },
      { key: 'description', label: $localize`Description`, type: 'textarea', maxLength: 500 },
    ],
  },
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
