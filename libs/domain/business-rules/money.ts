import type { Money } from '../models';

export const BASIS_POINTS = 10_000;

/** Guards every amount entering a calculation: whole Ariary only. */
export function assertMoney(value: number): Money {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Amount must be a whole number of Ariary, got ${value}`);
  }
  return value;
}

export function sumMoney(values: readonly Money[]): Money {
  return values.reduce<number>((total, value) => assertMoney(total + assertMoney(value)), 0);
}

export function multiplyMoney(unit: Money, quantity: number): Money {
  assertMoney(unit);
  assertMoney(quantity);
  return assertMoney(unit * quantity);
}

/** Share of a non-negative amount, rounded down. BigInt avoids overflow and fractions. */
export function shareOf(amount: Money, basisPoints: number): Money {
  assertMoney(amount);
  assertMoney(basisPoints);
  return Number((BigInt(amount) * BigInt(basisPoints)) / BigInt(BASIS_POINTS));
}
