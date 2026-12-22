import { TestBed } from '@angular/core/testing';
import { LocalDatabase, SessionStore } from '@cave/core';
import { OperationQueueService } from '@cave/data-access';
import type { InventorySession } from '@cave/domain';
import { CatalogueStore } from '@cave/state';
import { aProduct, aUser, provideTesting, until } from '@cave/testing';
import { InventoryCountStore } from './inventory-count.store';
import { InventoryService } from './inventory.service';

describe('inventory', () => {
  let service: InventoryService;
  let store: InventoryCountStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideTesting(), InventoryCountStore] });
    const products = TestBed.inject(LocalDatabase).repository('products');
    await products.save(aProduct({ availableStock: 10 }));
    await products.save(aProduct({ id: 'product-2', name: 'Rhum', sku: 'SKU-2', barcode: '456' }));
    await TestBed.inject(CatalogueStore).load();
    TestBed.inject(SessionStore).start(aUser(), 'offline');
    service = TestBed.inject(InventoryService);
    store = TestBed.inject(InventoryCountStore);
    await store.load((await service.create()).id);
  });

  it('saves progress so that the count can be resumed', async () => {
    store.record('product-1', 8);
    store.record('product-1', 7);
    const id = store.session()!.id;
    let saved: InventorySession | null = null;
    void service.find(id).then((session) => (saved = session));
    await until(() => saved !== null);
    await store.load(id);
    expect(store.summary()).toMatchObject({ counted: 1, shortages: 1, totalAdjustment: -3 });
  });

  it('filters by progress and by scanned code', () => {
    store.record('product-1', 10);
    store.filter.set('TO_COUNT');
    expect(store.items().map(({ productId }) => productId)).toEqual(['product-2']);
    expect(store.focusCode('123')).toBe(true);
    expect(store.items().map(({ productId }) => productId)).toEqual(['product-1']);
    expect(store.focusCode('unknown')).toBe(false);
  });

  it('submits counted products only, and locks the session', async () => {
    await expect(store.submit()).rejects.toMatchObject({ kind: 'validation' });
    store.record('product-1', 0);
    await store.submit();
    const [operation] = TestBed.inject(OperationQueueService).operations();
    expect((operation.payload as InventorySession).items.map(({ productId }) => productId)).toEqual([
      'product-1',
    ]);
    await store.load(store.session()!.id);
    expect(store.editable()).toBe(false);
  });
});
