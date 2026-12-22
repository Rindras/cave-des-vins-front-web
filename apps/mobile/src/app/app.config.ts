import type { ApplicationConfig } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { provideIonicAngular } from '@ionic/angular';
import { AppLifecycle, BarcodeScanner, LocalDatabase, NetworkMonitor, RefreshTokenVault } from '@cave/core';
import { IndexedDbDatabase, SqliteDatabase } from '@cave/data-access';
import { applicationRoutes, provideShell } from '@cave/shell';
import { environment } from '../environments/environment';
import {
  CameraBarcodeScanner,
  NativeLifecycle,
  NativeNetworkMonitor,
  SecureRefreshTokenVault,
} from './platform/native-platform';
import { NativeSqliteExecutor } from './platform/native-sqlite.executor';

const routes = applicationRoutes(
  () => import('./mobile-layout.component').then((module) => module.MobileLayoutComponent),
  [
    {
      path: 'more',
      title: $localize`More`,
      loadComponent: () => import('./more.page').then((module) => module.MorePage),
    },
  ],
);

export const appConfig: ApplicationConfig = {
  providers: [
    provideIonicAngular(),
    provideShell(environment, routes),
    {
      provide: LocalDatabase,
      // `ng serve mobile` runs in a browser, where the SQLite plugin does not exist.
      useFactory: () =>
        Capacitor.isNativePlatform()
          ? new SqliteDatabase(new NativeSqliteExecutor())
          : new IndexedDbDatabase(),
    },
    { provide: NetworkMonitor, useClass: NativeNetworkMonitor },
    { provide: AppLifecycle, useClass: NativeLifecycle },
    { provide: RefreshTokenVault, useClass: SecureRefreshTokenVault },
    { provide: BarcodeScanner, useClass: CameraBarcodeScanner },
  ],
};
