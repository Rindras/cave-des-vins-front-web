import { Component, inject, model, signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Clock } from '@cave/core';
import { type DateRange, type PeriodPreset, presetRange } from '@cave/domain';
import { PERIOD_LABELS } from '../utilities';

/** Period presets plus a custom range, always expressed in business dates. */
@Component({
  selector: 'cdv-date-range-picker',
  imports: [MatButtonToggleModule, MatFormFieldModule, MatInputModule],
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
          <mat-label i18n>From</mat-label>
          <input
            #from
            matInput
            type="date"
            [value]="range().from"
            [max]="range().to"
            (change)="setCustom(from.value, range().to)"
          />
        </mat-form-field>
        <mat-form-field subscriptSizing="dynamic">
          <mat-label i18n>To</mat-label>
          <input
            #to
            matInput
            type="date"
            [value]="range().to"
            [min]="range().from"
            (change)="setCustom(range().from, to.value)"
          />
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

  protected choose(preset: PeriodPreset): void {
    this.preset.set(preset);
    if (preset !== 'CUSTOM') {
      this.range.set(presetRange(preset, this.clock.today()));
    }
  }

  protected setCustom(from: string, to: string): void {
    if (from && to && from <= to) {
      this.range.set({ from, to });
    }
  }
}
