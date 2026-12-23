import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { type FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { APP_CONFIG, SessionStore, toAppError } from '@cave/core';
import { ResourceApiService, SyncEngineService } from '@cave/data-access';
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
  readChanges,
  readForm,
} from '@cave/shared';
import { type Observable, firstValueFrom } from 'rxjs';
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
  private readonly sync = inject(SyncEngineService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);
  protected readonly currency = inject(APP_CONFIG).currencyDisplay;

  protected readonly form = signal<FormGroup | null>(null);
  protected readonly options = signal<Readonly<Record<string, readonly Option[]>>>({});
  private original: Readonly<Record<string, unknown>> = {};
  protected readonly error = signal<string | null>(null);
  protected readonly heading = computed(() =>
    this.id()
      ? $localize`Edit ${this.definition().singular}:name:`
      : (this.definition().createLabel ?? $localize`New ${this.definition().singular}:name:`),
  );
  protected readonly fields = computed<readonly FieldDef[]>(() =>
    (this.definition().form?.fields ?? []).filter(
      ({ createOnly, updateOnly, permission }) =>
        !(this.id() ? createOnly : updateOnly) && this.session.can(permission),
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
      this.original = { ...record };
      const group = buildForm(this.fields(), this.original, form?.validators);
      if (id) {
        this.fields()
          .filter(({ fixedAfterCreation }) => fixedAfterCreation)
          .forEach(({ key }) => group.get(key)?.disable());
      }
      this.form.set(group);
    } catch (error) {
      this.error.set(toAppError(error).message);
    }
  }

  protected formError(form: FormGroup): string {
    if (!form.touched) {
      return '';
    }
    const order = form.errors?.['dateOrder'] as { startKey: string; endKey: string } | undefined;
    if (!order) {
      return errorMessage(form.errors);
    }
    const label = (key: string) => this.fields().find((field) => field.key === key)?.label ?? key;
    return $localize`“${label(order.endKey)}:end:” must not be before “${label(order.startKey)}:start:”.`;
  }

  protected async save(form: FormGroup): Promise<void> {
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const { endpoint, form: settings, affectsCatalogue } = this.definition();
    const id = this.id();
    const request = id ? this.update(form, `${endpoint}/${id}`) : this.create(form, settings?.createPath);
    const saved = request && (await this.submission.send(() => request, { form, success: $localize`Saved` }));
    if (saved) {
      if (affectsCatalogue) {
        await this.sync.run();
      }
      const target = id ? '..' : hasDetails(this.definition()) ? `../${saved.value.id}` : '..';
      await this.router.navigate([target], { relativeTo: this.route });
    }
  }

  private create(form: FormGroup, path = this.definition().endpoint): Observable<Identifiable> {
    return this.api.post<Identifiable>(path, readForm(this.fields(), form));
  }

  private update(form: FormGroup, path: string): Observable<Identifiable> | null {
    const { body, notErasable } = readChanges(this.fields(), form, this.original);
    for (const field of notErasable) {
      form.get(field)?.setErrors({ server: $localize`This value can be changed, but not removed.` });
      form.get(field)?.markAsTouched();
    }
    return notErasable.length > 0 ? null : this.api.put<Identifiable>(path, body);
  }
}
