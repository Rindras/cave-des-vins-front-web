import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { APP_CONFIG, HEADERS } from '@cave/core';
import type { Identifiable, Page } from '@cave/domain';
import { type Observable, map } from 'rxjs';

export type QueryValue = string | number | boolean | null | undefined;

export interface PageQuery {
  readonly page: number;
  readonly size: number;
  readonly sort?: string;
  readonly search?: string;
  readonly filters?: Readonly<Record<string, QueryValue>>;
}

/** REST conventions shared by every backend resource. */
@Injectable({ providedIn: 'root' })
export class ResourceApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(APP_CONFIG).apiBaseUrl;

  list<T extends Identifiable>(path: string, query: PageQuery): Observable<Page<T>> {
    const { page, size, sort, search, filters } = query;
    return this.http.get<Page<T>>(this.url(path), {
      params: toParams({ page, size, sort, search, ...filters }),
    });
  }

  /** For short reference lists (categories, roles, registers...). */
  all<T extends Identifiable>(path: string): Observable<readonly T[]> {
    return this.list<T>(path, { page: 0, size: 500 }).pipe(map((page) => page.content));
  }

  get<T>(path: string, params: Readonly<Record<string, QueryValue>> = {}): Observable<T> {
    return this.http.get<T>(this.url(path), { params: toParams(params) });
  }

  /** The key lets the backend, and therefore the retry interceptor, repeat the call safely. */
  post<T>(path: string, body: unknown, idempotencyKey: string): Observable<T> {
    return this.http.post<T>(this.url(path), body, {
      headers: { [HEADERS.idempotencyKey]: idempotencyKey },
    });
  }

  put<T>(path: string, body: unknown, idempotencyKey: string): Observable<T> {
    return this.http.put<T>(this.url(path), body, {
      headers: { [HEADERS.idempotencyKey]: idempotencyKey },
    });
  }

  download(path: string, params: Readonly<Record<string, QueryValue>>): Observable<Blob> {
    return this.http.get(this.url(path), { params: toParams(params), responseType: 'blob' });
  }

  private url(path: string): string {
    return `${this.baseUrl}/${path}`;
  }
}

function toParams(values: Readonly<Record<string, QueryValue>>): HttpParams {
  return Object.entries(values).reduce(
    (params, [key, value]) =>
      value === null || value === undefined || value === '' ? params : params.set(key, value),
    new HttpParams(),
  );
}
