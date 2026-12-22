import type { BusinessDate, Identifiable, UtcTimestamp } from './common';

export interface Employee extends Identifiable {
  readonly firstName: string;
  readonly lastName: string;
  /** Computed by the backend, for display in lists. */
  readonly fullName: string;
  readonly position?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly hireDate: BusinessDate;
  readonly employmentStatus: string;
  readonly notes?: string;
  readonly username?: string;
}

export interface UserAccount extends Identifiable {
  readonly username: string;
  readonly fullName: string;
  readonly email: string;
  readonly roles: readonly string[];
  readonly active: boolean;
}

export interface Device extends Identifiable {
  readonly name: string;
  readonly userName: string;
  readonly lastSeenAt?: UtcTimestamp;
  readonly revoked: boolean;
}
