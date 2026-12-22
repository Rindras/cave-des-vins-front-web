import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Credentials, TokenResponse, UserProfile } from '@cave/domain';
import type { Observable } from 'rxjs';
import { API_PATHS, APP_CONFIG } from '../configuration';
import { anonymousContext } from '../network/interceptors';

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(APP_CONFIG);
  private readonly baseUrl = this.config.apiBaseUrl;

  login(credentials: Credentials, deviceId: string, rememberDevice: boolean): Observable<TokenResponse> {
    return this.post(API_PATHS.login, {
      ...credentials,
      deviceId,
      rememberDevice,
      refreshTokenTransport: this.config.refreshTokenTransport,
    });
  }

  refresh(deviceId: string, refreshToken: string | null): Observable<TokenResponse> {
    return this.post(API_PATHS.refresh, { deviceId, refreshToken });
  }

  logout(refreshToken: string | null): Observable<void> {
    return this.post(API_PATHS.logout, { refreshToken });
  }

  profile(): Observable<UserProfile> {
    return this.http.get<UserProfile>(`${this.baseUrl}/${API_PATHS.me}`);
  }

  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(`${this.baseUrl}/${path}`, body, {
      context: anonymousContext(),
      withCredentials: true,
    });
  }
}
