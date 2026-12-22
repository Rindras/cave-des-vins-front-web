import { Injectable, inject } from '@angular/core';
import type { Credentials, OfflineGrant, UserProfile } from '@cave/domain';
import { APP_CONFIG, METADATA_KEYS } from '../configuration';
import { Clock, LocalDatabase } from '../platform';
import { DeviceService } from './device.service';

interface Envelope {
  readonly salt: number[];
  readonly iv: number[];
  readonly data: number[];
}

interface Sealing {
  readonly salt: number[];
  readonly key: CryptoKey;
}

/** An open session. The password is not in it, and the key cannot be exported. */
export interface OpenVault {
  readonly name: string;
  readonly sealing: Sealing;
  readonly grant: OfflineGrant;
}

type Envelopes = Readonly<Record<string, Envelope>>;

const PBKDF2_ITERATIONS = 600_000;
const HOUR_MS = 3_600_000;

/**
 * Offline sign-in without storing a password.
 *
 * After an online login the user's profile is sealed with AES-GCM under a key derived from their
 * password. Opening it offline therefore needs that same password, and editing the stored bytes
 * (for example to become another user) fails authentication instead of changing the identity.
 *
 * In a browser the refresh token is sealed with it, so that work done offline can be sent once the
 * connection is back without asking for the password again. The key stays in memory only, and
 * cannot be exported.
 */
@Injectable({ providedIn: 'root' })
export class OfflineVaultService {
  private readonly metadata = inject(LocalDatabase).repository('metadata');
  private readonly config = inject(APP_CONFIG);
  private readonly clock = inject(Clock);
  private readonly device = inject(DeviceService);
  private current: OpenVault | null = null;

  async available(): Promise<boolean> {
    return Object.keys(await this.load()).length > 0;
  }

  async seal(credentials: Credentials, profile: UserProfile, refreshToken?: string): Promise<void> {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await deriveKey(credentials.password, salt);
    await this.write(normalize(credentials.username), { salt: [...salt], key }, profile, refreshToken);
  }

  /** The server has just confirmed the open session again: replaces its token and its expiry. */
  async renew(refreshToken?: string): Promise<void> {
    if (this.current) {
      const { name, sealing, grant } = this.current;
      await this.write(name, sealing, grant.profile, refreshToken);
    }
  }

  /** For a restart of the application: what `resume` needs to continue. */
  opened(): OpenVault | null {
    return this.current;
  }

  resume(vault: OpenVault | null): void {
    this.current = vault;
  }

  /** Forgets the key. What is stored stays readable with the password. */
  close(): void {
    this.current = null;
  }

  private async write(
    name: string,
    sealing: Sealing,
    profile: UserProfile,
    refreshToken?: string,
  ): Promise<void> {
    const verifiedAt = this.clock.now();
    const grant: OfflineGrant = {
      profile,
      refreshToken,
      deviceId: await this.device.id(),
      verifiedAt,
      expiresAt: new Date(Date.parse(verifiedAt) + this.config.offlineSessionHours * HOUR_MS).toISOString(),
    };
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      sealing.key,
      new TextEncoder().encode(JSON.stringify(grant)),
    );
    await this.store({
      ...(await this.load()),
      [name]: {
        salt: sealing.salt,
        iv: [...iv],
        data: [...new Uint8Array(data)],
      },
    });
    this.current = { name, sealing, grant };
  }

  /** Returns `null` for an unknown user, a wrong password, a tampered or an expired envelope. */
  async open(credentials: Credentials): Promise<OfflineGrant | null> {
    const name = normalize(credentials.username);
    const envelope = (await this.load())[name];
    if (!envelope) {
      return null;
    }
    try {
      const key = await deriveKey(credentials.password, Uint8Array.from(envelope.salt));
      const data = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: Uint8Array.from(envelope.iv) },
        key,
        Uint8Array.from(envelope.data),
      );
      const grant = JSON.parse(new TextDecoder().decode(data)) as OfflineGrant;
      if (!(await this.valid(grant))) {
        return null;
      }
      this.current = { name, sealing: { salt: envelope.salt, key }, grant };
      return grant;
    } catch {
      return null;
    }
  }

  async remove(username: string): Promise<void> {
    this.close();
    const envelopes = { ...(await this.load()) };
    delete envelopes[normalize(username)];
    await this.store(envelopes);
  }

  private async valid(grant: OfflineGrant): Promise<boolean> {
    const now = this.clock.now();
    // A clock set back before the last verification would otherwise extend the session.
    return now >= grant.verifiedAt && now < grant.expiresAt && grant.deviceId === (await this.device.id());
  }

  private async load(): Promise<Envelopes> {
    return ((await this.metadata.getById(METADATA_KEYS.offlineEnvelopes))?.value ?? {}) as Envelopes;
  }

  private store(value: Envelopes): Promise<void> {
    return this.metadata.save({ id: METADATA_KEYS.offlineEnvelopes, value });
  }
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITERATIONS },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function normalize(username: string): string {
  return username.trim().toLowerCase();
}
