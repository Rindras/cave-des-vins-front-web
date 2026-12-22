import type { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_PATHS, LocalDatabase } from '@cave/core';
import type { Product, UtcTimestamp } from '@cave/domain';
import { type Observable, catchError, from, map, mergeMap, of, reduce, switchMap } from 'rxjs';
import { ApiClient, type ApiRow } from './api-client.service';

export interface StockBalance {
  readonly quantity: number;
  readonly updatedAt?: UtcTimestamp | null;
}

const CONCURRENT_REQUESTS = 6;

/** The backend gives stock one product at a time, so the synchronized copy is used where possible. */
@Injectable({ providedIn: 'root' })
export class StockedProducts {
  private readonly client = inject(ApiClient);
  private readonly local = inject(LocalDatabase).repository('products');

  /** Adds stock to the given products; unknown stays absent rather than showing a wrong zero. */
  complete(rows: readonly ApiRow[]): Observable<readonly ApiRow[]> {
    return from(this.local.getAll()).pipe(
      switchMap((products) => {
        const known = new Map(products.map(({ id, availableStock }) => [id, availableStock]));
        return this.balances(rows.map(({ id }) => id).filter((id) => !known.has(id))).pipe(
          map((balances) =>
            rows.map((row) => ({
              ...row,
              availableStock: known.get(row.id) ?? balances.get(row.id)?.quantity,
            })),
          ),
        );
      }),
    );
  }

  /** Current stock of one product, straight from the server. */
  refresh(row: ApiRow): Observable<ApiRow> {
    return this.balances([row.id]).pipe(
      map((balances) => ({ ...row, availableStock: balances.get(row.id)?.quantity })),
    );
  }

  /** Every product with its stock: the synchronized copy, or the server before the first one. */
  all(): Observable<readonly ApiRow[]> {
    return from(this.local.getAll()).pipe(
      switchMap((products) =>
        products.length > 0
          ? of(products.map((product: Product): ApiRow => ({ ...product })))
          : this.client
              .rows<ApiRow>(API_PATHS.products)
              .pipe(
                switchMap((rows) =>
                  this.balances(rows.map(({ id }) => id)).pipe(
                    map((balances) =>
                      rows.map((row) => ({ ...row, availableStock: balances.get(row.id)?.quantity })),
                    ),
                  ),
                ),
              ),
      ),
    );
  }

  /** With `strict`, one failure fails everything: a synchronization must not store partial stock. */
  balances(
    ids: readonly string[],
    options: { readonly strict?: boolean; readonly context?: HttpContext } = {},
  ): Observable<ReadonlyMap<string, StockBalance>> {
    return from(ids).pipe(
      mergeMap((id) => {
        const balance = this.client
          .get<StockBalance>(`${API_PATHS.stock}/${id}`, options.context)
          .pipe(map((value): [string, StockBalance] | null => [id, value]));
        return options.strict ? balance : balance.pipe(catchError(() => of(null)));
      }, CONCURRENT_REQUESTS),
      reduce(
        (balances, entry) => (entry ? balances.set(...entry) : balances),
        new Map<string, StockBalance>(),
      ),
    );
  }
}
