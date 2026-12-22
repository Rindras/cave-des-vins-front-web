import type { Routes } from '@angular/router';
import { API_PATHS } from '@cave/core';
import { DATE_RANGE_FILTERS, type ResourceDefinition, resourceRoutes } from '@cave/crud';
import {
  type CapitalContribution,
  PAYMENT_METHODS,
  PERMISSIONS,
  type Partner,
  type ProfitDistribution,
} from '@cave/domain';
import { codeLabel } from '@cave/shared';

const permission = PERMISSIONS.partnershipManage;

const PARTNERS: ResourceDefinition<Partner> = {
  endpoint: API_PATHS.partners,
  title: $localize`Partners`,
  singular: $localize`partner`,
  heading: ({ name }) => name,
  columns: [
    { key: 'name', label: $localize`Name` },
    { key: 'ownershipBps', label: $localize`Ownership`, format: 'percent' },
    { key: 'totalContributions', label: $localize`Total contributions`, format: 'money' },
    { key: 'active', label: $localize`Status`, format: 'status' },
  ],
  form: {
    createPermission: permission,
    fields: [
      { key: 'name', label: $localize`Name`, type: 'text', required: true },
      {
        key: 'ownershipBps',
        label: $localize`Ownership`,
        type: 'percent',
        required: true,
        hint: $localize`All active partners must add up to 100%`,
      },
      { key: 'active', label: $localize`Active`, type: 'checkbox', defaultValue: true },
    ],
  },
  sections: [
    {
      title: $localize`Partner`,
      rows: [
        { key: 'ownershipBps', label: $localize`Ownership`, format: 'percent' },
        { key: 'totalContributions', label: $localize`Total contributions`, format: 'money' },
        { key: 'active', label: $localize`Status`, format: 'status' },
      ],
    },
  ],
};

const CONTRIBUTIONS: ResourceDefinition<CapitalContribution> = {
  endpoint: API_PATHS.contributions,
  title: $localize`Capital contributions`,
  singular: $localize`contribution`,
  defaultSort: 'date,desc',
  columns: [
    { key: 'partnerName', label: $localize`Partner` },
    { key: 'amount', label: $localize`Amount`, format: 'money' },
    { key: 'date', label: $localize`Date`, format: 'date', sortable: true },
    { key: 'contributionType', label: $localize`Type`, format: 'code' },
    { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
    { key: 'reference', label: $localize`Reference` },
  ],
  filters: DATE_RANGE_FILTERS,
  form: {
    createPermission: permission,
    updatePermission: null,
    fields: [
      {
        key: 'partnerId',
        label: $localize`Partner`,
        type: 'select',
        required: true,
        optionsFrom: { path: API_PATHS.partners, label: 'name' },
      },
      { key: 'amount', label: $localize`Amount`, type: 'money', required: true, min: 1 },
      { key: 'date', label: $localize`Date`, type: 'date', required: true },
      {
        key: 'contributionType',
        label: $localize`Contribution type`,
        type: 'select',
        required: true,
        options: [
          { value: 'INITIAL_CAPITAL', label: $localize`Initial capital` },
          { value: 'ADDITIONAL_CAPITAL', label: $localize`Additional capital` },
        ],
      },
      {
        key: 'paymentMethod',
        label: $localize`Payment method`,
        type: 'select',
        required: true,
        options: PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) })),
      },
      { key: 'reference', label: $localize`Reference`, type: 'text' },
    ],
  },
};

/** No form: once created, a distribution only moves forward through its actions. */
const DISTRIBUTIONS: ResourceDefinition<ProfitDistribution> = {
  endpoint: API_PATHS.distributions,
  title: $localize`Profit distributions`,
  singular: $localize`distribution`,
  createLink: { route: 'new', permission },
  heading: ({ period }) => $localize`Distribution ${period}:period:`,
  columns: [
    { key: 'period', label: $localize`Period` },
    { key: 'netProfit', label: $localize`Net profit`, format: 'money' },
    { key: 'reinvestmentAmount', label: $localize`Reinvested`, format: 'money' },
    { key: 'distributionAmount', label: $localize`Distributed`, format: 'money' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ],
  sections: [
    {
      title: $localize`Distribution`,
      rows: [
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
  { path: 'contributions', children: resourceRoutes(CONTRIBUTIONS) },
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
