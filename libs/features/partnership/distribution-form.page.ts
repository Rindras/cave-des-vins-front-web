import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { API_PATHS, Clock } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { InsightsService, ResourceApiService } from '@cave/data-access';
import {
  DEFAULT_REINVESTMENT_BPS,
  type Partner,
  type ProfitDistribution,
  monthRange,
  previewDistribution,
  summarizeFinances,
} from '@cave/domain';
import {
  CALENDAR_PROVIDERS,
  ErrorStateComponent,
  LoadingStateComponent,
  MoneyDisplayComponent,
  MonthCalendarDirective,
  PageHeaderComponent,
  StatCardComponent,
} from '@cave/shared';
import { forkJoin } from 'rxjs';

/** Preview of a distribution. The backend splits the amount again when it saves it. */
@Component({
  selector: 'cdv-distribution-form-page',
  imports: [
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    ErrorStateComponent,
    LoadingStateComponent,
    MoneyDisplayComponent,
    MonthCalendarDirective,
    PageHeaderComponent,
    StatCardComponent,
  ],
  providers: [Submission, CALENDAR_PROVIDERS],
  templateUrl: './distribution-form.page.html',
})
export class DistributionFormPage {
  private readonly api = inject(ResourceApiService);
  private readonly insights = inject(InsightsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);

  protected readonly period = signal(inject(Clock).today().slice(0, 7));
  private readonly range = computed(() => monthRange(this.period()));
  protected readonly source = remoteData(this.range, (range) =>
    forkJoin({
      records: this.insights.records(range),
      partners: this.api.all<Partner>(API_PATHS.partners),
    }),
  );
  /** Suggested from the records of the month; the backend trusts the amount it receives. */
  protected readonly netProfit = linkedSignal(() => {
    const records = this.source.value()?.records;
    return records?.complete ? Math.max(summarizeFinances(records, this.range()).operatingResult, 0) : 0;
  });
  protected readonly reinvestmentBps = signal(DEFAULT_REINVESTMENT_BPS);
  protected readonly preview = computed(() => {
    const partners = this.source.value()?.partners.filter(({ active }) => active);
    try {
      return partners ? previewDistribution(this.netProfit(), this.reinvestmentBps(), partners) : null;
    } catch {
      return null;
    }
  });

  protected setPeriod(value: string | null): void {
    if (value) {
      this.period.set(value);
    }
  }

  protected setProfit(value: number): void {
    this.netProfit.set(Number.isSafeInteger(value) && value >= 0 ? value : 0);
  }

  protected setReinvestment(percent: number): void {
    this.reinvestmentBps.set(Number.isFinite(percent) ? Math.round(percent * 100) : -1);
  }

  protected async save(): Promise<void> {
    const { from, to } = this.range();
    const body = {
      periodStart: from,
      periodEnd: to,
      netDistributableProfit: this.netProfit(),
      reinvestmentBps: this.reinvestmentBps(),
    };
    const saved = await this.submission.send(
      () => this.api.post<ProfitDistribution>(API_PATHS.distributions, body),
      { success: $localize`Saved` },
    );
    if (saved) {
      await this.router.navigate(['..', saved.value.id], { relativeTo: this.route });
    }
  }
}
