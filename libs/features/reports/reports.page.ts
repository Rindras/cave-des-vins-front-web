import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { Clock, SessionStore } from '@cave/core';
import { remoteData } from '@cave/crud';
import { type DateRange, type Report, presetRange } from '@cave/domain';
import {
  DateRangePickerComponent,
  EmptyStateComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  ValuePipe,
  saveBlob,
} from '@cave/shared';
import { ReportBuilder } from './report-builder.service';
import { REPORT_GROUPS } from './report-catalogue';
import { toCsv } from './report-csv';

@Component({
  selector: 'cdv-reports-page',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    DateRangePickerComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    ValuePipe,
  ],
  templateUrl: './reports.page.html',
})
export class ReportsPage {
  private readonly builder = inject(ReportBuilder);
  private readonly session = inject(SessionStore);

  protected readonly groups = computed(() =>
    REPORT_GROUPS.filter(({ permission }) => this.session.can(permission)),
  );
  protected readonly reportId = linkedSignal(() => this.groups()[0].reports[0].id);
  protected readonly range = signal<DateRange>(presetRange('MONTH', inject(Clock).today()));
  protected readonly report = remoteData(
    () => ({ id: this.reportId(), range: this.range() }),
    ({ id, range }) => this.builder.build(id, range),
  );

  /** Never the previous report: it would be read, printed or exported under the new name. */
  protected readonly shown = computed(() => (this.report.loading() ? undefined : this.report.value()));

  protected export(report: Report): void {
    const { from, to } = this.range();
    const file = new Blob([toCsv(report)], { type: 'text/csv;charset=utf-8' });
    saveBlob(file, `${this.reportId()}_${from}_${to}.csv`);
  }

  protected print(): void {
    window.print();
  }
}
