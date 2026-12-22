import { Component, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { API_PATHS } from '@cave/core';
import { remoteData } from '@cave/crud';
import { ResourceApiService } from '@cave/data-access';
import type { Sale } from '@cave/domain';
import { ErrorStateComponent, LoadingStateComponent, PageHeaderComponent } from '@cave/shared';
import { from, of, switchMap } from 'rxjs';
import { ReceiptComponent } from './receipt.component';
import { SalesService } from './sales.service';

/** Receipt of any sale: the local copy when this device made it, otherwise the backend's. */
@Component({
  selector: 'cdv-receipt-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    ErrorStateComponent,
    LoadingStateComponent,
    PageHeaderComponent,
    ReceiptComponent,
  ],
  template: `
    <cdv-page-header heading="Receipt" i18n-heading>
      <button matButton="outlined" type="button" (click)="print()">
        <mat-icon>print</mat-icon><ng-container i18n>Print</ng-container>
      </button>
    </cdv-page-header>
    @if (sale.error(); as message) {
      <cdv-error-state [message]="message" (retry)="sale.reload()" />
    } @else if (sale.value(); as data) {
      <section class="card"><cdv-receipt [sale]="data" /></section>
    } @else {
      <cdv-loading-state />
    }
  `,
})
export class ReceiptPage {
  readonly id = input.required<string>();
  private readonly api = inject(ResourceApiService);
  private readonly sales = inject(SalesService);

  protected readonly sale = remoteData(this.id, (id) =>
    from(this.sales.find(id)).pipe(
      switchMap((local) => (local ? of(local) : this.api.get<Sale>(`${API_PATHS.sales}/${id}`))),
    ),
  );

  protected print(): void {
    window.print();
  }
}
