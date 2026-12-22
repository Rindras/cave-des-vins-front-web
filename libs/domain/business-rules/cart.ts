import type { CartLine, Money, Payment, Product } from '../models';
import { multiplyMoney, sumMoney } from './money';

export function lineSubtotal(line: CartLine): Money {
  return multiplyMoney(line.unitPrice, line.quantity) - line.discount;
}

export function cartTotal(lines: readonly CartLine[]): Money {
  return sumMoney(lines.map(lineSubtotal));
}

export function addProduct(lines: readonly CartLine[], product: Product): readonly CartLine[] {
  const existing = lines.find((line) => line.productId === product.id);
  if (existing) {
    return setQuantity(lines, product.id, existing.quantity + 1);
  }
  return [
    ...lines,
    {
      productId: product.id,
      productName: product.name,
      unitPrice: product.sellingPrice,
      quantity: 1,
      discount: 0,
    },
  ];
}

/** A quantity of zero or less removes the line. The discount never exceeds the line amount. */
export function setQuantity(
  lines: readonly CartLine[],
  productId: string,
  quantity: number,
): readonly CartLine[] {
  if (quantity <= 0) {
    return lines.filter((line) => line.productId !== productId);
  }
  return updateLine(lines, productId, (line) => clampDiscount({ ...line, quantity: Math.trunc(quantity) }));
}

export function setDiscount(
  lines: readonly CartLine[],
  productId: string,
  discount: Money,
): readonly CartLine[] {
  return updateLine(lines, productId, (line) => clampDiscount({ ...line, discount: Math.trunc(discount) }));
}

export interface Settlement {
  readonly remaining: Money;
  readonly change: Money;
  readonly settled: boolean;
}

/** Only cash can be overpaid; every other method must match the total exactly. */
export function settle(total: Money, payment: Payment): Settlement {
  const difference = payment.amountReceived - total;
  const change = payment.method === 'CASH' ? Math.max(difference, 0) : 0;
  const settled = payment.method === 'CASH' ? difference >= 0 : difference === 0;
  return { remaining: Math.max(-difference, 0), change, settled };
}

function updateLine(
  lines: readonly CartLine[],
  productId: string,
  update: (line: CartLine) => CartLine,
): readonly CartLine[] {
  return lines.map((line) => (line.productId === productId ? update(line) : line));
}

function clampDiscount(line: CartLine): CartLine {
  const gross = multiplyMoney(line.unitPrice, line.quantity);
  return { ...line, discount: Math.min(Math.max(line.discount, 0), gross) };
}
