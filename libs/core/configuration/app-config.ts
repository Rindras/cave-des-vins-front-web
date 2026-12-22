import { InjectionToken } from '@angular/core';

export interface AppConfig {
  readonly environment: 'development' | 'testing' | 'staging' | 'production';
  readonly apiBaseUrl: string;
  /** Browsers use an HttpOnly refresh cookie; native clients send the token in the body. */
  readonly refreshTokenTransport: 'cookie' | 'body';
  readonly currency: string;
  readonly currencyDisplay: string;
  readonly numberLocale: string;
  readonly businessTimeZone: string;
  readonly offlineSessionHours: number;
  readonly syncIntervalMs: number;
}

export const APP_CONFIG = new InjectionToken<AppConfig>('APP_CONFIG');

export const DEFAULT_CONFIG: AppConfig = {
  environment: 'production',
  apiBaseUrl: '/api/v1',
  refreshTokenTransport: 'cookie',
  currency: 'MGA',
  currencyDisplay: 'Ar',
  numberLocale: 'fr-FR',
  // IANA files Madagascar under "Indian/"; "Africa/Antananarivo" does not exist and throws in Intl.
  businessTimeZone: 'Indian/Antananarivo',
  offlineSessionHours: 72,
  syncIntervalMs: 60_000,
};
