import type { Routes } from '@angular/router';
import { API_PATHS, requirePermission } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type Product, type StockMovement, stockStatus } from '@cave/domain';
import { codeLabel, statusPresentation } from '@cave/shared';

const ADJUSTMENT_TYPES = ['INCREASE', 'DECREASE', 'DAMAGE', 'CUSTOMER_RETURN'].map((value) => ({
  value,
  label: codeLabel(value),
}));

const MOVEMENT_TYPES = [
  'SALE',
  'SALE_CANCELLATION',
  'PURCHASE_RECEIPT',
  'INVENTORY_ADJUSTMENT',
  'MANUAL_ADJUSTMENT',
  'DAMAGE',
  'CUSTOMER_RETURN',
];

const STOCK: ResourceDefinition<Product> = {
  endpoint: API_PATHS.stock,
  title: $localize`Stock`,
  singular: $localize`stock`,
  searchable: true,
  defaultSort: 'name,asc',
  createLabel: $localize`Adjust stock`,
  createLink: { route: 'movements/new', permission: PERMISSIONS.stockAdjust },
  columns: [
    { key: 'name', label: $localize`Product`, sortable: true },
    { key: 'availableStock', label: $localize`Current quantity`, format: 'number', sortable: true },
    { key: 'minimumStock', label: $localize`Minimum quantity`, format: 'number' },
    { key: 'stockStatus', label: $localize`Status`, format: 'status', value: stockStatus },
    { key: 'lastMovementAt', label: $localize`Last movement`, format: 'datetime' },
  ],
  filters: [
    {
      key: 'stockStatus',
      label: $localize`Status`,
      type: 'select',
      options: ['AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK'].map((value) => ({
        value,
        label: statusPresentation(value).label,
      })),
    },
  ],
};

const MOVEMENTS: ResourceDefinition<StockMovement> = {
  endpoint: API_PATHS.stockMovements,
  title: $localize`Stock movements`,
  singular: $localize`stock adjustment`,
  createLabel: $localize`Adjust stock`,
  defaultSort: 'movementDate,desc',
  affectsCatalogue: true,
  columns: [
    { key: 'productName', label: $localize`Product` },
    { key: 'movementType', label: $localize`Type`, format: 'code' },
    { key: 'quantity', label: $localize`Quantity`, format: 'number' },
    { key: 'quantityBefore', label: $localize`Previous stock`, format: 'number' },
    { key: 'quantityAfter', label: $localize`New stock`, format: 'number' },
    { key: 'movementDate', label: $localize`Date`, format: 'datetime', sortable: true },
    { key: 'userName', label: $localize`User` },
    { key: 'reason', label: $localize`Reason` },
  ],
  filters: [
    ...DATE_RANGE_FILTERS,
    {
      key: 'movementType',
      label: $localize`Type`,
      type: 'select',
      options: MOVEMENT_TYPES.map((value) => ({ value, label: codeLabel(value) })),
    },
  ],
  form: {
    createPath: API_PATHS.stockAdjustments,
    createPermission: PERMISSIONS.stockAdjust,
    updatePermission: null,
    fields: [
      {
        key: 'productId',
        label: $localize`Product`,
        type: 'select',
        required: true,
        optionsFrom: { path: API_PATHS.products, label: 'name' },
      },
      {
        key: 'movementType',
        label: $localize`Adjustment type`,
        type: 'select',
        required: true,
        options: ADJUSTMENT_TYPES,
      },
      {
        key: 'quantity',
        label: $localize`Quantity`,
        type: 'number',
        required: true,
        min: 1,
      },
      { key: 'reason', label: $localize`Reason`, type: 'textarea', required: true },
    ],
  },
};

export default [
  { path: 'movements', children: resourceRoutes(MOVEMENTS) },
  { path: '', canMatch: [requirePermission(PERMISSIONS.stockView)], children: resourceRoutes(STOCK) },
] satisfies Routes;
