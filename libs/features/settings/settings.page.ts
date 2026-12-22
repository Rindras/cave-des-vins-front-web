import { Component, computed, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import {
  ErrorStateComponent,
  type FieldDef,
  FormFieldsComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  buildForm,
  readForm,
} from '@cave/shared';

const FIELDS: readonly FieldDef[] = [
  { key: 'shopName', label: $localize`Shop name`, type: 'text', required: true },
  { key: 'shopAddress', label: $localize`Shop address`, type: 'textarea' },
  { key: 'shopPhone', label: $localize`Shop phone`, type: 'tel' },
  { key: 'receiptFooter', label: $localize`Text at the bottom of receipts`, type: 'textarea' },
  {
    key: 'defaultReinvestmentBps',
    label: $localize`Default reinvestment`,
    type: 'percent',
    required: true,
    hint: $localize`Share of profit kept in the business`,
  },
];

@Component({
  selector: 'cdv-settings-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    ErrorStateComponent,
    FormFieldsComponent,
    LoadingStateComponent,
    PageHeaderComponent,
  ],
  providers: [Submission],
  template: `
    <cdv-page-header heading="Settings" i18n-heading />
    @if (settings.error(); as message) {
      <cdv-error-state [message]="message" (retry)="settings.reload()" />
    } @else if (form(); as group) {
      <form class="card stack" [formGroup]="group" (ngSubmit)="save()">
        <cdv-form-fields [fields]="fields" [form]="group" />
        <div class="row">
          <span class="spacer"></span>
          <button matButton="filled" type="submit" [disabled]="submission.busy()" i18n>Save</button>
        </div>
      </form>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class SettingsPage {
  private readonly api = inject(ResourceApiService);
  protected readonly submission = inject(Submission);
  protected readonly fields = FIELDS;
  protected readonly settings = remoteData(
    () => undefined,
    () => this.api.get<Record<string, unknown>>(API_PATHS.settings),
  );
  protected readonly form = computed(() => {
    const value = this.settings.value();
    return value ? buildForm(FIELDS, value) : null;
  });

  protected async save(): Promise<void> {
    const form = this.form();
    if (!form || form.invalid) {
      form?.markAllAsTouched();
      return;
    }
    const body = readForm(FIELDS, form);
    await this.submission.send(body, (key) => this.api.put(API_PATHS.settings, body, key), {
      form,
      success: $localize`Saved`,
    });
  }
}
