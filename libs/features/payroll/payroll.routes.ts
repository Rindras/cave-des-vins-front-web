import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  type ManagerRemuneration,
  PERMISSIONS,
  type SalaryConfiguration,
  type SalaryPayment,
} from '@cave/domain';
import { type FieldDef, codeLabel, statusPresentation } from '@cave/shared';

const permission = PERMISSIONS.payrollManage;
const employeeField: FieldDef = {
  key: 'employeeId',
  label: $localize`Employee`,
  type: 'select',
  optionsFrom: { path: API_PATHS.employees, label: 'fullName' },
};

const SALARIES: ResourceDefinition<SalaryConfiguration> = {
  endpoint: API_PATHS.salaries,
  title: $localize`Employee salaries`,
  singular: $localize`salary`,
  heading: ({ employeeName }) => employeeName,
  columns: [
    { key: 'employeeName', label: $localize`Employee` },
    { key: 'baseSalary', label: $localize`Base salary`, format: 'money' },
    { key: 'effectiveFrom', label: $localize`Effective from`, format: 'date' },
  ],
  form: {
    createPermission: permission,
    // A change is a new entry, so the salary history stays intact.
    updatePermission: null,
    fields: [
      { ...employeeField, required: true },
      { key: 'baseSalary', label: $localize`Base salary`, type: 'money', required: true, min: 1 },
      { key: 'effectiveFrom', label: $localize`Effective from`, type: 'date', required: true },
    ],
  },
};

const PAYMENTS: ResourceDefinition<SalaryPayment> = {
  endpoint: API_PATHS.salaryPayments,
  title: $localize`Salary payments`,
  singular: $localize`salary payment`,
  createLink: { route: 'new', permission },
  defaultSort: 'period,desc',
  heading: ({ employeeName, period }) => `${employeeName} – ${period}`,
  columns: [
    { key: 'employeeName', label: $localize`Employee` },
    { key: 'period', label: $localize`Period`, sortable: true },
    { key: 'baseSalary', label: $localize`Base salary`, format: 'money' },
    { key: 'bonuses', label: $localize`Bonuses`, format: 'money' },
    { key: 'deductions', label: $localize`Deductions`, format: 'money' },
    { key: 'netAmount', label: $localize`Net amount`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [
    employeeField,
    {
      key: 'status',
      label: $localize`Status`,
      type: 'select',
      options: ['PENDING', 'PAID'].map((value) => ({ value, label: statusPresentation(value).label })),
    },
  ],
  sections: [
    {
      title: $localize`Payment receipt`,
      rows: [
        { key: 'employeeName', label: $localize`Employee` },
        { key: 'period', label: $localize`Period` },
        { key: 'baseSalary', label: $localize`Base salary`, format: 'money' },
        { key: 'bonuses', label: $localize`Bonuses`, format: 'money' },
        { key: 'deductions', label: $localize`Deductions`, format: 'money' },
        { key: 'netAmount', label: $localize`Net amount`, format: 'money' },
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'paidAt', label: $localize`Paid on`, format: 'datetime' },
      ],
    },
  ],
};

const MANAGER_REMUNERATION: ResourceDefinition<ManagerRemuneration> = {
  endpoint: API_PATHS.managerRemuneration,
  title: $localize`Manager remuneration`,
  singular: $localize`remuneration`,
  defaultSort: 'date,desc',
  columns: [
    { key: 'date', label: $localize`Date`, format: 'date', sortable: true },
    { key: 'type', label: $localize`Type`, format: 'code' },
    { key: 'amount', label: $localize`Amount`, format: 'money' },
    { key: 'reference', label: $localize`Reference` },
    { key: 'notes', label: $localize`Notes` },
  ],
  filters: DATE_RANGE_FILTERS,
  form: {
    createPermission: permission,
    updatePermission: null,
    fields: [
      {
        key: 'type',
        label: $localize`Type`,
        type: 'select',
        required: true,
        hint: $localize`Profit shares are recorded under Partnership`,
        options: ['MANAGER_SALARY', 'PERSONAL_WITHDRAWAL'].map((value) => ({
          value,
          label: codeLabel(value),
        })),
      },
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      { key: 'date', label: $localize`Date`, type: 'date', required: true },
      { key: 'reference', label: $localize`Reference`, type: 'text' },
      { key: 'notes', label: $localize`Notes`, type: 'textarea' },
    ],
  },
};

export default [
  {
    path: '',
    pathMatch: 'full',
    title: $localize`Payroll`,
    loadComponent: () => import('./payroll-dashboard.page').then((module) => module.PayrollDashboardPage),
  },
  { path: 'salaries', children: resourceRoutes(SALARIES) },
  { path: 'manager', children: resourceRoutes(MANAGER_REMUNERATION) },
  {
    path: 'payments',
    children: resourceRoutes(PAYMENTS, [
      {
        path: 'new',
        title: $localize`New salary payment`,
        loadComponent: () => import('./salary-payment.page').then((module) => module.SalaryPaymentPage),
      },
    ]),
  },
] satisfies Routes;
