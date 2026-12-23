import { API_PATHS } from '@cave/core';
import { PAYMENT_METHODS, type Expense, type RecurringPayment } from '@cave/domain';
import { type FieldDef, codeLabel } from '@cave/shared';

export const PAYMENT_WARNING = $localize`Once a payment is recorded, the expense can no longer be changed, and its bill can no longer be added. A cash payment is deducted from the open cash session; if none is open, it is missing from the cash balance.`;

/** Address of what is paid. An occurrence without an expense gets one at the same time. */
export function paymentTarget({ source, expenseDate }: RecurringPayment): string {
  return 'expenseId' in source
    ? `${API_PATHS.expenses}/${source.expenseId}`
    : `${API_PATHS.recurringExpenses}/${source.seriesId}/occurrences/${expenseDate}`;
}

/** What is asked when an expense is paid, wherever the button is. */
export function paymentFields({ remainingAmount }: Pick<Expense, 'remainingAmount'>): readonly FieldDef[] {
  return [
    {
      key: 'amount',
      label: $localize`Amount paid`,
      type: 'money',
      min: 1,
      max: remainingAmount,
      hint: $localize`Everything that remains if left empty.`,
    },
    {
      key: 'paymentMethod',
      label: $localize`Payment method`,
      type: 'select',
      required: true,
      options: PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) })),
    },
    {
      key: 'paymentDate',
      label: $localize`Payment date`,
      type: 'date',
      hint: $localize`Today if left empty.`,
    },
  ];
}
