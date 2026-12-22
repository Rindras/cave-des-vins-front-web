import { TestBed } from '@angular/core/testing';
import { LocalDatabase, RestartService, SessionStore } from '@cave/core';
import { OperationQueueService } from '@cave/data-access';
import { PERMISSIONS } from '@cave/domain';
import { CatalogueStore } from '@cave/state';
import { type MemoryDatabase, aProduct, aUser, provideTesting } from '@cave/testing';
import { CartStore } from './cart.store';
import { PosPage } from './pos.page';
import { SalesService } from './sales.service';

describe('sales', () => {
  let database: MemoryDatabase;
  let cart: CartStore;
  let sales: SalesService;
  let catalogue: CatalogueStore;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideTesting()] });
    database = TestBed.inject(LocalDatabase) as MemoryDatabase;
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.saleCreate]), 'offline');
    cart = TestBed.inject(CartStore);
    sales = TestBed.inject(SalesService);
    catalogue = TestBed.inject(CatalogueStore);
    await database.repository('products').save(aProduct());
    await catalogue.load();
    TestBed.tick();
  });

  it('saves the sale with its operation and lowers the local stock', async () => {
    cart.add(aProduct());
    cart.setQuantity('product-1', 3);
    const sale = await sales.register(cart.lines(), { method: 'CASH', amountReceived: 50_000 });
    expect(sale).toMatchObject({ total: 30_000, changeDue: 20_000, syncStatus: 'PENDING' });
    expect(await database.repository('sales').getById(sale.id)).toEqual(sale);
    expect(TestBed.inject(OperationQueueService).operations()[0]).toMatchObject({
      entityId: sale.id,
      userId: 'user-1',
    });
    expect(catalogue.products()[0].availableStock).toBe(7);
  });

  it('reports a failure when the device cannot store the sale', async () => {
    cart.add(aProduct());
    // Creates the device identifier first, so the failure hits the sale itself.
    await sales.register(cart.lines(), { method: 'BANK_CARD', amountReceived: 10_000 });
    database.failure = new Error('Disk full');
    await expect(
      sales.register(cart.lines(), { method: 'BANK_CARD', amountReceived: 10_000 }),
    ).rejects.toThrow('Disk full');
    database.failure = null;
    expect(await sales.deviceSales()).toHaveLength(1);
  });

  it('keeps the cart when the application restarts, for the same person only', async () => {
    cart.add(aProduct());
    const restart = TestBed.inject(RestartService);
    vi.spyOn(restart as unknown as { reload(): void }, 'reload').mockReturnValue();
    await restart.restart();
    await restart.load();
    const reopen = () => TestBed.runInInjectionContext(() => new CartStore());
    const lines = cart.lines();
    expect(reopen().lines()).toEqual(lines);
    await restart.restart();
    await restart.load();
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.saleCreate], 'user-2'), 'offline');
    expect(reopen().lines()).toEqual([]);
  });

  it('refuses an insufficient payment, an empty cart and a user without permission', async () => {
    cart.add(aProduct());
    const pay = (amountReceived: number) => sales.register(cart.lines(), { method: 'CASH', amountReceived });
    await expect(pay(9_999)).rejects.toMatchObject({ kind: 'validation' });
    await expect(sales.register([], { method: 'CASH', amountReceived: 0 })).rejects.toMatchObject({
      kind: 'validation',
    });
    TestBed.inject(SessionStore).start(aUser([]), 'online');
    await expect(pay(10_000)).rejects.toMatchObject({ kind: 'authorization' });
  });

  it('empties the cart when another user signs in', () => {
    cart.add(aProduct());
    TestBed.inject(SessionStore).start(aUser([], 'user-2'), 'online');
    TestBed.tick();
    expect(cart.count()).toBe(0);
  });

  it('searches without accents, and finds exact codes', () => {
    expect(catalogue.search('rose')).toHaveLength(1);
    expect(catalogue.search('rose', 'other-category')).toHaveLength(0);
    expect(catalogue.findByCode(' 123 ')?.id).toBe('product-1');
  });

  it('adds a scanned product to the cart from the point of sale', async () => {
    const fixture = TestBed.createComponent(PosPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = '123';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    await fixture.whenStable();
    expect(cart.count()).toBe(1);
    expect(element.querySelector('cdv-cart')?.textContent).toContain('Rosé');
  });
});
