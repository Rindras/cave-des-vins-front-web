import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  PAYMENT_METHODS,
  PERMISSIONS,
  type Partner,
  type ProfitDistribution,
  displayDate,
} from '@cave/domain';
import { codeLabel } from '@cave/shared';

const permission = PERMISSIONS.partnershipManage;

const options = (codes: readonly string[]) => codes.map((value) => ({ value, label: codeLabel(value) }));

const PARTNERS: ResourceDefinition<Partner> = {
  endpoint: API_PATHS.partners,
  title: $localize`Partners`,
  singular: $localize`partner`,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'ownershipBps', label: $localize`Ownership`, format: 'percent' },
    { key: 'contactInformation', label: $localize`Contact` },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    updatePermission: null,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      {
        key: 'ownershipBps',
        label: $localize`Ownership`,
        type: 'percent',
        required: true,
        hint: $localize`All active partners must add up to 100%`,
      },
      { key: 'contactInformation', label: $localize`Contact`, type: 'textarea' },
    ],
  },
  sections: [
    {
      title: $localize`Partner`,
      rows: [
        { key: 'ownershipBps', label: $localize`Ownership`, format: 'percent' },
        { key: 'contactInformation', label: $localize`Contact` },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
  // The backend records contributions but offers no way to list them.
  actions: [
    {
      label: $localize`Record a contribution`,
      icon: 'volunteer_activism',
      path: 'contributions',
      permission,
      confirm: $localize`The server keeps contributions but cannot list them: write the amount down.`,
      fields: [
        { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
        { key: 'contributionDate', label: $localize`Date`, type: 'date', required: true },
        {
          key: 'contributionType',
          label: $localize`Contribution type`,
          type: 'select',
          required: true,
          options: options(['INITIAL_CAPITAL', 'ADDITIONAL_CAPITAL']),
        },
        {
          key: 'paymentMethod',
          label: $localize`Payment method`,
          type: 'select',
          required: true,
          options: options(PAYMENT_METHODS),
        },
        { key: 'reference', label: $localize`Reference`, type: 'text' },
      ],
    },
  ],
};

/** No form: once created, a distribution only moves forward through its actions. */
const DISTRIBUTIONS: ResourceDefinition<ProfitDistribution> = {
  endpoint: API_PATHS.distributions,
  title: $localize`Profit distributions`,
  singular: $localize`distribution`,
  createLink: { route: 'new', permission },
  heading: ({ periodStart }) => $localize`Distribution ${displayDate(periodStart.slice(0, 7))}:period:`,
  columns: [
    { key: 'periodStart', label: $localize`From`, format: 'date' },
    { key: 'periodEnd', label: $localize`To`, format: 'date' },
    { key: 'netProfit', label: $localize`Net profit`, format: 'money' },
    { key: 'reinvestmentAmount', label: $localize`Reinvested`, format: 'money' },
    { key: 'distributionAmount', label: $localize`Distributed`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  sections: [
    {
      title: $localize`Distribution`,
      rows: [
        { key: 'periodStart', label: $localize`From`, format: 'date' },
        { key: 'periodEnd', label: $localize`To`, format: 'date' },
        { key: 'status', label: $localize`Status`, format: 'status' },
        { key: 'netProfit', label: $localize`Net distributable profit`, format: 'money' },
        { key: 'reinvestmentBps', label: $localize`Reinvestment`, format: 'percent' },
        { key: 'reinvestmentAmount', label: $localize`Reinvested`, format: 'money' },
        { key: 'distributionAmount', label: $localize`Distributed`, format: 'money' },
      ],
    },
  ],
  related: [
    {
      title: $localize`Amount per partner`,
      rows: ({ shares }) => shares.map((share) => ({ ...share, id: share.partnerId })),
      columns: [
        { key: 'partnerName', label: $localize`Partner` },
        { key: 'amount', label: $localize`Amount`, format: 'money' },
      ],
    },
  ],
  actions: [
    {
      label: $localize`Approve`,
      icon: 'task_alt',
      path: 'approve',
      permission,
      visible: ({ status }) => status === 'DRAFT',
      confirm: $localize`Approve this distribution?`,
    },
    {
      label: $localize`Confirm payment`,
      icon: 'payments',
      path: 'pay',
      permission,
      visible: ({ status }) => status === 'APPROVED',
      confirm: $localize`Once paid, the distribution can no longer be changed.`,
    },
  ],
};

export default [
  { path: 'partners', children: resourceRoutes(PARTNERS) },
  {
    path: '',
    children: resourceRoutes(DISTRIBUTIONS, [
      {
        path: 'new',
        title: $localize`New distribution`,
        loadComponent: () => import('./distribution-form.page').then((module) => module.DistributionFormPage),
      },
    ]),
  },
] satisfies Routes;
