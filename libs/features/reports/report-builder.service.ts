import { Injectable, inject } from '@angular/core';
import { API_PATHS } from '@cave/core';
import { InsightsService, ResourceApiService } from '@cave/data-access';
import {
  type DateRange,
  type FinancialSummary,
  type InventorySession,
  type Product,
  type ProfitDistribution,
  type Report,
  type ReportCellFormat,
  type Sale,
  type SalePayment,
  type SalaryPayment,
  type SeriesPoint,
  type StockMovement,
  chronological,
  completedSales,
  discrepancy,
  stockStatus,
  summarizeFinances,
  totalsBy,
  validExpenses,
  within,
} from '@cave/domain';
import { codeLabel, statusPresentation } from '@cave/shared';
import { type Observable, forkJoin, map } from 'rxjs';
import type { ReportId } from './report-catalogue';

const column = (key: string, label: string, format: ReportCellFormat = 'text') => ({ key, label, format });
const totals = (label: string, points: readonly SeriesPoint[], format: ReportCellFormat): Report => ({
  columns: [column('label', label), column('value', $localize`Total`, format)],
  rows: points.map((point) => ({ ...point })),
});

const FINANCE_LABELS: readonly (readonly [keyof FinancialSummary, string])[] = [
  ['revenue', $localize`Revenue`],
  ['costOfGoodsSold', $localize`Cost of goods sold`],
  ['grossMargin', $localize`Gross margin`],
  ['expenses', $localize`Expenses`],
  ['salaries', $localize`Salaries paid`],
  ['operatingResult', $localize`Estimated operating result`],
];

/** The backend has no reports: each one is calculated here from the records of the period. */
@Injectable({ providedIn: 'root' })
export class ReportBuilder {
  private readonly api = inject(ResourceApiService);
  private readonly insights = inject(InsightsService);

  build(id: ReportId, range: DateRange): Observable<Report> {
    return this.builders[id](range);
  }

