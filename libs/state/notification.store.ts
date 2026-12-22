import { Injectable, computed, inject, signal } from '@angular/core';
import { API_PATHS, Clock, SessionStore } from '@cave/core';
import { ResourceApiService } from '@cave/data-access';
import type { AppNotification } from '@cave/domain';
import { firstValueFrom } from 'rxjs';

/** Business notifications come from the backend, already filtered by the user's permissions. */
@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly api = inject(ResourceApiService);
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);

  private readonly business = signal<readonly AppNotification[]>([]);
  private readonly local = signal<readonly AppNotification[]>([]);

  readonly notifications = computed(() => [...this.local(), ...this.business()]);
  readonly unreadCount = computed(() => this.notifications().filter(({ read }) => !read).length);

  async refresh(): Promise<void> {
    if (this.session.mode() !== 'online') {
      return;
    }
    try {
      this.business.set(await firstValueFrom(this.api.all<AppNotification>(API_PATHS.notifications)));
    } catch {
      // Notifications are secondary: keep the previous ones and try again after the next sync.
    }
  }

  addLocal(severity: AppNotification['severity'], message: string): void {
    const notification = {
      id: this.clock.uuid(),
      severity,
      message,
      createdAt: this.clock.now(),
      read: false,
    };
    this.local.update((existing) => [
      notification,
      ...existing.filter((other) => other.message !== message).slice(0, 9),
    ]);
  }

  markAllRead(): void {
    const read = (items: readonly AppNotification[]) => items.map((item) => ({ ...item, read: true }));
    this.local.update(read);
    this.business.update(read);
  }

  clear(): void {
    this.local.set([]);
    this.business.set([]);
  }
}
