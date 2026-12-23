import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { SessionStore, toAppError } from '@cave/core';
import { ResourceApiService, SyncEngineService } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import {
  ACCEPTED_DOCUMENTS,
  ConfirmService,
  DataTableComponent,
  DocumentViewer,
  EmptyStateComponent,
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  StatusBadgeComponent,
  ValuePipe,
  columnValue,
  documentName,
  documentProblem,
  documentType,
  extensionOf,
  isStoredDocument,
  isWebAddress,
} from '@cave/shared';
import { firstValueFrom } from 'rxjs';
import { ReferenceDataService } from './reference-data.service';
import type { RelatedList, ResourceAction, ResourceDefinition } from './resource';
import { Submission } from './submission';

interface LoadedList {
  readonly list: RelatedList<Identifiable>;
  readonly rows: readonly Identifiable[];
  readonly error: string | null;
}

/** Read-only view of a record with its history, linked records and permitted actions. */
@Component({
  selector: 'cdv-resource-details-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    DataTableComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    StatusBadgeComponent,
    ValuePipe,
  ],
  providers: [Submission],
  templateUrl: './resource-details.page.html',
  styleUrl: './resource-details.page.scss',
})
export class ResourceDetailsPage {
  readonly definition = input.required<ResourceDefinition>();
  readonly id = input.required<string>();

  private readonly api = inject(ResourceApiService);
  private readonly session = inject(SessionStore);
  private readonly confirm = inject(ConfirmService);
  private readonly references = inject(ReferenceDataService);
  private readonly sync = inject(SyncEngineService);
  private readonly viewer = inject(DocumentViewer);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly submission = inject(Submission);

  protected readonly record = signal<Identifiable | null>(null);
  protected readonly related = signal<readonly LoadedList[]>([]);
  protected readonly error = signal<string | null>(null);
  protected readonly valueOf = columnValue;

  protected readonly heading = computed(() => {
    const { heading, singular } = this.definition();
    const record = this.record();
    return record && heading ? heading(record) : singular.charAt(0).toUpperCase() + singular.slice(1);
  });
  protected readonly sections = computed(() =>
    (this.definition().sections ?? [])
      .filter(({ permission }) => this.session.can(permission))
      .map((section) => ({
        ...section,
        rows: section.rows.filter(({ permission }) => this.session.can(permission)),
      })),
  );
  protected readonly canEdit = computed(() => {
    const { form } = this.definition();
    const record = this.record();
    if (!form || !record || form.updatePermission === null) {
      return false;
    }
    return (
      this.session.can(form.updatePermission ?? form.createPermission) && (form.editable?.(record) ?? true)
    );
  });
  /** What the document button needs, when the user may use it. */
  protected readonly document = computed(() => {
    const { document } = this.definition();
    const [allowed] = this.permitted(document ? [document] : []);
    const record = this.record();
    return allowed && record ? { exists: Boolean(allowed.current(record)) } : null;
  });
  protected readonly acceptedDocuments = ACCEPTED_DOCUMENTS;
  protected readonly isWebAddress = isWebAddress;
  protected readonly isStoredDocument = isStoredDocument;
  protected readonly actions = computed(() => this.permitted(this.definition().actions ?? []));
  protected readonly links = computed(() => this.permitted(this.definition().links ?? []));

  constructor() {
    effect(() => {
      this.definition();
      this.id();
      untracked(() => void this.load());
    });
  }

  protected async load(): Promise<void> {
    const definition = this.definition();
    const id = this.id();
    this.error.set(null);
    try {
      const record = await firstValueFrom(this.api.get<Identifiable>(`${definition.endpoint}/${id}`));
      const lists = (definition.related ?? []).filter(({ permission }) => this.session.can(permission));
      const related = await Promise.all(lists.map((list) => this.loadList(list, record)));
      if (id === this.id()) {
        this.record.set(record);
        this.related.set(related);
      }
    } catch (error) {
      this.error.set(toAppError(error).message);
    }
  }

  protected async runAction(action: ResourceAction<Identifiable>): Promise<void> {
    const record = this.record();
    if (!record) {
      return;
    }
    const fields = (typeof action.fields === 'function' ? action.fields(record) : action.fields) ?? [];
    const options = await this.references.optionsFor(fields).catch(() => ({}));
    const answer = await this.confirm.ask({
      title: action.label,
      message: typeof action.confirm === 'function' ? action.confirm(record) : action.confirm,
      confirmLabel: action.label,
      fields,
      options,
    });
    if (!answer) {
      return;
    }
    const { endpoint, affectsCatalogue } = this.definition();
    const path = `${action.target?.(record) ?? `${endpoint}/${this.id()}`}/${action.path}`;
    const body = { ...action.body, ...answer };
    const done = await this.submission.send(() => this.api[action.method ?? 'post'](path, body), {
      success: $localize`Done`,
    });
    if (done) {
      if (affectsCatalogue) {
        await this.sync.run();
      }
      await this.load();
    }
  }

  protected async attach(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    // Otherwise choosing the same file again would do nothing.
    input.value = '';
    if (!file) {
      return;
    }
    const problem = documentProblem(file);
    if (problem) {
      this.snackBar.open(problem, $localize`Close`, { duration: 8_000 });
      return;
    }
    if (this.document()?.exists) {
      const answer = await this.confirm.ask({
        title: $localize`Replace the bill`,
        message: $localize`The current document will no longer be available here.`,
        confirmLabel: $localize`Replace`,
      });
      if (!answer) {
        return;
      }
    }
    const path = `${this.definition().endpoint}/${this.id()}/attachment`;
    const done = await this.submission.send(() => this.api.upload(path, file, documentName(file)), {
      success: $localize`Saved`,
    });
    if (done) {
      await this.load();
    }
  }

  protected async openDocument(address: string): Promise<void> {
    const loaded = await this.submission.read(() => this.api.download(address));
    if (loaded) {
      // The backend does not say what kind of file it is.
      const content = new Blob([loaded.value], { type: documentType(address) });
      await this.viewer.open(content, `${this.heading()}.${extensionOf(address)}`);
    }
  }

  /** One failing history must not hide the record itself. */
  private async loadList(list: RelatedList<Identifiable>, record: Identifiable): Promise<LoadedList> {
    if (!list.path) {
      return { list, rows: list.rows?.(record) ?? [], error: null };
    }
    try {
      return { list, rows: await firstValueFrom(this.api.all(list.path(record))), error: null };
    } catch (error) {
      return { list, rows: [], error: toAppError(error).message };
    }
  }

  private permitted<A extends Pick<ResourceAction<Identifiable>, 'permission' | 'visible'>>(
    items: readonly A[],
  ): readonly A[] {
    const record = this.record();
    return record
      ? items.filter(({ permission, visible }) => this.session.can(permission) && (visible?.(record) ?? true))
      : [];
  }
}
