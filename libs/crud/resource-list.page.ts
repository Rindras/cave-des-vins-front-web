import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { SessionStore } from '@cave/core';
import type { QueryValue } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import {
  DataTableComponent,
  EmptyStateComponent,
  ErrorStateComponent,
  FilterPanelComponent,
  type Option,
  PageHeaderComponent,
  PaginationComponent,
  SearchInputComponent,
} from '@cave/shared';
import { ReferenceDataService } from './reference-data.service';
import { ResourceListStore } from './resource-list.store';
import { type ResourceDefinition, hasDetails } from './resource';

/** Search, filters, sorting and pagination for any resource definition. */
@Component({
  selector: 'cdv-resource-list-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    DataTableComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    FilterPanelComponent,
    PageHeaderComponent,
    PaginationComponent,
    SearchInputComponent,
  ],
  providers: [ResourceListStore],
  templateUrl: './resource-list.page.html',
})
export class ResourceListPage {
  /** Bound from the route data. */
  readonly definition = input.required<ResourceDefinition>();

  /** Bound from the query string, used by the global search. */
  readonly search = input<string>();

  protected readonly store = inject<ResourceListStore<Identifiable>>(ResourceListStore);
  private readonly session = inject(SessionStore);
  private readonly references = inject(ReferenceDataService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly options = signal<Readonly<Record<string, readonly Option[]>>>({});
  protected readonly filtersOpen = signal(false);
  protected readonly clickable = computed(() => hasDetails(this.definition()));
  protected readonly createRoute = computed(() => {
    const { form, createLink } = this.definition();
    if (createLink) {
      return this.session.can(createLink.permission) ? createLink.route : null;
    }
    return form && this.session.can(form.createPermission) ? 'new' : null;
  });
  protected readonly createLabel = computed(
    () => this.definition().createLabel ?? $localize`New ${this.definition().singular}:name:`,
  );

  constructor() {
    effect(() => {
      const definition = this.definition();
      const search = this.search();
      untracked(() => {
        this.store.open(definition.endpoint, definition.defaultSort, search);
        void this.loadOptions(definition);
      });
    });
  }

  protected applyFilters(filters: Record<string, unknown>): void {
    this.store.setFilters(filters as Record<string, QueryValue>);
  }

  protected open(row: Identifiable): void {
    void this.router.navigate([row.id], { relativeTo: this.route });
  }

  private async loadOptions({ filters = [] }: ResourceDefinition): Promise<void> {
    // Filters stay usable without their options, and the list reports connection problems itself.
    this.options.set(await this.references.optionsFor(filters).catch(() => ({})));
  }
}
