import { Injectable, inject } from '@angular/core';
import { APP_CONFIG } from '@cave/core';
import { codeLabel } from './labels';

export type ValueFormat =
  'text' | 'code' | 'money' | 'number' | 'percent' | 'date' | 'datetime' | 'status' | 'image' | 'list';

const EMPTY = '—';

/** Formats values for display with the configured currency, locale and business timezone. */
@Injectable({ providedIn: 'root' })
export class FormatterService {
  private readonly config = inject(APP_CONFIG);
  private readonly number = new Intl.NumberFormat(this.config.numberLocale, { maximumFractionDigits: 2 });
  private readonly dateTime = new Intl.DateTimeFormat(this.config.numberLocale, {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: this.config.businessTimeZone,
  });

  money(value: number): string {
    return `${this.number.format(value)} ${this.config.currencyDisplay}`;
  }

  format(value: unknown, format: ValueFormat = 'text'): string {
    if (value === null || value === undefined || value === '') {
      return EMPTY;
    }
    if (Array.isArray(value)) {
      return value.map((item) => codeLabel(String(item))).join(', ');
    }
    const text = typeof value === 'string' ? value : JSON.stringify(value);
    switch (format) {
      case 'money':
        return this.money(Number(value));
      case 'number':
        return this.number.format(Number(value));
      case 'percent':
        return `${this.number.format(Number(value) / 100)} %`;
      case 'date':
        return this.date(text);
      case 'datetime':
        return this.dateTime.format(new Date(text));
      case 'code':
        return codeLabel(text);
      default:
        return text;
    }
  }

  /** Business dates are calendar days: reformatted as text, never shifted by a timezone. */
  private date(value: string): string {
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }
}
