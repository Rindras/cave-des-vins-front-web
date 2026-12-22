import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { PERMISSIONS, type UserAccount } from '@cave/domain';
import type { FieldDef } from '@cave/shared';

const ROLES: FieldDef = {
  key: 'roleNames',
  label: $localize`Roles`,
  type: 'multiselect',
  required: true,
  optionsFrom: { path: API_PATHS.roles, label: 'name', value: 'name', code: true },
};

const USERS: ResourceDefinition<UserAccount> = {
  endpoint: API_PATHS.users,
  title: $localize`Users`,
  singular: $localize`user`,
  searchable: true,
  defaultSort: 'username,asc',
  heading: ({ username }) => username,
  columns: [
    { key: 'username', label: $localize`Username`, sortable: true },
    { key: 'email', label: $localize`Email` },
    { key: 'roles', label: $localize`Roles`, format: 'list' },
    { key: 'lastLoginAt', label: $localize`Last sign-in`, format: 'datetime', sortable: true },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: PERMISSIONS.userManage,
    fields: [
      { key: 'username', label: $localize`Username`, type: 'text', required: true, createOnly: true },
      { key: 'email', label: $localize`Email`, type: 'email', unique: true },
      {
        key: 'employeeId',
        label: $localize`Employee`,
        type: 'select',
        optionsFrom: { path: API_PATHS.employees, label: 'fullName' },
      },
      {
        key: 'password',
        label: $localize`Password`,
        type: 'password',
        required: true,
        minLength: 8,
        createOnly: true,
        hint: $localize`At least 8 characters`,
      },
      { ...ROLES, createOnly: true },
    ],
  },
  sections: [
    {
      title: $localize`Account`,
      rows: [
        { key: 'username', label: $localize`Username` },
        { key: 'email', label: $localize`Email` },
        { key: 'employeeName', label: $localize`Employee` },
        { key: 'roles', label: $localize`Roles`, format: 'list' },
        { key: 'lastLoginAt', label: $localize`Last sign-in`, format: 'datetime' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Change roles`,
      icon: 'admin_panel_settings',
      path: 'roles',
      method: 'put',
      permission: PERMISSIONS.userManage,
      confirm: $localize`The chosen roles replace the current ones, from the next time this person signs in.`,
      fields: [ROLES],
    },
    {
      label: $localize`Deactivate`,
      icon: 'person_off',
      path: 'status',
      method: 'patch',
      body: { active: false },
      permission: PERMISSIONS.userManage,
      visible: ({ active }) => active,
      confirm: $localize`This person will no longer be able to sign in.`,
    },
    {
      label: $localize`Activate`,
      icon: 'person',
      path: 'status',
      method: 'patch',
      body: { active: true },
      permission: PERMISSIONS.userManage,
      visible: ({ active }) => !active,
      confirm: $localize`This person will be able to sign in again.`,
    },
  ],
};

export default resourceRoutes(USERS);
