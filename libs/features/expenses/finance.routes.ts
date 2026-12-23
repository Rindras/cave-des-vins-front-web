import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceAction, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  EXPENSE_STATUSES,
  type Expense,
  type ExpenseCategory,
  PERMISSIONS,
  type RecurringExpense,
  displayDate,
  isUnpaid,
  nextPayment,
} from '@cave/domain';
import { type FieldDef, codeLabel, dateOrderValidator, statusPresentation } from '@cave/shared';
import { PAYMENT_WARNING, paymentFields, paymentTarget } from './expense-payment';

const permission = PERMISSIONS.expenseCreate;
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

/** The backend refuses any change, the bill included, once a payment is recorded. */
const changeable = (expense: Expense) => isUnpaid(expense) && expense.paidAmount === 0;

const EXPENSES: ResourceDefinition<Expense> = {
  endpoint: API_PATHS.expenses,
  title: $localize`Expenses`,
  singular: $localize`expense`,
  searchable: true,
  defaultSort: 'expenseDate,desc',
  heading: ({ expenseNumber }) => expenseNumber,
  document: { current: ({ attachmentUrl }) => attachmentUrl, permission, visible: changeable },
  columns: [
    { key: 'expenseNumber', label: $localize`Number`, sortable: true },
    { key: 'description', label: $localize`Description` },
    { key: 'categoryName', label: $localize`Category` },
    { key: 'amount', label: $localize`Amount`, format: 'money', sortable: true },
    { key: 'remainingAmount', label: $localize`Remaining`, format: 'money', sortable: true },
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
    editable: changeable,
    validators: [dateOrderValidator('expenseDate', 'dueDate')],
    fields: [
      { key: 'description', label: $localize`Description`, type: 'text', required: true, maxLength: 500 },
      requiredCategory,
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      { key: 'expenseDate', label: $localize`Expense date`, type: 'date', required: true },
      { key: 'dueDate', label: $localize`Due date`, type: 'date' },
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
        { key: 'paidAmount', label: $localize`Already paid`, format: 'money' },
        { key: 'remainingAmount', label: $localize`Remaining`, format: 'money' },
        { key: 'expenseDate', label: $localize`Expense date`, format: 'date' },
        { key: 'dueDate', label: $localize`Due date`, format: 'date' },
        { key: 'status', label: $localize`Payment`, format: 'status' },
        { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
        { key: 'paymentDate', label: $localize`Last payment on`, format: 'datetime' },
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
      visible: isUnpaid,
      confirm: PAYMENT_WARNING,
      fields: paymentFields,
    },
    {
      label: $localize`Cancel expense`,
      icon: 'cancel',
      path: 'cancel',
      permission,
      visible: changeable,
      confirm: $localize`This cannot be undone.`,
    },
    {
      label: $localize`Cancel expense`,
      icon: 'cancel',
      path: 'cancel',
      permission,
      visible: (expense) => isUnpaid(expense) && expense.paidAmount > 0,
      confirm: $localize`Part of this expense is already paid. Cancelling does not put that money back in the cash register, and removes the whole expense from the results. This cannot be undone.`,
    },
  ],
};

/** Pays what is due, the oldest first, or the next occurrence before its date: never both at once. */
const recurringPayment = (inAdvance: boolean): ResourceAction<RecurringExpense> => ({
  label: inAdvance ? $localize`Pay in advance` : $localize`Mark as paid`,
  icon: 'payments',
  path: 'pay',
  permission,
  visible: (series) => {
    const payment = nextPayment(series);
    return payment !== undefined && (payment.status === 'UPCOMING') === inAdvance;
  },
  target: (series) => {
    const payment = nextPayment(series);
    return payment ? paymentTarget(payment) : '';
  },
  confirm: (series) => {
    const date = displayDate(nextPayment(series)?.expenseDate ?? '');
    return $localize`Expense of ${date}:date:.` + ` ${PAYMENT_WARNING}`;
  },
  fields: (series) => {
    const payment = nextPayment(series);
    return payment ? paymentFields(payment) : [];
  },
});

const RECURRING: ResourceDefinition<RecurringExpense> = {
  endpoint: API_PATHS.recurringExpenses,
  title: $localize`Recurring expenses`,
  singular: $localize`recurring expense`,
  heading: ({ description }) => description,
  document: { current: ({ attachmentUrl }) => attachmentUrl, permission },
  columns: [
    { key: 'description', label: $localize`Description` },
    { key: 'categoryName', label: $localize`Category` },
    { key: 'amount', label: $localize`Amount`, format: 'money' },
    { key: 'frequency', label: $localize`Frequency`, format: 'code' },
    { key: 'currentDeadline', label: $localize`Pay by`, format: 'date' },
    { key: 'nextDueDate', label: $localize`Next occurrence`, format: 'date' },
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
      {
        key: 'startDate',
        label: $localize`First occurrence`,
        type: 'date',
        required: true,
        fixedAfterCreation: true,
        hint: $localize`Then repeated until you deactivate it.`,
      },
      {
        key: 'endDate',
        label: $localize`First payment deadline`,
        type: 'date',
        hint: $localize`The next ones get the same number of days.`,
      },
    ],
  },
  sections: [
    {
      title: $localize`Schedule`,
      rows: [
        { key: 'amount', label: $localize`Amount`, format: 'money' },
        { key: 'frequency', label: $localize`Frequency`, format: 'code' },
        { key: 'startDate', label: $localize`First occurrence`, format: 'date' },
        { key: 'endDate', label: $localize`First payment deadline`, format: 'date' },
        { key: 'paymentDays', label: $localize`Days to pay`, format: 'number' },
        { key: 'currentDeadline', label: $localize`Pay by`, format: 'date' },
        { key: 'nextDueDate', label: $localize`Next occurrence`, format: 'date' },
        { key: 'attachmentUrl', label: $localize`Bill or receipt`, format: 'link' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Payments`,
      rows: ({ expenses = [] }) => expenses,
      columns: [
        { key: 'expenseNumber', label: $localize`Number` },
        { key: 'expenseDate', label: $localize`Date`, format: 'date' },
        { key: 'dueDate', label: $localize`Pay by`, format: 'date' },
        { key: 'amount', label: $localize`Amount`, format: 'money' },
        { key: 'remainingAmount', label: $localize`Remaining`, format: 'money' },
        { key: 'status', label: $localize`Payment`, format: 'status' },
      ],
      empty: $localize`No payment yet.`,
    },
  ],
  actions: [
    recurringPayment(false),
    recurringPayment(true),
    {
      label: $localize`Deactivate`,
      icon: 'pause',
      path: 'status',
      method: 'patch',
      permission,
      visible: ({ active }) => active,
      confirm: $localize`No new expense is created until you activate it again.`,
    },
    {
      label: $localize`Activate`,
      icon: 'play_arrow',
      path: 'status',
      method: 'patch',
      permission,
      visible: ({ active }) => !active,
      confirm: $localize`Expenses are created again at each occurrence, including those missed in the meantime.`,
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
