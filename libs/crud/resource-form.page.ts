import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { type FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { APP_CONFIG, SessionStore, toAppError } from '@cave/core';
import { ResourceApiService } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import {
  ErrorStateComponent,
  type FieldDef,
  FormFieldsComponent,
  LoadingStateComponent,
  type Option,
  PageHeaderComponent,
  buildForm,
  errorMessage,
  readForm,
} from '@cave/shared';
import { firstValueFrom } from 'rxjs';
import { ReferenceDataService } from './reference-data.service';
import { type ResourceDefinition, hasDetails } from './resource';
import { Submission } from './submission';

/** Creates a record, or edits it when the route carries an id. */
@Component({
  selector: 'cdv-resource-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    ErrorStateComponent,
    FormFieldsComponent,
    LoadingStateComponent,
    PageHeaderComponent,
  ],
  providers: [Submission],
  templateUrl: './resource-form.page.html',
})
export class ResourceFormPage {
  readonly definition = input.required<ResourceDefinition>();
  readonly id = input<string>();

  private readonly api = inject(ResourceApiService);
  private readonly references = inject(ReferenceDataService);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);
  protected readonly currency = inject(APP_CONFIG).currencyDisplay;

  protected readonly form = signal<FormGroup | null>(null);
  protected readonly options = signal<Readonly<Record<string, readonly Option[]>>>({});
  protected readonly error = signal<string | null>(null);
  protected readonly heading = computed(() =>
    this.id()
      ? $localize`Edit ${this.definition().singular}:name:`
      : (this.definition().createLabel ?? $localize`New ${this.definition().singular}:name:`),
  );
  protected readonly fields = computed<readonly FieldDef[]>(() =>
    (this.definition().form?.fields ?? []).filter(
      ({ createOnly, permission }) => !(createOnly && this.id()) && this.session.can(permission),
    ),
  );

  constructor() {
    effect(() => {
      this.definition();
      this.id();
      untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const { endpoint, form } = this.definition();
    this.error.set(null);
    try {
      const id = this.id();
      const [options, record] = await Promise.all([
        this.references.optionsFor(this.fields()),
        id ? firstValueFrom(this.api.get<Identifiable>(`${endpoint}/${id}`)) : undefined,
      ]);
      this.options.set(options);
      this.form.set(buildForm(this.fields(), { ...record }, form?.validators));
    } catch (error) {
      this.error.set(toAppError(error).message);
    }
  }

  protected formError(form: FormGroup): string {
    return form.touched && form.errors?.['dateOrder']
      ? $localize`The end date must not be before the start date.`
      : form.touched
        ? errorMessage(form.errors)
        : '';
  }

  protected async save(form: FormGroup): Promise<void> {
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const { endpoint } = this.definition();
    const id = this.id();
    const body = readForm(this.fields(), form);
    const saved = await this.submission.send(
      body,
      (key) =>
        id
          ? this.api.put<Identifiable>(`${endpoint}/${id}`, body, key)
          : this.api.post<Identifiable>(endpoint, body, key),
      { form, success: $localize`Saved` },
    );
    if (saved) {
      const target = id ? '..' : hasDetails(this.definition()) ? `../${saved.value.id}` : '..';
      await this.router.navigate([target], { relativeTo: this.route });
    }
  }
}
