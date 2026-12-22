import { Component, computed, inject, signal } from '@angular/core';
import { ChartComponent } from '@cave/charts';
import { API_PATHS, Clock } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import { type DashboardSummary, type DateRange, type SeriesPoint, presetRange } from '@cave/domain';
import {
  DateRangePickerComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  StatCardComponent,
  type ValueFormat,
  codeLabel,
} from '@cave/shared';

interface Indicator {
  readonly label: string;
  readonly value: number;
  readonly format: ValueFormat;
}

const money = (label: string, value: number): Indicator => ({ label, value, format: 'money' });
const count = (label: string, value: number): Indicator => ({ label, value, format: 'number' });

/** Displays aggregates computed by the backend; nothing is calculated from raw transactions here. */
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
  protected readonly range = signal<DateRange>(presetRange('MONTH', inject(Clock).today()));
  protected readonly summary = remoteData(this.range, (range) =>
    this.api.get<DashboardSummary>(API_PATHS.dashboard, { ...range }),
  );

  protected readonly groups = computed(() => {
    const { commercial, stock, financial } = this.summary.value() ?? {};
    return [
      commercial && {
        title: $localize`Sales`,
        indicators: [
          money($localize`Today's revenue`, commercial.todayRevenue),
          money($localize`Monthly revenue`, commercial.monthRevenue),
          count($localize`Number of sales`, commercial.salesCount),
          money($localize`Average sale`, commercial.averageSale),
        ],
      },
      financial && {
        title: $localize`Finance`,
        indicators: [
          money($localize`Gross margin`, financial.grossMargin),
          money($localize`Cost of goods sold`, financial.costOfGoodsSold),
          money($localize`Operating expenses`, financial.operatingExpenses),
          money($localize`Employee salaries`, financial.employeeSalaries),
          money($localize`Manager remuneration`, financial.managerRemuneration),
          money($localize`Estimated operating result`, financial.operatingResult),
          money($localize`Cash balance`, financial.cashBalance),
          money($localize`Unpaid expenses`, financial.unpaidExpenses),
        ],
      },
      stock && {
        title: $localize`Stock`,
        indicators: [
          count($localize`Total products`, stock.totalProducts),
          count($localize`Low stock`, stock.lowStock),
          count($localize`Out of stock`, stock.outOfStock),
          money($localize`Stock valuation`, stock.valuation),
        ],
      },
    ].filter((group) => group !== undefined);
  });

  protected readonly charts = computed(() => {
    const charts = this.summary.value()?.charts;
    if (!charts) {
      return [];
    }
    const revenue = $localize`Revenue`;
    const expenses = $localize`Expenses`;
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
      labels: points.map((point) => codeLabelIfCode(point.label)),
      series: [{ label, values: points.map(({ value }) => value) }],
    });
    return [
      single($localize`Sales evolution`, 'line', revenue, charts.salesEvolution),
      {
        heading: $localize`Revenue and expenses`,
        type: 'bar' as const,
        format: 'money' as const,
        labels: charts.revenueVsExpenses.map(({ label }) => label),
        series: [
          { label: revenue, values: charts.revenueVsExpenses.map((point) => point.revenue) },
          { label: expenses, values: charts.revenueVsExpenses.map((point) => point.expenses) },
        ],
      },
      single(
        $localize`Best-selling products`,
        'horizontal-bar',
        $localize`Units sold`,
        charts.bestSellers,
        'number',
      ),
      single($localize`Expenses by category`, 'horizontal-bar', expenses, charts.expensesByCategory),
      single($localize`Sales by payment method`, 'horizontal-bar', revenue, charts.salesByPaymentMethod),
    ];
  });
}

function codeLabelIfCode(label: string): string {
  return /^[A-Z_]+$/.test(label) ? codeLabel(label) : label;
}
