import { Component, computed, inject } from '@angular/core';
import { type FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { API_PATHS } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import {
  ErrorStateComponent,
  type FieldDef,
  FormFieldsComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  buildForm,
  readForm,
} from '@cave/shared';
import { concat, toArray } from 'rxjs';

interface BusinessSetting extends Identifiable {
  readonly settingKey: string;
  readonly settingValue: string | null;
  readonly description: string | null;
}

const LABELS: Readonly<Record<string, string>> = {
  'business.name': $localize`Shop name`,
  'business.timezone': $localize`Time zone`,
  'business.currency': $localize`Currency`,
  'stock.allow_negative': $localize`Allow negative stock`,
  'payroll.reinvestment_pct': $localize`Default reinvestment (%)`,
};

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
      <form class="card stack" [formGroup]="group" (ngSubmit)="save(group)">
        <cdv-form-fields [fields]="fields()" [form]="group" />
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
  protected readonly settings = remoteData(
    () => undefined,
    () => this.api.all<BusinessSetting>(API_PATHS.settings),
  );
  /** Whatever the backend declares, by identifier: setting keys contain dots, which forms read as paths. */
  protected readonly fields = computed<readonly FieldDef[]>(() =>
    (this.settings.value() ?? []).map(({ id, settingKey, description }) => ({
      key: id,
      label: LABELS[settingKey] ?? settingKey,
      type: 'text',
      required: true,
      // The backend describes its settings in English only.
      hint: LABELS[settingKey] ? undefined : (description ?? undefined),
    })),
  );
  protected readonly form = computed(() => {
    const settings = this.settings.value();
    return settings
      ? buildForm(this.fields(), Object.fromEntries(settings.map((row) => [row.id, row.settingValue])))
      : null;
  });

  /** The backend saves one setting at a time, so only the changed ones are sent. */
  protected async save(form: FormGroup): Promise<void> {
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const values = readForm(this.fields(), form);
    const changes = (this.settings.value() ?? []).filter(
      ({ id, settingValue }) => values[id] !== settingValue,
    );
    const saved = await this.submission.send(
      () =>
        concat(
          ...changes.map(({ id, settingKey }) =>
            this.api.put(`${API_PATHS.settings}/${settingKey}`, { value: values[id] }),
          ),
        ).pipe(toArray()),
      { success: $localize`Saved` },
    );
    if (saved) {
      this.settings.reload();
    }
  }
}
