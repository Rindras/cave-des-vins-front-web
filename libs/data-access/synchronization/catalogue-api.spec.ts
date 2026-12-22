import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTesting, until } from '@cave/testing';
import { CatalogueApiService, type LocalCatalogue } from './catalogue-api.service';

const EMPTY: LocalCatalogue = { cursor: null, products: [], categories: [] };

describe('CatalogueApiService', () => {
  let http: HttpTestingController;
  let catalogue: CatalogueApiService;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    http = TestBed.inject(HttpTestingController);
    catalogue = TestBed.inject(CatalogueApiService);
  });
  afterEach(() => http.verify());

  const reply = async (path: string, body: unknown, options = {}) => {
    let found = http.match(({ url }) => url === `/api/v1/${path}`);
    await until(
      () => (found = found.length ? found : http.match(({ url }) => url === `/api/v1/${path}`)).length > 0,
    );
    found[0].flush(body as object, options);
  };
  const page = (content: readonly object[]) => ({ content, totalElements: content.length, last: true });
  const product = (id: number, name: string) => ({
    id,
    name,
    categoryId: 1,
    sellingPrice: 100,
    active: true,
  });
  const movement = (id: number, productId: number, quantityAfter: number) => ({
    id,
    productId,
    quantityAfter,
  });

  async function first() {
    const changes = catalogue.changes(EMPTY);
    await reply('stock/movements', page([movement(9, 1, 4)]));
    await reply('products', page([product(1, 'A'), product(2, 'B')]));
    await reply('categories', [{ id: 1, name: 'Red' }]);
    await reply('stock/1', { productId: 1, quantity: 4 });
    await reply('stock/2', { productId: 2, quantity: 0 });
    return changes;
  }

  it('reads the stock of every product the first time', async () => {
    const { cursor, products, categories } = await first();
    expect(cursor).toBe('9');
    expect(products).toMatchObject([
      { id: '1', categoryName: 'Red', availableStock: 4 },
      { id: '2', availableStock: 0 },
    ]);
    expect(categories).toHaveLength(1);
  });

  it('then follows the movements, and returns only what changed', async () => {
    const local = await first();
    const changes = catalogue.changes(local);
    await reply('stock/movements', page([movement(11, 2, 6), movement(10, 2, 8), movement(9, 1, 4)]));
    await reply('products', page([product(1, 'A'), product(2, 'B')]));
    await reply('categories', [{ id: 1, name: 'Red' }]);
    const { cursor, products, categories, deletedProductIds } = await changes;
    expect(cursor).toBe('11');
    expect(products).toMatchObject([{ id: '2', availableStock: 6 }]);
    expect(categories).toEqual([]);
    expect(deletedProductIds).toEqual([]);
  });

  it('removes a product only after the server confirms it is gone', async () => {
    const local = await first();
    const changes = catalogue.changes(local);
    await reply('stock/movements', page([movement(9, 1, 4)]));
    await reply('products', page([]));
    await reply('categories', [{ id: 1, name: 'Red' }]);
    await reply(
      'products/1',
      { success: false, error: { code: 'RESOURCE_NOT_FOUND', message: '' } },
      { status: 404, statusText: 'Not found' },
    );
    await reply('products/2', product(2, 'B'));
    expect((await changes).deletedProductIds).toEqual(['1']);
  });
});
