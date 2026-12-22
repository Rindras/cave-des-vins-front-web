import type { Permission } from '../business-rules/permissions';
import type { UtcTimestamp } from './common';

export interface UserProfile {
  readonly id: string;
  readonly username: string;
  readonly fullName: string;
  readonly email: string;
  readonly roles: readonly string[];
  readonly permissions: readonly Permission[];
}

export interface Credentials {
  readonly username: string;
  readonly password: string;
}

export interface TokenResponse {
  readonly accessToken: string;
  /** Usable once: each refresh returns a new one. */
  readonly refreshToken: string;
  readonly permissions: readonly Permission[];
}

/** Plaintext of the encrypted offline envelope. */
export interface OfflineGrant {
  readonly profile: UserProfile;
  /** Lets a session opened offline continue online; absent when the platform keeps it itself. */
  readonly refreshToken?: string;
  readonly deviceId: string;
  readonly verifiedAt: UtcTimestamp;
  readonly expiresAt: UtcTimestamp;
}
