import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { type Category, PERMISSIONS } from '@cave/domain';

const CATEGORIES: ResourceDefinition<Category> = {
  endpoint: API_PATHS.categories,
  title: $localize`Categories`,
  singular: $localize`category`,
  searchable: true,
  defaultSort: 'name,asc',
  columns: [
    { key: 'name', label: $localize`Name`, sortable: true },
    { key: 'description', label: $localize`Description` },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: PERMISSIONS.productManage,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      { key: 'description', label: $localize`Description`, type: 'textarea' },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'name', label: $localize`Name` },
        { key: 'description', label: $localize`Description` },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  heading: ({ name }) => name,
};

export default resourceRoutes(CATEGORIES);
