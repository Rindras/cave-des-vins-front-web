import type { BusinessDate, Identifiable, UtcTimestamp } from './common';

export interface Employee extends Identifiable {
  readonly firstName: string;
  readonly lastName: string;
  /** Computed when the record is read, for display in lists. */
  readonly fullName: string;
  readonly phone?: string;
  readonly email?: string;
  readonly address?: string;
  readonly hireDate?: BusinessDate;
  readonly terminationDate?: BusinessDate;
  readonly employmentStatus: string;
  readonly notes?: string;
}

export interface UserAccount extends Identifiable {
  readonly username: string;
  readonly email?: string;
  readonly employeeId?: string;
  readonly employeeName?: string;
  readonly roles: readonly string[];
  readonly active: boolean;
  readonly lastLoginAt?: UtcTimestamp;
}
