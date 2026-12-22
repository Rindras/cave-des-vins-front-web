import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService, RestartService, SessionStore } from '@cave/core';
import { SyncEngineService, SyncSchedulerService } from '@cave/data-access';
import { CatalogueStore } from './catalogue.store';
import { NotificationStore } from './notification.store';

/** Startup sequence common to the web and mobile applications. */
@Injectable({ providedIn: 'root' })
export class AppStartupService {
  private readonly restart = inject(RestartService);
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessionStore);
  private readonly engine = inject(SyncEngineService);
  private readonly scheduler = inject(SyncSchedulerService);
  private readonly catalogue = inject(CatalogueStore);
  private readonly notifications = inject(NotificationStore);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      const authenticated = this.session.authenticated();
      untracked(() => {
        if (!authenticated) {
          this.notifications.clear();
        }
      });
    });
  }

  async start(): Promise<void> {
    await this.restart.load();
    await this.engine.initialize();
    await Promise.all([this.catalogue.load(), this.auth.restore()]);
    this.engine.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ type, message }) => {
      if (type === 'conflict') {
        this.notifications.add('danger', $localize`Some operations need your attention.`);
      } else if (type === 'failed') {
        this.notifications.add('warning', $localize`Synchronization failed. Your work is still saved.`);
      } else if (type === 'warning' && message) {
        this.notifications.add('warning', message);
      }
    });
    this.scheduler.start();
  }
}
