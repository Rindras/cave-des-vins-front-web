import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type PurchaseOrder } from '@cave/domain';
import { statusPresentation } from '@cave/shared';

const permission = PERMISSIONS.purchaseManage;
const receivable = ({ status }: PurchaseOrder) => status === 'ORDERED' || status === 'PARTIALLY_RECEIVED';

const PURCHASES: ResourceDefinition<PurchaseOrder> = {
  endpoint: API_PATHS.purchaseOrders,
  title: $localize`Purchase orders`,
  singular: $localize`purchase order`,
  searchable: true,
  defaultSort: 'orderDate,desc',
  createLink: { route: 'new', permission },
  heading: ({ orderNumber }) => orderNumber,
  columns: [
    { key: 'orderNumber', label: $localize`Number`, sortable: true },
    { key: 'supplierName', label: $localize`Supplier` },
    { key: 'orderDate', label: $localize`Order date`, format: 'date', sortable: true },
    { key: 'expectedDate', label: $localize`Expected delivery`, format: 'date' },
    { key: 'total', label: $localize`Total`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    {
      key: 'status',
      label: $localize`Status`,
      type: 'select',
      options: ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'].map((value) => ({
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
        { key: 'expectedDate', label: $localize`Expected delivery`, format: 'date' },
        { key: 'total', label: $localize`Total`, format: 'money' },
        { key: 'status', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Products`,
      rows: ({ items }) => items.map((item) => ({ ...item, id: item.productId })),
      columns: [
        { key: 'productName', label: $localize`Product` },
        { key: 'quantity', label: $localize`Ordered`, format: 'number' },
        { key: 'receivedQuantity', label: $localize`Received`, format: 'number' },
        { key: 'unitPrice', label: $localize`Unit price`, format: 'money' },
      ],
    },
  ],
  links: [
    {
      label: $localize`Receive merchandise`,
      icon: 'inventory',
      route: 'receive',
      permission,
      visible: receivable,
    },
  ],
};

export default resourceRoutes(PURCHASES, [
  {
    path: 'new',
    title: $localize`New purchase order`,
    loadComponent: () => import('./purchase-form.page').then((module) => module.PurchaseFormPage),
  },
  {
    path: ':id/receive',
    title: $localize`Receive merchandise`,
    loadComponent: () => import('./reception.page').then((module) => module.ReceptionPage),
  },
]) satisfies Routes;
