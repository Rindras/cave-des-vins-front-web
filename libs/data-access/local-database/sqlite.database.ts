import { LocalDatabase } from '@cave/core';
import {
  STORE_NAMES,
  type LocalRepository,
  type LocalSchema,
  type LocalWrite,
  type StoreName,
} from '@cave/domain';

export interface SqlStatement {
  readonly statement: string;
  readonly values: readonly string[];
}

/** Minimal SQL surface, implemented by the native plugin in the mobile app. */
export abstract class SqlExecutor {
  abstract query(statement: string, values: readonly string[]): Promise<readonly { data: string }[]>;
  /** Runs all statements inside one transaction. */
  abstract transaction(statements: readonly SqlStatement[]): Promise<void>;
}

export const SQLITE_SCHEMA: readonly SqlStatement[] = STORE_NAMES.map((name) => ({
  statement: `CREATE TABLE IF NOT EXISTS ${name} (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL)`,
  values: [],
}));

/** Store names come from the closed `StoreName` union, never from user input. */
const put = (store: StoreName, entity: { readonly id: string }): SqlStatement => ({
  statement: `INSERT INTO ${store} (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data`,
  values: [entity.id, JSON.stringify(entity)],
});

const remove = (store: StoreName, id: string): SqlStatement => ({
  statement: `DELETE FROM ${store} WHERE id = ?`,
  values: [id],
});

export class SqliteRepository<S extends StoreName> implements LocalRepository<LocalSchema[S]> {
  constructor(
    private readonly executor: SqlExecutor,
    private readonly store: S,
  ) {}

  async getById(id: string): Promise<LocalSchema[S] | null> {
    const [row] = await this.executor.query(`SELECT data FROM ${this.store} WHERE id = ?`, [id]);
    return row ? (JSON.parse(row.data) as LocalSchema[S]) : null;
  }

  async getAll(): Promise<LocalSchema[S][]> {
    const rows = await this.executor.query(`SELECT data FROM ${this.store}`, []);
    return rows.map((row) => JSON.parse(row.data) as LocalSchema[S]);
  }

  save(entity: LocalSchema[S]): Promise<void> {
    return this.executor.transaction([put(this.store, entity)]);
  }

  delete(id: string): Promise<void> {
    return this.executor.transaction([remove(this.store, id)]);
  }
}

export class SqliteDatabase extends LocalDatabase {
  constructor(private readonly executor: SqlExecutor) {
    super();
  }

  repository<S extends StoreName>(store: S): LocalRepository<LocalSchema[S]> {
    return new SqliteRepository(this.executor, store);
  }

  async commit(writes: readonly LocalWrite[]): Promise<void> {
    if (writes.length > 0) {
      await this.executor.transaction(
        writes.map((write) =>
          write.type === 'put' ? put(write.store, write.value) : remove(write.store, write.id),
        ),
      );
    }
  }
}
