import { Injectable, computed, inject, signal } from '@angular/core';
import {
  DeviceService,
  LocalDatabase,
  METADATA_KEYS,
  NetworkMonitor,
  SYNC_BATCH_SIZE,
  SYNC_MAX_RETRIES,
  Clock,
  SessionStore,
  toAppError,
} from '@cave/core';
import type {
  LocalWrite,
  PendingOperation,
  SaleItem,
  SyncAcknowledgment,
  SyncChanges,
  SyncState,
  UtcTimestamp,
} from '@cave/domain';
import { Subject, firstValueFrom } from 'rxjs';
import { OperationQueueService } from './operation-queue.service';
import { SyncApiService } from './sync-api.service';

export interface SyncEvent {
  readonly type: 'completed' | 'failed' | 'conflict';
  readonly pushed: number;
}

const LOCK_NAME = 'cave-des-vins-sync';

/** Pushes queued operations in order, then pulls server changes. One run at a time per device. */
@Injectable({ providedIn: 'root' })
export class SyncEngineService {
  private readonly api = inject(SyncApiService);
  private readonly queue = inject(OperationQueueService);
  private readonly database = inject(LocalDatabase);
  private readonly products = this.database.repository('products');
  private readonly metadata = this.database.repository('metadata');
  private readonly network = inject(NetworkMonitor);
  private readonly session = inject(SessionStore);
  private readonly device = inject(DeviceService);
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
    const deviceId = await this.device.id();
    let applied = 0;
    // The snapshot is taken once, so an operation answered with RETRY waits for the next run.
    const operations = this.sendable(await this.queue.reload());
    for (let start = 0; start < operations.length; start += SYNC_BATCH_SIZE) {
      const batch = operations.slice(start, start + SYNC_BATCH_SIZE);
      await this.queue.commit(batch.map((operation) => putOperation({ ...operation, status: 'PROCESSING' })));
      let acknowledgments: readonly SyncAcknowledgment[];
      try {
        acknowledgments = await firstValueFrom(this.api.push(deviceId, batch));
      } catch (error) {
        // Unknown outcome: keep the same UUIDs so that a repeat is recognised as a duplicate.
        const { message } = toAppError(error);
        await this.queue.commit(
          batch.map((operation) => putOperation({ ...operation, status: 'PENDING', lastError: message })),
        );
        throw error;
      }
      applied += await this.acknowledge(batch, acknowledgments);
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

  private async acknowledge(
    batch: readonly PendingOperation[],
    acknowledgments: readonly SyncAcknowledgment[],
  ): Promise<number> {
    const byUuid = new Map(acknowledgments.map((ack) => [ack.operationUuid, ack]));
    let applied = 0;
    for (const operation of batch) {
      const ack = byUuid.get(operation.operationUuid);
      if (ack?.outcome === 'APPLIED' || ack?.outcome === 'DUPLICATE') {
        await this.queue.commit(await this.appliedWrites(operation, ack));
        applied++;
      } else {
        await this.queue.commit(await this.rejectedWrites(operation, ack));
      }
    }
    return applied;
  }

  private async appliedWrites(operation: PendingOperation, ack: SyncAcknowledgment): Promise<LocalWrite[]> {
    return [
      { store: 'operations', type: 'delete', id: operation.id },
      ...(await this.queue.entityStatus(operation, 'SYNCED', ack.reference)),
      ...(await this.stockWrites(operation)),
    ];
  }

  private async rejectedWrites(operation: PendingOperation, ack?: SyncAcknowledgment): Promise<LocalWrite[]> {
    const retryCount = operation.retryCount + 1;
    const temporary = !ack || ack.outcome === 'RETRY';
    const status = temporary
      ? retryCount >= SYNC_MAX_RETRIES
        ? 'FAILED'
        : 'PENDING'
      : ack.outcome === 'CONFLICT'
        ? 'CONFLICT'
        : 'FAILED';
    const lastError = ack?.message ?? $localize`The server did not process this operation.`;
    return [
      putOperation({ ...operation, status, retryCount, lastError }),
      ...(await this.queue.entityStatus(operation, status)),
    ];
  }

  /** Keeps local stock right between the acknowledgment and the pull that carries the new value. */
  private async stockWrites(operation: PendingOperation): Promise<LocalWrite[]> {
    if (operation.operationType !== 'SALE_CREATE') {
      return [];
    }
    const writes: LocalWrite[] = [];
    for (const item of (operation.payload as { items: readonly SaleItem[] }).items) {
      const product = await this.products.getById(item.productId);
      if (product) {
        writes.push({
          store: 'products',
          type: 'put',
          value: { ...product, availableStock: product.availableStock - item.quantity },
        });
      }
    }
    return writes;
  }

  private async pull(): Promise<void> {
    let cursor = ((await this.metadata.getById(METADATA_KEYS.syncCursor))?.value as string) ?? null;
    let changes: SyncChanges;
    do {
      changes = await firstValueFrom(this.api.pull(cursor));
      cursor = changes.cursor;
      // The cursor is saved with its data: an interrupted pull resumes without a gap.
      await this.database.commit([
        ...changes.products.map((value): LocalWrite => ({ store: 'products', type: 'put', value })),
        ...changes.categories.map((value): LocalWrite => ({ store: 'categories', type: 'put', value })),
        ...changes.deletedProductIds.map((id): LocalWrite => ({ store: 'products', type: 'delete', id })),
        ...changes.deletedCategoryIds.map((id): LocalWrite => ({ store: 'categories', type: 'delete', id })),
        { store: 'metadata', type: 'put', value: { id: METADATA_KEYS.syncCursor, value: cursor } },
      ]);
    } while (changes.hasMore);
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
