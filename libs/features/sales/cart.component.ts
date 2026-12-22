import { Component, inject, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { EmptyStateComponent, MoneyDisplayComponent } from '@cave/shared';
import { lineSubtotal } from '@cave/domain';
import { CartStore } from './cart.store';

@Component({
  selector: 'cdv-cart',
  imports: [MatButtonModule, MatIconModule, EmptyStateComponent, MoneyDisplayComponent],
  templateUrl: './cart.component.html',
  styleUrl: './cart.component.scss',
})
export class CartComponent {
  protected readonly cart = inject(CartStore);
  protected readonly subtotal = lineSubtotal;
  readonly checkout = output();

  protected setDiscount(productId: string, input: HTMLInputElement): void {
    const value = input.valueAsNumber;
    this.cart.setDiscount(productId, Number.isFinite(value) ? value : 0);
    // Shows the accepted amount when the entry was limited to the line total.
    input.value = String(this.cart.lines().find((line) => line.productId === productId)?.discount ?? 0);
  }

  protected setQuantity(productId: string, input: HTMLInputElement): void {
    const current = this.cart.lines().find((line) => line.productId === productId)?.quantity ?? 1;
    const value = Math.trunc(input.valueAsNumber);
    this.cart.setQuantity(productId, value > 0 ? value : current);
    input.value = String(value > 0 ? value : current);
  }
}
