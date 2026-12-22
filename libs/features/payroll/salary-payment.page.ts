import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS, Clock } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import { type SalaryConfiguration, type SalaryPayment, netSalary } from '@cave/domain';
import {
  ConfirmService,
  ErrorStateComponent,
  type FieldDef,
  FormFieldsComponent,
  FormatterService,
  LoadingStateComponent,
  PageHeaderComponent,
  StatCardComponent,
  buildForm,
  readForm,
} from '@cave/shared';

const FIELDS: readonly FieldDef[] = [
  { key: 'employeeId', label: $localize`Employee`, type: 'select', required: true },
  { key: 'period', label: $localize`Payroll period`, type: 'month', required: true },
  { key: 'bonuses', label: $localize`Bonuses`, type: 'money', required: true, defaultValue: 0 },
  { key: 'deductions', label: $localize`Deductions`, type: 'money', required: true, defaultValue: 0 },
];

@Component({
  selector: 'cdv-salary-payment-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    ErrorStateComponent,
    FormFieldsComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    StatCardComponent,
  ],
  providers: [Submission],
  template: `
    <cdv-page-header heading="New salary payment" i18n-heading backLink=".." />
    @if (salaries.error(); as message) {
      <cdv-error-state [message]="message" (retry)="salaries.reload()" />
    } @else if (salaries.value()) {
      <form class="card stack" [formGroup]="form" (ngSubmit)="pay()">
        <cdv-form-fields [fields]="fields" [form]="form" [options]="options()" />
        @if (net(); as amounts) {
          <div class="stat-grid">
            <cdv-stat-card label="Base salary" i18n-label [value]="amounts.base" />
            <cdv-stat-card label="Net amount" i18n-label [value]="amounts.net" />
          </div>
        }
        <div class="row">
          <span class="spacer"></span>
          <button
            matButton="filled"
            type="submit"
            [disabled]="submission.busy() || (net()?.net ?? 0) < 0"
            i18n
          >
            Review payment
          </button>
        </div>
      </form>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class SalaryPaymentPage {
  private readonly api = inject(ResourceApiService);
  private readonly confirm = inject(ConfirmService);
  private readonly formatter = inject(FormatterService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);

  protected readonly fields = FIELDS;
  protected readonly form = buildForm(FIELDS, { period: inject(Clock).today().slice(0, 7) });
  private readonly changes = toSignal(this.form.valueChanges);
  /** Current salary of each employee. */
  protected readonly salaries = remoteData(
    () => undefined,
    () => this.api.all<SalaryConfiguration>(API_PATHS.salaries),
  );
  protected readonly options = computed(() => ({
    employeeId: (this.salaries.value() ?? []).map(({ employeeId, employeeName }) => ({
      value: employeeId,
      label: employeeName,
    })),
  }));
  protected readonly net = computed(() => {
    this.changes();
    const { employeeId, bonuses, deductions } = readForm(FIELDS, this.form);
    const base = this.salaries.value()?.find((salary) => salary.employeeId === employeeId)?.baseSalary;
    if (base === undefined || !Number.isSafeInteger(bonuses) || !Number.isSafeInteger(deductions)) {
      return null;
    }
    return { base, net: netSalary(base, bonuses as number, deductions as number) };
  });

  protected async pay(): Promise<void> {
    const amounts = this.net();
    if (this.form.invalid || !amounts) {
      this.form.markAllAsTouched();
      return;
    }
    const confirmed = await this.confirm.ask({
      title: $localize`Confirm payment`,
      message: $localize`Pay a net amount of ${this.formatter.money(amounts.net)}:amount:?`,
      confirmLabel: $localize`Pay`,
    });
    if (!confirmed) {
      return;
    }
    const body = readForm(FIELDS, this.form);
    const saved = await this.submission.send(
      body,
      (key) => this.api.post<SalaryPayment>(API_PATHS.salaryPayments, body, key),
      { form: this.form, success: $localize`Payment recorded` },
    );
    if (saved) {
      await this.router.navigate(['..', saved.value.id], { relativeTo: this.route });
    }
  }
}
