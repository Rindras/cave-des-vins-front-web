import { Injectable, inject } from '@angular/core';
import { AppError, Clock, LocalDatabase, SessionStore } from '@cave/core';
import { OperationQueueService, PROVISIONAL_PREFIX } from '@cave/data-access';
import type { InventorySession } from '@cave/domain';
import { CatalogueStore } from '@cave/state';

/** Inventory sessions are prepared entirely on the device, then submitted through the queue. */
@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly repository = inject(LocalDatabase).repository('inventories');
  private readonly catalogue = inject(CatalogueStore);
  private readonly queue = inject(OperationQueueService);
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);
  private writes: Promise<void> = Promise.resolve();

  async list(): Promise<readonly InventorySession[]> {
    return (await this.repository.getAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  find(id: string): Promise<InventorySession | null> {
    return this.repository.getById(id);
  }

  async create(): Promise<InventorySession> {
    const user = this.session.user();
    const products = this.catalogue.products();
    if (!user || products.length === 0) {
      throw new AppError(
        'validation',
        $localize`The product catalogue is empty. Synchronize this device before starting an inventory.`,
      );
    }
    const id = this.clock.uuid();
    const session: InventorySession = {
      id,
      inventoryNumber: `${PROVISIONAL_PREFIX}${id.slice(0, 8).toUpperCase()}`,
      createdAt: this.clock.now(),
      createdById: user.id,
      createdBy: user.fullName,
      status: 'IN_PROGRESS',
      syncStatus: 'PENDING',
      items: products.map(({ id: productId, name, sku, barcode, availableStock }) => ({
        productId,
        productName: name,
        sku,
        barcode,
        theoreticalQuantity: availableStock,
        physicalQuantity: null,
      })),
    };
    await this.repository.save(session);
    return session;
  }

  /** Writes are chained, so a slow save can never overwrite a more recent one. */
  save(session: InventorySession): Promise<void> {
    this.writes = this.writes.catch(() => undefined).then(() => this.repository.save(session));
    return this.writes;
  }

  /** Products that were not counted are left out, so their stock is not changed. */
  async submit(session: InventorySession): Promise<void> {
    const items = session.items.filter(({ physicalQuantity }) => physicalQuantity !== null);
    if (items.length === 0) {
      throw new AppError('validation', $localize`Count at least one product first.`);
    }
    await this.writes.catch(() => undefined);
    const submitted: InventorySession = { ...session, status: 'SUBMITTED', syncStatus: 'PENDING' };
    await this.queue.enqueue(
      {
        operationType: 'INVENTORY_SUBMIT',
        entityType: 'INVENTORY',
        entityId: session.id,
        payload: { ...submitted, items },
      },
      { store: 'inventories', type: 'put', value: submitted },
    );
  }
}
