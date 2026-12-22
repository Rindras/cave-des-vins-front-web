import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: $localize`Synchronization`,
    loadComponent: () => import('./sync.page').then((module) => module.SyncPage),
  },
] satisfies Routes;
