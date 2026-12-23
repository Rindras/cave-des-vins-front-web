import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { Clock } from '@cave/core';
import { remoteData } from '@cave/crud';
import { InsightsService } from '@cave/data-access';
import { type DateRange, type FinancialSummary, presetRange, summarizeFinances } from '@cave/domain';
import {
  DateRangePickerComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';
import { map } from 'rxjs';
import { UnpaidRecurringComponent } from './unpaid-recurring.component';

const INDICATORS: readonly { readonly key: keyof FinancialSummary; readonly label: string }[] = [
  { key: 'revenue', label: $localize`Revenue` },
  { key: 'costOfGoodsSold', label: $localize`Cost of goods sold` },
  { key: 'grossMargin', label: $localize`Gross margin` },
  { key: 'expenses', label: $localize`Expenses` },
  { key: 'unpaidExpenses', label: $localize`Unpaid expenses` },
  { key: 'salaries', label: $localize`Salaries paid` },
  { key: 'operatingResult', label: $localize`Estimated operating result` },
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
    UnpaidRecurringComponent,
  ],
  template: `
    <cdv-page-header heading="Finance" i18n-heading>
      <a matButton="outlined" routerLink="recurring" i18n>Recurring expenses</a>
      <a matButton="outlined" routerLink="categories" i18n>Categories</a>
      <a matButton="filled" routerLink="expenses" i18n>Expenses</a>
    </cdv-page-header>
    <div class="stack">
      <cdv-unpaid-recurring (paid)="summary.reload()" />
      <cdv-date-range-picker [(range)]="range" />
      @if (summary.error(); as message) {
        <cdv-error-state [message]="message" (retry)="summary.reload()" />
      } @else if (summary.value(); as data) {
        <div class="stat-grid">
          @for (item of indicators; track item.key) {
            <cdv-stat-card [label]="item.label" [value]="data[item.key]" />
          }
        </div>
        <p class="muted" i18n>
          Calculated from the sales, expenses and salaries of the period. Salaries entered as expenses as well
          are counted twice.
        </p>
      } @else {
        <cdv-loading-state />
      }
    </div>
  `,
})
export class FinanceDashboardPage {
  private readonly insights = inject(InsightsService);
  protected readonly indicators = INDICATORS;
  protected readonly range = signal<DateRange>(presetRange('MONTH', inject(Clock).today()));
  protected readonly summary = remoteData(this.range, (range) =>
    this.insights.records(range).pipe(map((records) => summarizeFinances(records, range))),
  );
}
