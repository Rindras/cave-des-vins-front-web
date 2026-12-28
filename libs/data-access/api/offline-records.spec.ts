import { HttpTestingController, type TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NetworkMonitor, SessionStore } from '@cave/core';
import { type Expense, PERMISSIONS } from '@cave/domain';
import { type FakeNetwork, aUser, provideTesting, until } from '@cave/testing';
import { firstValueFrom } from 'rxjs';
import { OperationQueueService } from '../synchronization/operation-queue.service';
import { OfflineRecords } from './offline-records.service';
import { ResourceApiService } from './resource-api.service';

const EXPENSE = {
  id: 1,
  expenseNumber: 'EXP-1',
  categoryId: 4,
  description: 'Rent',
  amount: 900,
  paidAmount: 0,
  remainingAmount: 900,
  expenseDate: '2026-03-01',
  status: 'PENDING',
};
const NEW = { description: 'Taxi', categoryId: '4', amount: 50, expenseDate: '2026-03-05', notes: null };

describe('OfflineRecords', () => {
  let http: HttpTestingController;
  let api: ResourceApiService;
  let records: OfflineRecords;
  let queue: OperationQueueService;
  let network: FakeNetwork;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ResourceApiService);
    records = TestBed.inject(OfflineRecords);
    queue = TestBed.inject(OperationQueueService);
    network = TestBed.inject(NetworkMonitor) as FakeNetwork;
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.expenseView, PERMISSIONS.expenseCreate]), 'online');
  });
  afterEach(() => http.verify());

  async function next(path: string): Promise<TestRequest> {
    let found: TestRequest[] = [];
    await until(() => (found = http.match(({ url }) => url === `/api/v1/${path}`)).length > 0);
    return found[0];
  }

  /** Copies the lists to the device, then cuts the connection. */
  async function disconnect(): Promise<void> {
    const copied = records.refresh();
    (await next('expenses')).flush([EXPENSE]);
    (await next('expense-categories')).flush([{ id: 4, name: 'Transport' }]);
    (await next('recurring-expenses')).flush([]);
    await copied;
    network.online.set(false);
  }

  const expenses = () => firstValueFrom(api.all<Expense>('expenses'));
  const pay = (id: string, body: object = {}) =>
    firstValueFrom(api.post<Expense>(`expenses/${id}/pay`, { paymentMethod: 'CASH', amount: null, ...body }));

  it('shows, adds and pays expenses without the server', async () => {
    await disconnect();
    const { id } = await firstValueFrom(api.post<Expense>('expenses', NEW));
    await pay('1', { amount: 300 });
    await pay('1');
    await pay(id);
    expect(await expenses()).toMatchObject([
      { id, categoryName: 'Transport', remainingAmount: 0, status: 'PAID' },
      { id: '1', categoryName: 'Transport', paidAmount: 900, remainingAmount: 0, status: 'PAID' },
    ]);
    expect((await expenses())[0].expenseNumber).toMatch(/^TMP-/);
    expect(await firstValueFrom(api.get<Expense>(`expenses/${id}`))).toMatchObject({ description: 'Taxi' });
    expect(queue.operations().map(({ payload }) => payload)).toMatchObject([
      { description: 'Taxi' },
      { paidBefore: 0, amount: 300, full: false },
      { paidBefore: 300, amount: 600, full: true },
      { expenseId: id, amount: 50, full: true },
    ]);
  });

  it('refuses at once what needs the server', async () => {
    await disconnect();
    const refused = { kind: 'validation' };
    await expect(firstValueFrom(api.put('expenses/1', { amount: 1 }))).rejects.toMatchObject(refused);
    await expect(firstValueFrom(api.post('expenses/1/cancel'))).rejects.toMatchObject(refused);
    await expect(
      firstValueFrom(api.upload('expenses/1/attachment', new Blob(), 'a.pdf')),
    ).rejects.toMatchObject(refused);
  });

  it('says so when the lists were never copied to this device', async () => {
    network.online.set(false);
    await expect(expenses()).rejects.toMatchObject({ kind: 'network' });
  });

  it('keeps an expense whose answer was lost, with the reference already sent', async () => {
    const saved = firstValueFrom(api.post<Expense>('expenses', NEW));
    const request = await next('expenses');
    request.error(new ProgressEvent('error'));
    const { id } = await saved;
    expect(request.request.body).toMatchObject({ notes: `[ref:${id}]` });
    expect(queue.operations()[0]).toMatchObject({ entityId: id, status: 'PENDING' });
  });

  it('keeps nothing when the server refuses, and hides the reference it accepts', async () => {
    const refused = firstValueFrom(api.post('expenses', NEW));
    (await next('expenses')).flush({}, { status: 400, statusText: 'Bad' });
    await expect(refused).rejects.toMatchObject({ kind: 'validation' });
    expect(queue.operations()).toEqual([]);

    const read = firstValueFrom(api.get<Expense>('expenses/1'));
    (await next('expense-categories')).flush([]);
    (await next('expenses/1')).flush({
      ...EXPENSE,
      paymentDate: '2026-03-02T01:00:00',
      notes: 'Bill 12\n[ref:0f0f0f0f-1111-4222-8333-444444444444]',
    });
    expect(await read).toMatchObject({ notes: 'Bill 12', paymentDate: '2026-03-02' });
  });

  it('dates a payment on the chosen day', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-10T22:00:00.500Z'), toFake: ['Date'] }); // The 11th in the shop.
    const sent = pay('1', { paymentDate: '2026-03-02' });
    const request = await next('expenses/1/pay');
    expect(request.request.body).toMatchObject({ paymentDate: '2026-03-02T01:00:00.000' });
    request.flush({});
    await sent;
    vi.useRealTimers();
  });
});
