import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type SalaryPayment, type SalaryRecord, displayDate } from '@cave/domain';
import { type FieldDef, statusPresentation } from '@cave/shared';

const permission = PERMISSIONS.payrollManage;
const employeeField: FieldDef = {
  key: 'employeeId',
  label: $localize`Employee`,
  type: 'select',
  optionsFrom: { path: API_PATHS.employees, label: 'fullName' },
};

const SALARIES: ResourceDefinition<SalaryRecord> = {
  endpoint: API_PATHS.salaryRecords,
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
  heading: ({ employeeName, period }) => `${employeeName} – ${displayDate(period)}`,
  columns: [
    { key: 'employeeName', label: $localize`Employee` },
    { key: 'period', label: $localize`Period`, format: 'date', sortable: true },
    { key: 'baseAmount', label: $localize`Base salary`, format: 'money' },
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
      options: ['PENDING', 'PAID', 'CANCELLED'].map((value) => ({
        value,
        label: statusPresentation(value).label,
      })),
    },
  ],
  sections: [
    {
      title: $localize`Payment receipt`,
      rows: [
        { key: 'employeeName', label: $localize`Employee` },
        { key: 'period', label: $localize`Period`, format: 'date' },
        { key: 'baseAmount', label: $localize`Base salary`, format: 'money' },
        { key: 'bonuses', label: $localize`Bonuses`, format: 'money' },
        { key: 'deductions', label: $localize`Deductions`, format: 'money' },
        { key: 'netAmount', label: $localize`Net amount`, format: 'money' },
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
        { key: 'paymentDate', label: $localize`Paid on`, format: 'date' },
        { key: 'notes', label: $localize`Notes` },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Confirm payment`,
      icon: 'payments',
      path: 'pay',
      permission,
      visible: ({ status }) => status === 'PENDING',
      confirm: $localize`The salary is recorded as paid today. This cannot be undone.`,
    },
  ],
};

export default [
  {
    path: '',
    pathMatch: 'full',
    title: $localize`Payroll`,
    loadComponent: () => import('./payroll-dashboard.page').then((module) => module.PayrollDashboardPage),
  },
  { path: 'salaries', children: resourceRoutes(SALARIES) },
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
