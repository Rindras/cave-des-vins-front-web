import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import type { PayrollSummary } from '@cave/domain';
import {
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';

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
      <a matButton="outlined" routerLink="manager" i18n>Manager remuneration</a>
      <a matButton="filled" routerLink="payments" i18n>Salary payments</a>
    </cdv-page-header>
    @if (summary.error(); as message) {
      <cdv-error-state [message]="message" (retry)="summary.reload()" />
    } @else if (summary.value(); as data) {
      <div class="stat-grid">
        <cdv-stat-card label="Total payroll this month" i18n-label [value]="data.totalPayroll" />
        <cdv-stat-card label="Employee salaries" i18n-label [value]="data.employeeSalaries" />
        <cdv-stat-card label="Manager remuneration" i18n-label [value]="data.managerRemuneration" />
        <cdv-stat-card label="Payments pending" i18n-label format="number" [value]="data.pendingPayments" />
        <cdv-stat-card
          label="Payments completed"
          i18n-label
          format="number"
          [value]="data.completedPayments"
        />
      </div>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class PayrollDashboardPage {
  private readonly api = inject(ResourceApiService);
  protected readonly summary = remoteData(
    () => undefined,
    () => this.api.get<PayrollSummary>(API_PATHS.payrollSummary),
  );
}
