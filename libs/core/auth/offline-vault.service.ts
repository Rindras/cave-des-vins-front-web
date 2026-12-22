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

type Envelopes = Readonly<Record<string, Envelope>>;

const PBKDF2_ITERATIONS = 600_000;
const HOUR_MS = 3_600_000;

/**
 * Offline sign-in without storing a password.
 *
 * After an online login the user's profile is sealed with AES-GCM under a key derived from their
 * password. Opening it offline therefore needs that same password, and editing the stored bytes
 * (for example to become another user) fails authentication instead of changing the identity.
 */
@Injectable({ providedIn: 'root' })
export class OfflineVaultService {
  private readonly metadata = inject(LocalDatabase).repository('metadata');
  private readonly config = inject(APP_CONFIG);
  private readonly clock = inject(Clock);
  private readonly device = inject(DeviceService);

  async available(): Promise<boolean> {
    return Object.keys(await this.load()).length > 0;
  }

  async seal(credentials: Credentials, profile: UserProfile): Promise<void> {
    const verifiedAt = this.clock.now();
    const grant: OfflineGrant = {
      profile,
      deviceId: await this.device.id(),
      verifiedAt,
      expiresAt: new Date(Date.parse(verifiedAt) + this.config.offlineSessionHours * HOUR_MS).toISOString(),
    };
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(credentials.password, salt);
    const data = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(JSON.stringify(grant)),
    );
    await this.store({
      ...(await this.load()),
      [normalize(credentials.username)]: {
        salt: [...salt],
        iv: [...iv],
        data: [...new Uint8Array(data)],
      },
    });
  }

  /** Returns `null` for an unknown user, a wrong password, a tampered or an expired envelope. */
  async open(credentials: Credentials): Promise<UserProfile | null> {
    const envelope = (await this.load())[normalize(credentials.username)];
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
      return (await this.valid(grant)) ? grant.profile : null;
    } catch {
      return null;
    }
  }

  /** Used when the backend revokes the device or the account. */
  clear(): Promise<void> {
    return this.metadata.delete(METADATA_KEYS.offlineEnvelopes);
  }

  async remove(username: string): Promise<void> {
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
