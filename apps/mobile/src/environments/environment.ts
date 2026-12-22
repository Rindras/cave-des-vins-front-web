import { type AppConfig, DEFAULT_CONFIG } from '@cave/core';

/** Production. Native applications have no origin of their own, so the API URL is absolute. */
export const environment: AppConfig = {
  ...DEFAULT_CONFIG,
  refreshTokenTransport: 'body',
  apiBaseUrl: 'https://api.example.invalid/api/v1',
};
