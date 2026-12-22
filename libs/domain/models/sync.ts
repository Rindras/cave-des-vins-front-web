import type { OperationType, SyncStatus } from '../enums';
import type { Category, Product } from './catalogue';
import type { Identifiable, UtcTimestamp } from './common';

export interface PendingOperation extends Identifiable {
  /** Sent with the operation, so that the backend recognises a repeated one. */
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
  readonly outcome: SyncOutcome;
  /** Official number assigned by the backend (sale or inventory). */
  readonly reference?: string;
  /** Why the operation was refused, or what differs although it was accepted. */
  readonly message?: string;
}

export interface SyncChanges {
  /** Last stock movement taken into account. */
  readonly cursor: string;
  readonly products: readonly Product[];
  readonly categories: readonly Category[];
  readonly deletedProductIds: readonly string[];
  readonly deletedCategoryIds: readonly string[];
}

/** What the header indicator shows. */
export type SyncState = 'SYNCED' | 'PENDING' | 'SYNCING' | 'OFFLINE' | 'ERROR' | 'CONFLICT';
