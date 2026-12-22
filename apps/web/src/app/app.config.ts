import type { ApplicationConfig } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import {
  AppLifecycle,
  BarcodeScanner,
  BrowserLifecycle,
  BrowserNetworkMonitor,
  LocalDatabase,
  MemoryRefreshTokenVault,
  NetworkMonitor,
  RefreshTokenVault,
  UnsupportedBarcodeScanner,
} from '@cave/core';
import { IndexedDbDatabase } from '@cave/data-access';
import { applicationRoutes, provideShell } from '@cave/shell';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideShell(
      environment,
      applicationRoutes(() => import('./layout.component').then((module) => module.LayoutComponent)),
    ),
    provideServiceWorker('ngsw-worker.js', {
      enabled: environment.environment !== 'development',
      registrationStrategy: 'registerWhenStable:30000',
    }),
    { provide: LocalDatabase, useClass: IndexedDbDatabase },
    { provide: NetworkMonitor, useClass: BrowserNetworkMonitor },
    { provide: AppLifecycle, useClass: BrowserLifecycle },
    { provide: RefreshTokenVault, useClass: MemoryRefreshTokenVault },
    { provide: BarcodeScanner, useClass: UnsupportedBarcodeScanner },
  ],
};
