import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: $localize`Settings`,
    loadComponent: () => import('./settings.page').then((module) => module.SettingsPage),
  },
] satisfies Routes;
