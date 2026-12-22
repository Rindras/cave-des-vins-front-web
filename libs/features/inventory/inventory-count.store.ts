import { Injectable, computed, inject, signal } from '@angular/core';
import { toAppError } from '@cave/core';
import { type InventoryItem, type InventorySession, discrepancy, summarizeInventory } from '@cave/domain';
import { InventoryService } from './inventory.service';

export type CountFilter = 'ALL' | 'TO_COUNT' | 'DIFFERENCES';

@Injectable()
export class InventoryCountStore {
  private readonly service = inject(InventoryService);
  private readonly state = signal<InventorySession | null>(null);
  private readonly failure = signal<string | null>(null);

  readonly session = this.state.asReadonly();
  readonly saveError = this.failure.asReadonly();
  readonly term = signal('');
  readonly filter = signal<CountFilter>('ALL');
  readonly editable = computed(() => this.state()?.status === 'IN_PROGRESS');
  readonly summary = computed(() => summarizeInventory(this.state()?.items ?? []));
  readonly items = computed(() => {
    const term = this.term().trim().toLowerCase();
    return (this.state()?.items ?? []).filter(
      (item) => matchesFilter(item, this.filter()) && matchesTerm(item, term),
    );
  });

  async load(id: string): Promise<void> {
    this.state.set(await this.service.find(id));
  }

  /** Progress is saved on every change, so closing the application loses nothing. */
  record(productId: string, physicalQuantity: number | null): void {
    const session = this.state();
    if (!session || !this.editable()) {
      return;
    }
    const items = session.items.map((item) =>
      item.productId === productId ? { ...item, physicalQuantity } : item,
    );
    const updated = { ...session, items };
    this.state.set(updated);
    this.service.save(updated).then(
      () => this.failure.set(null),
      (error: unknown) => this.failure.set(toAppError(error).message),
    );
  }

  /** Narrows the list to the scanned product; returns whether it exists. */
  focusCode(code: string): boolean {
    const wanted = code.trim();
    const item = this.state()?.items.find(({ barcode, sku }) => barcode === wanted || sku === wanted);
    if (item) {
      this.filter.set('ALL');
      this.term.set(item.sku ?? item.productName);
    }
    return Boolean(item);
  }

  async submit(): Promise<void> {
    const session = this.state();
    if (session) {
      await this.service.submit(session);
    }
  }
}

function matchesFilter(item: InventoryItem, filter: CountFilter): boolean {
  switch (filter) {
    case 'TO_COUNT':
      return item.physicalQuantity === null;
    case 'DIFFERENCES':
      return Boolean(discrepancy(item));
    default:
      return true;
  }
}

function matchesTerm({ productName, sku, barcode }: InventoryItem, term: string): boolean {
  return !term || `${productName} ${sku ?? ''} ${barcode ?? ''}`.toLowerCase().includes(term);
}
