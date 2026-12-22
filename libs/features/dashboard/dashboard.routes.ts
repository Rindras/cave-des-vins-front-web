import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: $localize`Dashboard`,
    loadComponent: () => import('./dashboard.page').then((module) => module.DashboardPage),
  },
] satisfies Routes;
