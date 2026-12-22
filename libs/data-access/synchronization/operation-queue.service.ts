import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, Clock, DeviceService, LocalDatabase, SessionStore } from '@cave/core';
import type { LocalWrite, OperationType, PendingOperation, Sale, SyncAcknowledgment } from '@cave/domain';
import { Subject } from 'rxjs';

/** Starts every number given on the device, until the server assigns the official one. */
export const PROVISIONAL_PREFIX = 'TMP-';

export interface NewOperation {
  readonly operationType: OperationType;
  readonly entityType: string;
  readonly entityId: string;
  readonly payload: unknown;
}

/** Durable queue of work the backend has not acknowledged, mirrored in a signal. */
@Injectable({ providedIn: 'root' })
export class OperationQueueService {
  private readonly database = inject(LocalDatabase);
  private readonly repository = this.database.repository('operations');
  private readonly sales = this.database.repository('sales');
  private readonly inventories = this.database.repository('inventories');
  private readonly session = inject(SessionStore);
  private readonly device = inject(DeviceService);
  private readonly clock = inject(Clock);

  private readonly state = signal<readonly PendingOperation[]>([]);
  private readonly enqueuedEvents = new Subject<void>();

  readonly operations = this.state.asReadonly();
  readonly enqueued = this.enqueuedEvents.asObservable();
  readonly waitingCount = computed(
    () => this.state().filter(({ status }) => status === 'PENDING' || status === 'PROCESSING').length,
  );
  readonly failedCount = computed(() => this.state().filter(({ status }) => status === 'FAILED').length);
  readonly conflictCount = computed(() => this.state().filter(({ status }) => status === 'CONFLICT').length);

  async reload(): Promise<readonly PendingOperation[]> {
    const operations = (await this.repository.getAll()).sort((a, b) =>
      a.clientTimestamp.localeCompare(b.clientTimestamp),
    );
    this.state.set(operations);
    return operations;
  }

  /** Stores the business entity and its operation in one transaction: both exist, or neither. */
  async enqueue(operation: NewOperation, entityWrite: LocalWrite): Promise<void> {
    const user = this.session.user();
    if (!user) {
      throw new AppError('authentication', $localize`Please sign in again.`);
    }
    const uuid = this.clock.uuid();
    const value: PendingOperation = {
      ...operation,
      id: uuid,
      operationUuid: uuid,
      userId: user.id,
      deviceId: await this.device.id(),
      clientTimestamp: this.clock.now(),
      status: 'PENDING',
      retryCount: 0,
    };
    await this.commit([entityWrite, { store: 'operations', type: 'put', value }]);
    this.enqueuedEvents.next();
  }

  async commit(writes: readonly LocalWrite[]): Promise<void> {
    await this.database.commit(writes);
    await this.reload();
  }

  async retry(operation: PendingOperation): Promise<void> {
    await this.commit([
      {
        store: 'operations',
        type: 'put',
        value: { ...operation, status: 'PENDING', retryCount: 0, lastError: undefined },
      },
      ...(await this.entityStatus(operation, 'PENDING')),
    ]);
    this.enqueuedEvents.next();
  }

  /** Explicit manager decision. A sale stays visible, marked as cancelled with the reason. */
  async discard(operation: PendingOperation, reason: string): Promise<void> {
    const sale = operation.operationType === 'SALE_CREATE' && (await this.sales.getById(operation.entityId));
    const saleWrites: LocalWrite[] = sale
      ? [{ store: 'sales', type: 'put', value: cancelled(sale, reason) }]
      : await this.reopenInventory(operation);
    await this.commit([{ store: 'operations', type: 'delete', id: operation.id }, ...saleWrites]);
  }

  /** Write that aligns the status shown on the entity with the one of its operation. */
  async entityStatus(
    operation: PendingOperation,
    syncStatus: PendingOperation['status'],
    ack?: SyncAcknowledgment,
  ): Promise<LocalWrite[]> {
    if (operation.operationType === 'SALE_CREATE') {
      const sale = await this.sales.getById(operation.entityId);
      return sale
        ? [
            {
              store: 'sales',
              type: 'put',
              value: {
                ...sale,
                syncStatus,
                saleNumber: ack?.reference ?? sale.saleNumber,
                syncWarning: ack?.message,
              },
            },
          ]
        : [];
    }
    const session = await this.inventories.getById(operation.entityId);
    return session
      ? [
          {
            store: 'inventories',
            type: 'put',
            value: { ...session, syncStatus, inventoryNumber: ack?.reference ?? session.inventoryNumber },
          },
        ]
      : [];
  }

  private async reopenInventory(operation: PendingOperation): Promise<LocalWrite[]> {
    const session = await this.inventories.getById(operation.entityId);
    return session
      ? [
          {
            store: 'inventories',
            type: 'put',
            value: { ...session, status: 'IN_PROGRESS', syncStatus: 'PENDING' },
          },
        ]
      : [];
  }
}

function cancelled(sale: Sale, cancellationReason: string): Sale {
  if (!sale.saleNumber.startsWith(PROVISIONAL_PREFIX)) {
    // The server has the sale: only sending the rest (its payment) is given up.
    return { ...sale, syncStatus: 'SYNCED', syncWarning: cancellationReason };
  }
  return { ...sale, status: 'CANCELLED', syncStatus: 'FAILED', cancellationReason };
}
