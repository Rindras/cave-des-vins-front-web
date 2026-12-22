import { Injectable, inject } from '@angular/core';
import { API_PATHS, silentContext, toAppError } from '@cave/core';
import type { Category, Identifiable, Product, StockMovement, SyncChanges } from '@cave/domain';
import { firstValueFrom, forkJoin } from 'rxjs';
import { ApiClient, type ApiRow } from '../api/api-client.service';
import { adapterFor } from '../api/adapters';
import { StockedProducts } from '../api/stocked-products.service';

export interface LocalCatalogue {
  readonly cursor: string | null;
  readonly products: readonly Product[];
  readonly categories: readonly Category[];
}

/** Movements read again before the cursor: two sales saved at the same moment can be listed out of order. */
const OVERLAP = 50;
/** Further behind than this, reading the stock of every product is quicker than the movements. */
const MAX_MOVEMENTS = 1_000;
const PAGE_SIZE = 100;

/**
 * Differences between the server's catalogue and the copy on this device. The backend has no change
 * feed: products are compared, and stock follows the movements recorded since the last run.
 */
@Injectable({ providedIn: 'root' })
export class CatalogueApiService {
  private readonly client = inject(ApiClient);
  private readonly stock = inject(StockedProducts);
  private readonly context = silentContext();

  async changes(local: LocalCatalogue): Promise<SyncChanges> {
    // Movements first: one recorded while the rest loads is simply seen again by the next run.
    const movements = await this.movementsSince(local.cursor);
    const context = this.context;
    const [rows, categories] = await firstValueFrom(
      forkJoin([
        this.client.rows<ApiRow>(API_PATHS.products, { context }),
        this.client.rows<Category>(API_PATHS.categories, { context }),
      ]),
    );
    const known = new Map(local.products.map((product) => [product.id, product]));
    const latest = movements.complete ? latestByProduct(movements.rows) : null;
    const missing = rows
      .map(({ id }) => id)
      .filter((id) => !latest || (!latest.has(id) && known.get(id)?.availableStock === undefined));
    const balances = await firstValueFrom(this.stock.balances(missing, { strict: true, context }));
    const names = new Map(categories.map(({ id, name }) => [id, name]));
    const read = adapterFor(API_PATHS.products).read!;

    const products = rows.map((row) => {
      const movement = latest?.get(row.id);
      const balance = balances.get(row.id);
      const previous = known.get(row.id);
      return {
        ...read(
          row,
          (_kind, id) => names.get(id as string),
          () => undefined,
        ),
        availableStock: movement?.quantityAfter ?? balance?.quantity ?? previous?.availableStock ?? 0,
        lastMovementAt: movement?.movementDate ?? balance?.updatedAt ?? previous?.lastMovementAt,
      } as unknown as Product;
    });
    return {
      cursor: movements.cursor,
      products: changed(products, local.products),
      categories: changed(categories, local.categories),
      deletedProductIds: await this.confirmDeleted(missingFrom(rows, local.products)),
      deletedCategoryIds: missingFrom(categories, local.categories),
    };
  }

  /** Pages can shift while they are read, so a product that seems gone is looked up before removal. */
  private async confirmDeleted(ids: readonly string[]): Promise<readonly string[]> {
    const deleted: string[] = [];
    for (const id of ids) {
      try {
        await firstValueFrom(this.client.get(`${API_PATHS.products}/${id}`, this.context));
      } catch (error) {
        if (toAppError(error).kind !== 'not-found') {
          throw error;
        }
        deleted.push(id);
      }
    }
    return deleted;
  }

  /** `complete` is false when the stock of every product has to be read instead. */
  private async movementsSince(
    cursor: string | null,
  ): Promise<{ cursor: string; complete: boolean; rows: readonly StockMovement[] }> {
    const rows: StockMovement[] = [];
    const since = cursor === null ? Infinity : Number(cursor);
    for (let page = 0; ; page++) {
      const { content, last } = await firstValueFrom(
        this.client.page<StockMovement>(API_PATHS.stockMovements, page, PAGE_SIZE, this.context),
      );
      rows.push(...content);
      const newest = Math.max(0, ...rows.map(({ id }) => Number(id)));
      // A smaller number than before means the server's data was replaced.
      if (!Number.isFinite(since) || newest < since) {
        return { cursor: String(newest), complete: false, rows };
      }
      if (last || content.some(({ id }) => Number(id) <= since - OVERLAP)) {
        return { cursor: String(newest), complete: true, rows };
      }
      if (rows.length >= MAX_MOVEMENTS) {
        return { cursor: String(newest), complete: false, rows };
      }
    }
  }
}

function latestByProduct(movements: readonly StockMovement[]): ReadonlyMap<string, StockMovement> {
  const latest = new Map<string, StockMovement>();
  for (const movement of movements) {
    const previous = latest.get(movement.productId);
    if (!previous || Number(movement.id) > Number(previous.id)) {
      latest.set(movement.productId, movement);
    }
  }
  return latest;
}

/** Only what differs is written, since this runs every minute. */
function changed<T extends Identifiable>(rows: readonly T[], local: readonly T[]): readonly T[] {
  const known = new Map(local.map((row) => [row.id, fingerprint(row)]));
  return rows.filter((row) => known.get(row.id) !== fingerprint(row));
}

function missingFrom(rows: readonly Identifiable[], local: readonly Identifiable[]): readonly string[] {
  const present = new Set(rows.map(({ id }) => id));
  return local.map(({ id }) => id).filter((id) => !present.has(id));
}

function fingerprint(row: object): string {
  const present = Object.entries(row).filter(([, value]) => value !== null && value !== undefined);
  return JSON.stringify(present.sort(([a], [b]) => a.localeCompare(b)));
}
