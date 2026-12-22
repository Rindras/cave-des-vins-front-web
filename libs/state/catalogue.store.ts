import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocalDatabase } from '@cave/core';
import { OperationQueueService, SyncEngineService } from '@cave/data-access';
import { type Category, type Product, projectStock } from '@cave/domain';

/** Offline catalogue shared by the point of sale, inventories and dashboards. */
@Injectable({ providedIn: 'root' })
export class CatalogueStore {
  private readonly database = inject(LocalDatabase);
  private readonly productRepository = this.database.repository('products');
  private readonly categoryRepository = this.database.repository('categories');
  private readonly queue = inject(OperationQueueService);

  private readonly storedProducts = signal<readonly Product[]>([]);
  private readonly storedCategories = signal<readonly Category[]>([]);
  private readonly ready = signal(false);

  readonly loaded = this.ready.asReadonly();
  readonly categories = computed(() => this.storedCategories().filter(({ active }) => active));
  /** Active products, with stock adjusted for sales the server has not seen yet. */
  readonly products = computed(() =>
    projectStock(this.storedProducts(), this.queue.operations()).filter(({ active }) => active),
  );
  private readonly searchIndex = computed(() =>
    this.products().map((product) => ({
      product,
      text: normalize(`${product.name} ${product.sku} ${product.barcode ?? ''}`),
    })),
  );

  constructor() {
    inject(SyncEngineService)
      .events.pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => void this.load());
  }

  async load(): Promise<void> {
    const [products, categories] = await Promise.all([
      this.productRepository.getAll(),
      this.categoryRepository.getAll(),
    ]);
    this.storedProducts.set(products.sort((a, b) => a.name.localeCompare(b.name)));
    this.storedCategories.set(categories.sort((a, b) => a.name.localeCompare(b.name)));
    this.ready.set(true);
  }

  search(term: string, categoryId: string | null = null): readonly Product[] {
    const words = normalize(term).split(/\s+/).filter(Boolean);
    return this.searchIndex()
      .filter(
        ({ product, text }) =>
          (!categoryId || product.categoryId === categoryId) && words.every((word) => text.includes(word)),
      )
      .map(({ product }) => product);
  }

  findByCode(code: string): Product | undefined {
    const wanted = code.trim();
    return this.products().find(({ barcode, sku }) => barcode === wanted || sku === wanted);
  }
}

/** Accent-insensitive, so "rose" finds "Rosé". */
function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
