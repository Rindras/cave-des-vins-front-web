import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { Credentials, TokenResponse, UserProfile } from '@cave/domain';
import { type Observable, map } from 'rxjs';
import { API_PATHS, APP_CONFIG, AUTH_TIMEOUT_MS } from '../configuration';
import { anonymousContext } from '../network/interceptors';

interface CurrentUser {
  readonly id: string;
  readonly username: string;
  readonly email: string | null;
  readonly roles: readonly string[];
}

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;

  login({ username, password }: Credentials): Observable<TokenResponse> {
    return this.post(API_PATHS.login, { username, password });
  }

  refresh(refreshToken: string): Observable<TokenResponse> {
    return this.post(API_PATHS.refresh, { refreshToken });
  }

  /** The backend identifies the user by the access token, and revokes all their refresh tokens. */
  logout(): Observable<void> {
    return this.http.post<void>(this.url(API_PATHS.logout), {}, { timeout: AUTH_TIMEOUT_MS });
  }

  /** Permissions only come with the tokens, and accounts have no full name. */
  profile({ permissions }: TokenResponse): Observable<UserProfile> {
    return this.http.get<CurrentUser>(this.url(API_PATHS.me), { timeout: AUTH_TIMEOUT_MS }).pipe(
      map(({ id, username, email, roles }) => ({
        id,
        username,
        fullName: username,
        email: email ?? '',
        roles,
        permissions,
      })),
    );
  }

  private post<T>(path: string, body: unknown): Observable<T> {
    return this.http.post<T>(this.url(path), body, {
      context: anonymousContext(),
      timeout: AUTH_TIMEOUT_MS,
    });
  }

  private url(path: string): string {
    return `${this.baseUrl}/${path}`;
  }
}
