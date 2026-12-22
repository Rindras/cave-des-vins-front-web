export interface Identifiable {
  readonly id: string;
}

/** Spring Data page envelope. */
export interface Page<T> {
  readonly content: readonly T[];
  readonly totalElements: number;
}

/** Whole Ariary. Always an integer, so no floating-point arithmetic is involved. */
export type Money = number;

/** Calendar date in the business timezone, `YYYY-MM-DD`. */
export type BusinessDate = string;

/** UTC instant, ISO-8601 with a `Z` suffix. */
export type UtcTimestamp = string;
