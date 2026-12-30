import { Injectable, computed, inject, signal } from '@angular/core';
import {
  LocalDatabase,
  METADATA_KEYS,
  NetworkMonitor,
  SYNC_MAX_RETRIES,
  Clock,
  SessionStore,
  toAppError,
} from '@cave/core';
import {
  type LocalWrite,
  type PendingOperation,
  type SyncAcknowledgment,
  type SyncState,
  type UtcTimestamp,
  stockEffect,
} from '@cave/domain';
import { Subject } from 'rxjs';
import { OfflineRecords } from '../api/offline-records.service';
import { CatalogueApiService } from './catalogue-api.service';
import { OperationQueueService } from './operation-queue.service';
import { SyncApiService } from './sync-api.service';

export interface SyncEvent {
  readonly type: 'completed' | 'failed' | 'conflict' | 'warning';
  readonly pushed: number;
  readonly message?: string;
}

const LOCK_NAME = 'cave-des-vins-sync';
/** Records whose list is copied to the device, and must be read again once one is sent. */
const COPIED_ENTITIES: ReadonlySet<string> = new Set(['EXPENSE', 'PURCHASE_ORDER']);

/** Pushes queued operations in order, then pulls server changes. One run at a time per device. */
@Injectable({ providedIn: 'root' })
export class SyncEngineService {
  private readonly api = inject(SyncApiService);
  private readonly catalogue = inject(CatalogueApiService);
  private readonly queue = inject(OperationQueueService);
  private readonly records = inject(OfflineRecords);
  private readonly database = inject(LocalDatabase);
  private readonly products = this.database.repository('products');
  private readonly metadata = this.database.repository('metadata');
  private readonly network = inject(NetworkMonitor);
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);

  private readonly running = signal(false);
  private readonly error = signal<string | null>(null);
  private readonly lastSuccess = signal<UtcTimestamp | null>(null);
  private readonly eventStream = new Subject<SyncEvent>();
  private current?: Promise<void>;
  private rerun = false;

  readonly events = this.eventStream.asObservable();
  readonly lastError = this.error.asReadonly();
  readonly lastSuccessfulSync = this.lastSuccess.asReadonly();
  readonly state = computed<SyncState>(() => {
    if (!this.network.online() || this.session.mode() === 'offline') {
      return 'OFFLINE';
    }
    if (this.running()) {
      return 'SYNCING';
    }
    if (this.queue.conflictCount() > 0) {
      return 'CONFLICT';
    }
    if (this.error() || this.queue.failedCount() > 0) {
      return 'ERROR';
    }
    return this.queue.waitingCount() > 0 ? 'PENDING' : 'SYNCED';
  });

  /** Loads the persisted queue. Must run before the first screen is shown. */
  async initialize(): Promise<void> {
    await this.queue.reload();
    const lastSync = await this.metadata.getById(METADATA_KEYS.lastSync);
    this.lastSuccess.set((lastSync?.value as UtcTimestamp | undefined) ?? null);
  }

  /** Never rejects: the outcome is exposed through `state`, `lastError` and `events`. */
  run(): Promise<void> {
    if (this.current) {
      // Work queued after the current run read the queue must not wait for the next trigger.
      this.rerun = true;
      return this.current;
    }
    if (!this.network.online() || this.session.mode() !== 'online') {
      return Promise.resolve();
    }
    this.current = this.loop().finally(() => (this.current = undefined));
    return this.current;
  }

  private async loop(): Promise<void> {
    do {
      this.rerun = false;
      await exclusive(() => this.synchronize());
    } while (this.rerun && !this.error());
  }

  private async synchronize(): Promise<void> {
    this.running.set(true);
    const conflictsBefore = this.queue.conflictCount();
    try {
      const pushed = await this.push();
      await this.pull();
      await this.records.refresh();
      const now = this.clock.now();
      await this.metadata.save({ id: METADATA_KEYS.lastSync, value: now });
      this.lastSuccess.set(now);
      this.error.set(null);
      const conflicted = this.queue.conflictCount() > conflictsBefore;
      this.eventStream.next({ type: conflicted ? 'conflict' : 'completed', pushed });
    } catch (error) {
      this.error.set(toAppError(error).message);
      this.eventStream.next({ type: 'failed', pushed: 0 });
    } finally {
      this.running.set(false);
    }
  }

  private async push(): Promise<number> {
    let applied = 0;
    // The snapshot is taken once, so an operation answered with RETRY waits for the next run.
    for (const operation of this.sendable(await this.queue.reload())) {
      await this.queue.commit([putOperation({ ...operation, status: 'PROCESSING' })]);
      let acknowledgment: SyncAcknowledgment;
      try {
        acknowledgment = await this.api.push(operation);
      } catch (error) {
        // Unknown outcome: keep the same UUID so that a repeat is recognised as a duplicate.
        const { message } = toAppError(error);
        await this.queue.commit([putOperation({ ...operation, status: 'PENDING', lastError: message })]);
        throw error;
      }
      applied += await this.acknowledge(operation, acknowledgment);
    }
    return applied;
  }

  /**
   * Only the signed-in user's work is sent, since the backend records it under their identity.
   * PROCESSING entries were interrupted by a crash and are sent again.
   */
  private sendable(operations: readonly PendingOperation[]): readonly PendingOperation[] {
    const userId = this.session.user()?.id;
    return operations.filter(
      (operation) =>
        operation.userId === userId && (operation.status === 'PENDING' || operation.status === 'PROCESSING'),
    );
  }

  private async acknowledge(operation: PendingOperation, ack: SyncAcknowledgment): Promise<number> {
    const applied = ack.outcome === 'APPLIED' || ack.outcome === 'DUPLICATE';
    await this.queue.commit(
      await (applied ? this.appliedWrites(operation, ack) : this.rejectedWrites(operation, ack)),
    );
    if (applied && COPIED_ENTITIES.has(operation.entityType)) {
      this.records.invalidate();
    }
    if (applied && ack.message) {
      this.eventStream.next({ type: 'warning', pushed: 1, message: `${ack.reference}: ${ack.message}` });
    }
    return Number(applied);
  }

  private async appliedWrites(operation: PendingOperation, ack: SyncAcknowledgment): Promise<LocalWrite[]> {
    return [
      { store: 'operations', type: 'delete', id: operation.id },
      ...(await this.queue.entityStatus(operation, 'SYNCED', ack)),
      ...(await this.stockWrites(operation)),
    ];
  }

  private async rejectedWrites(operation: PendingOperation, ack: SyncAcknowledgment): Promise<LocalWrite[]> {
    const retryCount = operation.retryCount + 1;
    const status =
      ack.outcome === 'CONFLICT'
        ? 'CONFLICT'
        : ack.outcome === 'RETRY' && retryCount < SYNC_MAX_RETRIES
          ? 'PENDING'
          : 'FAILED';
    const lastError = ack.message ?? $localize`The server did not process this operation.`;
    return [
      putOperation({ ...operation, status, retryCount, lastError }),
      ...(await this.queue.entityStatus(operation, status, ack)),
    ];
  }

  /** Keeps local stock right between the acknowledgment and the pull that carries the new value. */
  private async stockWrites(operation: PendingOperation): Promise<LocalWrite[]> {
    const writes: LocalWrite[] = [];
    for (const [productId, change] of stockEffect(operation)) {
      const product = await this.products.getById(productId);
      if (product) {
        writes.push({
          store: 'products',
          type: 'put',
          value: { ...product, availableStock: product.availableStock + change },
        });
      }
    }
    return writes;
  }

  private async pull(): Promise<void> {
    const [cursor, products, categories] = await Promise.all([
      this.metadata.getById(METADATA_KEYS.stockCursor),
      this.products.getAll(),
      this.database.repository('categories').getAll(),
    ]);
    const changes = await this.catalogue.changes({
      cursor: (cursor?.value as string | undefined) ?? null,
      products,
      categories,
    });
    // The cursor is saved with its data: an interrupted run resumes without a gap.
    await this.database.commit([
      ...changes.products.map((value): LocalWrite => ({ store: 'products', type: 'put', value })),
      ...changes.categories.map((value): LocalWrite => ({ store: 'categories', type: 'put', value })),
      ...changes.deletedProductIds.map((id): LocalWrite => ({ store: 'products', type: 'delete', id })),
      ...changes.deletedCategoryIds.map((id): LocalWrite => ({ store: 'categories', type: 'delete', id })),
      { store: 'metadata', type: 'put', value: { id: METADATA_KEYS.stockCursor, value: changes.cursor } },
    ]);
  }
}

function putOperation(value: PendingOperation): LocalWrite {
  return { store: 'operations', type: 'put', value };
}

/** Web Locks extend the "one run at a time" rule to other tabs sharing the same database. */
async function exclusive(task: () => Promise<void>): Promise<void> {
  if (globalThis.navigator?.locks) {
    await navigator.locks.request(LOCK_NAME, task);
  } else {
    await task();
  }
}
