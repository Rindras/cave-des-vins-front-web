import type { OperationType, SyncStatus } from '../enums';
import type { Category, Product } from './catalogue';
import type { Identifiable, UtcTimestamp } from './common';

export interface PendingOperation extends Identifiable {
  /** Idempotency key: the backend applies a given UUID at most once. */
  readonly operationUuid: string;
  readonly operationType: OperationType;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: unknown;
  readonly userId: string;
  readonly deviceId: string;
  readonly clientTimestamp: UtcTimestamp;
  readonly status: SyncStatus;
  readonly retryCount: number;
  readonly lastError?: string;
}

export type SyncOutcome = 'APPLIED' | 'DUPLICATE' | 'CONFLICT' | 'REJECTED' | 'RETRY';

export interface SyncAcknowledgment {
  readonly operationUuid: string;
  readonly outcome: SyncOutcome;
  /** Official number assigned by the backend (sale or inventory). */
  readonly reference?: string;
  readonly code?: string;
  readonly message?: string;
}

export interface SyncChanges {
  readonly cursor: string;
  readonly hasMore: boolean;
  readonly products: readonly Product[];
  readonly categories: readonly Category[];
  readonly deletedProductIds: readonly string[];
  readonly deletedCategoryIds: readonly string[];
}

/** What the header indicator shows. */
export type SyncState = 'SYNCED' | 'PENDING' | 'SYNCING' | 'OFFLINE' | 'ERROR' | 'CONFLICT';
