import type { SeriesPoint } from '../models';

/** Adds up the values that share a label, largest first. */
export function totalsBy<T>(
  rows: readonly T[],
  label: (row: T) => string,
  value: (row: T) => number,
): readonly SeriesPoint[] {
  const totals = new Map<string, number>();
  for (const row of rows) {
    totals.set(label(row), (totals.get(label(row)) ?? 0) + value(row));
  }
  return [...totals].map(([key, total]) => ({ label: key, value: total })).sort((a, b) => b.value - a.value);
}

export function chronological(points: readonly SeriesPoint[]): readonly SeriesPoint[] {
  return [...points].sort((a, b) => a.label.localeCompare(b.label));
}
