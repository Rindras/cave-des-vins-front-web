import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { RestartService, SessionStore } from '@cave/core';
import {
  type CartLine,
  type Money,
  type Product,
  addProduct,
  cartTotal,
  setDiscount,
  setQuantity,
} from '@cave/domain';

interface KeptCart {
  readonly userId: string | undefined;
  readonly lines: readonly CartLine[];
}

/** Current cart. It survives navigation and a change of language, but not a change of user. */
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly state = signal<readonly CartLine[]>([]);

  readonly lines = this.state.asReadonly();
  readonly total = computed(() => cartTotal(this.state()));
  readonly count = computed(() => this.state().reduce((sum, { quantity }) => sum + quantity, 0));

  constructor() {
    const session = inject(SessionStore);
    const restart = inject(RestartService);
    let owner = untracked(session.user)?.id;
    const kept = restart.take('cart') as KeptCart | undefined;
    if (kept && kept.userId === owner) {
      this.state.set(kept.lines);
    }
    restart.keep('cart', (): KeptCart => ({ userId: owner, lines: this.state() }));
    effect(() => {
      const userId = session.user()?.id;
      if (userId !== owner) {
        owner = userId;
        untracked(() => this.clear());
      }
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
