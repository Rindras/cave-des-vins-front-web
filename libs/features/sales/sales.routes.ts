import type { Routes } from '@angular/router';
import { API_PATHS, requireConnection, requirePermission } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PAYMENT_METHODS, PERMISSIONS, type Sale } from '@cave/domain';
import { codeLabel, statusPresentation } from '@cave/shared';

const SALES: ResourceDefinition<Sale> = {
  endpoint: API_PATHS.sales,
  title: $localize`Sales history`,
  singular: $localize`sale`,
  searchable: true,
  defaultSort: 'createdAt,desc',
  createLink: { route: 'pos', permission: PERMISSIONS.saleCreate },
  heading: ({ saleNumber }) => saleNumber,
  columns: [
    { key: 'saleNumber', label: $localize`Number`, sortable: true },
    { key: 'createdAt', label: $localize`Date`, format: 'datetime', sortable: true },
    { key: 'cashierName', label: $localize`Cashier` },
    { key: 'total', label: $localize`Total`, format: 'money', sortable: true },
    { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
    { key: 'syncStatus', label: $localize`Synchronization`, format: 'status' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    { key: 'cashier', label: $localize`Employee`, type: 'text' },
    {
      key: 'paymentMethod',
      label: $localize`Payment method`,
      type: 'select',
      options: PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) })),
    },
    {
      key: 'status',
      label: $localize`Status`,
      type: 'select',
      options: ['COMPLETED', 'CANCELLED'].map((value) => ({ value, label: statusPresentation(value).label })),
    },
  ],
  sections: [
    {
      title: $localize`Sale`,
      rows: [
        { key: 'createdAt', label: $localize`Date`, format: 'datetime' },
        { key: 'cashierName', label: $localize`Cashier` },
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'cancellationReason', label: $localize`Cancellation reason` },
      ],
    },
    {
      title: $localize`Payment`,
      rows: [
        { key: 'total', label: $localize`Total`, format: 'money' },
        { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
        { key: 'amountReceived', label: $localize`Amount received`, format: 'money' },
        { key: 'changeDue', label: $localize`Change`, format: 'money' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Products`,
      rows: ({ items }) => items.map((item) => ({ ...item, id: item.productId })),
      columns: [
        { key: 'productName', label: $localize`Product` },
        { key: 'quantity', label: $localize`Quantity`, format: 'number' },
        { key: 'unitPrice', label: $localize`Unit price`, format: 'money' },
        { key: 'discount', label: $localize`Discount`, format: 'money' },
        { key: 'subtotal', label: $localize`Subtotal`, format: 'money' },
      ],
    },
    {
      title: $localize`Audit history`,
      permission: PERMISSIONS.auditView,
      path: ({ id }) => `${API_PATHS.sales}/${id}/audit`,
      columns: [
        { key: 'serverTimestamp', label: $localize`Date`, format: 'datetime' },
        { key: 'userName', label: $localize`User` },
        { key: 'action', label: $localize`Action`, format: 'code' },
      ],
    },
  ],
  links: [
    {
      label: $localize`Receipt`,
      icon: 'receipt_long',
      route: 'receipt',
      permission: PERMISSIONS.saleView,
    },
  ],
  actions: [
    {
      label: $localize`Cancel sale`,
      icon: 'cancel',
      path: 'cancel',
      permission: PERMISSIONS.saleCancel,
      visible: ({ status }) => status === 'COMPLETED',
      confirm: $localize`The products go back into stock. This cannot be undone.`,
      fields: [{ key: 'reason', label: $localize`Reason`, type: 'textarea', required: true }],
    },
  ],
};

export default [
  {
    path: 'pos',
    title: $localize`Point of sale`,
    canMatch: [requirePermission(PERMISSIONS.saleCreate)],
    loadComponent: () => import('./pos.page').then((module) => module.PosPage),
  },
  {
    path: 'device',
    title: $localize`Sales on this device`,
    loadComponent: () => import('./device-sales.page').then((module) => module.DeviceSalesPage),
  },
  {
    path: ':id/receipt',
    title: $localize`Receipt`,
    loadComponent: () => import('./receipt.page').then((module) => module.ReceiptPage),
  },
  {
    path: '',
    canMatch: [requireConnection, requirePermission(PERMISSIONS.saleView)],
    children: resourceRoutes(SALES),
  },
] satisfies Routes;
