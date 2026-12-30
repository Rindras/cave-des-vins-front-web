import { Injectable, inject } from '@angular/core';
import { API_PATHS, LocalDatabase, SessionStore } from '@cave/core';
import { PERMISSIONS, type Permission } from '@cave/domain';
import { type Observable, catchError, forkJoin, from, map, of, shareReplay } from 'rxjs';
import type { ApiRow } from './api-client.service';
import { OfflineRecords } from './offline-records.service';

interface NameSource {
  readonly path: string;
  readonly permission: Permission;
  readonly label: (row: ApiRow) => string;
}

const byName = ({ name }: ApiRow) => String(name);

const SOURCES = {
  category: { path: API_PATHS.categories, permission: PERMISSIONS.productView, label: byName },
  product: { path: API_PATHS.products, permission: PERMISSIONS.productView, label: byName },
  supplier: { path: API_PATHS.suppliers, permission: PERMISSIONS.productView, label: byName },
  expenseCategory: { path: API_PATHS.expenseCategories, permission: PERMISSIONS.expenseView, label: byName },
  register: { path: API_PATHS.cashRegisters, permission: PERMISSIONS.expenseView, label: byName },
  partner: { path: API_PATHS.partners, permission: PERMISSIONS.partnershipManage, label: byName },
  employee: {
    path: API_PATHS.employees,
    permission: PERMISSIONS.userManage,
    label: ({ firstName, lastName }) => `${String(firstName)} ${String(lastName)}`,
  },
  user: {
    path: API_PATHS.users,
    permission: PERMISSIONS.userManage,
    label: ({ username }) => String(username),
  },
} satisfies Record<string, NameSource>;

export type NameKind = keyof typeof SOURCES;

/** Resolves an identifier to a name; `#12` when the user may not read that list. */
export type NameLookup = (kind: NameKind, id: unknown) => string | undefined;

const CACHE_MS = 30_000;

/** The backend answers with identifiers only. Lists of names are shared and kept for a short time. */
@Injectable({ providedIn: 'root' })
export class ReferenceNames {
  private readonly client = inject(OfflineRecords);
  private readonly products = inject(LocalDatabase).repository('products');
  private readonly session = inject(SessionStore);
  private readonly cache = new Map<
    NameKind,
    { readonly expires: number; readonly userId?: string; readonly names: Observable<Map<string, string>> }
  >();

  load(kinds: readonly NameKind[] = []): Observable<NameLookup> {
    if (kinds.length === 0) {
      return of(this.lookup({}));
    }
    return forkJoin(Object.fromEntries(kinds.map((kind) => [kind, this.names(kind)]))).pipe(
      map((names) => this.lookup(names)),
    );
  }

  invalidate(): void {
    this.cache.clear();
  }

  private lookup(names: Partial<Record<string, Map<string, string>>>): NameLookup {
    const user = this.session.user();
    return (kind, id) => {
      if (typeof id !== 'string') {
        return undefined;
      }
      const own = kind === 'user' && id === user?.id ? user.username : undefined;
      return names[kind]?.get(id) ?? own ?? `#${id}`;
    };
  }

  /** The catalogue is on the device already, so products keep their names without the server. */
  private localProducts(): Observable<Map<string, string>> {
    return from(this.products.getAll()).pipe(
      map((products) => new Map(products.map(({ id, name }) => [id, name]))),
      catchError(() => of(new Map<string, string>())),
    );
  }

  private names(kind: NameKind): Observable<Map<string, string>> {
    const { path, permission, label }: NameSource = SOURCES[kind];
    if (!this.session.can(permission)) {
      return of(new Map<string, string>());
    }
    const userId = this.session.user()?.id;
    const cached = this.cache.get(kind);
    if (cached && cached.expires > Date.now() && cached.userId === userId) {
      return cached.names;
    }
    if (kind === 'product' && this.client.disconnected()) {
      return this.localProducts();
    }
    const names = this.client.rows(path).pipe(
      map((rows) => new Map(rows.map((row) => [row.id, label(row)]))),
      // A missing name must not hide the record that refers to it.
      catchError(() => {
        this.cache.delete(kind);
        return kind === 'product' ? this.localProducts() : of(new Map<string, string>());
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.cache.set(kind, { expires: Date.now() + CACHE_MS, userId, names });
    return names;
  }
}
