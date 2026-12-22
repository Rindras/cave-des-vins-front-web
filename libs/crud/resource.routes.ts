import type { Routes } from '@angular/router';
import { requirePermission } from '@cave/core';
import type { Identifiable } from '@cave/domain';
import { type ResourceDefinition, hasDetails } from './resource';

/** List, details, creation and edition routes for a resource, each page loaded on demand. */
export function resourceRoutes<T extends Identifiable>(
  definition: ResourceDefinition<T>,
  extra: Routes = [],
): Routes {
  const { form, title } = definition;
  const data = { definition };
  const formPage = () => import('./resource-form.page').then((module) => module.ResourceFormPage);
  const routes: Routes = [
    {
      path: '',
      pathMatch: 'full',
      title,
      data,
      loadComponent: () => import('./resource-list.page').then((module) => module.ResourceListPage),
    },
    // Before the generic routes, so `new` can be replaced by a dedicated screen.
    ...extra,
  ];
  if (form) {
    routes.push({
      path: 'new',
      title,
      data,
      canMatch: [requirePermission(form.createPermission)],
      loadComponent: formPage,
    });
  }
  if (form && form.updatePermission !== null) {
    routes.push({
      path: ':id/edit',
      title,
      data,
      canMatch: [requirePermission(form.updatePermission ?? form.createPermission)],
      loadComponent: formPage,
    });
  }
  // The route helper is the only place that forgets the row type.
  if (hasDetails(definition as unknown as ResourceDefinition)) {
    routes.push({
      path: ':id',
      title,
      data,
      loadComponent: () => import('./resource-details.page').then((module) => module.ResourceDetailsPage),
    });
  }
  return routes;
}
