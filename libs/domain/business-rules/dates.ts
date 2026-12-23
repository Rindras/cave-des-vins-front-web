import type { BusinessDate, DateRange } from '../models';

export type PeriodPreset = 'TODAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'CUSTOM';

/** Calendar day of an instant in the business timezone, whatever the device timezone is. */
export function toBusinessDate(instant: Date, timeZone: string): BusinessDate {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: string) => parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Day first, as in French: `YYYY-MM-DD` gives `DD/MM/YYYY`, and the month `YYYY-MM` gives `MM/YYYY`. */
export function displayDate(date: string): string {
  return date.slice(0, 10).split('-').reverse().join('/');
}

const DAY_MS = 86_400_000;

export function addDays(date: BusinessDate, days: number): BusinessDate {
  return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(start: BusinessDate, end: BusinessDate): number {
  return Math.round((Date.parse(end) - Date.parse(start)) / DAY_MS);
}

/** Stays in the target month: one month after 31 January is the last day of February. */
export function addMonths(date: BusinessDate, months: number): BusinessDate {
  const [year, month, day] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

/** First and last day of a `YYYY-MM` month. */
export function monthRange(month: string): DateRange {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, '0')}` };
}

/** Period to date, ending today. Weeks start on Monday. */
export function presetRange(preset: Exclude<PeriodPreset, 'CUSTOM'>, today: BusinessDate): DateRange {
  switch (preset) {
    case 'TODAY':
      return { from: today, to: today };
    case 'WEEK': {
      const date = new Date(`${today}T00:00:00Z`);
      date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      return { from: date.toISOString().slice(0, 10), to: today };
    }
    case 'MONTH':
      return { from: `${today.slice(0, 7)}-01`, to: today };
    case 'YEAR':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
  }
}
