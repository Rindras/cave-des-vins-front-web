import { DOCUMENT, Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { AuthService, LanguageService, LoadingService, NetworkMonitor, SessionStore } from '@cave/core';
import { OperationQueueService, SyncEngineService } from '@cave/data-access';
// Not the whole library: this file is part of the first download.
import { ConfirmService } from '@cave/shared/confirm';
import { NotificationStore } from '@cave/state';
import { filter, map } from 'rxjs';
import { NAVIGATION, activeItem } from './navigation';

/** What every layout needs, whatever the platform. */
@Injectable({ providedIn: 'root' })
export class ShellStore {
  private readonly auth = inject(AuthService);
  private readonly confirm = inject(ConfirmService);
  private readonly session = inject(SessionStore);
  private readonly engine = inject(SyncEngineService);
  private readonly queue = inject(OperationQueueService);
  private readonly router = inject(Router);

  private readonly language = inject(LanguageService);
  private readonly document = inject(DOCUMENT);

  readonly user = this.session.user;
  readonly otherLanguages = this.language.languages.filter(({ code }) => code !== this.language.current);
  readonly online = inject(NetworkMonitor).online;
  readonly loading = inject(LoadingService).loading;
  readonly notifications = inject(NotificationStore);
  readonly syncState = this.engine.state;
  readonly pendingCount = this.queue.waitingCount;
  readonly navigation = computed(() =>
    NAVIGATION.filter(({ permissions }) => this.session.canAny(permissions)),
  );
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(({ urlAfterRedirects }) => urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  readonly active = computed(() => activeItem(this.url()));

  async changeLanguage({ code, name }: (typeof this.otherLanguages)[number]): Promise<void> {
    // The session, the page and the cart are kept, but not a form that is being filled in.
    const unsaved = this.document.querySelector('form.ng-dirty') !== null;
    const confirmed =
      !unsaved ||
      (await this.confirm.ask({
        title: name,
        message: $localize`The form you are filling in is not saved yet. Changing language erases what you typed in it.`,
        confirmLabel: $localize`Change language`,
      }));
    if (confirmed) {
      await this.language.change(code);
    }
  }

  async logout(): Promise<void> {
    if (this.pendingCount() > 0) {
      const confirmed = await this.confirm.ask({
        title: $localize`Sign out`,
        message: $localize`Some work has not been sent yet. It stays on this device and is sent the next time you sign in here.`,
        confirmLabel: $localize`Sign out`,
      });
      if (!confirmed) {
        return;
      }
    }
    await this.auth.logout();
  }
}
