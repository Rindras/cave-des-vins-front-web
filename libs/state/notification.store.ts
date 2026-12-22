import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { Clock, SessionStore } from '@cave/core';
import { type AppNotification, PERMISSIONS, stockStatus } from '@cave/domain';
import { CatalogueStore } from './catalogue.store';

const MAX_EVENTS = 10;

/** The backend has no notifications: these come from the synchronization and the local stock. */
@Injectable({ providedIn: 'root' })
export class NotificationStore {
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);
  private readonly catalogue = inject(CatalogueStore);

  private readonly events = signal<readonly AppNotification[]>([]);
  private readonly lowStockCount = computed(() =>
    this.session.can(PERMISSIONS.stockView)
      ? this.catalogue.products().filter((product) => stockStatus(product) !== 'AVAILABLE').length
      : 0,
  );
  /** Renewed, and unread again, only when the number of products changes. */
  private readonly lowStock = linkedSignal<number, AppNotification | null>({
    source: this.lowStockCount,
    computation: (count) =>
      count === 0
        ? null
        : {
            id: 'low-stock',
            severity: 'warning',
            message: $localize`Products low on stock or out of stock: ${count}:count:`,
            createdAt: this.clock.now(),
            read: false,
          },
  });

  readonly notifications = computed(() => {
    const lowStock = this.lowStock();
    return lowStock ? [...this.events(), lowStock] : this.events();
  });
  readonly unreadCount = computed(() => this.notifications().filter(({ read }) => !read).length);

  add(severity: AppNotification['severity'], message: string): void {
    const notification = {
      id: this.clock.uuid(),
      severity,
      message,
      createdAt: this.clock.now(),
      read: false,
    };
    this.events.update((existing) => [
      notification,
      ...existing.filter((other) => other.message !== message).slice(0, MAX_EVENTS - 1),
    ]);
  }

  markAllRead(): void {
    this.events.update((items) => items.map((item) => ({ ...item, read: true })));
    this.lowStock.update((item) => item && { ...item, read: true });
  }

  clear(): void {
    this.events.set([]);
  }
}
