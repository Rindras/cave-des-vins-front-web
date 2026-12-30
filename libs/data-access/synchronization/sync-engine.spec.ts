import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LocalDatabase, NetworkMonitor, SessionStore } from '@cave/core';
import type { InventorySession, Sale, SyncChanges } from '@cave/domain';
import { type FakeNetwork, type MemoryDatabase, aProduct, aUser, provideTesting, until } from '@cave/testing';
import type { MockInstance } from 'vitest';
import { CatalogueApiService } from './catalogue-api.service';
import { OperationQueueService } from './operation-queue.service';
import { SyncEngineService } from './sync-engine.service';

const SALES = '/api/v1/sales';
const PAYMENTS = '/api/v1/payments';
const NO_CHANGES: SyncChanges = {
  cursor: '1',
  products: [],
  categories: [],
  deletedProductIds: [],
  deletedCategoryIds: [],
};
const refusal = (code: string, message = 'No') => ({ success: false, error: { code, message } });
const CONFLICT = { status: 409, statusText: 'Conflict' };

describe('SyncEngineService', () => {
  let http: HttpTestingController;
  let engine: SyncEngineService;
  let queue: OperationQueueService;
  let database: MemoryDatabase;
  let session: SessionStore;
  let changes: MockInstance<CatalogueApiService['changes']>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    engine = TestBed.inject(SyncEngineService);
    queue = TestBed.inject(OperationQueueService);
    database = TestBed.inject(LocalDatabase) as MemoryDatabase;
    session = TestBed.inject(SessionStore);
    session.start(aUser(), 'online');
    changes = vi.spyOn(TestBed.inject(CatalogueApiService), 'changes').mockResolvedValue(NO_CHANGES);
  });
  afterEach(() => http.verify());

  async function enqueueSale(id: string, quantity = 1, productId = 'product-1'): Promise<void> {
    const sale = {
      id,
      saleNumber: `TMP-${id}`,
      items: [{ productId, productName: 'Rosé', quantity, discount: 0 }],
      createdAt: '2026-03-01T10:00:00.000Z',
      total: 10_000,
      paymentMethod: 'CASH',
      status: 'COMPLETED',
      syncStatus: 'PENDING',
    } as unknown as Sale;
    await queue.enqueue(
      { operationType: 'SALE_CREATE', entityType: 'SALE', entityId: id, payload: sale },
      { store: 'sales', type: 'put', value: sale },
    );
  }

  async function next(url: string): Promise<TestRequest> {
    let found: TestRequest[] = [];
    await until(() => (found = http.match((request) => request.url === url)).length > 0);
    expect(found).toHaveLength(1);
    return found[0];
  }

  const recorded = (operationUuid: unknown, totalAmount = 10_000) => ({
    id: 5,
    saleNumber: 'S-1',
    operationUuid,
    saleDate: '2026-03-01T13:00:00',
    totalAmount,
  });
  const uuidOf = (request: TestRequest) => (request.request.body as { operationUuid: string }).operationUuid;

  /** Answers the whole exchange of one sale. */
  async function accept(totalAmount?: number): Promise<void> {
    const sale = await next(SALES);
    sale.flush(recorded(uuidOf(sale), totalAmount));
    (await next(`${SALES}/5/payments`)).flush([]);
    (await next(PAYMENTS)).flush({ id: 1 });
  }

  it('sends the sale then its payment, and keeps stock right before the pull', async () => {
    await database.repository('products').save(aProduct({ availableStock: 10 }));
    await enqueueSale('a', 3);
    changes.mockImplementation(({ products }) => {
      expect(products[0].availableStock).toBe(7);
      return Promise.resolve(NO_CHANGES);
    });
    const run = engine.run();
    const sale = await next(SALES);
    expect(sale.request.body).toMatchObject({
      saleDate: '2026-03-01T13:00:00.000',
      items: [{ productId: 'product-1', quantity: 3, discountAmount: 0 }],
    });
    sale.flush(recorded(uuidOf(sale)));
    (await next(`${SALES}/5/payments`)).flush([]);
    const payment = await next(PAYMENTS);
    expect(payment.request.body).toMatchObject({ saleId: '5', paymentMethod: 'CASH', amount: 10_000 });
    payment.flush({ id: 1 });
    await run;
    expect(changes).toHaveBeenCalledTimes(1);
    expect(await database.repository('sales').getById('a')).toMatchObject({
      saleNumber: 'S-1',
      syncStatus: 'SYNCED',
    });
    expect(queue.operations()).toEqual([]);
    expect(engine.state()).toBe('SYNCED');
  });

  it.each([
    ['adds the payment that was missing', [], 1],
    ['does not pay twice', [{ id: 1 }], 0],
  ])('recognises a sale whose answer was lost, and %s', async (_case, payments, created) => {
    await enqueueSale('a');
    const first = engine.run();
    const lost = await next(SALES);
    const operationUuid = uuidOf(lost);
    lost.error(new ProgressEvent('error'));
    await first;
    expect(engine.state()).toBe('ERROR');
    expect(queue.operations()[0]).toMatchObject({ status: 'PENDING', operationUuid });

    const second = engine.run();
    const repeated = await next(SALES);
    expect(uuidOf(repeated)).toBe(operationUuid);
    repeated.flush(refusal('DUPLICATE_OPERATION'), CONFLICT);
    (await next(SALES)).flush({ content: [recorded(operationUuid)], totalElements: 1, last: true });
    (await next(`${SALES}/5/payments`)).flush(payments);
    if (created) {
      (await next(PAYMENTS)).flush({ id: 1 });
    }
    await second;
    expect(queue.operations()).toEqual([]);
  });

  it('warns when the server recorded another total than the one collected', async () => {
    const warnings: (string | undefined)[] = [];
    engine.events.subscribe(({ type, message }) => type === 'warning' && warnings.push(message));
    await enqueueSale('a');
    const run = engine.run();
    await accept(12_000);
    await run;
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('12000');
    expect(queue.operations()).toEqual([]);
  });

  it('keeps a conflicting operation until someone retries or gives it up', async () => {
    await enqueueSale('a', 1, '1');
    const run = engine.run();
    (await next(SALES)).flush(
      refusal('INSUFFICIENT_STOCK', 'Insufficient stock for product id: 1, available: 0'),
      CONFLICT,
    );
    await run;
    expect(engine.state()).toBe('CONFLICT');
    expect(queue.operations()[0].status).toBe('CONFLICT');
    expect(queue.operations()[0].lastError).toBe('Not enough stock of Rosé.');

    // Not sent again by itself.
    await engine.run();

    await queue.discard(queue.operations()[0], 'Broken bottle');
    expect(queue.operations()).toEqual([]);
    expect(await database.repository('sales').getById('a')).toMatchObject({
      status: 'CANCELLED',
      cancellationReason: 'Broken bottle',
    });
  });

  it('marks an operation as failed after too many temporary refusals', async () => {
    await enqueueSale('a');
    for (let attempt = 0; attempt < 5; attempt++) {
      const run = engine.run();
      (await next(SALES)).flush(refusal('INTERNAL_ERROR'), { status: 500, statusText: 'Error' });
      await run;
    }
    expect(queue.failedCount()).toBe(1);
    await queue.retry(queue.operations()[0]);
    expect(queue.operations()[0]).toMatchObject({ status: 'PENDING', retryCount: 0 });
  });

  it('never runs twice at once, and picks up work queued meanwhile', async () => {
    await enqueueSale('a');
    const first = engine.run();
    const push = await next(SALES);
    await enqueueSale('b');
    const second = engine.run();
    push.flush(recorded(uuidOf(push)));
    (await next(`${SALES}/5/payments`)).flush([{ id: 1 }]);
    await accept();
    await Promise.all([first, second]);
    expect(queue.operations()).toEqual([]);
  });

  it('resends operations left in progress by a crash', async () => {
    await enqueueSale('a');
    await queue.commit([
      { store: 'operations', type: 'put', value: { ...queue.operations()[0], status: 'PROCESSING' } },
    ]);
    const run = engine.run();
    await accept();
    await run;
    expect(queue.operations()).toEqual([]);
  });

  it("never sends another user's work", async () => {
    await enqueueSale('a');
    session.start(aUser([], 'user-2'), 'online');
    await engine.run();
    expect(queue.waitingCount()).toBe(1);
  });

  it('sends an inventory once, even when a first attempt was interrupted', async () => {
    const session = { id: 'local-1', items: [{ productId: '1', physicalQuantity: 4 }] };
    await queue.enqueue(
      { operationType: 'INVENTORY_SUBMIT', entityType: 'INVENTORY', entityId: 'local-1', payload: session },
      { store: 'inventories', type: 'put', value: session as unknown as InventorySession },
    );
    const run = engine.run();
    (await next('/api/v1/inventories')).flush({
      content: [{ id: 8, inventoryNumber: 'I-8', status: 'DRAFT', notes: 'Device count local-1' }],
      totalElements: 1,
      last: true,
    });
    const items = await next('/api/v1/inventories/8/items');
    expect(items.request.body).toEqual({ items: [{ productId: '1', countedQuantity: 4 }] });
    items.flush({});
    (await next('/api/v1/inventories/8/start')).flush({});
    await run;
    expect(queue.operations()).toEqual([]);
  });

  describe('expenses made on this device', () => {
    const EXPENSES = '/api/v1/expenses';
    const ID = '0f0f0f0f-1111-4222-8333-444444444444';
    const listed = (row: object) => ({
      content: [
        {
          id: 7,
          expenseNumber: 'EXP-7',
          expenseDate: '2026-03-01',
          paidAmount: 0,
          status: 'PENDING',
          ...row,
        },
      ],
      totalElements: 1,
      last: true,
    });
    const reference = { notes: `Bill 12\n[ref:${ID}]` };
    const payment = {
      expenseId: ID,
      expenseDate: '2026-03-01',
      paidBefore: 0,
      amount: 400,
      full: false,
      paymentMethod: 'CASH',
      paymentDate: '2026-03-02T09:00:00.000Z',
    };
    const create = () =>
      queue.enqueue({
        operationType: 'EXPENSE_CREATE',
        entityType: 'EXPENSE',
        entityId: ID,
        payload: {
          id: ID,
          description: 'Taxi',
          amount: 900,
          expenseDate: '2026-03-01',
          notes: 'Bill 12',
          createdAt: 'x',
        },
      });
    const pay = (more: object = {}) =>
      queue.enqueue({
        operationType: 'EXPENSE_PAY',
        entityType: 'EXPENSE',
        entityId: ID,
        payload: { ...payment, ...more },
      });

    it('records an expense, then its payment, with the reference that recognises them', async () => {
      await create();
      await pay();
      const run = engine.run();
      (await next(EXPENSES)).flush(listed({ notes: null }));
      const created = await next(EXPENSES);
      expect(created.request.body).toEqual({
        description: 'Taxi',
        amount: 900,
        expenseDate: '2026-03-01',
        ...reference,
      });
      created.flush({ id: 7, expenseNumber: 'EXP-7' });
      (await next(EXPENSES)).flush(listed(reference));
      const paid = await next(`${EXPENSES}/7/pay`);
      expect(paid.request.body).toEqual({
        amount: 400,
        paymentMethod: 'CASH',
        paymentDate: '2026-03-02T12:00:00.000',
      });
      paid.flush({});
      await run;
      expect(queue.operations()).toEqual([]);
    });

    it('repeats neither of them when only the answer was lost', async () => {
      await create();
      await pay();
      const run = engine.run();
      (await next(EXPENSES)).flush(listed(reference));
      (await next(EXPENSES)).flush(
        listed({ ...reference, paidAmount: 400, paymentMethod: 'CASH', paymentDate: '2026-03-02T12:00:00' }),
      );
      await run;
      expect(queue.operations()).toEqual([]);
    });

    it('leaves the decision to a person when the expense was paid elsewhere meanwhile', async () => {
      await pay({ expenseId: '7' });
      const run = engine.run();
      (await next(`${EXPENSES}/7`)).flush({
        ...listed({ paidAmount: 400, paymentMethod: 'CASH', paymentDate: '2026-03-02T11:00:00' }).content[0],
      });
      await run;
      expect(queue.operations()[0].status).toBe('CONFLICT');
      expect(queue.operations()[0].lastError).toContain('EXP-7');
    });

    it('gives up the payments of an expense that is given up', async () => {
      await create();
      await pay();
      await queue.discard(queue.operations()[0], 'Mistake');
      expect(queue.operations()).toEqual([]);
    });
  });

  describe('receptions made on this device', () => {
    const ORDER = '/api/v1/purchases/3';
    const order = (receivedQuantity: number, status = 'CONFIRMED') => ({
      id: 3,
      orderNumber: 'PO-3',
      status,
      items: [{ id: 1, productId: 1, orderedQuantity: 10, receivedQuantity }],
    });
    const receive = (attempted = false) =>
      queue.enqueue({
        operationType: 'PURCHASE_RECEIVE',
        entityType: 'PURCHASE_ORDER',
        entityId: '3',
        payload: {
          orderId: '3',
          attempted,
          items: [{ itemId: '1', productId: '1', productName: 'Rosé', receivedBefore: 0, quantity: 4 }],
        },
      });

    it('sends what arrived, and raises the stock before the pull', async () => {
      await database.repository('products').save(aProduct({ id: '1', availableStock: 10 }));
      await receive();
      changes.mockImplementation(({ products }) => {
        expect(products[0].availableStock).toBe(14);
        return Promise.resolve(NO_CHANGES);
      });
      const run = engine.run();
      (await next(ORDER)).flush(order(0));
      const sent = await next(`${ORDER}/receive`);
      expect(sent.request.body).toEqual({ items: [{ itemId: '1', receivedQuantity: 4 }] });
      sent.flush(order(4, 'PARTIALLY_RECEIVED'));
      await run;
      expect(changes).toHaveBeenCalledTimes(1);
      expect(queue.operations()).toEqual([]);
    });

    it('does not add the bottles twice when only the answer was lost', async () => {
      await receive();
      const first = engine.run();
      (await next(ORDER)).flush(order(0));
      (await next(`${ORDER}/receive`)).error(new ProgressEvent('error'));
      await first;
      expect(queue.operations()[0].status).toBe('PENDING');
      const second = engine.run();
      (await next(ORDER)).flush(order(4, 'PARTIALLY_RECEIVED'));
      await second;
      expect(queue.operations()).toEqual([]);
    });

    it('sends it again when the lost attempt was not recorded', async () => {
      await receive(true);
      const run = engine.run();
      (await next(ORDER)).flush(order(0));
      (await next(`${ORDER}/receive`)).flush(order(4));
      await run;
      expect(queue.operations()).toEqual([]);
    });

    it.each([
      ['another delivery of the same size was received', order(4, 'PARTIALLY_RECEIVED')],
      ['another quantity was received', order(2, 'PARTIALLY_RECEIVED')],
      ['the order was cancelled', order(0, 'CANCELLED')],
    ])('leaves the decision to a person when %s meanwhile', async (_case, current) => {
      await receive();
      const run = engine.run();
      (await next(ORDER)).flush(current);
      await run;
      expect(queue.operations()[0].status).toBe('CONFLICT');
      expect(queue.operations()[0].lastError).toContain('PO-3');

      await queue.retry(queue.operations()[0]);
      const again = engine.run();
      (await next(ORDER)).flush(current);
      await again;
      expect(queue.operations()[0].status).toBe('CONFLICT');

      await queue.discard(queue.operations()[0], 'Already recorded');
      expect(queue.operations()).toEqual([]);
    });
  });

  it('saves the changes with their cursor, and applies deletions', async () => {
    await database.repository('products').save(aProduct({ id: 'old' }));
    changes.mockResolvedValue({
      ...NO_CHANGES,
      cursor: '6',
      products: [aProduct()],
      deletedProductIds: ['old'],
    });
    await engine.run();
    expect((await database.repository('products').getAll()).map(({ id }) => id)).toEqual(['product-1']);
    await engine.run();
    expect(changes.mock.lastCall?.[0].cursor).toBe('6');
  });

  it('does nothing without a connection or a confirmed session', async () => {
    session.start(aUser(), 'offline');
    await engine.run();
    session.start(aUser(), 'online');
    (TestBed.inject(NetworkMonitor) as FakeNetwork).online.set(false);
    await engine.run();
    expect(engine.state()).toBe('OFFLINE');
  });
});
