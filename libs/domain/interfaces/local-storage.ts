import type { Category, InventorySession, PendingOperation, Product, Sale } from '../models';

/** Common contract for IndexedDB (web) and SQLite (native). */
export interface LocalRepository<T> {
  getById(id: string): Promise<T | null>;
  getAll(): Promise<T[]>;
  save(entity: T): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface MetadataEntry {
  readonly id: string;
  readonly value: unknown;
}

/** Sale and inventory items are stored inside their aggregate, so they are always written together. */
export interface LocalSchema {
  products: Product;
  categories: Category;
  sales: Sale;
  inventories: InventorySession;
  operations: PendingOperation;
  metadata: MetadataEntry;
}

export type StoreName = keyof LocalSchema;
export const STORE_NAMES: readonly StoreName[] = [
  'products',
  'categories',
  'sales',
  'inventories',
  'operations',
  'metadata',
];

export type LocalWrite = {
  [S in StoreName]:
    | { readonly store: S; readonly type: 'put'; readonly value: LocalSchema[S] }
    | { readonly store: S; readonly type: 'delete'; readonly id: string };
}[StoreName];

export interface LocalDatabaseDriver {
  repository<S extends StoreName>(store: S): LocalRepository<LocalSchema[S]>;
  /** Applies every write or none of them. */
  commit(writes: readonly LocalWrite[]): Promise<void>;
}
