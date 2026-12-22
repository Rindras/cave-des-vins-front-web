import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import type { Credentials, TokenResponse, UserProfile } from '@cave/domain';
import { type Observable, defer, finalize, firstValueFrom, from, of, shareReplay } from 'rxjs';
import { AppError, toAppError } from '../network/app-error';
import { NetworkMonitor, RefreshTokenVault } from '../platform';
import { AuthApiService } from './auth-api.service';
import { DeviceService } from './device.service';
import { OfflineVaultService } from './offline-vault.service';
import { SessionStore } from './session.store';

/** Backend codes meaning the device itself is no longer trusted. */
const REVOCATION_CODES = new Set(['DEVICE_REVOKED', 'USER_DISABLED']);

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(AuthApiService);
  private readonly session = inject(SessionStore);
  private readonly offlineVault = inject(OfflineVaultService);
  private readonly tokenVault = inject(RefreshTokenVault);
  private readonly device = inject(DeviceService);
  private readonly network = inject(NetworkMonitor);
  private readonly router = inject(Router);

  private token: string | null = null;
  private refreshing: Observable<string> | null = null;

  accessToken(): string | null {
    return this.token;
  }

  async login(credentials: Credentials, rememberDevice: boolean): Promise<void> {
    if (!this.network.online()) {
      return this.loginOffline(credentials);
    }
    try {
      await this.acceptTokens(
        await firstValueFrom(this.api.login(credentials, await this.device.id(), rememberDevice)),
      );
    } catch (error) {
      const appError = toAppError(error);
      if (appError.transient) {
        return this.loginOffline(credentials);
      }
      await this.handleRevocation(appError);
      throw appError;
    }
    const profile = await firstValueFrom(this.api.profile());
    if (rememberDevice) {
      await this.offlineVault.seal(credentials, profile);
    } else {
      await this.offlineVault.remove(credentials.username);
    }
    this.session.start(profile, 'online');
  }

  /** Resumes the server session at startup or on reconnection. Never throws. */
  async restore(): Promise<void> {
    if (!this.network.online()) {
      return;
    }
    const previous = this.session.user();
    try {
      await firstValueFrom(this.refreshAfter(this.token));
      const profile = await firstValueFrom(this.api.profile());
      if (previous && !sameUser(previous, profile)) {
        // The cookie belongs to someone else than the person working offline.
        await this.endSession();
        return;
      }
      this.session.start(profile, 'online');
    } catch {
      // Rejections already ended the session in refresh(); connection problems keep it offline.
    }
  }

  /**
   * Returns a token newer than `stale`. Concurrent callers share one refresh request, and a caller
   * whose token was already replaced gets the current one without another request.
   */
  refreshAfter(stale: string | null): Observable<string> {
    if (this.token && this.token !== stale) {
      return of(this.token);
    }
    return (this.refreshing ??= defer(() => from(this.refresh())).pipe(
      finalize(() => (this.refreshing = null)),
      shareReplay({ bufferSize: 1, refCount: false }),
    ));
  }

  async logout(): Promise<void> {
    const refreshToken = await this.tokenVault.read();
    if (this.network.online()) {
      // Best effort: the local session must end even when the server cannot be told.
      await firstValueFrom(this.api.logout(refreshToken)).catch(() => undefined);
    }
    await this.endSession();
  }

  private async loginOffline(credentials: Credentials): Promise<void> {
    const profile = await this.offlineVault.open(credentials);
    if (!profile) {
      throw new AppError(
        'authentication',
        $localize`Offline sign-in is not possible. Check your password, or connect to the Internet if you have not signed in on this device recently.`,
      );
    }
    this.session.start(profile, 'offline');
  }

  private async refresh(): Promise<string> {
    try {
      const tokens = await firstValueFrom(
        this.api.refresh(await this.device.id(), await this.tokenVault.read()),
      );
      return await this.acceptTokens(tokens);
    } catch (error) {
      const appError = toAppError(error);
      if (!appError.transient) {
        await this.handleRevocation(appError);
        await this.endSession();
      }
      throw appError;
    }
  }

  private async acceptTokens(tokens: TokenResponse): Promise<string> {
    this.token = tokens.accessToken;
    if (tokens.refreshToken) {
      await this.tokenVault.write(tokens.refreshToken);
    }
    return tokens.accessToken;
  }

  private async handleRevocation(error: AppError): Promise<void> {
    if (error.code && REVOCATION_CODES.has(error.code)) {
      await this.offlineVault.clear();
    }
  }

  /** Unsynchronized work is deliberately left in the local database. */
  private async endSession(): Promise<void> {
    const wasAuthenticated = this.session.authenticated();
    this.token = null;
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