  private readonly builders: Readonly<Record<ReportId, (range: DateRange) => Observable<Report>>> = {
    'sales-daily': (range) => this.salesBy(range, $localize`Day`, ({ businessDate }) => businessDate),
    'sales-monthly': (range) =>
      this.salesBy(range, $localize`Month`, ({ businessDate }) => businessDate.slice(0, 7)),
    'sales-by-cashier': (range) =>
      this.salesBy(range, $localize`Cashier`, ({ cashierName }) => cashierName, false),
    'sales-by-product': (range) =>
      this.insights.sales(range).pipe(
        map((sales) => {
          const items = completedSales(sales, range).flatMap((sale) => sale.items);
          const quantities = totalsBy(
            items,
            (item) => item.productName,
            (item) => item.quantity,
          );
          const amounts = new Map(
            totalsBy(
              items,
              (item) => item.productName,
              (item) => item.subtotal,
            ).map(({ label, value }) => [label, value]),
          );
          return {
            columns: [
              column('label', $localize`Product`),
              column('value', $localize`Units sold`, 'number'),
              column('amount', $localize`Total`, 'money'),
            ],
            rows: quantities.map((row) => ({ ...row, amount: amounts.get(row.label) ?? 0 })),
          };
        }),
      ),
    'sales-by-category': (range) =>
      forkJoin([this.insights.sales(range), this.api.all<Product>(API_PATHS.products)]).pipe(
        map(([sales, products]) => {
          const categories = new Map(products.map(({ id, categoryName }) => [id, categoryName]));
          const items = completedSales(sales, range).flatMap((sale) => sale.items);
          return totals(
            $localize`Category`,
            totalsBy(
              items,
              ({ productId }) => categories.get(productId) ?? '—',
              ({ subtotal }) => subtotal,
            ),
            'money',
          );
        }),
      ),
    'sales-by-payment-method': (range) =>
      forkJoin([this.insights.sales(range), this.api.all<SalePayment>(API_PATHS.payments, range)]).pipe(
        map(([sales, payments]) => {
          // The backend keeps the payments of cancelled sales as they were.
          const valid = new Set(completedSales(sales, range).map(({ id }) => id));
          return totals(
            $localize`Payment method`,
            totalsBy(
              payments.filter(({ saleId }) => valid.has(saleId)),
              ({ paymentMethod }) => codeLabel(paymentMethod),
              ({ amount }) => amount,
            ),
            'money',
          );
        }),
      ),
    'stock-current': () => this.stock(() => true),
    'stock-low': () => this.stock((product) => stockStatus(product) !== 'AVAILABLE'),
    'stock-valuation': () =>
      this.api.all<Product>(API_PATHS.stock).pipe(
        map((products) => ({
          columns: [
            column('name', $localize`Product`),
            column('quantity', $localize`Stock`, 'number'),
            column('price', $localize`Purchase price`, 'money'),
            column('value', $localize`Total`, 'money'),
          ],
          rows: products.map(({ name, availableStock, purchasePrice = 0 }) => {
            const quantity = Math.max(availableStock, 0);
            return { name, quantity, price: purchasePrice, value: Math.round(purchasePrice * quantity) };
          }),
        })),
      ),
    'stock-movements': (range) =>
      this.api.all<StockMovement>(API_PATHS.stockMovements, range).pipe(
        map((movements) => ({
          columns: [
            column('date', $localize`Date`, 'datetime'),
            column('product', $localize`Product`),
            column('type', $localize`Type`),
            column('quantity', $localize`Quantity`, 'number'),
            column('after', $localize`New stock`, 'number'),
          ],
          rows: movements.map((row) => ({
            date: row.movementDate,
            product: row.productName,
            type: codeLabel(row.movementType),
            quantity: row.quantity,
            after: row.quantityAfter,
          })),
        })),
      ),
    'inventory-discrepancies': (range) =>
      this.api.all<InventorySession>(API_PATHS.inventories, range).pipe(
        map((sessions) => ({
          columns: [
            column('number', $localize`Inventory`),
            column('product', $localize`Product`),
            column('expected', $localize`Expected`, 'number'),
            column('counted', $localize`Counted`, 'number'),
            column('difference', $localize`Difference`, 'number'),
          ],
          rows: sessions
            .filter(({ status }) => status === 'VALIDATED')
            .flatMap(({ inventoryNumber, items }) =>
              items
                .filter((item) => discrepancy(item))
                .map((item) => ({
                  number: inventoryNumber,
                  product: item.productName,
                  expected: item.theoreticalQuantity,
                  counted: item.physicalQuantity,
                  difference: discrepancy(item),
                })),
            ),
        })),
      ),
    'operating-result': (range) =>
      this.insights.records(range).pipe(
        map((records) => {
          const summary = summarizeFinances(records, range);
          return {
            columns: [column('label', $localize`Amount`), column('value', $localize`Total`, 'money')],
            rows: FINANCE_LABELS.map(([key, label]) => ({ label, value: summary[key] })),
          };
        }),
      ),
    'expenses-by-category': (range) =>
      this.insights.records(range).pipe(
        map(({ expenses }) =>
          totals(
            $localize`Category`,
            totalsBy(
              validExpenses(expenses, range),
              ({ categoryName }) => categoryName,
              ({ amount }) => amount,
            ),
            'money',
          ),
        ),
      ),
    payroll: (range) =>
      this.api.all<SalaryPayment>(API_PATHS.salaryPayments).pipe(
        map((payments) => ({
          columns: [
            column('employee', $localize`Employee`),
            column('period', $localize`Period`, 'date'),
            column('amount', $localize`Net amount`, 'money'),
            column('status', $localize`Status`),
          ],
          rows: payments
            .filter(({ period }) =>
              within({ from: range.from.slice(0, 7), to: range.to.slice(0, 7) }, period),
            )
            .map(({ employeeName, period, netAmount, status }) => ({
              employee: employeeName,
              period,
              amount: netAmount,
              status: statusPresentation(status).label,
            })),
        })),
      ),
    'profit-distribution': (range) =>
      this.api.all<ProfitDistribution>(API_PATHS.distributions).pipe(
        map((distributions) => ({
          columns: [
            column('period', $localize`Period`, 'date'),
            column('partner', $localize`Partner`),
            column('amount', $localize`Amount`, 'money'),
            column('status', $localize`Status`),
          ],
          rows: distributions
            .filter(({ periodStart }) => within(range, periodStart))
            .flatMap(({ periodStart, shares, status }) =>
              shares.map(({ partnerName, amount }) => ({
                period: periodStart.slice(0, 7),
                partner: partnerName,
                amount,
                status: statusPresentation(status).label,
              })),
            ),
        })),
      ),
  };

  private salesBy(
    range: DateRange,
    heading: string,
    label: (sale: Sale) => string,
    byDate = true,
  ): Observable<Report> {
    return this.insights.sales(range).pipe(
      map((all) => {
        const sales = completedSales(all, range);
        const counts = new Map(totalsBy(sales, label, () => 1).map((point) => [point.label, point.value]));
        const points = totalsBy(sales, label, ({ total }) => total);
        return {
          columns: [
            column('label', heading, byDate ? 'date' : 'text'),
            column('count', $localize`Number of sales`, 'number'),
            column('value', $localize`Total`, 'money'),
          ],
          rows: (byDate ? chronological(points) : points).map((point) => ({
            ...point,
            count: counts.get(point.label) ?? 0,
          })),
        };
      }),
    );
  }

  private stock(selected: (product: Product) => boolean): Observable<Report> {
    return this.api.all<Product>(API_PATHS.stock).pipe(
      map((products) => ({
        columns: [
          column('name', $localize`Product`),
          column('sku', $localize`SKU`),
          column('stock', $localize`Stock`, 'number'),
          column('minimum', $localize`Minimum`, 'number'),
        ],
        rows: products.filter(selected).map(({ name, sku, availableStock, minimumStock }) => ({
          name,
          sku,
          stock: availableStock,
          minimum: minimumStock,
        })),
      })),
    );
  }
}
