import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { APP_CONFIG, AppLifecycle, AuthService, NetworkMonitor, SessionStore } from '@cave/core';
import { interval } from 'rxjs';
import { OperationQueueService } from './operation-queue.service';
import { SyncEngineService } from './sync-engine.service';

/** Decides when to synchronize: startup, reconnection, foreground, new work, and a slow heartbeat. */
@Injectable({ providedIn: 'root' })
export class SyncSchedulerService {
  private readonly engine = inject(SyncEngineService);
  private readonly auth = inject(AuthService);
  private readonly session = inject(SessionStore);
  private readonly network = inject(NetworkMonitor);
  private readonly lifecycle = inject(AppLifecycle);
  private readonly queue = inject(OperationQueueService);
  private readonly config = inject(APP_CONFIG);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    effect(() => {
      this.lifecycle.resumed();
      if (this.network.online() && this.session.authenticated()) {
        untracked(() => void this.trigger());
      }
    });
  }

  start(): void {
    this.queue.enqueued.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => void this.trigger());
    interval(this.config.syncIntervalMs)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => void this.trigger());
  }

  /** An offline session must be confirmed by the backend before any of its work is sent. */
  async trigger(): Promise<void> {
    if (this.session.mode() === 'offline' && this.network.online()) {
      await this.auth.restore();
    }
    await this.engine.run();
  }
}
