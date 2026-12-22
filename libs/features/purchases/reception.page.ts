import { Component, computed, inject, input } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { API_PATHS } from '@cave/core';
import { Submission, remoteData } from '@cave/crud';
import { ResourceApiService, SyncEngineService } from '@cave/data-access';
import type { PurchaseOrder } from '@cave/domain';
import {
  ErrorStateComponent,
  LoadingStateComponent,
  PageHeaderComponent,
  integerValidator,
} from '@cave/shared';

/** Records what actually arrived. Anything missing stays open for a later delivery. */
@Component({
  selector: 'cdv-reception-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
  ],
  providers: [Submission],
  template: `
    <cdv-page-header heading="Receive merchandise" i18n-heading backLink=".." />
    @if (order.error(); as message) {
      <cdv-error-state [message]="message" (retry)="order.reload()" />
    } @else if (order.value()) {
      <form class="card stack" [formGroup]="form()" (ngSubmit)="save()">
        <div class="table-scroll">
          <table class="plain-table">
            <thead>
              <tr>
                <th scope="col" i18n>Product</th>
                <th scope="col" class="numeric" i18n>Still expected</th>
                <th scope="col" i18n>Received now</th>
              </tr>
            </thead>
            <tbody>
              @for (item of outstanding(); track item.productId) {
                <tr>
                  <td>{{ item.productName }}</td>
                  <td class="numeric">{{ item.remaining }}</td>
                  <td>
                    <mat-form-field subscriptSizing="dynamic">
                      <input
                        matInput
                        type="number"
                        min="0"
                        [max]="item.remaining"
                        inputmode="numeric"
                        [formControlName]="item.productId"
                        [attr.aria-label]="item.productName"
                      />
                    </mat-form-field>
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="row">
          <span class="spacer"></span>
          <button matButton="filled" type="submit" [disabled]="submission.busy()" i18n>
            Confirm reception
          </button>
        </div>
      </form>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class ReceptionPage {
  readonly id = input.required<string>();

  private readonly api = inject(ResourceApiService);
  private readonly sync = inject(SyncEngineService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly submission = inject(Submission);

  protected readonly order = remoteData(this.id, (id) =>
    this.api.get<PurchaseOrder>(`${API_PATHS.purchaseOrders}/${id}`),
  );
  protected readonly outstanding = computed(() =>
    (this.order.value()?.items ?? [])
      .map((item) => ({ ...item, remaining: item.quantity - item.receivedQuantity }))
      .filter(({ remaining }) => remaining > 0),
  );
  protected readonly form = computed(
    () =>
      new FormGroup(
        Object.fromEntries(
          this.outstanding().map(({ productId, remaining }) => [
            productId,
            new FormControl(remaining, {
              nonNullable: true,
              validators: [
                Validators.required,
                Validators.min(0),
                Validators.max(remaining),
                integerValidator,
              ],
            }),
          ]),
        ),
      ),
  );

  protected async save(): Promise<void> {
    const form = this.form();
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    const items = Object.entries(form.getRawValue())
      .map(([productId, quantity]) => ({ productId, quantity: Number(quantity) }))
      .filter(({ quantity }) => quantity > 0);
    const body = { items };
    const path = `${API_PATHS.purchaseOrders}/${this.id()}/receptions`;
    const saved = await this.submission.send(body, (key) => this.api.post(path, body, key), {
      success: $localize`Reception recorded`,
    });
    if (saved) {
      // The backend created stock movements: refresh the local catalogue.
      void this.sync.run();
      await this.router.navigate(['..'], { relativeTo: this.route });
    }
  }
}
