import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LocalDatabase, NetworkMonitor, SessionStore } from '@cave/core';
import type { PendingOperation, Sale, SyncAcknowledgment, SyncChanges } from '@cave/domain';
import { type FakeNetwork, type MemoryDatabase, aProduct, aUser, provideTesting, until } from '@cave/testing';
import { OperationQueueService } from './operation-queue.service';
import { SyncEngineService } from './sync-engine.service';

const PUSH = '/api/v1/sync/push';
const PULL = '/api/v1/sync/pull';
const NO_CHANGES: SyncChanges = {
  cursor: '1',
  hasMore: false,
  products: [],
  categories: [],
  deletedProductIds: [],
  deletedCategoryIds: [],
};

describe('SyncEngineService', () => {
  let http: HttpTestingController;
  let engine: SyncEngineService;
  let queue: OperationQueueService;
  let database: MemoryDatabase;
  let session: SessionStore;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    engine = TestBed.inject(SyncEngineService);
    queue = TestBed.inject(OperationQueueService);
    database = TestBed.inject(LocalDatabase) as MemoryDatabase;
    session = TestBed.inject(SessionStore);
    session.start(aUser(), 'online');
  });
  afterEach(() => http.verify());

  async function enqueueSale(id: string, quantity = 1): Promise<void> {
    const sale = {
      id,
      saleNumber: `TMP-${id}`,
      items: [{ productId: 'product-1', quantity }],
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

  const operationsIn = (request: TestRequest) =>
    (request.request.body as { operations: PendingOperation[] }).operations;

  function acknowledge(request: TestRequest, ack: Omit<SyncAcknowledgment, 'operationUuid'>): void {
    request.flush(operationsIn(request).map(({ operationUuid }) => ({ operationUuid, ...ack })));
  }

  it('sends the sale, records the official number and keeps stock right before the pull', async () => {
    await database.repository('products').save(aProduct({ availableStock: 10 }));
    await enqueueSale('a', 3);
    const run = engine.run();
    acknowledge(await next(PUSH), { outcome: 'APPLIED', reference: 'S-1' });
    const pull = await next(PULL);
    expect((await database.repository('products').getById('product-1'))?.availableStock).toBe(7);
    pull.flush(NO_CHANGES);
    await run;
    expect(await database.repository('sales').getById('a')).toMatchObject({
      saleNumber: 'S-1',
      syncStatus: 'SYNCED',
    });
    expect(queue.operations()).toEqual([]);
    expect(engine.state()).toBe('SYNCED');
  });

  it('repeats an interrupted push with the same UUID and accepts the duplicate answer', async () => {
    await enqueueSale('a');
    const first = engine.run();
    const lost = await next(PUSH);
    const [{ operationUuid }] = operationsIn(lost);
    lost.error(new ProgressEvent('error'));
    await first;
    expect(engine.state()).toBe('ERROR');
    expect(queue.operations()[0]).toMatchObject({ status: 'PENDING', operationUuid });

    const second = engine.run();
    const repeated = await next(PUSH);
    expect(operationsIn(repeated)[0].operationUuid).toBe(operationUuid);
    acknowledge(repeated, { outcome: 'DUPLICATE', reference: 'S-1' });
    (await next(PULL)).flush(NO_CHANGES);
    await second;
    expect(queue.operations()).toEqual([]);
  });

  it('keeps a conflicting operation until someone retries or gives it up', async () => {
    await enqueueSale('a');
    const run = engine.run();
    acknowledge(await next(PUSH), { outcome: 'CONFLICT', message: 'Insufficient stock' });
    (await next(PULL)).flush(NO_CHANGES);
    await run;
    expect(engine.state()).toBe('CONFLICT');
    expect(queue.operations()[0]).toMatchObject({ status: 'CONFLICT', lastError: 'Insufficient stock' });

    const again = engine.run();
    (await next(PULL)).flush(NO_CHANGES);
    await again;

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
      acknowledge(await next(PUSH), { outcome: 'RETRY' });
      (await next(PULL)).flush(NO_CHANGES);
      await run;
    }
    expect(queue.failedCount()).toBe(1);
    await queue.retry(queue.operations()[0]);
    expect(queue.operations()[0]).toMatchObject({ status: 'PENDING', retryCount: 0 });
  });

  it('never runs twice at once, and picks up work queued meanwhile', async () => {
    await enqueueSale('a');
    const first = engine.run();
    const push = await next(PUSH);
    await enqueueSale('b');
    const second = engine.run();
    acknowledge(push, { outcome: 'APPLIED' });
    (await next(PULL)).flush(NO_CHANGES);
    const followUp = await next(PUSH);
    expect(operationsIn(followUp).map(({ entityId }) => entityId)).toEqual(['b']);
    acknowledge(followUp, { outcome: 'APPLIED' });
    (await next(PULL)).flush(NO_CHANGES);
    await Promise.all([first, second]);
  });

  it('resends operations left in progress by a crash', async () => {
    await enqueueSale('a');
    await queue.commit([
      { store: 'operations', type: 'put', value: { ...queue.operations()[0], status: 'PROCESSING' } },
    ]);
    const run = engine.run();
    acknowledge(await next(PUSH), { outcome: 'APPLIED' });
    (await next(PULL)).flush(NO_CHANGES);
    await run;
    expect(queue.operations()).toEqual([]);
  });

  it("never sends another user's work", async () => {
    await enqueueSale('a');
    session.start(aUser([], 'user-2'), 'online');
    const run = engine.run();
    (await next(PULL)).flush(NO_CHANGES);
    await run;
    expect(queue.waitingCount()).toBe(1);
  });

  it('follows the pull cursor and applies deletions', async () => {
    await database.repository('products').save(aProduct({ id: 'old' }));
    const run = engine.run();
    (await next(PULL)).flush({ ...NO_CHANGES, cursor: '5', hasMore: true, products: [aProduct()] });
    const page = await next(PULL);
    expect(page.request.params.get('cursor')).toBe('5');
    page.flush({ ...NO_CHANGES, cursor: '6', deletedProductIds: ['old'] });
    await run;
    expect((await database.repository('products').getAll()).map(({ id }) => id)).toEqual(['product-1']);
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
