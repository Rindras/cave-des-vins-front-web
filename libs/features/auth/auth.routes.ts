import type { Routes } from '@angular/router';

export default [
  {
    path: '',
    title: $localize`Sign in`,
    loadComponent: () => import('./login.page').then((module) => module.LoginPage),
  },
] satisfies Routes;
