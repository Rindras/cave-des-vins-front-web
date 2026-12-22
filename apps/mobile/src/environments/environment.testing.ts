import { type AppConfig, DEFAULT_CONFIG } from '@cave/core';

export const environment: AppConfig = {
  ...DEFAULT_CONFIG,
  environment: 'testing',
  refreshTokenTransport: 'body',
  apiBaseUrl: 'https://testing.example.invalid/api/v1',
};
