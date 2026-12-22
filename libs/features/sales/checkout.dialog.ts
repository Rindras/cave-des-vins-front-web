import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { NetworkMonitor, toAppError } from '@cave/core';
import { PAYMENT_METHODS, type PaymentMethod, type Sale, settle } from '@cave/domain';
import { MoneyDisplayComponent, codeLabel } from '@cave/shared';
import { CartStore } from './cart.store';
import { ReceiptComponent } from './receipt.component';
import { SalesService } from './sales.service';

@Component({
  selector: 'cdv-checkout-dialog',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MoneyDisplayComponent,
    ReceiptComponent,
  ],
  templateUrl: './checkout.dialog.html',
  styleUrl: './checkout.dialog.scss',
})
export class CheckoutDialog {
  private readonly sales = inject(SalesService);
  private readonly dialog = inject(MatDialogRef<CheckoutDialog>);
  protected readonly cart = inject(CartStore);
  protected readonly online = inject(NetworkMonitor).online;

  protected readonly methods = PAYMENT_METHODS.map((value) => ({ value, label: codeLabel(value) }));
  protected readonly method = signal<PaymentMethod>('CASH');
  private readonly cashReceived = signal<number | null>(null);
  protected readonly amountReceived = computed(() =>
    this.method() === 'CASH' ? (this.cashReceived() ?? 0) : this.cart.total(),
  );
  protected readonly settlement = computed(() =>
    settle(this.cart.total(), { method: this.method(), amountReceived: this.amountReceived() }),
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly completed = signal<Sale | null>(null);

  protected setReceived(value: number): void {
    this.cashReceived.set(Number.isSafeInteger(value) && value >= 0 ? value : null);
  }

  protected async confirm(): Promise<void> {
    if (this.busy() || !this.settlement().settled) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.dialog.disableClose = true;
    try {
      const payment = { method: this.method(), amountReceived: this.amountReceived() };
      this.completed.set(await this.sales.register(this.cart.lines(), payment));
      this.cart.clear();
    } catch (error) {
      this.error.set(toAppError(error).message);
    } finally {
      this.busy.set(false);
      this.dialog.disableClose = false;
    }
  }

  protected print(): void {
    window.print();
  }
}
