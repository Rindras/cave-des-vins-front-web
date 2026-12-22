import { type EnvironmentProviders, type Provider, signal } from '@angular/core';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { type Routes, provideRouter } from '@angular/router';
import {
  AppLifecycle,
  BarcodeScanner,
  DEFAULT_CONFIG,
  LocalDatabase,
  NetworkMonitor,
  RefreshTokenVault,
  provideCore,
} from '@cave/core';
import type {
  LocalRepository,
  LocalSchema,
  LocalWrite,
  Permission,
  Product,
  StoreName,
  UserProfile,
} from '@cave/domain';

export class MemoryDatabase extends LocalDatabase {
  private readonly stores = new Map<StoreName, Map<string, { id: string }>>();
  /** Set to simulate a full or broken disk. */
  failure: Error | null = null;

  repository<S extends StoreName>(store: S): LocalRepository<LocalSchema[S]> {
    const rows = () => this.rows(store) as unknown as Map<string, LocalSchema[S]>;
    return {
      getById: (id) => Promise.resolve(structuredClone(rows().get(id)) ?? null),
      getAll: () => Promise.resolve(structuredClone([...rows().values()])),
      save: (entity) => this.commit([{ store, type: 'put', value: entity } as LocalWrite]),
      delete: (id) => this.commit([{ store, type: 'delete', id }]),
    };
  }

  commit(writes: readonly LocalWrite[]): Promise<void> {
    if (this.failure) {
      return Promise.reject(this.failure);
    }
    for (const write of writes) {
      if (write.type === 'put') {
        this.rows(write.store).set(write.value.id, structuredClone(write.value));
      } else {
        this.rows(write.store).delete(write.id);
      }
    }
    return Promise.resolve();
  }

  private rows(store: StoreName): Map<string, { id: string }> {
    const rows = this.stores.get(store) ?? new Map<string, { id: string }>();
    this.stores.set(store, rows);
    return rows;
  }
}

export class FakeNetwork extends NetworkMonitor {
  readonly online = signal(true);
}

export class FakeLifecycle extends AppLifecycle {
  readonly resumed = signal(0);
}

export class MemoryTokenVault extends RefreshTokenVault {
  readonly persistent = false;
  token: string | null = null;
  read(): Promise<string | null> {
    return Promise.resolve(this.token);
  }
  write(token: string | null): Promise<void> {
    this.token = token;
    return Promise.resolve();
  }
}

export class FakeScanner extends BarcodeScanner {
  readonly supported = true;
  code: string | null = null;
  scan(): Promise<string | null> {
    return Promise.resolve(this.code);
  }
}

export function provideTesting(
  routes: Routes = [{ path: '**', children: [] }],
): (Provider | EnvironmentProviders)[] {
  return [
    provideCore(DEFAULT_CONFIG),
    provideHttpClientTesting(),
    provideRouter(routes),
    { provide: LocalDatabase, useClass: MemoryDatabase },
    { provide: NetworkMonitor, useClass: FakeNetwork },
    { provide: AppLifecycle, useClass: FakeLifecycle },
    { provide: RefreshTokenVault, useClass: MemoryTokenVault },
    { provide: BarcodeScanner, useClass: FakeScanner },
  ];
}

export function aUser(permissions: readonly Permission[] = [], id = 'user-1'): UserProfile {
  return {
    id,
    username: id,
    fullName: 'Test User',
    email: 'test@example.com',
    roles: ['CASHIER'],
    permissions,
  };
}

export function aProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product-1',
    name: 'Rosé',
    sku: 'SKU-1',
    barcode: '123',
    categoryId: 'category-1',
    categoryName: 'Wine',
    sellingPrice: 10_000,
    unit: 'bottle',
    minimumStock: 5,
    availableStock: 10,
    active: true,
    ...overrides,
  };
}

/** Lets pending promises (local database, crypto) settle before asserting. */
export async function until(condition: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 400; attempt++) {
    if (condition()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error('Condition was not met in time');
}
