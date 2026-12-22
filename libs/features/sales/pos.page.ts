import { ScrollingModule } from '@angular/cdk/scrolling';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import type { Product } from '@cave/domain';
import {
  BarcodeScannerComponent,
  EmptyStateComponent,
  MoneyDisplayComponent,
  SearchInputComponent,
} from '@cave/shared';
import { CatalogueStore } from '@cave/state';
import { CartComponent } from './cart.component';
import { CartStore } from './cart.store';

@Component({
  selector: 'cdv-pos-page',
  imports: [
    ScrollingModule,
    MatButtonModule,
    MatChipsModule,
    MatIconModule,
    BarcodeScannerComponent,
    CartComponent,
    EmptyStateComponent,
    MoneyDisplayComponent,
    SearchInputComponent,
  ],
  templateUrl: './pos.page.html',
  styleUrl: './pos.page.scss',
})
export class PosPage {
  protected readonly catalogue = inject(CatalogueStore);
  protected readonly cart = inject(CartStore);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly term = signal('');
  protected readonly categoryId = signal<string | null>(null);
  protected readonly cartOpen = signal(false);
  protected readonly products = computed(() => this.catalogue.search(this.term(), this.categoryId()));
  private readonly quantities = computed(
    () => new Map(this.cart.lines().map(({ productId, quantity }) => [productId, quantity])),
  );

  protected readonly trackById = (_index: number, { id }: Product) => id;

  protected add(product: Product): void {
    this.cart.add(product);
    // The local figure may be out of date, so it warns instead of refusing the sale.
    if ((this.quantities().get(product.id) ?? 0) > product.availableStock) {
      this.snackBar.open($localize`${product.name}:product:: more than the known stock.`);
    }
  }

  /** Exact code from a scanner or the Enter key. */
  protected addByCode(code: string): void {
    const product = this.catalogue.findByCode(code);
    if (product) {
      this.add(product);
    } else if (code.trim()) {
      this.snackBar.open($localize`No product has the code ${code}:code:.`);
    }
  }

  protected async checkout(): Promise<void> {
    const { CheckoutDialog } = await import('./checkout.dialog');
    this.dialog
      .open(CheckoutDialog, { width: '460px' })
      .afterClosed()
      .subscribe(() => this.cartOpen.set(this.cart.count() > 0 && this.cartOpen()));
  }
}
