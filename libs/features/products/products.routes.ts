import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type Product, stockStatus } from '@cave/domain';

/** The backend sends purchase prices to everyone; they are only shown to those who manage products. */
const PURCHASE_PRICE = PERMISSIONS.productUpdate;

const PRODUCTS: ResourceDefinition<Product> = {
  endpoint: API_PATHS.products,
  title: $localize`Products`,
  singular: $localize`product`,
  searchable: true,
  defaultSort: 'name,asc',
  affectsCatalogue: true,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name`, sortable: true },
    { key: 'sku', label: $localize`SKU`, sortable: true },
    { key: 'barcode', label: $localize`Barcode` },
    { key: 'categoryName', label: $localize`Category` },
    {
      key: 'purchasePrice',
      label: $localize`Purchase price`,
      format: 'money',
      permission: PURCHASE_PRICE,
    },
    { key: 'sellingPrice', label: $localize`Selling price`, format: 'money', sortable: true },
    { key: 'availableStock', label: $localize`Stock`, format: 'number' },
    { key: 'minimumStock', label: $localize`Minimum`, format: 'number' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  filters: [
    {
      key: 'categoryId',
      label: $localize`Category`,
      type: 'select',
      optionsFrom: { path: API_PATHS.categories, label: 'name' },
    },
    {
      key: 'active',
      label: $localize`Status`,
      type: 'select',
      options: [
        { value: 'true', label: $localize`Active` },
        { value: 'false', label: $localize`Inactive` },
      ],
    },
  ],
  form: {
    createPermission: PERMISSIONS.productCreate,
    updatePermission: PERMISSIONS.productUpdate,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      { key: 'sku', label: $localize`SKU`, type: 'text', required: true, createOnly: true },
      { key: 'barcode', label: $localize`Barcode`, type: 'text', unique: true },
      {
        key: 'categoryId',
        label: $localize`Category`,
        type: 'select',
        required: true,
        optionsFrom: { path: API_PATHS.categories, label: 'name' },
      },
      {
        key: 'purchasePrice',
        label: $localize`Purchase price`,
        type: 'money',
        required: true,
      },
      { key: 'sellingPrice', label: $localize`Selling price`, type: 'money', required: true },
      { key: 'unit', label: $localize`Unit`, type: 'text', required: true, defaultValue: $localize`bottle` },
      {
        key: 'minimumStock',
        label: $localize`Minimum stock`,
        type: 'number',
        required: true,
        defaultValue: 0,
      },
      { key: 'description', label: $localize`Description`, type: 'textarea' },
      {
        key: 'priceChangeReason',
        label: $localize`Reason for the price change`,
        type: 'text',
        updateOnly: true,
        hint: $localize`Only when a price changes`,
      },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'sku', label: $localize`SKU` },
        { key: 'barcode', label: $localize`Barcode` },
        { key: 'categoryName', label: $localize`Category` },
        { key: 'description', label: $localize`Description` },
        { key: 'unit', label: $localize`Unit` },
        {
          key: 'purchasePrice',
          label: $localize`Purchase price`,
          format: 'money',
          permission: PURCHASE_PRICE,
        },
        { key: 'sellingPrice', label: $localize`Selling price`, format: 'money' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
    {
      title: $localize`Current stock`,
      permission: PERMISSIONS.stockView,
      rows: [
        { key: 'availableStock', label: $localize`Available`, format: 'number' },
        { key: 'minimumStock', label: $localize`Minimum`, format: 'number' },
        { key: 'stockStatus', label: $localize`Status`, format: 'status', value: stockStatus },
      ],
    },
  ],
  related: [
    {
      title: $localize`Price history`,
      permission: PURCHASE_PRICE,
      path: ({ id }) => `${API_PATHS.products}/${id}/price-history`,
      columns: [
        { key: 'changedAt', label: $localize`Date`, format: 'datetime' },
        { key: 'previousSellingPrice', label: $localize`Previous selling price`, format: 'money' },
        { key: 'newSellingPrice', label: $localize`New selling price`, format: 'money' },
        { key: 'previousPurchasePrice', label: $localize`Previous purchase price`, format: 'money' },
        { key: 'newPurchasePrice', label: $localize`New purchase price`, format: 'money' },
        { key: 'userName', label: $localize`User` },
        { key: 'reason', label: $localize`Reason` },
      ],
    },
    {
      title: $localize`Stock movements`,
      permission: PERMISSIONS.stockView,
      path: ({ id }) => `${API_PATHS.stockMovements}/${id}`,
      columns: [
        { key: 'movementDate', label: $localize`Date`, format: 'datetime' },
        { key: 'movementType', label: $localize`Type`, format: 'code' },
        { key: 'quantity', label: $localize`Quantity`, format: 'number' },
        { key: 'quantityAfter', label: $localize`New stock`, format: 'number' },
        { key: 'userName', label: $localize`User` },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Deactivate`,
      icon: 'visibility_off',
      path: 'status',
      method: 'patch',
      body: { active: false },
      permission: PERMISSIONS.productUpdate,
      visible: ({ active }) => active,
      confirm: $localize`The product will no longer be available for sale.`,
    },
    {
      label: $localize`Activate`,
      icon: 'visibility',
      path: 'status',
      method: 'patch',
      body: { active: true },
      permission: PERMISSIONS.productUpdate,
      visible: ({ active }) => !active,
      confirm: $localize`The product will be available for sale again.`,
    },
  ],
};

export default resourceRoutes(PRODUCTS);
