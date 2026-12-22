import { Component, computed, inject, signal } from '@angular/core';
import { ChartComponent } from '@cave/charts';
import { API_PATHS, Clock } from '@cave/core';
import { remoteData } from '@cave/crud';
import { InsightsService, ResourceApiService } from '@cave/data-access';
import {
  type DateRange,
  type SalePayment,
  type SeriesPoint,
  chronological,
  completedSales,
  displayDate,
  presetRange,
  stockStatus,
  summarizeFinances,
  totalsBy,
  validExpenses,
} from '@cave/domain';
import {
  DateRangePickerComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  StatCardComponent,
  type ValueFormat,
  codeLabel,
} from '@cave/shared';
import { CatalogueStore } from '@cave/state';
import { forkJoin, of } from 'rxjs';

const BEST_SELLERS = 10;

interface Indicator {
  readonly label: string;
  readonly value: number;
  readonly format: ValueFormat;
}

const money = (label: string, value: number): Indicator => ({ label, value, format: 'money' });
const count = (label: string, value: number): Indicator => ({ label, value, format: 'number' });

/** Calculated from the period's records, because the backend leaves most indicators at zero. */
@Component({
  selector: 'cdv-manager-dashboard',
  imports: [
    ChartComponent,
    DateRangePickerComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    StatCardComponent,
  ],
  templateUrl: './manager-dashboard.component.html',
  styles: `
    .charts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
      gap: var(--spacing-md);
    }
  `,
})
export class ManagerDashboardComponent {
  private readonly api = inject(ResourceApiService);
  private readonly insights = inject(InsightsService);
  private readonly catalogue = inject(CatalogueStore);
  protected readonly range = signal<DateRange>(presetRange('MONTH', inject(Clock).today()));
  protected readonly records = remoteData(this.range, (range) =>
    forkJoin({
      range: of(range),
      financial: this.insights.records(range),
      payments: this.api.all<SalePayment>(API_PATHS.payments, range),
    }),
  );

  protected readonly groups = computed(() => {
    const data = this.records.value();
    if (!data) {
      return [];
    }
    const summary = summarizeFinances(data.financial, data.range);
    const products = this.catalogue.products();
    const withStatus = (status: string) => products.filter((product) => stockStatus(product) === status);
    return [
      {
        title: $localize`Sales`,
        indicators: [
          money($localize`Revenue`, summary.revenue),
          count($localize`Number of sales`, summary.salesCount),
          money($localize`Average sale`, summary.averageSale),
        ],
      },
      {
        title: $localize`Finance`,
        indicators: [
          money($localize`Cost of goods sold`, summary.costOfGoodsSold),
          money($localize`Gross margin`, summary.grossMargin),
          // Without every record these would look right and be wrong.
          ...(data.financial.complete
            ? [
                money($localize`Expenses`, summary.expenses),
                money($localize`Unpaid expenses`, summary.unpaidExpenses),
                money($localize`Salaries paid`, summary.salaries),
                money($localize`Estimated operating result`, summary.operatingResult),
              ]
            : []),
        ],
      },
      {
        title: $localize`Stock`,
        indicators: [
          count($localize`Total products`, products.length),
          count($localize`Low stock`, withStatus('LOW_STOCK').length),
          count($localize`Out of stock`, withStatus('OUT_OF_STOCK').length),
        ],
      },
    ];
  });

  protected readonly charts = computed(() => {
    const data = this.records.value();
    if (!data) {
      return [];
    }
    const sales = completedSales(data.financial.sales, data.range);
    const expenses = validExpenses(data.financial.expenses, data.range);
    const saleIds = new Set(sales.map(({ id }) => id));
    const revenue = $localize`Revenue`;
    const single = (
      heading: string,
      type: 'line' | 'horizontal-bar',
      label: string,
      points: readonly SeriesPoint[],
      format: ValueFormat = 'money',
    ) => ({
      heading,
      type,
      format,
      labels: points.map((point) => point.label),
      series: [{ label, values: points.map(({ value }) => value) }],
    });
    return [
      single(
        $localize`Sales evolution`,
        'line',
        revenue,
        chronological(
          totalsBy(
            sales,
            ({ businessDate }) => businessDate,
            ({ total }) => total,
          ),
        ).map(({ label, value }) => ({ label: displayDate(label), value })),
      ),
      single(
        $localize`Best-selling products`,
        'horizontal-bar',
        $localize`Units sold`,
        totalsBy(
          sales.flatMap(({ items }) => items),
          ({ productName }) => productName,
          ({ quantity }) => quantity,
        ).slice(0, BEST_SELLERS),
        'number',
      ),
      single(
        $localize`Expenses by category`,
        'horizontal-bar',
        $localize`Expenses`,
        totalsBy(
          expenses,
          ({ categoryName }) => categoryName,
          ({ amount }) => amount,
        ),
      ),
      single(
        $localize`Sales by payment method`,
        'horizontal-bar',
        revenue,
        totalsBy(
          data.payments.filter(({ saleId }) => saleIds.has(saleId)),
          ({ paymentMethod }) => codeLabel(paymentMethod),
          ({ amount }) => amount,
        ),
      ),
    ];
  });
}
