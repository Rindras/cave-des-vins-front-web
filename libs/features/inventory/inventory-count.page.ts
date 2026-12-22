import { ScrollingModule } from '@angular/cdk/scrolling';
import { Component, effect, inject, input, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { toAppError } from '@cave/core';
import { type InventoryItem, discrepancy } from '@cave/domain';
import {
  BarcodeScannerComponent,
  ConfirmService,
  LoadingStateComponent,
  PageHeaderComponent,
  SearchInputComponent,
  StatCardComponent,
} from '@cave/shared';
import { type CountFilter, InventoryCountStore } from './inventory-count.store';

@Component({
  selector: 'cdv-inventory-count-page',
  imports: [
    ScrollingModule,
    MatButtonModule,
    MatButtonToggleModule,
    BarcodeScannerComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    SearchInputComponent,
    StatCardComponent,
  ],
  providers: [InventoryCountStore],
  templateUrl: './inventory-count.page.html',
  styleUrl: './inventory-count.page.scss',
})
export class InventoryCountPage {
  readonly id = input.required<string>();

  protected readonly store = inject(InventoryCountStore);
  private readonly confirm = inject(ConfirmService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly submitting = signal(false);
  protected readonly discrepancy = discrepancy;
  protected readonly filters: readonly { readonly value: CountFilter; readonly label: string }[] = [
    { value: 'ALL', label: $localize`All` },
    { value: 'TO_COUNT', label: $localize`To count` },
    { value: 'DIFFERENCES', label: $localize`Differences` },
  ];
  protected readonly trackById = (_index: number, { productId }: InventoryItem) => productId;

  constructor() {
    effect(() => void this.store.load(this.id()));
  }

  protected record(productId: string, field: HTMLInputElement): void {
    const value = field.valueAsNumber;
    const valid = Number.isSafeInteger(value) && value >= 0;
    if (!valid) {
      field.value = '';
    }
    this.store.record(productId, valid ? value : null);
  }

  protected find(code: string): void {
    if (code.trim() && !this.store.focusCode(code)) {
      this.snackBar.open($localize`No product has the code ${code}:code:.`);
    }
  }

  protected async submit(): Promise<void> {
    const { totalProducts, counted } = this.store.summary();
    const confirmed = await this.confirm.ask({
      title: $localize`Submit inventory`,
      message: $localize`${counted}:counted: of ${totalProducts}:total: products were counted. Products that were not counted keep their current stock. Quantities can no longer be changed after this.`,
      confirmLabel: $localize`Submit`,
    });
    if (!confirmed) {
      return;
    }
    this.submitting.set(true);
    try {
      await this.store.submit();
      this.snackBar.open($localize`Inventory saved. It will be sent for validation.`);
      await this.router.navigate(['../..'], { relativeTo: this.route });
    } catch (error) {
      this.snackBar.open(toAppError(error).message);
    } finally {
      this.submitting.set(false);
    }
  }
}
