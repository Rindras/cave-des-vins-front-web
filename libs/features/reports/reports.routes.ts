import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: $localize`Reports`,
    loadComponent: () => import('./reports.page').then((module) => module.ReportsPage),
  },
] satisfies Routes;
