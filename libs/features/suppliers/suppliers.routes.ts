import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type Supplier } from '@cave/domain';

const SUPPLIERS: ResourceDefinition<Supplier> = {
  endpoint: API_PATHS.suppliers,
  title: $localize`Suppliers`,
  singular: $localize`supplier`,
  searchable: true,
  defaultSort: 'name,asc',
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name`, sortable: true },
    { key: 'contactPerson', label: $localize`Contact person` },
    { key: 'phone', label: $localize`Phone` },
    { key: 'email', label: $localize`Email` },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: PERMISSIONS.productCreate,
    updatePermission: PERMISSIONS.productUpdate,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      { key: 'contactPerson', label: $localize`Contact person`, type: 'text' },
      { key: 'phone', label: $localize`Phone`, type: 'tel' },
      { key: 'email', label: $localize`Email`, type: 'email' },
      { key: 'address', label: $localize`Address`, type: 'textarea' },
      { key: 'notes', label: $localize`Notes`, type: 'textarea' },
      { key: 'active', label: $localize`Active`, type: 'checkbox', updateOnly: true },
    ],
  },
  sections: [
    {
      title: $localize`General information`,
      rows: [
        { key: 'contactPerson', label: $localize`Contact person` },
        { key: 'phone', label: $localize`Phone` },
        { key: 'email', label: $localize`Email` },
        { key: 'address', label: $localize`Address` },
        { key: 'notes', label: $localize`Notes` },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
};

export default resourceRoutes(SUPPLIERS);
