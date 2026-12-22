import { InjectionToken } from '@angular/core';

export interface AppConfig {
  readonly environment: 'development' | 'testing' | 'staging' | 'production';
  readonly apiBaseUrl: string;
  /** The backend sends date-times without a zone, in its own local time: this is its offset from UTC. */
  readonly serverUtcOffset: string;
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
  serverUtcOffset: '+03:00',
  currency: 'MGA',
  currencyDisplay: 'Ar',
  numberLocale: 'fr-FR',
  // IANA files Madagascar under "Indian/"; "Africa/Antananarivo" does not exist and throws in Intl.
  businessTimeZone: 'Indian/Antananarivo',
  offlineSessionHours: 72,
  syncIntervalMs: 60_000,
};
