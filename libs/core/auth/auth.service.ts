import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { Credentials, TokenResponse, UserProfile } from '@cave/domain';
import { type Observable, defer, finalize, firstValueFrom, from, of, shareReplay } from 'rxjs';
import { AppError, toAppError } from '../network/app-error';
import { NetworkMonitor, RefreshTokenVault, RestartService } from '../platform';
import { AuthApiService } from './auth-api.service';
import { OfflineVaultService, type OpenVault } from './offline-vault.service';
import { SessionStore } from './session.store';

interface KeptSession {
  readonly user: UserProfile;
  /** Browsers only. Mobile applications already have the token in the Keychain or Keystore. */
  readonly browser?: { readonly refreshToken: string | null; readonly vault: OpenVault | null };
}

const KEPT_SESSION = 'session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly offlineVault = inject(OfflineVaultService);
  private readonly tokenVault = inject(RefreshTokenVault);
  private readonly network = inject(NetworkMonitor);
  private readonly router = inject(Router);
  private readonly restart = inject(RestartService);

  private refreshing: Observable<TokenResponse> | null = null;
  private tokens: TokenResponse | null = null;

  constructor() {
    this.restart.keep(KEPT_SESSION, () => this.keepSession());
  }

  accessToken(): string | null {
    return this.tokens?.accessToken ?? null;
  }

  async login(credentials: Credentials, rememberDevice: boolean): Promise<void> {
    if (!this.network.online()) {
      return this.loginOffline(credentials);
    }
    let tokens: TokenResponse;
    try {
      tokens = await firstValueFrom(this.api.login(credentials));
    } catch (error) {
      const appError = toAppError(error);
      if (appError.transient) {
        // The password may be right: blame the connection, not the person.
        return this.loginOffline(credentials).catch(() => Promise.reject(appError));
      }
      throw appError;
    }
    this.offlineVault.close();
    await this.acceptTokens(tokens);
    const profile = await firstValueFrom(this.api.profile(tokens));
    if (rememberDevice) {
      await this.offlineVault.seal(credentials, profile, this.sealable(tokens));
    } else {
      await this.offlineVault.remove(credentials.username);
    }
    this.session.start(profile, 'online');
  }

  /** Resumes the server session at startup or on reconnection. Never throws. */
  async restore(): Promise<void> {
    await this.resume();
    if (!this.network.online()) {
      return;
    }
    const previous = this.session.user();
    try {
      const tokens = await firstValueFrom(this.refreshAfter(this.accessToken()));
      const profile = await firstValueFrom(this.api.profile(tokens));
      if (previous && !sameUser(previous, profile)) {
        // The stored token belongs to someone else than the person working offline.
        await this.endSession();
        return;
      }
      this.session.start(profile, 'online');
    } catch {
      // Rejections already ended the session in refresh(); connection problems keep it offline.
    }
  }

  /**
   * Returns tokens newer than `stale`. Concurrent callers share one refresh request, and a caller
   * whose token was already replaced gets the current one without another request.
   */
  refreshAfter(stale: string | null): Observable<TokenResponse> {
    if (this.tokens && this.tokens.accessToken !== stale) {
      return of(this.tokens);
    }
    return (this.refreshing ??= defer(() => from(this.refresh())).pipe(
      finalize(() => (this.refreshing = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    ));
  }

  async logout(): Promise<void> {
    if (this.network.online() && this.tokens) {
      // Best effort: the local session must end even when the server cannot be told.
      await firstValueFrom(this.api.logout(), { defaultValue: undefined }).catch(() => undefined);
    }
    await this.endSession();
  }

  private async keepSession(): Promise<KeptSession | undefined> {
    if (this.refreshing) {
      // The token being replaced would no longer work after the restart.
      await firstValueFrom(this.refreshing).catch(() => undefined);
    }
    const user = this.session.user();
    if (!user) {
      return undefined;
    }
    return this.tokenVault.persistent
      ? { user }
      : {
          user,
          browser: { refreshToken: await this.tokenVault.read(), vault: this.offlineVault.opened() },
        };
  }

  /** Continues the session of before a restart, without the server at first. */
  private async resume(): Promise<void> {
    const kept = this.restart.take(KEPT_SESSION) as KeptSession | undefined;
    if (!kept) {
      return;
    }
    if (kept.browser) {
      this.offlineVault.resume(kept.browser.vault);
      await this.tokenVault.write(kept.browser.refreshToken);
    }
    this.session.start(kept.user, 'offline');
  }

  private async loginOffline(credentials: Credentials): Promise<void> {
    const grant = await this.offlineVault.open(credentials);
    if (!grant) {
      throw new AppError(
        'authentication',
        $localize`Offline sign-in is not possible. Check your password, or connect to the Internet if you have not signed in on this device recently.`,
      );
    }
    if (grant.refreshToken) {
      await this.tokenVault.write(grant.refreshToken);
    }
    this.session.start(grant.profile, 'offline');
  }

  private async refresh(): Promise<TokenResponse> {
    try {
      const refreshToken = await this.tokenVault.read();
      if (!refreshToken) {
        throw new AppError('authentication', $localize`Your session has ended. Please sign in again.`);
      }
      const tokens = await firstValueFrom(this.api.refresh(refreshToken));
      await this.acceptTokens(tokens);
      return tokens;
    } catch (error) {
      const appError = toAppError(error);
      if (!appError.transient) {
        await this.endSession();
      }
      throw appError;
    }
  }

  private async acceptTokens(tokens: TokenResponse): Promise<void> {
    this.tokens = tokens;
    await this.tokenVault.write(tokens.refreshToken);
    // The previous refresh token no longer works, so the sealed copy has to follow.
    await this.offlineVault.renew(this.sealable(tokens));
  }

  private sealable({ refreshToken }: TokenResponse): string | undefined {
    return this.tokenVault.persistent ? undefined : refreshToken;
  }

  /** Unsynchronized work is deliberately left in the local database. */
  private async endSession(): Promise<void> {
    const wasAuthenticated = this.session.authenticated();
    this.tokens = null;
    this.offlineVault.close();
    await this.tokenVault.write(null);
    this.session.clear();
    if (wasAuthenticated) {
      await this.router.navigateByUrl('/login');
    }
  }
}

function sameUser(a: UserProfile, b: UserProfile): boolean {
  return a.id === b.id;
}
