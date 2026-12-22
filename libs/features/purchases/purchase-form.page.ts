import { Component, computed, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { API_PATHS, Clock } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import { type Product, type PurchaseOrder, type Supplier, multiplyMoney, sumMoney } from '@cave/domain';
import {
  CALENDAR_PROVIDERS,
  CalendarDirective,
  ErrorStateComponent,
  LoadingStateComponent,
  MoneyDisplayComponent,
  PageHeaderComponent,
  dateOrderValidator,
  errorMessage,
  integerValidator,
} from '@cave/shared';
import { forkJoin, map } from 'rxjs';

const createLine = () =>
  new FormGroup({
    productId: new FormControl('', { nonNullable: true, validators: Validators.required }),
    orderedQuantity: new FormControl(1, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(1), integerValidator],
    }),
    unitPurchasePrice: new FormControl(0, {
      nonNullable: true,
      validators: [Validators.required, Validators.min(0), integerValidator],
    }),
  });

@Component({
  selector: 'cdv-purchase-form-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    CalendarDirective,
    ErrorStateComponent,
    LoadingStateComponent,
    MoneyDisplayComponent,
    PageHeaderComponent,
  ],
  providers: [Submission, CALENDAR_PROVIDERS],
  templateUrl: './purchase-form.page.html',
  styleUrl: './purchase-form.page.scss',
})
export class PurchaseFormPage {
  private readonly api = inject(ResourceApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);
  protected readonly errorMessage = errorMessage;

  protected readonly reference = remoteData(
    () => undefined,
    () =>
      forkJoin({
        suppliers: this.api.all<Supplier>(API_PATHS.suppliers),
        products: this.api.all<Product>(API_PATHS.products),
      }).pipe(
        map(({ suppliers, products }) => ({
          suppliers: suppliers.filter(({ active }) => active),
          products: products.filter(({ active }) => active),
        })),
      ),
  );
  protected readonly lines = new FormArray([createLine()], Validators.required);
  protected readonly form = new FormGroup(
    {
      supplierId: new FormControl('', { nonNullable: true, validators: Validators.required }),
      orderDate: new FormControl(inject(Clock).today(), {
        nonNullable: true,
        validators: Validators.required,
      }),
      expectedDeliveryDate: new FormControl<string | null>(null),
      notes: new FormControl<string | null>(null),
      items: this.lines,
    },
    dateOrderValidator('orderDate', 'expectedDeliveryDate'),
  );
  private readonly value = toSignal(this.lines.valueChanges, { initialValue: this.lines.value });
  protected readonly showErrors = signal(false);
  protected readonly total = computed(() => {
    const amounts = this.value().map(
      ({ orderedQuantity = 0, unitPurchasePrice = 0 }) => [unitPurchasePrice, orderedQuantity] as const,
    );
    return amounts.flat().every(Number.isSafeInteger)
      ? sumMoney(amounts.map(([price, quantity]) => multiplyMoney(price, quantity)))
      : null;
  });

  protected addLine(): void {
    this.lines.push(createLine());
  }

  protected removeLine(index: number): void {
    this.lines.removeAt(index);
  }

  protected fillPrice(index: number, productId: string): void {
    const price = this.reference.value()?.products.find(({ id }) => id === productId)?.purchasePrice;
    if (price !== undefined) {
      this.lines.at(index).controls.unitPurchasePrice.setValue(price);
    }
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.showErrors.set(true);
      this.form.markAllAsTouched();
      return;
    }
    const body = this.form.getRawValue();
    const saved = await this.submission.send(() => this.api.post<PurchaseOrder>(API_PATHS.purchases, body), {
      form: this.form,
      success: $localize`Saved`,
    });
    if (saved) {
      await this.router.navigate(['..', saved.value.id], { relativeTo: this.route });
    }
  }
}
