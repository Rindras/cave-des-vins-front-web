import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import type { SQLInputValue } from 'node:sqlite';
import { LocalDatabase } from '@cave/core';
import { aProduct } from '@cave/testing';
import { IndexedDbDatabase } from './indexed-db.database';
import { SQLITE_SCHEMA, SqlExecutor, type SqlStatement, SqliteDatabase } from './sqlite.database';

/** Runs the generated SQL on a real SQLite engine. */
class NodeSqliteExecutor extends SqlExecutor {
  private readonly database = new (process.getBuiltinModule('node:sqlite').DatabaseSync)(':memory:');

  constructor() {
    super();
    SQLITE_SCHEMA.forEach(({ statement }) => this.database.exec(statement));
  }
  query(statement: string, values: readonly string[]): Promise<readonly { data: string }[]> {
    const rows = this.database.prepare(statement).all(...(values as SQLInputValue[]));
    return Promise.resolve(rows as unknown as { data: string }[]);
  }
  transaction(statements: readonly SqlStatement[]): Promise<void> {
    this.database.exec('BEGIN');
    try {
      statements.forEach(({ statement, values }) => this.database.prepare(statement).run(...values));
      this.database.exec('COMMIT');
      return Promise.resolve();
    } catch (error) {
      this.database.exec('ROLLBACK');
      return Promise.reject(error as Error);
    }
  }
}

const implementations: Record<string, () => LocalDatabase> = {
  IndexedDB: () => {
    globalThis.indexedDB = new IDBFactory();
    return new IndexedDbDatabase();
  },
  SQLite: () => new SqliteDatabase(new NodeSqliteExecutor()),
};

describe.each(Object.entries(implementations))('%s local database', (_name, create) => {
  it('saves, replaces, reads and deletes', async () => {
    const products = create().repository('products');
    await products.save(aProduct());
    await products.save(aProduct({ name: "Côte d'Or" }));
    expect(await products.getAll()).toHaveLength(1);
    expect((await products.getById('product-1'))?.name).toBe("Côte d'Or");
    await products.delete('product-1');
    expect(await products.getById('product-1')).toBeNull();
  });

  it('commits across stores', async () => {
    const database = create();
    await database.commit([
      { store: 'products', type: 'put', value: aProduct() },
      { store: 'metadata', type: 'put', value: { id: 'cursor', value: '7' } },
    ]);
    expect(await database.repository('products').getAll()).toHaveLength(1);
    expect((await database.repository('metadata').getById('cursor'))?.value).toBe('7');
  });

  it('keeps nothing when one write of a commit fails', async () => {
    const database = create();
    const invalid = { ...aProduct(), id: undefined as unknown as string };
    await expect(
      database.commit([
        { store: 'metadata', type: 'put', value: { id: 'cursor', value: '7' } },
        { store: 'products', type: 'put', value: invalid },
      ]),
    ).rejects.toThrow();
    expect(await database.repository('metadata').getAll()).toEqual([]);
  });
});
