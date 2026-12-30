import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LocalDatabase, NetworkMonitor, SessionStore } from '@cave/core';
import { OperationQueueService, ResourceApiService } from '@cave/data-access';
import { PERMISSIONS, type PurchaseOrder } from '@cave/domain';
import { type FakeNetwork, type MemoryDatabase, aProduct, aUser, provideTesting, until } from '@cave/testing';
import { firstValueFrom } from 'rxjs';
import { ReceptionPage } from './reception.page';
import { ReceptionService } from './reception.service';

const ORDER = {
  id: '3',
  orderNumber: 'PO-3',
  supplierId: '2',
  orderDate: '2026-03-01',
  status: 'CONFIRMED',
  totalAmount: 100,
  items: [
    { id: '1', productId: '1', orderedQuantity: 10, receivedQuantity: 0 },
    { id: '2', productId: '5', orderedQuantity: 2, receivedQuantity: 0 },
  ],
};

describe('receptions', () => {
  let http: HttpTestingController;
  let queue: OperationQueueService;
  let network: FakeNetwork;
  let database: MemoryDatabase;
  let receptions: ReceptionService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    queue = TestBed.inject(OperationQueueService);
    network = TestBed.inject(NetworkMonitor) as FakeNetwork;
    database = TestBed.inject(LocalDatabase) as MemoryDatabase;
    receptions = TestBed.inject(ReceptionService);
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.productView, PERMISSIONS.stockAdjust]), 'online');
    await database.repository('products').save(aProduct({ id: '1', name: 'Whisky' }));
  });
  afterEach(() => http.verify());

  async function next(path: string): Promise<TestRequest> {
    let found: TestRequest[] = [];
    await until(() => (found = http.match(({ url }) => url === `/api/v1/${path}`)).length > 0);
    return found[0];
  }

  /** Leaves the copy a synchronization makes on the device, then cuts the connection. */
  async function disconnect(): Promise<void> {
    const copies = { purchases: [ORDER], suppliers: [{ id: '2', name: 'Demo Supplier' }] };
    for (const [path, rows] of Object.entries(copies)) {
      await database
        .repository('metadata')
        .save({ id: `records:${path}`, value: { rows, savedAt: '2026-03-01T10:00:00.000Z' } });
    }
    network.online.set(false);
  }

  /** Reads the order; without a server the product names come from the local catalogue. */
  const read = () => firstValueFrom(TestBed.inject(ResourceApiService).get<PurchaseOrder>('purchases/3'));

  it('shows and receives a copied order without the server, one delivery after the other', async () => {
    await disconnect();
    const order = await read();
    expect(order).toMatchObject({ supplierName: 'Demo Supplier', items: [{ productName: 'Whisky' }, {}] });
    expect(await receptions.record(order, new Map([['1', 4]]))).toBe('queued');

    const partly = await read();
    expect(partly).toMatchObject({ status: 'PARTIALLY_RECEIVED', items: [{ receivedQuantity: 4 }, {}] });
    await receptions.record(
      partly,
      new Map([
        ['1', 6],
        ['2', 2],
      ]),
    );
    expect(await read()).toMatchObject({ status: 'RECEIVED' });
    expect(queue.operations().map(({ payload }) => payload)).toMatchObject([
      { attempted: false, items: [{ itemId: '1', receivedBefore: 0, quantity: 4 }] },
      { items: [{ receivedBefore: 4, quantity: 6 }, { quantity: 2 }] },
    ]);
  });

  const order = { ...ORDER, items: [ORDER.items[0]] } as unknown as PurchaseOrder;
  const some = new Map([['1', 4]]);

  it('keeps a reception whose answer was lost, and refuses another until it is settled', async () => {
    const saved = receptions.record(order, some);
    (await next('purchases/3/receive')).error(new ProgressEvent('error'));
    expect(await saved).toBe('queued');
    expect(queue.operations()[0].payload).toMatchObject({ attempted: true });
    await expect(receptions.record(order, some)).rejects.toMatchObject({ kind: 'validation' });

    network.online.set(false);
    const [operation] = queue.operations();
    await queue.commit([{ store: 'operations', type: 'put', value: { ...operation, status: 'CONFLICT' } }]);
    await expect(receptions.record(order, some)).rejects.toMatchObject({ kind: 'validation' });
  });

  it('keeps nothing when the server refuses or the device cannot save', async () => {
    const refused = receptions.record(order, some);
    (await next('purchases/3/receive')).flush({}, { status: 400, statusText: 'Bad' });
    await expect(refused).rejects.toMatchObject({ kind: 'validation' });

    network.online.set(false);
    database.failure = new Error('Disk full');
    await expect(receptions.record(order, some)).rejects.toThrow('Disk full');
    expect(queue.operations()).toEqual([]);
  });

  it('records what the form says', async () => {
    await disconnect();
    const fixture = TestBed.createComponent(ReceptionPage);
    fixture.componentRef.setInput('id', '3');
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    await until(() => {
      fixture.detectChanges();
      return page.querySelectorAll('input').length === 2;
    });
    const input = page.querySelector('input')!;
    input.value = '3';
    input.dispatchEvent(new Event('input'));
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    await until(() => queue.operations().length === 1);
    expect(queue.operations()[0].payload).toMatchObject({
      orderNumber: 'PO-3',
      items: [{ quantity: 3 }, { quantity: 2 }],
    });
  });
});
