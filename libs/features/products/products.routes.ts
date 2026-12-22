import { API_PATHS, UPLOAD_TYPES } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type Product, stockStatus } from '@cave/domain';

const PRODUCTS: ResourceDefinition<Product> = {
  endpoint: API_PATHS.products,
  title: $localize`Products`,
  singular: $localize`product`,
  searchable: true,
  defaultSort: 'name,asc',
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name`, sortable: true },
    { key: 'imageUrl', label: $localize`Image`, format: 'image' },
    { key: 'sku', label: $localize`SKU`, sortable: true },
    { key: 'barcode', label: $localize`Barcode` },
    { key: 'categoryName', label: $localize`Category` },
    {
      key: 'purchasePrice',
      label: $localize`Purchase price`,
      format: 'money',
      permission: PERMISSIONS.costView,
    },
    { key: 'sellingPrice', label: $localize`Selling price`, format: 'money', sortable: true },
    { key: 'availableStock', label: $localize`Stock`, format: 'number', sortable: true },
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
    createPermission: PERMISSIONS.productManage,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      { key: 'sku', label: $localize`SKU`, type: 'text', required: true },
      { key: 'barcode', label: $localize`Barcode`, type: 'text' },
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
        permission: PERMISSIONS.costView,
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
      { key: 'image', label: $localize`Product image`, type: 'file', accept: UPLOAD_TYPES.image },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'imageUrl', label: $localize`Image`, format: 'image' },
        { key: 'sku', label: $localize`SKU` },
        { key: 'barcode', label: $localize`Barcode` },
        { key: 'categoryName', label: $localize`Category` },
        { key: 'description', label: $localize`Description` },
        { key: 'unit', label: $localize`Unit` },
        {
          key: 'purchasePrice',
          label: $localize`Purchase price`,
          format: 'money',
          permission: PERMISSIONS.costView,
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
      permission: PERMISSIONS.productManage,
      path: ({ id }) => `${API_PATHS.products}/${id}/prices`,
      columns: [
        { key: 'changedAt', label: $localize`Date`, format: 'datetime' },
        { key: 'sellingPrice', label: $localize`Selling price`, format: 'money' },
        {
          key: 'purchasePrice',
          label: $localize`Purchase price`,
          format: 'money',
          permission: PERMISSIONS.costView,
        },
        { key: 'userName', label: $localize`User` },
      ],
    },
    {
      title: $localize`Stock movements`,
      permission: PERMISSIONS.stockView,
      path: ({ id }) => `${API_PATHS.products}/${id}/movements`,
      columns: [
        { key: 'createdAt', label: $localize`Date`, format: 'datetime' },
        { key: 'type', label: $localize`Type`, format: 'code' },
        { key: 'quantity', label: $localize`Quantity`, format: 'number' },
        { key: 'newStock', label: $localize`New stock`, format: 'number' },
        { key: 'userName', label: $localize`User` },
      ],
    },
    {
      title: $localize`Sales history`,
      permission: PERMISSIONS.saleView,
      path: ({ id }) => `${API_PATHS.products}/${id}/sales`,
      columns: [
        { key: 'createdAt', label: $localize`Date`, format: 'datetime' },
        { key: 'saleNumber', label: $localize`Sale number` },
        { key: 'quantity', label: $localize`Quantity`, format: 'number' },
        { key: 'subtotal', label: $localize`Amount`, format: 'money' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Deactivate`,
      icon: 'visibility_off',
      path: 'deactivate',
      permission: PERMISSIONS.productManage,
      visible: ({ active }) => active,
      confirm: $localize`The product will no longer be available for sale.`,
    },
    {
      label: $localize`Activate`,
      icon: 'visibility',
      path: 'activate',
      permission: PERMISSIONS.productManage,
      visible: ({ active }) => !active,
      confirm: $localize`The product will be available for sale again.`,
    },
  ],
};

export default resourceRoutes(PRODUCTS);
