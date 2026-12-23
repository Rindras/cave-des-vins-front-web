import { Component, computed, inject, output } from '@angular/core';
import { API_PATHS, SessionStore } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import {
  type Expense,
  PERMISSIONS,
  type RecurringExpense,
  type RecurringPayment,
  displayDate,
  sumMoney,
  unpaidRecurring,
} from '@cave/domain';
import {
  type ColumnDef,
  ConfirmService,
  DataTableComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  type RowAction,
  ValuePipe,
} from '@cave/shared';
import { map, of, switchMap } from 'rxjs';
import { PAYMENT_WARNING, paymentFields, paymentTarget } from './expense-payment';

const COLUMNS: readonly ColumnDef<RecurringPayment>[] = [
  { key: 'description', label: $localize`Description` },
  { key: 'expenseDate', label: $localize`Date`, format: 'date' },
  { key: 'dueDate', label: $localize`Pay by`, format: 'date' },
  { key: 'remainingAmount', label: $localize`Remaining`, format: 'money' },
  { key: 'status', label: $localize`Payment`, format: 'status' },
];

/** Recurring expenses still to pay, whatever the period shown on the rest of the page. */
@Component({
  selector: 'cdv-unpaid-recurring',
  imports: [DataTableComponent, ErrorStateComponent, LoadingStateComponent, ValuePipe],
  providers: [Submission],
  host: { class: 'card' },
  template: `
    <h2 i18n>Recurring expenses to pay</h2>
    @if (unpaid.error(); as message) {
      <cdv-error-state [message]="message" (retry)="unpaid.reload()" />
    } @else if (unpaid.value(); as rows) {
      @if (rows.length > 0) {
        <p>
          <ng-container i18n>Total remaining:</ng-container>&ngsp;<strong>{{
            total() | cdvValue: 'money'
          }}</strong>
        </p>
        <cdv-data-table
          caption="Recurring expenses to pay"
          i18n-caption
          [columns]="columns"
          [rows]="rows"
          [action]="action()"
          (actionClick)="pay($event)"
        />
      } @else {
        <p class="muted" i18n>Every recurring expense is paid.</p>
      }
    } @else {
      <cdv-loading-state />
    }
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class UnpaidRecurringComponent {
  private readonly api = inject(ResourceApiService);
  private readonly session = inject(SessionStore);
  private readonly confirm = inject(ConfirmService);
  private readonly submission = inject(Submission);

  readonly paid = output();

  protected readonly columns = COLUMNS;
  protected readonly unpaid = remoteData(
    () => undefined,
    () =>
      this.api.all<RecurringExpense>(API_PATHS.recurringExpenses).pipe(
        switchMap((series) => {
          const [from] = series.map(({ startDate }) => startDate).sort();
          return from
            ? this.api
                .all<Expense>(API_PATHS.expenses, { from, to: '9999-12-31' })
                .pipe(map((expenses) => unpaidRecurring(series, expenses)))
            : of([]);
        }),
      ),
  );
  protected readonly total = computed(() =>
    sumMoney((this.unpaid.value() ?? []).map(({ remainingAmount }) => remainingAmount)),
  );
  protected readonly action = computed<RowAction | undefined>(() =>
    this.session.can(PERMISSIONS.expenseCreate)
      ? {
          label: $localize`Mark as paid`,
          disabled: this.submission.busy(),
        }
      : undefined,
  );

  protected async pay(payment: RecurringPayment): Promise<void> {
    const answer = await this.confirm.ask({
      title: `${payment.description} – ${displayDate(payment.expenseDate)}`,
      message: PAYMENT_WARNING,
      confirmLabel: $localize`Mark as paid`,
      fields: paymentFields(payment),
    });
    const path = `${paymentTarget(payment)}/pay`;
    if (
      answer &&
      (await this.submission.send(() => this.api.post(path, answer), { success: $localize`Done` }))
    ) {
      this.unpaid.reload();
      this.paid.emit();
    }
  }
}
