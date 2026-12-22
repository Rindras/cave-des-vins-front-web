import { Injectable, computed, signal } from '@angular/core';
import type { Permission, UserProfile } from '@cave/domain';

export type SessionMode = 'anonymous' | 'online' | 'offline';

interface Session {
  readonly mode: SessionMode;
  readonly user: UserProfile | null;
}

const ANONYMOUS_SESSION: Session = { mode: 'anonymous', user: null };

/** In-memory session. Nothing here is persisted, so nothing can be tampered with on disk. */
@Injectable({ providedIn: 'root' })
export class SessionStore {
  private readonly session = signal<Session>(ANONYMOUS_SESSION);

  readonly user = computed(() => this.session().user);
  readonly mode = computed(() => this.session().mode);
  readonly authenticated = computed(() => this.mode() !== 'anonymous');
  private readonly permissions = computed(() => new Set(this.user()?.permissions));

  /** Reactive when read from a template, `computed` or `effect`. */
  can(permission: Permission | undefined): boolean {
    return permission === undefined || this.permissions().has(permission);
  }

  canAny(permissions: readonly Permission[]): boolean {
    return permissions.length === 0 || permissions.some((permission) => this.can(permission));
  }

  start(user: UserProfile, mode: 'online' | 'offline'): void {
    this.session.set({ user, mode });
  }

  clear(): void {
    this.session.set(ANONYMOUS_SESSION);
  }
}
