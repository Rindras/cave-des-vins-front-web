import { HttpClient, type HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_MAX_PAGE_SIZE, API_MAX_ROWS, APP_CONFIG, AppError, FILE_TIMEOUT_MS } from '@cave/core';
import { EMPTY, type Observable, defer, expand, map, reduce } from 'rxjs';

/** One record as the backend describes it, after the wire format conversion. */
export type ApiRow = Readonly<Record<string, unknown>> & { readonly id: string };

export interface ApiPage<T> {
  readonly content: readonly T[];
  readonly totalElements: number;
  readonly last: boolean;
  /** Short reference lists are not paginated: `content` then holds every row. */
  readonly complete: boolean;
}

type ListBody<T> =
  readonly T[] | { readonly content: readonly T[]; readonly totalElements: number; readonly last?: boolean };

/** The backend's own conventions: `page` and `size` are the only list parameters it knows. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;

  get<T>(path: string, context?: HttpContext): Observable<T> {
    return this.http.get<T>(this.url(path), { context });
  }

  page<T>(path: string, page: number, size: number, context?: HttpContext): Observable<ApiPage<T>> {
    return this.http.get<ListBody<T>>(this.url(path), { params: { page, size }, context }).pipe(
      map((body) => {
        if ('content' in body) {
          const { content, totalElements, last = (page + 1) * size >= totalElements } = body;
          return { content, totalElements, last, complete: false };
        }
        return { content: body, totalElements: body.length, last: true, complete: true };
      }),
    );
  }

  /**
   * Every row of a list, page after page. `until` stops early once a page ends with a matching row,
   * which only makes sense for lists the backend sorts.
   */
  rows<T extends { readonly id: string }>(
    path: string,
    options: { readonly until?: (row: T) => boolean; readonly context?: HttpContext } = {},
  ): Observable<readonly T[]> {
    const load = (page: number) =>
      this.page<T>(path, page, API_MAX_PAGE_SIZE, options.context).pipe(
        map((result) => ({ ...result, page })),
      );
    return defer(() => load(0)).pipe(
      expand(({ content, last, page }) => {
        const reached = content.length > 0 && options.until?.(content[content.length - 1]);
        if (last || reached) {
          return EMPTY;
        }
        if ((page + 1) * API_MAX_PAGE_SIZE >= API_MAX_ROWS) {
          throw new AppError(
            'validation',
            $localize`There are too many records to search or sort. Choose a shorter period.`,
          );
        }
        return load(page + 1);
      }),
      // A record created meanwhile shifts the pages, so the same one can arrive twice.
      reduce((rows, { content }) => {
        content.forEach((row) => rows.set(row.id, row));
        return rows;
      }, new Map<string, T>()),
      map((rows) => [...rows.values()]),
    );
  }

  send<T>(
    method: 'POST' | 'PUT' | 'PATCH',
    path: string,
    body: unknown,
    context?: HttpContext,
  ): Observable<T> {
    return this.http.request<T>(method, this.url(path), { body, context });
  }

  upload<T>(path: string, file: Blob, fileName: string): Observable<T> {
    const body = new FormData();
    body.append('file', file, fileName);
    return this.http.post<T>(this.url(path), body, { timeout: FILE_TIMEOUT_MS });
  }

  download(path: string): Observable<Blob> {
    return this.http.get(this.url(path), { responseType: 'blob', timeout: FILE_TIMEOUT_MS });
  }

  private url(path: string): string {
    return `${this.baseUrl}/${path}`;
  }
}
