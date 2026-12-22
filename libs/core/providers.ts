import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { type EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { APP_CONFIG, type AppConfig } from './configuration';
import { API_INTERCEPTORS } from './network';

export function provideCore(config: AppConfig): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: APP_CONFIG, useValue: config },
    provideHttpClient(withInterceptors(API_INTERCEPTORS)),
  ]);
}
