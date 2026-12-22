import { Injectable, inject } from '@angular/core';
import { DateAdapter, type MatDateFormats } from '@angular/material/core';
import { Clock, loadedLanguage } from '@cave/core';

type DateFormat = 'date' | 'month' | 'monthName' | 'monthYear' | 'full';
type NameStyle = 'long' | 'short' | 'narrow';

const DAY_FIRST = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/;
const MONTH_FIRST = /^(\d{1,2})[/.\- ](\d{4})$/;
const ISO = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
const DAY_MS = 86_400_000;
/** A Sunday, the first day of the week for Angular Material. */
const SUNDAY = Date.UTC(2023, 0, 1);

const formats = (dateInput: DateFormat): MatDateFormats => ({
  parse: { dateInput },
  display: {
    dateInput,
    monthLabel: 'monthName',
    monthYearLabel: 'monthYear',
    dateA11yLabel: 'full',
    monthYearA11yLabel: 'monthYear',
  },
});
export const DATE_FORMATS = formats('date');
export const MONTH_FORMATS = formats('month');

/**
 * Lets the calendar work directly on business dates (`YYYY-MM-DD`) and months (`YYYY-MM`), as the
 * rest of the application does: no `Date` object, so no timezone can move a date to another day.
 */
@Injectable()
export class BusinessDateAdapter extends DateAdapter<string> {
  private readonly clock = inject(Clock);
  private readonly language = loadedLanguage() === 'fr' ? 'fr-FR' : 'en-GB';

  getYear(date: string): number {
    return Number(date.slice(0, 4));
  }

  getMonth(date: string): number {
    return Number(date.slice(5, 7)) - 1;
  }

  getDate(date: string): number {
    return Number(date.slice(8, 10) || 1);
  }

  getDayOfWeek(date: string): number {
    return new Date(this.instant(date)).getUTCDay();
  }

  getMonthNames(style: NameStyle): string[] {
    return Array.from({ length: 12 }, (_, month) => this.name(Date.UTC(2023, month, 1), { month: style }));
  }

  getDateNames(): string[] {
    return Array.from({ length: 31 }, (_, index) => String(index + 1));
  }

  getDayOfWeekNames(style: NameStyle): string[] {
    return Array.from({ length: 7 }, (_, day) => this.name(SUNDAY + day * DAY_MS, { weekday: style }));
  }

  getYearName(date: string): string {
    return date.slice(0, 4);
  }

  /** Monday, as in the period presets. */
  getFirstDayOfWeek(): number {
    return 1;
  }

  getNumDaysInMonth(date: string): number {
    return daysIn(this.getYear(date), this.getMonth(date));
  }

  clone(date: string): string {
    return date;
  }

  createDate(year: number, month: number, date: number): string {
    return iso(Date.UTC(year, month, date));
  }

  today(): string {
    return this.clock.today();
  }

  /** The year needs four digits: "01/03/20" may be the beginning of "01/03/2026". */
  parse(value: unknown, format: DateFormat): string | null {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) {
      return null;
    }
    if (format === 'month') {
      const [, month, year] = MONTH_FIRST.exec(text) ?? [];
      const result = month ? `${year}-${month.padStart(2, '0')}` : text;
      return this.isValid(result) ? result.slice(0, 7) : this.invalid();
    }
    const [, day, month, year] = DAY_FIRST.exec(text) ?? [];
    const result = day ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` : text;
    return result.length === 10 && this.isValid(result) ? result : this.invalid();
  }

  format(date: string, format: DateFormat): string {
    const [year, month, day] = date.split('-');
    switch (format) {
      case 'date':
        return `${day}/${month}/${year}`;
      case 'month':
        return `${month}/${year}`;
      case 'monthName':
        return this.name(this.instant(date), { month: 'short' });
      case 'monthYear':
        return this.name(this.instant(date), { month: 'long', year: 'numeric' });
      case 'full':
        return this.name(this.instant(date), { dateStyle: 'full' });
    }
  }

  addCalendarYears(date: string, years: number): string {
    return this.addCalendarMonths(date, years * 12);
  }

  /** Stays in the target month: one month after 31 January is the last day of February. */
  addCalendarMonths(date: string, months: number): string {
    const first = new Date(Date.UTC(this.getYear(date), this.getMonth(date) + months, 1));
    const [year, month] = [first.getUTCFullYear(), first.getUTCMonth()];
    return this.createDate(year, month, Math.min(this.getDate(date), daysIn(year, month)));
  }

  addCalendarDays(date: string, days: number): string {
    return iso(this.instant(date) + days * DAY_MS);
  }

  toIso8601(date: string): string {
    return date;
  }

  override deserialize(value: unknown): string | null {
    return value === '' ? null : super.deserialize(value);
  }

  isDateInstance(value: unknown): boolean {
    return typeof value === 'string';
  }

  isValid(date: string): boolean {
    const [, year, month, day = '01'] = ISO.exec(date) ?? [];
    return (
      year !== undefined &&
      Number(year) > 0 &&
      Number(month) >= 1 &&
      Number(month) <= 12 &&
      Number(day) >= 1 &&
      Number(day) <= daysIn(Number(year), Number(month) - 1)
    );
  }

  invalid(): string {
    return 'invalid';
  }

  private instant(date: string): number {
    return Date.UTC(this.getYear(date), this.getMonth(date), this.getDate(date));
  }

  private name(instant: number, options: Intl.DateTimeFormatOptions): string {
    return new Intl.DateTimeFormat(this.language, { ...options, timeZone: 'UTC' }).format(instant);
  }
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

function iso(instant: number): string {
  return new Date(instant).toISOString().slice(0, 10);
}
