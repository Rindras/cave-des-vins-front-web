import { inject } from '@angular/core';
import { type CanActivateFn, type CanMatchFn, Router } from '@angular/router';
import type { Permission } from '@cave/domain';
import { SessionStore } from './session.store';

export const authGuard: CanActivateFn = (_route, state) =>
  inject(SessionStore).authenticated() ||
  inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });

export const anonymousGuard: CanActivateFn = () =>
  !inject(SessionStore).authenticated() || inject(Router).createUrlTree(['/']);

/**
 * Presentation-only check; the backend enforces the same permission on every request.
 *
 * Matching happens before `authGuard` runs, so visitors are let through here: `authGuard` then
 * sends them to the login page with the address they asked for.
 */
export function requirePermission(...permissions: Permission[]): CanMatchFn {
  return () => {
    const session = inject(SessionStore);
    return (
      !session.authenticated() || session.canAny(permissions) || inject(Router).createUrlTree(['/forbidden'])
    );
  };
}

/** For screens whose data only exists on the server. */
export const requireConnection: CanMatchFn = () =>
  inject(SessionStore).mode() !== 'offline' || inject(Router).createUrlTree(['/offline']);
