import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS, Clock } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import { type SalaryPayment, sumMoney } from '@cave/domain';
import {
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';
import { map } from 'rxjs';

@Component({
  selector: 'cdv-payroll-dashboard-page',
  imports: [
    RouterLink,
    MatButtonModule,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    StatCardComponent,
  ],
  template: `
    <cdv-page-header heading="Payroll" i18n-heading>
      <a matButton="outlined" routerLink="salaries" i18n>Salaries</a>
      <a matButton="filled" routerLink="payments" i18n>Salary payments</a>
    </cdv-page-header>
    @if (summary.error(); as message) {
      <cdv-error-state [message]="message" (retry)="summary.reload()" />
    } @else if (summary.value(); as data) {
      <div class="stat-grid">
        <cdv-stat-card label="Payroll of this month" i18n-label [value]="data.total" />
        <cdv-stat-card label="Already paid" i18n-label [value]="data.paid" />
        <cdv-stat-card label="Payments pending" i18n-label format="number" [value]="data.pendingCount" />
        <cdv-stat-card label="Payments completed" i18n-label format="number" [value]="data.completedCount" />
      </div>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class PayrollDashboardPage {
  private readonly api = inject(ResourceApiService);
  private readonly month = inject(Clock).today().slice(0, 7);
  protected readonly summary = remoteData(
    () => undefined,
    () =>
      this.api
        .all<SalaryPayment>(API_PATHS.salaryPayments)
        .pipe(map((payments) => summarize(payments.filter(({ period }) => period === this.month)))),
  );
}

function summarize(payments: readonly SalaryPayment[]) {
  const total = (rows: readonly SalaryPayment[]) => sumMoney(rows.map(({ netAmount }) => netAmount));
  const paid = payments.filter(({ status }) => status === 'PAID');
  const pending = payments.filter(({ status }) => status === 'PENDING');
  return {
    total: total([...paid, ...pending]),
    paid: total(paid),
    pendingCount: pending.length,
    completedCount: paid.length,
  };
}
