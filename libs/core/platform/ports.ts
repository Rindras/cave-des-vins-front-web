import type { Signal } from '@angular/core';
import type { LocalDatabaseDriver, LocalRepository, LocalSchema, LocalWrite, StoreName } from '@cave/domain';

/** Platform capabilities. Each app binds its own implementation; nothing else knows which one. */

export abstract class NetworkMonitor {
  abstract readonly online: Signal<boolean>;
}

export abstract class AppLifecycle {
  /** Increments each time the application returns to the foreground. */
  abstract readonly resumed: Signal<number>;
}

export abstract class RefreshTokenVault {
  /** Whether the token survives a restart of the application. */
  abstract readonly persistent: boolean;
  abstract read(): Promise<string | null>;
  abstract write(token: string | null): Promise<void>;
}

export abstract class BarcodeScanner {
  abstract readonly supported: boolean;
  /** Resolves with the scanned code, or `null` when the user cancels. */
  abstract scan(): Promise<string | null>;
}

export abstract class LocalDatabase implements LocalDatabaseDriver {
  abstract repository<S extends StoreName>(store: S): LocalRepository<LocalSchema[S]>;
  abstract commit(writes: readonly LocalWrite[]): Promise<void>;
}
