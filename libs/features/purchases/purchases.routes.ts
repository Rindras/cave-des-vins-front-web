import type { Routes } from '@angular/router';
import { API_PATHS, requireConnection, requirePermission } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, PURCHASE_ORDER_STATUSES, type PurchaseOrder } from '@cave/domain';
import { statusPresentation } from '@cave/shared';

const receivable = ({ status }: PurchaseOrder) => status === 'CONFIRMED' || status === 'PARTIALLY_RECEIVED';

const PURCHASES: ResourceDefinition<PurchaseOrder> = {
  endpoint: API_PATHS.purchases,
  title: $localize`Purchase orders`,
  singular: $localize`purchase order`,
  searchable: true,
  defaultSort: 'orderDate,desc',
  createLink: { route: 'new', permission: PERMISSIONS.productCreate },
  heading: ({ orderNumber }) => orderNumber,
  columns: [
    { key: 'orderNumber', label: $localize`Number`, sortable: true },
    { key: 'supplierName', label: $localize`Supplier` },
    { key: 'orderDate', label: $localize`Order date`, format: 'date', sortable: true },
    { key: 'expectedDeliveryDate', label: $localize`Expected delivery`, format: 'date' },
    { key: 'totalAmount', label: $localize`Total`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    {
      key: 'status',
      label: $localize`Status`,
      type: 'select',
      options: PURCHASE_ORDER_STATUSES.map((value) => ({
        value,
        label: statusPresentation(value).label,
      })),
    },
  ],
  sections: [
    {
      title: $localize`Order`,
      rows: [
        { key: 'supplierName', label: $localize`Supplier` },
        { key: 'orderDate', label: $localize`Order date`, format: 'date' },
        { key: 'expectedDeliveryDate', label: $localize`Expected delivery`, format: 'date' },
        { key: 'totalAmount', label: $localize`Total`, format: 'money' },
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'notes', label: $localize`Notes` },
      ],
    },
  ],
  related: [
    {
      title: $localize`Products`,
      rows: ({ items }) => items,
      columns: [
        { key: 'productName', label: $localize`Product` },
        { key: 'orderedQuantity', label: $localize`Ordered`, format: 'number' },
        { key: 'receivedQuantity', label: $localize`Received`, format: 'number' },
        { key: 'unitPurchasePrice', label: $localize`Unit price`, format: 'money' },
        { key: 'totalAmount', label: $localize`Total`, format: 'money' },
      ],
    },
  ],
  links: [
    {
      label: $localize`Receive merchandise`,
      icon: 'inventory',
      route: 'receive',
      permission: PERMISSIONS.stockAdjust,
      visible: receivable,
    },
  ],
  actions: [
    {
      label: $localize`Confirm order`,
      icon: 'task_alt',
      path: 'confirm',
      permission: PERMISSIONS.productCreate,
      visible: ({ status }) => status === 'DRAFT',
      confirm: $localize`The merchandise can be received once the order is confirmed.`,
    },
    {
      label: $localize`Cancel order`,
      icon: 'cancel',
      path: 'cancel',
      permission: PERMISSIONS.productUpdate,
      visible: ({ status }) => status === 'DRAFT' || status === 'CONFIRMED',
      confirm: $localize`This cannot be undone.`,
    },
  ],
};

export default resourceRoutes(PURCHASES, [
  {
    path: 'new',
    canMatch: [requireConnection, requirePermission(PERMISSIONS.productCreate)],
    title: $localize`New purchase order`,
    loadComponent: () => import('./purchase-form.page').then((module) => module.PurchaseFormPage),
  },
  {
    path: ':id/receive',
    canMatch: [requirePermission(PERMISSIONS.stockAdjust)],
    title: $localize`Receive merchandise`,
    loadComponent: () => import('./reception.page').then((module) => module.ReceptionPage),
  },
]) satisfies Routes;
