import type { Routes } from '@angular/router';
import { API_PATHS, requireConnection } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  type InventoryItem,
  type InventorySession,
  PERMISSIONS,
  discrepancy,
  summarizeInventory,
} from '@cave/domain';

const summaryRow = (key: keyof ReturnType<typeof summarizeInventory>, label: string) => ({
  key,
  label,
  format: 'number' as const,
  value: ({ items }: InventorySession) => summarizeInventory(items)[key],
});

const SUBMITTED: ResourceDefinition<InventorySession> = {
  endpoint: API_PATHS.inventories,
  title: $localize`Submitted inventories`,
  singular: $localize`inventory`,
  defaultSort: 'createdAt,desc',
  affectsCatalogue: true,
  heading: ({ inventoryNumber }) => inventoryNumber,
  columns: [
    { key: 'inventoryNumber', label: $localize`Number` },
    { key: 'createdAt', label: $localize`Created`, format: 'datetime', sortable: true },
    { key: 'createdBy', label: $localize`Created by` },
    summaryRow('counted', $localize`Products counted`),
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  sections: [
    {
      title: $localize`Summary`,
      rows: [
        { key: 'status', label: $localize`Status`, format: 'status' },
        summaryRow('totalProducts', $localize`Total products`),
        summaryRow('matching', $localize`Without difference`),
        summaryRow('shortages', $localize`With shortage`),
        summaryRow('surpluses', $localize`With surplus`),
        summaryRow('totalAdjustment', $localize`Total adjustment`),
      ],
    },
  ],
  related: [
    {
      title: $localize`Products`,
      rows: ({ items }) => items.map((item) => ({ ...item, id: item.productId })),
      columns: [
        { key: 'productName', label: $localize`Product` },
        { key: 'theoreticalQuantity', label: $localize`Expected`, format: 'number' },
        { key: 'physicalQuantity', label: $localize`Counted`, format: 'number' },
        {
          key: 'difference',
          label: $localize`Difference`,
          format: 'number',
          value: (item: InventoryItem) => discrepancy(item),
        },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Validate inventory`,
      icon: 'task_alt',
      path: 'validate',
      permission: PERMISSIONS.inventoryManage,
      visible: ({ status }) => status === 'SUBMITTED',
      confirm: $localize`Stock is replaced by the counted quantities, even for products sold or received since the count: check that nothing moved in between. This cannot be undone.`,
    },
    {
      label: $localize`Cancel inventory`,
      icon: 'cancel',
      path: 'cancel',
      permission: PERMISSIONS.inventoryManage,
      visible: ({ status }) => status === 'DRAFT' || status === 'SUBMITTED',
      confirm: $localize`Stock stays as it is, and the count is abandoned.`,
    },
  ],
};

export default [
  { path: 'history', canMatch: [requireConnection], children: resourceRoutes(SUBMITTED) },
  {
    path: '',
    pathMatch: 'full',
    title: $localize`Inventory`,
    loadComponent: () => import('./inventory-list.page').then((module) => module.InventoryListPage),
  },
  {
    path: ':id/count',
    title: $localize`Inventory count`,
    loadComponent: () => import('./inventory-count.page').then((module) => module.InventoryCountPage),
  },
] satisfies Routes;
