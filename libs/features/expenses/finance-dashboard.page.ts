import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS, Clock } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import { type DateRange, type FinancialSummary, presetRange } from '@cave/domain';
import {
  DateRangePickerComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';

const INDICATORS: readonly { readonly key: keyof FinancialSummary; readonly label: string }[] = [
  { key: 'revenue', label: $localize`Revenue` },
  { key: 'costOfGoodsSold', label: $localize`Cost of goods sold` },
  { key: 'grossMargin', label: $localize`Gross margin` },
  { key: 'operatingExpenses', label: $localize`Total expenses` },
  { key: 'employeeSalaries', label: $localize`Employee salaries` },
  { key: 'managerRemuneration', label: $localize`Manager remuneration` },
  { key: 'electricity', label: $localize`Electricity` },
  { key: 'rent', label: $localize`Rent` },
  { key: 'otherExpenses', label: $localize`Other operating expenses` },
  { key: 'operatingResult', label: $localize`Estimated operating result` },
  { key: 'cashBalance', label: $localize`Cash balance` },
  { key: 'unpaidExpenses', label: $localize`Unpaid expenses` },
];

@Component({
  selector: 'cdv-finance-dashboard-page',
  imports: [
    RouterLink,
    MatButtonModule,
    DateRangePickerComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    StatCardComponent,
  ],
  template: `
    <cdv-page-header heading="Finance" i18n-heading>
      <a matButton="outlined" routerLink="recurring" i18n>Recurring expenses</a>
      <a matButton="outlined" routerLink="categories" i18n>Categories</a>
      <a matButton="filled" routerLink="expenses" i18n>Expenses</a>
    </cdv-page-header>
    <div class="stack">
      <cdv-date-range-picker [(range)]="range" />
      @if (summary.error(); as message) {
        <cdv-error-state [message]="message" (retry)="summary.reload()" />
      } @else if (summary.value(); as data) {
        <div class="stat-grid">
          @for (item of indicators; track item.key) {
            <cdv-stat-card [label]="item.label" [value]="data[item.key]" />
          }
        </div>
      } @else {
        <cdv-loading-state />
      }
    </div>
  `,
})
export class FinanceDashboardPage {
  private readonly api = inject(ResourceApiService);
  protected readonly indicators = INDICATORS;
  protected readonly range = signal<DateRange>(presetRange('MONTH', inject(Clock).today()));
  protected readonly summary = remoteData(this.range, (range) =>
    this.api.get<FinancialSummary>(API_PATHS.financeSummary, { ...range }),
  );
}
