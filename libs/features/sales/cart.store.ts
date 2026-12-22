import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { SessionStore } from '@cave/core';
import {
  type CartLine,
  type Money,
  type Product,
  addProduct,
  cartTotal,
  setDiscount,
  setQuantity,
} from '@cave/domain';

/** Current cart. It survives navigation inside the application, but not a change of user. */
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly state = signal<readonly CartLine[]>([]);

  readonly lines = this.state.asReadonly();
  readonly total = computed(() => cartTotal(this.state()));
  readonly count = computed(() => this.state().reduce((sum, { quantity }) => sum + quantity, 0));

  constructor() {
    const session = inject(SessionStore);
    const userId = computed(() => session.user()?.id);
    effect(() => {
      userId();
      untracked(() => this.clear());
    });
  }

  add(product: Product): void {
    this.state.update((lines) => addProduct(lines, product));
  }

  setQuantity(productId: string, quantity: number): void {
    this.state.update((lines) => setQuantity(lines, productId, quantity));
  }

  setDiscount(productId: string, discount: Money): void {
    this.state.update((lines) => setDiscount(lines, productId, discount));
  }

  clear(): void {
    this.state.set([]);
  }
}
