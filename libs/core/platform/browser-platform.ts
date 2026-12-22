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

/** The refresh token lives in an HttpOnly cookie that scripts cannot read. */
@Injectable()
export class CookieRefreshTokenVault extends RefreshTokenVault {
  read(): Promise<null> {
    return Promise.resolve(null);
  }
  write(): Promise<void> {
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
