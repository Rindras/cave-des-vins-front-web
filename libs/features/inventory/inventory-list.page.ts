import { Component, inject, resource } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { toAppError } from '@cave/core';
import { OperationQueueService } from '@cave/data-access';
import { type InventorySession, summarizeInventory } from '@cave/domain';
import { type ColumnDef, DataTableComponent, EmptyStateComponent, PageHeaderComponent } from '@cave/shared';
import { InventoryService } from './inventory.service';

@Component({
  selector: 'cdv-inventory-list-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    DataTableComponent,
    EmptyStateComponent,
    PageHeaderComponent,
  ],
  template: `
    <cdv-page-header heading="Inventories on this device" i18n-heading>
      <a matButton="outlined" routerLink="history" i18n>Submitted inventories</a>
      <button matButton="filled" type="button" (click)="create()">
        <mat-icon>add</mat-icon><ng-container i18n>New inventory</ng-container>
      </button>
    </cdv-page-header>
    <section class="card">
      @if (sessions.value()?.length) {
        <cdv-data-table
          caption="Inventories on this device"
          i18n-caption
          [clickable]="true"
          [columns]="columns"
          [rows]="sessions.value() ?? []"
          (rowClick)="open($event)"
        />
      } @else {
        <cdv-empty-state />
      }
    </section>
  `,
})
export class InventoryListPage {
  private readonly service = inject(InventoryService);
  private readonly queue = inject(OperationQueueService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly sessions = resource({
    params: () => this.queue.operations(),
    loader: () => this.service.list(),
  });
  protected readonly columns: readonly ColumnDef<InventorySession>[] = [
    { key: 'inventoryNumber', label: $localize`Number` },
    { key: 'createdAt', label: $localize`Created`, format: 'datetime' },
    { key: 'createdBy', label: $localize`Created by` },
    {
      key: 'counted',
      label: $localize`Products counted`,
      format: 'number',
      value: ({ items }) => summarizeInventory(items).counted,
    },
    { key: 'status', label: $localize`Status`, format: 'status' },
    { key: 'syncStatus', label: $localize`Synchronization`, format: 'status' },
  ];

  protected open({ id }: InventorySession): void {
    void this.router.navigate([id, 'count'], { relativeTo: this.route });
  }

  protected async create(): Promise<void> {
    try {
      this.open(await this.service.create());
    } catch (error) {
      this.snackBar.open(toAppError(error).message);
    }
  }
}
