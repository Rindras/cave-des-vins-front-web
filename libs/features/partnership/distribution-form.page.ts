import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { API_PATHS, Clock } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import {
  DEFAULT_REINVESTMENT_BPS,
  type FinancialSummary,
  type Partner,
  type ProfitDistribution,
  previewDistribution,
} from '@cave/domain';
import {
  ErrorStateComponent,
  LoadingStateComponent,
  MoneyDisplayComponent,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';
import { forkJoin } from 'rxjs';

/** Preview of a distribution. The backend recalculates every amount before saving it. */
@Component({
  selector: 'cdv-distribution-form-page',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ErrorStateComponent,
    LoadingStateComponent,
    MoneyDisplayComponent,
    PageHeaderComponent,
    StatCardComponent,
  ],
  providers: [Submission],
  templateUrl: './distribution-form.page.html',
})
export class DistributionFormPage {
  private readonly api = inject(ResourceApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);

  protected readonly period = signal(inject(Clock).today().slice(0, 7));
  protected readonly source = remoteData(this.period, (period) =>
    forkJoin({
      summary: this.api.get<FinancialSummary>(API_PATHS.financeSummary, { period }),
      partners: this.api.all<Partner>(API_PATHS.partners),
      settings: this.api.get<{ defaultReinvestmentBps?: number }>(API_PATHS.settings),
    }),
  );
  protected readonly reinvestmentBps = linkedSignal(
    () => this.source.value()?.settings.defaultReinvestmentBps ?? DEFAULT_REINVESTMENT_BPS,
  );
  protected readonly netProfit = computed(() => this.source.value()?.summary.operatingResult ?? 0);
  protected readonly preview = computed(() => {
    const partners = this.source.value()?.partners.filter(({ active }) => active);
    try {
      return partners ? previewDistribution(this.netProfit(), this.reinvestmentBps(), partners) : null;
    } catch {
      return null;
    }
  });

  protected setPeriod(value: string): void {
    if (/^\d{4}-\d{2}$/.test(value)) {
      this.period.set(value);
    }
  }

  protected setReinvestment(percent: number): void {
    this.reinvestmentBps.set(Number.isFinite(percent) ? Math.round(percent * 100) : -1);
  }

  protected async save(): Promise<void> {
    const body = { period: this.period(), reinvestmentBps: this.reinvestmentBps() };
    const saved = await this.submission.send(
      body,
      (key) => this.api.post<ProfitDistribution>(API_PATHS.distributions, body, key),
      { success: $localize`Saved` },
    );
    if (saved) {
      await this.router.navigate(['..', saved.value.id], { relativeTo: this.route });
    }
  }
}
