import { type DateRange, toBusinessDate, within } from '@cave/domain';
import type { ApiRow } from './api-client.service';

export type QueryValue = string | number | boolean | null | undefined;

export interface PageQuery {
  readonly page: number;
  readonly size: number;
  readonly sort?: string;
  readonly search?: string;
  readonly filters?: Readonly<Record<string, QueryValue>>;
}

interface LocalRules {
  /** Field the `from` and `to` filters apply to. */
  readonly dateKey?: string;
  /** Filters matching any part of the text instead of the exact value. */
  readonly textFilters?: readonly string[];
  readonly timeZone: string;
}

/** Search, filters and sorting, done here because the backend offers none of them. */
export function selectRows(
  rows: readonly ApiRow[],
  { search, sort, filters = {} }: PageQuery,
  { dateKey, textFilters = [], timeZone }: LocalRules,
): readonly ApiRow[] {
  const words = normalize(search ?? '')
    .split(/\s+/)
    .filter(Boolean);
  const { from, to, ...others } = filters;
  const range: DateRange = { from: String(from ?? ''), to: String(to ?? '\uffff') };
  const conditions = Object.entries(others).filter(([, value]) => !blank(value));
  const selected = rows.filter((row) => {
    const text = words.length > 0 ? normalize(searchableText(row)) : '';
    return (
      words.every((word) => text.includes(word)) &&
      ((blank(from) && blank(to)) || !dateKey || within(range, businessDate(row[dateKey], timeZone))) &&
      conditions.every(([key, value]) =>
        textFilters.includes(key)
          ? normalize(plain(row[key])).includes(normalize(plain(value)))
          : plain(row[key]) === plain(value),
      )
    );
  });
  return sort ? sortRows(selected, sort) : selected;
}

export function isFiltered({ search, filters = {} }: PageQuery): boolean {
  return Boolean(search?.trim()) || Object.values(filters).some((value) => !blank(value));
}

export function businessDate(value: unknown, timeZone: string): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  return value.length > 10 ? toBusinessDate(new Date(value), timeZone) : value;
}

function sortRows(rows: readonly ApiRow[], sort: string): readonly ApiRow[] {
  const [key, direction] = sort.split(',');
  const order = direction === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const [left, right] = [a[key], b[key]];
    if (blank(left) || blank(right)) {
      return Number(blank(left)) - Number(blank(right));
    }
    return typeof left === 'number' && typeof right === 'number'
      ? order * (left - right)
      : order * plain(left).localeCompare(plain(right), undefined, { numeric: true });
  });
}

/** Text of a record and of its lines, without the identifiers and amounts nobody searches for. */
function searchableText(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value !== 'object' || value === null) {
    return '';
  }
  return Object.entries(value)
    .filter(([key]) => key !== 'id' && !key.endsWith('Id'))
    .map(([, nested]) => searchableText(nested))
    .join(' ');
}

const blank = (value: unknown): boolean => value === null || value === undefined || value === '';
const plain = (value: unknown): string =>
  typeof value === 'string' ? value : blank(value) ? '' : JSON.stringify(value);

/** Accent-insensitive, so "rose" finds "Rosé". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
