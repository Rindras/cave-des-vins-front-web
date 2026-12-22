import { type AppConfig, DEFAULT_CONFIG } from '@cave/core';

export const environment: AppConfig = {
  ...DEFAULT_CONFIG,
  environment: 'staging',
  refreshTokenTransport: 'body',
  apiBaseUrl: 'https://staging.example.invalid/api/v1',
};
