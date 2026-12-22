import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '@cave/core';
import { PERMISSIONS } from '@cave/domain';
import { aUser, provideTesting } from '@cave/testing';
import { firstValueFrom } from 'rxjs';
import { ReportBuilder } from './report-builder.service';
import type { ReportId } from './report-catalogue';

const MARCH = { from: '2026-03-01', to: '2026-03-31' };

/** In the backend's own format, so that a field lost in the conversion shows up as a wrong total. */
const sale = (id: number, saleDate: string, totalAmount: number, status = 'COMPLETED') => ({
  id,
  saleNumber: `SALE-${id}`,
  userId: 1,
  saleDate,
  totalAmount,
  status,
  items: [
    {
      productId: 1,
      productNameSnapshot: 'Rosé',
      quantity: 2,
      unitPrice: totalAmount / 2,
      purchaseCostSnapshot: 1000,
      totalAmount,
    },
  ],
});
const ANSWERS: Readonly<Record<string, readonly object[]>> = {
  sales: [
    sale(4, '2026-04-01T00:10:00', 9000),
    sale(3, '2026-03-02T15:00:00', 5000),
    sale(2, '2026-03-02T10:00:00', 8000, 'CANCELLED'),
    sale(1, '2026-03-01T00:10:00', 4000),
  ],
  payments: [
    { id: 3, saleId: 3, paymentMethod: 'CASH', amount: 5000, paymentDate: '2026-03-02T15:00:00' },
    { id: 2, saleId: 2, paymentMethod: 'CASH', amount: 8000, paymentDate: '2026-03-02T10:00:00' },
  ],
  expenses: [
    { id: 1, categoryId: 1, amount: 700, expenseDate: '2026-03-05', status: 'PAID' },
    { id: 2, categoryId: 1, amount: 900, expenseDate: '2026-03-05', status: 'CANCELLED' },
  ],
  payroll: [
    { id: 1, periodYear: 2026, periodMonth: 2, netAmount: 300, paymentDate: '2026-03-03', status: 'PAID' },
  ],
  'expense-categories': [{ id: 1, name: 'Water' }],
  products: [{ id: 1, name: 'Rosé', categoryId: 1 }],
  categories: [{ id: 1, name: 'Wine' }],
};

describe('ReportBuilder', () => {
  async function rows(id: ReportId) {
    TestBed.configureTestingModule({ providers: provideTesting() });
    const { saleCreate, expenseView, payrollManage, productView } = PERMISSIONS;
    TestBed.inject(SessionStore).start(
      aUser([saleCreate, expenseView, payrollManage, productView]),
      'online',
    );
    const http = TestBed.inject(HttpTestingController);
    let done = false;
    const report = firstValueFrom(TestBed.inject(ReportBuilder).build(id, MARCH)).finally(
      () => (done = true),
    );
    for (let turn = 0; turn < 50 && !done; turn++) {
      http
        .match(() => true)
        .forEach((request) => {
          const content = ANSWERS[request.request.url.replace('/api/v1/', '')];
          request.flush({ content, totalElements: content.length, last: true });
        });
      await new Promise((resolve) => setTimeout(resolve));
    }
    return (await report).rows;
  }

  it.each<[ReportId, readonly object[]]>([
    [
      'sales-daily',
      [
        { label: '2026-03-01', count: 1, value: 4000 },
        { label: '2026-03-02', count: 1, value: 5000 },
      ],
    ],
    ['sales-monthly', [{ label: '2026-03', count: 2, value: 9000 }]],
    ['sales-by-product', [{ label: 'Rosé', value: 4, amount: 9000 }]],
    ['sales-by-category', [{ label: 'Wine', value: 9000 }]],
    ['sales-by-payment-method', [{ label: 'Cash', value: 5000 }]],
    ['expenses-by-category', [{ label: 'Water', value: 700 }]],
  ])('calculates %s from valid records of the period', async (id, expected) => {
    expect(await rows(id)).toEqual(expected);
  });

  it('calculates the operating result', async () => {
    expect((await rows('operating-result')).map(({ value }) => value)).toEqual([
      9000, 4000, 5000, 700, 300, 4000,
    ]);
  });
});
