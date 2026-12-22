import { Component, inject, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { Clock } from '@cave/core';
import { type DateRange, type PeriodPreset, presetRange } from '@cave/domain';
import { CALENDAR_PROVIDERS, CalendarDirective } from '../calendar';
import { PERIOD_LABELS } from '../utilities';

/** Period presets plus a custom range, always expressed in business dates. */
@Component({
  selector: 'cdv-date-range-picker',
  imports: [
    ReactiveFormsModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatFormFieldModule,
    CalendarDirective,
  ],
  providers: CALENDAR_PROVIDERS,
  template: `
    <div class="row">
      <mat-button-toggle-group
        hideSingleSelectionIndicator
        [value]="preset()"
        (change)="choose($event.value)"
        aria-label="Period"
        i18n-aria-label
      >
        @for (option of presets; track option) {
          <mat-button-toggle [value]="option">{{ labels[option] }}</mat-button-toggle>
        }
      </mat-button-toggle-group>
      @if (preset() === 'CUSTOM') {
        <mat-form-field subscriptSizing="dynamic">
          <mat-label i18n>Dates</mat-label>
          <mat-date-range-input [formGroup]="dates" [rangePicker]="calendar">
            <input
              matStartDate
              formControlName="from"
              [cdvCalendar]="calendar"
              aria-label="From"
              i18n-aria-label
            />
            <input matEndDate formControlName="to" [cdvCalendar]="calendar" aria-label="To" i18n-aria-label />
          </mat-date-range-input>
          <mat-datepicker-toggle matIconSuffix [for]="calendar" />
          <mat-date-range-picker #calendar (closed)="complete()" />
        </mat-form-field>
      }
    </div>
  `,
})
export class DateRangePickerComponent {
  private readonly clock = inject(Clock);
  readonly range = model.required<DateRange>();
  protected readonly preset = signal<PeriodPreset>('MONTH');
  protected readonly presets: readonly PeriodPreset[] = ['TODAY', 'WEEK', 'MONTH', 'YEAR', 'CUSTOM'];
  protected readonly labels = PERIOD_LABELS;

  protected readonly dates = new FormGroup({
    from: new FormControl<string | null>(null),
    to: new FormControl<string | null>(null),
  });

  constructor() {
    this.dates.valueChanges.pipe(takeUntilDestroyed()).subscribe(({ from, to }) => {
      if (from && to && from <= to) {
        this.range.set({ from, to });
      }
    });
  }

  protected choose(preset: PeriodPreset): void {
    this.preset.set(preset);
    if (preset === 'CUSTOM') {
      this.dates.setValue(this.range(), { emitEvent: false });
    } else {
      this.range.set(presetRange(preset, this.clock.today()));
    }
  }

  /** Closed after choosing the first day only: that day is the whole period. */
  protected complete(): void {
    const { from, to } = this.dates.getRawValue();
    if (from && !to) {
      this.dates.setValue({ from, to: from });
    }
  }
}
