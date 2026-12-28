import { Injectable, inject } from '@angular/core';
import { API_PATHS, APP_CONFIG, AppError } from '@cave/core';
import type { DateRange, Identifiable, Page } from '@cave/domain';
import { type Observable, combineLatest, defer, map, of, switchMap, take, tap } from 'rxjs';
import { type DayOf, type ResourceAdapter, adapterFor, recordOf } from './adapters';
import { ApiClient, type ApiRow } from './api-client.service';
import { type PageQuery, businessDate, isFiltered, selectRows } from './local-query';
import { OfflineRecords } from './offline-records.service';
import { type NameLookup, ReferenceNames } from './reference-names.service';
import { StockedProducts } from './stocked-products.service';

export type { PageQuery, QueryValue } from './local-query';

/** What the features know of the backend: resources by path, in the application's own format. */
@Injectable({ providedIn: 'root' })
export class ResourceApiService {
  private readonly client = inject(ApiClient);
  private readonly records = inject(OfflineRecords);
  private readonly names = inject(ReferenceNames);
  private readonly timeZone = inject(APP_CONFIG).businessTimeZone;
  private readonly day: DayOf = (instant) => businessDate(instant, this.timeZone);
  private readonly tools = { client: this.records, stock: inject(StockedProducts) };

  list<T extends Identifiable>(path: string, query: PageQuery): Observable<Page<T>> {
    const adapter = adapterFor(path);
    const paged = !adapter.load && !isFiltered(query) && (!query.sort || query.sort === adapter.serverSort);
    return (paged ? this.serverPage(path, adapter, query) : this.localPage(path, adapter, query)).pipe(
      switchMap((page) =>
        (adapter.completePage?.(page.content, this.tools) ?? of(page.content)).pipe(
          map((content) => ({ ...page, content }) as unknown as Page<T>),
        ),
      ),
    );
  }

  /** Every record of a list. With a range, a list the backend sorts by date is not read beyond it. */
  all<T extends Identifiable>(path: string, range?: DateRange): Observable<readonly T[]> {
    const adapter = adapterFor(path);
    return this.rows(path, adapter, range?.from).pipe(
      map((rows) =>
        range ? selectRows(rows, { page: 0, size: 0, filters: { ...range } }, this.rules(adapter)) : rows,
      ),
      map((rows) => rows as unknown as readonly T[]),
    );
  }

  get<T>(path: string): Observable<T> {
    const record = recordOf(path);
    const adapter = record ? adapterFor(record.list) : adapterFor(path);
    const found =
      record && adapter.listOnly
        ? this.rows(record.list, adapter).pipe(map((rows) => findRow(rows, record.id)))
        : this.read(
            (record ? this.records.record(record.list, record.id) : this.client.get<ApiRow>(path)).pipe(
              map((row) => [row]),
            ),
            adapter,
          ).pipe(map(([row]) => row));
    return found.pipe(
      switchMap((row) => adapter.completeRecord?.(row, this.tools) ?? of(row)),
      map((row) => row as T),
    );
  }

  /** Not repeatable: the backend would apply a second identical request again. */
  post<T>(path: string, body: object = {}): Observable<T> {
    return this.send('POST', path, body);
  }

  /** Fields left out, or `null`, keep their value. */
  put<T>(path: string, body: object): Observable<T> {
    return this.send('PUT', path, body);
  }

  patch<T>(path: string, body: object = {}): Observable<T> {
    return this.send('PATCH', path, body);
  }

  upload<T>(path: string, file: Blob, fileName: string): Observable<T> {
    return this.records.requireServer(path, () => this.client.upload<T>(path, file, fileName));
  }

  /** `address` is the one the backend wrote in a record, such as `/api/v1/files/expenses/1/a.pdf`. */
  download(address: string): Observable<Blob> {
    const [, file] = address.split(`/${API_PATHS.files}/`);
    return this.client.download(`${API_PATHS.files}/${file}`);
  }

  private send<T>(method: 'POST' | 'PUT' | 'PATCH', path: string, body: object): Observable<T> {
    const written = adapterFor(path).write?.({ ...body }, this.day(new Date().toISOString()) ?? '') ?? body;
    return this.records.send<T>(method, path, { ...written }).pipe(tap(() => this.names.invalidate()));
  }

  private serverPage(
    path: string,
    adapter: ResourceAdapter,
    { page, size }: PageQuery,
  ): Observable<Page<ApiRow>> {
    return combineLatest([this.records.page(path, page, size), this.lookup(adapter)]).pipe(
      take(1),
      map(([{ content, totalElements, complete }, name]) => ({
        content: convert(complete ? slice(content, page, size) : content, adapter, name, this.day),
        totalElements,
      })),
    );
  }

  private localPage(path: string, adapter: ResourceAdapter, query: PageQuery): Observable<Page<ApiRow>> {
    const from = query.filters?.['from'];
    return this.rows(path, adapter, typeof from === 'string' ? from : undefined).pipe(
      map((rows) => selectRows(rows, query, this.rules(adapter))),
      map((rows) => ({ content: slice(rows, query.page, query.size), totalElements: rows.length })),
    );
  }

  private rows(path: string, adapter: ResourceAdapter, from?: string): Observable<readonly ApiRow[]> {
    const { serverDate, load } = adapter;
    const until =
      from && serverDate
        ? (row: ApiRow) => (businessDate(row[serverDate], this.timeZone) ?? from) < from
        : undefined;
    return this.read(load?.(this.tools) ?? this.records.rows(path, { until }), adapter);
  }

  private read(rows: Observable<readonly ApiRow[]>, adapter: ResourceAdapter): Observable<readonly ApiRow[]> {
    return combineLatest([rows, this.lookup(adapter)]).pipe(
      take(1),
      map(([content, name]) => convert(content, adapter, name, this.day)),
    );
  }

  private lookup({ names }: ResourceAdapter): Observable<NameLookup> {
    return defer(() => this.names.load(names));
  }

  private rules({ dateKey, textFilters }: ResourceAdapter) {
    return { dateKey, textFilters, timeZone: this.timeZone };
  }
}

function convert(
  rows: readonly ApiRow[],
  { read }: ResourceAdapter,
  name: NameLookup,
  day: DayOf,
): readonly ApiRow[] {
  return read ? rows.map((row) => read(row, name, day)) : rows;
}

function slice(rows: readonly ApiRow[], page: number, size: number): readonly ApiRow[] {
  return rows.slice(page * size, (page + 1) * size);
}

function findRow(rows: readonly ApiRow[], id: string): ApiRow {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) {
    throw new AppError('not-found', $localize`This record no longer exists.`);
  }
  return row;
}
