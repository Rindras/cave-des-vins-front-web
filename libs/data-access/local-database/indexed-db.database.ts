import { Injectable } from '@angular/core';
import { LocalDatabase } from '@cave/core';
import {
  STORE_NAMES,
  type LocalRepository,
  type LocalSchema,
  type LocalWrite,
  type StoreName,
} from '@cave/domain';
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';

const DATABASE_NAME = 'cave-des-vins';
const DATABASE_VERSION = 1;

type Schema = DBSchema & { [S in StoreName]: { key: string; value: LocalSchema[S] } };
type Database = IDBPDatabase<Schema>;

export class IndexedDbRepository<S extends StoreName> implements LocalRepository<LocalSchema[S]> {
  constructor(
    private readonly database: () => Promise<Database>,
    private readonly store: S,
  ) {}

  async getById(id: string): Promise<LocalSchema[S] | null> {
    return ((await (await this.database()).get(this.store, id)) as LocalSchema[S] | undefined) ?? null;
  }

  async getAll(): Promise<LocalSchema[S][]> {
    return (await (await this.database()).getAll(this.store)) as LocalSchema[S][];
  }

  async save(entity: LocalSchema[S]): Promise<void> {
    await (await this.database()).put(this.store, entity as Schema[S]['value']);
  }

  async delete(id: string): Promise<void> {
    await (await this.database()).delete(this.store, id);
  }
}

@Injectable()
export class IndexedDbDatabase extends LocalDatabase {
  private connection?: Promise<Database>;

  repository<S extends StoreName>(store: S): LocalRepository<LocalSchema[S]> {
    return new IndexedDbRepository(() => this.open(), store);
  }

  async commit(writes: readonly LocalWrite[]): Promise<void> {
    if (writes.length === 0) {
      return;
    }
    const stores = [...new Set(writes.map((write) => write.store))];
    // Strict durability: a sale reported as saved must survive a power cut.
    const transaction = (await this.open()).transaction(stores, 'readwrite', { durability: 'strict' });
    const pending: Promise<unknown>[] = [transaction.done];
    try {
      for (const write of writes) {
        const store = transaction.objectStore(write.store);
        pending.push(write.type === 'put' ? store.put(write.value) : store.delete(write.id));
      }
    } catch (error) {
      // An invalid record throws at once without cancelling the writes that preceded it.
      transaction.abort();
      await Promise.allSettled(pending);
      throw error;
    }
    await Promise.all(pending);
  }

  private open(): Promise<Database> {
    return (this.connection ??= openDB<Schema>(DATABASE_NAME, DATABASE_VERSION, {
      upgrade(database) {
        for (const name of STORE_NAMES) {
          if (!database.objectStoreNames.contains(name)) {
            database.createObjectStore(name, { keyPath: 'id' });
          }
        }
      },
      terminated: () => (this.connection = undefined),
    }));
  }
}
