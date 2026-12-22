import { Component, inject, resource } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OperationQueueService } from '@cave/data-access';
import type { Sale } from '@cave/domain';
import { type ColumnDef, DataTableComponent, EmptyStateComponent, PageHeaderComponent } from '@cave/shared';
import { SalesService } from './sales.service';

@Component({
  selector: 'cdv-device-sales-page',
  imports: [DataTableComponent, EmptyStateComponent, PageHeaderComponent],
  template: `
    <cdv-page-header heading="Sales on this device" i18n-heading />
    <section class="card">
      @if (sales.value()?.length) {
        <cdv-data-table
          caption="Sales on this device"
          i18n-caption
          [clickable]="true"
          [columns]="columns"
          [rows]="sales.value() ?? []"
          (rowClick)="open($event)"
        />
      } @else {
        <cdv-empty-state />
      }
    </section>
  `,
})
export class DeviceSalesPage {
  private readonly service = inject(SalesService);
  private readonly queue = inject(OperationQueueService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Reloaded whenever the queue changes, since that is when a sale's status changes. */
  protected readonly sales = resource({
    params: () => this.queue.operations(),
    loader: () => this.service.deviceSales(),
  });
  protected readonly columns: readonly ColumnDef<Sale>[] = [
    { key: 'saleNumber', label: $localize`Number` },
    { key: 'createdAt', label: $localize`Date`, format: 'datetime' },
    { key: 'cashierName', label: $localize`Cashier` },
    { key: 'total', label: $localize`Total`, format: 'money' },
    { key: 'paymentMethod', label: $localize`Payment method`, format: 'code' },
    { key: 'syncStatus', label: $localize`Synchronization`, format: 'status' },
    { key: 'status', label: $localize`Status`, format: 'status' },
  ];

  protected open(sale: Sale): void {
    void this.router.navigate(['..', sale.id, 'receipt'], { relativeTo: this.route });
  }
}
