import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LocalDatabase, SessionStore } from '@cave/core';
import { PERMISSIONS, type RecurringExpense, type Sale } from '@cave/domain';
import { aProduct, aUser, provideTesting, until } from '@cave/testing';
import { firstValueFrom } from 'rxjs';
import { ResourceApiService } from './resource-api.service';

const pageOf = (content: readonly object[], last = true) => ({
  content,
  totalElements: content.length,
  last,
});

describe('ResourceApiService', () => {
  let http: HttpTestingController;
  let api: ResourceApiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    api = TestBed.inject(ResourceApiService);
    TestBed.inject(SessionStore).start(aUser([PERMISSIONS.saleCreate]), 'online');
  });
  afterEach(() => http.verify());

  const next = async (path: string) => {
    let found = http.match(({ url }) => url === `/api/v1/${path}`);
    await until(() => (found = [...found, ...http.match(({ url }) => url === `/api/v1/${path}`)]).length > 0);
    return found[0];
  };
  const sale = (id: number, saleDate: string, totalAmount = 1000) => ({
    id,
    saleNumber: `S-${id}`,
    userId: 9,
    saleDate,
    totalAmount,
    status: 'COMPLETED',
    items: [],
  });

  it('asks the backend for one page when it already sorts that way', async () => {
    const result = firstValueFrom(api.list<Sale>('sales', { page: 2, size: 20, sort: 'createdAt,desc' }));
    const request = await next('sales');
    expect(request.request.params.toString()).toBe('page=2&size=20');
    request.flush({ content: [sale(1, '2026-03-01T01:00:00')], totalElements: 41, last: true });
    const { content, totalElements } = await result;
    expect(totalElements).toBe(41);
    // The names of colleagues are unknown without the permission to list users.
    expect(content[0]).toMatchObject({
      id: '1',
      cashierName: '#9',
      createdAt: '2026-02-28T22:00:00.000Z',
      // Already the next day in the shop.
      businessDate: '2026-03-01',
    });
  });

  it('filters by shop date and stops reading at the start of the period', async () => {
    const result = firstValueFrom(api.all<Sale>('sales', { from: '2026-03-01', to: '2026-03-02' }));
    (await next('sales')).flush(
      pageOf(
        [sale(3, '2026-03-03T00:10:00'), sale(2, '2026-03-01T00:10:00'), sale(1, '2026-02-28T23:50:00')],
        false,
      ),
    );
    expect((await result).map(({ id }) => id)).toEqual(['2']);
  });

  it('sends the day of a payment as a date-time', async () => {
    vi.useFakeTimers({ now: new Date('2026-03-10T22:00:00Z'), toFake: ['Date'] }); // The 11th in the shop.
    const pay = async (paymentDate: string | null) => {
      const sent = firstValueFrom(api.post('expenses/1/pay', { paymentMethod: 'CASH', paymentDate }));
      const request = await next('expenses/1/pay');
      request.flush({});
      await sent;
      return request.request.body as unknown;
    };
    expect(await pay('2026-03-02')).toEqual({ paymentMethod: 'CASH', paymentDate: '2026-03-02T12:00:00' });
    expect(await pay('2026-03-11')).toEqual({ paymentMethod: 'CASH' });
    expect(await pay(null)).toEqual({ paymentMethod: 'CASH' });
    vi.useRealTimers();
  });

  it('gives every occurrence of a recurring expense the same time to pay', async () => {
    const result = firstValueFrom(api.all<RecurringExpense>('recurring-expenses'));
    const terms = { startDate: '2026-01-01', endDate: '2026-01-15', nextDueDate: '2026-02-20' };
    (await next('recurring-expenses')).flush(
      pageOf([
        { id: 1, ...terms },
        { id: 2, ...terms, endDate: null },
      ]),
    );
    const [limited, unlimited] = await result;
    expect(limited).toMatchObject({ paymentDays: 14, nextDeadline: '2026-03-06' });
    expect(unlimited.nextDeadline).toBeUndefined();
  });

  it('adds the payments to a single sale', async () => {
    const result = firstValueFrom(api.get<Sale>('sales/4'));
    (await next('sales/4')).flush(sale(4, '2026-03-01T01:00:00', 2500));
    (await next('sales/4/payments')).flush([{ id: 1, paymentMethod: 'CASH', amount: 2500 }]);
    expect(await result).toMatchObject({ total: 2500, paymentMethod: 'CASH', amountReceived: 2500 });
  });

  it('finds a record in the list when it has no address of its own', async () => {
    const found = firstValueFrom(api.get<{ name: string }>('cash-registers/2'));
    (await next('cash-registers')).flush([{ id: 2, name: 'Main' }]);
    expect((await found).name).toBe('Main');
    const missing = expect(firstValueFrom(api.get('cash-registers/3'))).rejects.toMatchObject({
      kind: 'not-found',
    });
    (await next('cash-registers')).flush([]);
    await missing;
  });

  it('shows the synchronized stock, and asks for the others only', async () => {
    await TestBed.inject(LocalDatabase)
      .repository('products')
      .save(aProduct({ id: '1', availableStock: 8 }));
    const result = firstValueFrom(api.list('products', { page: 0, size: 20 }));
    (await next('products')).flush(pageOf([{ id: 1 }, { id: 2 }]));
    (await next('stock/2')).flush({ productId: 2, quantity: 3 });
    expect((await result).content).toMatchObject([{ availableStock: 8 }, { availableStock: 3 }]);
  });

  it.each([
    [
      'stock/adjustments',
      { productId: '1', movementType: 'DAMAGE', quantity: 2, reason: 'x' },
      { productId: '1', movementType: 'DAMAGE', quantity: -2, reason: 'x' },
    ],
    ['payroll', { period: '2026-03' }, { periodYear: 2026, periodMonth: 3 }],
    ['partners', { name: 'A', ownershipBps: 3_333 }, { name: 'A', ownershipPercentage: 33.33 }],
  ])('writes %s in the format of the backend', (path, body, expected) => {
    api.post(path, body).subscribe();
    const request = http.expectOne(`/api/v1/${path}`);
    expect(request.request.body).toEqual(expected);
    request.flush({});
  });
});
