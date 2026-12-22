import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { PAGE_SIZES, toAppError } from '@cave/core';
import { ResourceApiService, type QueryValue } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import { catchError, combineLatest, filter, map, of, switchMap, tap } from 'rxjs';

interface ListQuery {
  readonly endpoint: string;
  readonly page: number;
  readonly size: number;
  readonly sort?: string;
  readonly search: string;
  readonly filters: Readonly<Record<string, QueryValue>>;
}

/** State of one paginated list. Provided by the page, so it lives exactly as long as the page. */
@Injectable()
export class ResourceListStore<T extends Identifiable> {
  private readonly api = inject(ResourceApiService);
  private readonly currentQuery = signal<ListQuery | null>(null);
  private readonly reloads = signal(0);
  private readonly content = signal<readonly T[]>([]);
  private readonly count = signal(0);
  private readonly busy = signal(true);
  private readonly failure = signal<string | null>(null);

  readonly rows = this.content.asReadonly();
  readonly total = this.count.asReadonly();
  readonly loading = this.busy.asReadonly();
  readonly error = this.failure.asReadonly();
  readonly page = computed(() => this.currentQuery()?.page ?? 0);
  readonly size = computed(() => this.currentQuery()?.size ?? PAGE_SIZES[0]);
  readonly sort = computed(() => this.currentQuery()?.sort);

  constructor() {
    combineLatest([toObservable(this.currentQuery), toObservable(this.reloads)])
      .pipe(
        map(([query]) => query),
        filter((query) => query !== null),
        tap(() => {
          this.busy.set(true);
          this.failure.set(null);
        }),
        // A newer query cancels the previous request, so late answers cannot overwrite it.
        switchMap(({ endpoint, ...query }) =>
          this.api.list<T>(endpoint, query).pipe(
            map((page) => ({ page, error: null })),
            catchError((error: unknown) => of({ page: null, error: toAppError(error).message })),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe(({ page, error }) => {
        this.busy.set(false);
        this.failure.set(error);
        if (page) {
          this.content.set(page.content);
          this.count.set(page.totalElements);
        }
      });
  }

  open(endpoint: string, sort?: string, search = ''): void {
    this.content.set([]);
    this.currentQuery.set({ endpoint, page: 0, size: PAGE_SIZES[0], sort, search, filters: {} });
  }

  setPage(page: number, size: number): void {
    this.patch({ page, size });
  }

  setSort(sort: string): void {
    this.patch({ sort, page: 0 });
  }

  setSearch(search: string): void {
    this.patch({ search, page: 0 });
  }

  setFilters(filters: Readonly<Record<string, QueryValue>>): void {
    this.patch({ filters, page: 0 });
  }

  reload(): void {
    this.reloads.update((count) => count + 1);
  }

  private patch(change: Partial<ListQuery>): void {
    this.currentQuery.update((query) => query && { ...query, ...change });
  }
}
