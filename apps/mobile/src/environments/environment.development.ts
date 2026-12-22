import { type AppConfig, DEFAULT_CONFIG } from '@cave/core';

/** Served by `ng serve mobile`, which forwards /api to the local backend. */
export const environment: AppConfig = {
  ...DEFAULT_CONFIG,
  environment: 'development',
  refreshTokenTransport: 'body',
};
