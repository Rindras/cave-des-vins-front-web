import { DestroyRef, Directive, type OnInit, type Provider, inject, input } from '@angular/core';
import type { AbstractControl, FormGroupDirective, NgForm } from '@angular/forms';
import { DateAdapter, ErrorStateMatcher, MAT_DATE_FORMATS } from '@angular/material/core';
import { type MatDatepicker, type MatDateRangePicker, MatDatepickerIntl } from '@angular/material/datepicker';
import { BusinessDateAdapter, DATE_FORMATS, MONTH_FORMATS } from './business-date.adapter';
import { CalendarLabels } from './calendar-labels';

/** For the `providers` of a component that contains calendars: they are not part of the first download. */
export const CALENDAR_PROVIDERS: Provider[] = [
  { provide: DateAdapter, useClass: BusinessDateAdapter },
  { provide: MAT_DATE_FORMATS, useValue: DATE_FORMATS },
  { provide: MatDatepickerIntl, useClass: CalendarLabels },
];

const isTouch = (): boolean => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

type Picker = MatDatepicker<string> | MatDateRangePicker<string>;

/**
 * Opens the calendar from anywhere in the field, not only from its icon. On a phone it fills the
 * screen and replaces the keyboard; elsewhere the date can still be typed after closing it, or by
 * reaching the field with the Tab key.
 */
@Directive({
  host: {
    autocomplete: 'off',
    '[attr.inputmode]': 'touch ? "none" : null',
    '(click)': 'picker().open()',
  },
})
abstract class CalendarField implements OnInit, ErrorStateMatcher {
  protected abstract readonly picker: () => Picker;
  protected readonly touch = isTouch();

  ngOnInit(): void {
    this.picker().touchUi = this.touch;
  }

  /** As usual, except while the calendar is open: the person is still choosing. */
  isErrorState(control: AbstractControl | null, form: FormGroupDirective | NgForm | null): boolean {
    return !this.picker().opened && !!control?.invalid && (control.touched || !!form?.submitted);
  }
}

@Directive({
  selector: 'input[cdvCalendar]',
  host: { '[placeholder]': 'placeholder' },
  providers: [{ provide: ErrorStateMatcher, useExisting: CalendarDirective }],
})
export class CalendarDirective extends CalendarField {
  readonly cdvCalendar = input.required<Picker>();
  protected readonly picker = this.cdvCalendar;
  protected readonly placeholder: string = $localize`DD/MM/YYYY`;
}

/** Same for a month (`YYYY-MM`): the calendar closes once the month is chosen. */
@Directive({
  selector: 'input[cdvMonthCalendar]',
  host: { '[placeholder]': 'placeholder' },
  providers: [
    { provide: ErrorStateMatcher, useExisting: MonthCalendarDirective },
    { provide: MAT_DATE_FORMATS, useValue: MONTH_FORMATS },
  ],
})
export class MonthCalendarDirective extends CalendarField {
  private readonly destroyRef = inject(DestroyRef);
  readonly cdvMonthCalendar = input.required<MatDatepicker<string>>();
  protected readonly picker = this.cdvMonthCalendar;
  protected readonly placeholder: string = $localize`MM/YYYY`;

  override ngOnInit(): void {
    super.ngOnInit();
    const picker = this.picker();
    picker.startView = 'year';
    const chosen = picker.monthSelected.subscribe((date) => {
      picker.select(date.slice(0, 7));
      picker.close();
    });
    this.destroyRef.onDestroy(() => chosen.unsubscribe());
  }
}
