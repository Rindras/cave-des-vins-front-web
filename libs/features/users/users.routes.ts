import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import { type Device, PERMISSIONS, type UserAccount } from '@cave/domain';

const USERS: ResourceDefinition<UserAccount> = {
  endpoint: API_PATHS.users,
  title: $localize`Users`,
  singular: $localize`user`,
  searchable: true,
  defaultSort: 'username,asc',
  heading: ({ fullName }) => fullName,
  columns: [
    { key: 'username', label: $localize`Username`, sortable: true },
    { key: 'fullName', label: $localize`Full name`, sortable: true },
    { key: 'email', label: $localize`Email` },
    { key: 'roles', label: $localize`Roles`, format: 'list' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: PERMISSIONS.userManage,
    fields: [
      { key: 'username', label: $localize`Username`, type: 'text', required: true, minLength: 3 },
      { key: 'fullName', label: $localize`Full name`, type: 'text', required: true },
      { key: 'email', label: $localize`Email`, type: 'email', required: true },
      {
        key: 'password',
        label: $localize`Password`,
        type: 'password',
        required: true,
        minLength: 12,
        createOnly: true,
        hint: $localize`At least 12 characters`,
      },
      {
        key: 'roles',
        label: $localize`Roles`,
        type: 'multiselect',
        required: true,
        optionsFrom: { path: API_PATHS.roles, label: 'name' },
      },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`Account`,
      rows: [
        { key: 'username', label: $localize`Username` },
        { key: 'email', label: $localize`Email` },
        { key: 'roles', label: $localize`Roles`, format: 'list' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Devices`,
      path: ({ id }) => `${API_PATHS.users}/${id}/devices`,
      columns: [
        { key: 'name', label: $localize`Device` },
        { key: 'lastSeenAt', label: $localize`Last seen`, format: 'datetime' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Deactivate`,
      icon: 'person_off',
      path: 'deactivate',
      permission: PERMISSIONS.userManage,
      visible: ({ active }) => active,
      confirm: $localize`This person will no longer be able to sign in.`,
    },
    {
      label: $localize`Activate`,
      icon: 'person',
      path: 'activate',
      permission: PERMISSIONS.userManage,
      visible: ({ active }) => !active,
      confirm: $localize`This person will be able to sign in again.`,
    },
  ],
};

const DEVICES: ResourceDefinition<Device> = {
  endpoint: API_PATHS.devices,
  title: $localize`Devices`,
  singular: $localize`device`,
  searchable: true,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Device` },
    { key: 'userName', label: $localize`User` },
    { key: 'lastSeenAt', label: $localize`Last seen`, format: 'datetime' },
    { key: 'access', label: $localize`Access`, format: 'status', value: ({ revoked }) => !revoked },
  ],
  sections: [
    {
      title: $localize`Device`,
      rows: [
        { key: 'id', label: $localize`Device ID` },
        { key: 'userName', label: $localize`User` },
        { key: 'lastSeenAt', label: $localize`Last seen`, format: 'datetime' },
        { key: 'access', label: $localize`Access`, format: 'status', value: ({ revoked }) => !revoked },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Revoke access`,
      icon: 'block',
      path: 'revoke',
      permission: PERMISSIONS.userManage,
      visible: ({ revoked }) => !revoked,
      confirm: $localize`This device will be signed out the next time it connects.`,
    },
  ],
};

export default [
  { path: 'devices', children: resourceRoutes(DEVICES) },
  { path: '', children: resourceRoutes(USERS) },
];
