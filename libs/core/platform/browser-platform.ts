import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent, map, merge } from 'rxjs';
import { AppLifecycle, BarcodeScanner, NetworkMonitor, RefreshTokenVault } from './ports';

@Injectable()
export class BrowserNetworkMonitor extends NetworkMonitor {
  private readonly window = inject(DOCUMENT).defaultView!;
  private readonly state = signal(this.window.navigator.onLine);
  readonly online = this.state.asReadonly();

  constructor() {
    super();
    merge(
      fromEvent(this.window, 'online').pipe(map(() => true)),
      fromEvent(this.window, 'offline').pipe(map(() => false)),
    )
      .pipe(takeUntilDestroyed())
      .subscribe((online) => this.state.set(online));
  }
}

@Injectable()
export class BrowserLifecycle extends AppLifecycle {
  private readonly document = inject(DOCUMENT);
  private readonly count = signal(0);
  readonly resumed = this.count.asReadonly();

  constructor() {
    super();
    fromEvent(this.document, 'visibilitychange')
      .pipe(
        filter(() => this.document.visibilityState === 'visible'),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.count.update((value) => value + 1));
  }
}

/**
 * The backend returns the refresh token in the response body, not in an HttpOnly cookie. Browser
 * storage is readable by any script on the page, so the token stays in memory: reloading the page
 * ends the session.
 */
@Injectable()
export class MemoryRefreshTokenVault extends RefreshTokenVault {
  readonly persistent = false;
  private token: string | null = null;

  read(): Promise<string | null> {
    return Promise.resolve(this.token);
  }
  write(token: string | null): Promise<void> {
    this.token = token;
    return Promise.resolve();
  }
}

@Injectable()
export class UnsupportedBarcodeScanner extends BarcodeScanner {
  readonly supported = false;
  scan(): Promise<null> {
    return Promise.resolve(null);
  }
}
