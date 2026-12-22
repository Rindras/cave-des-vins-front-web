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
  /** Only returned to native clients; browsers receive an HttpOnly cookie instead. */
  readonly refreshToken?: string;
}

/** Plaintext of the encrypted offline envelope. */
export interface OfflineGrant {
  readonly profile: UserProfile;
  readonly deviceId: string;
  readonly verifiedAt: UtcTimestamp;
  readonly expiresAt: UtcTimestamp;
}
