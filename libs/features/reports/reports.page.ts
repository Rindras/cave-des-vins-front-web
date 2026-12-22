import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { API_PATHS, Clock, SessionStore, toAppError } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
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
import { filter, firstValueFrom, switchMap, timer } from 'rxjs';
import { REPORT_GROUPS } from './report-catalogue';

type ExportFormat = 'pdf' | 'xlsx' | 'csv';

interface ExportJob {
  readonly id: string;
  readonly status: 'RUNNING' | 'READY' | 'FAILED';
}

const POLL_INTERVAL_MS = 1_500;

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
  private readonly api = inject(ResourceApiService);
  private readonly session = inject(SessionStore);
  private readonly clock = inject(Clock);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly groups = computed(() =>
    REPORT_GROUPS.filter(({ permission }) => this.session.can(permission)),
  );
  protected readonly formats: readonly ExportFormat[] = ['pdf', 'xlsx', 'csv'];
  protected readonly reportId = signal(REPORT_GROUPS[0].reports[0].id);
  protected readonly range = signal<DateRange>(presetRange('MONTH', this.clock.today()));
  protected readonly exporting = signal(false);
  protected readonly report = remoteData(
    () => ({ id: this.reportId(), range: this.range() }),
    ({ id, range }) => this.api.get<Report>(`${API_PATHS.reports}/${id}`, { ...range }),
  );

  /** The backend builds the file asynchronously with the filters shown on screen. */
  protected async export(format: ExportFormat): Promise<void> {
    const id = this.reportId();
    const { from, to } = this.range();
    this.exporting.set(true);
    try {
      const job = await firstValueFrom(
        this.api.post<ExportJob>(
          `${API_PATHS.reports}/${id}/exports`,
          { format, from, to },
          this.clock.uuid(),
        ),
      );
      await this.waitFor(job);
      const file = await firstValueFrom(this.api.download(`${API_PATHS.reports}/exports/${job.id}/file`, {}));
      saveBlob(file, `${id}_${from}_${to}.${format}`);
    } catch (error) {
      this.snackBar.open(toAppError(error).message);
    } finally {
      this.exporting.set(false);
    }
  }

  private async waitFor(job: ExportJob): Promise<void> {
    const finished = await firstValueFrom(
      timer(0, POLL_INTERVAL_MS).pipe(
        switchMap(() => this.api.get<ExportJob>(`${API_PATHS.reports}/exports/${job.id}`)),
        filter(({ status }) => status !== 'RUNNING'),
      ),
    );
    if (finished.status === 'FAILED') {
      throw new Error('Export failed');
    }
  }
}
