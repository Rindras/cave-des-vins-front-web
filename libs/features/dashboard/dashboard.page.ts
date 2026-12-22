import { Component, computed, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { LocalDatabase, SessionStore } from '@cave/core';
import { OperationQueueService, SyncEngineService } from '@cave/data-access';
import { PERMISSIONS, stockStatus } from '@cave/domain';
import {
  CanDirective,
  EmptyStateComponent,
  PageHeaderComponent,
  StatCardComponent,
  StatusBadgeComponent,
  SyncStatusComponent,
  ValuePipe,
} from '@cave/shared';
import { CatalogueStore } from '@cave/state';
import { ManagerDashboardComponent } from './manager-dashboard.component';

const RECENT_SALES = 5;
const ALERTS = 8;

/** Daily operations for everyone, plus business indicators for those allowed to see them. */
@Component({
  selector: 'cdv-dashboard-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    CanDirective,
    EmptyStateComponent,
    ManagerDashboardComponent,
    PageHeaderComponent,
    StatCardComponent,
    StatusBadgeComponent,
    SyncStatusComponent,
    ValuePipe,
  ],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly saleRepository = inject(LocalDatabase).repository('sales');
  private readonly catalogue = inject(CatalogueStore);
  private readonly session = inject(SessionStore);
  protected readonly queue = inject(OperationQueueService);
  protected readonly engine = inject(SyncEngineService);
  protected readonly permissions = PERMISSIONS;

  protected readonly greeting = computed(() => $localize`Hello ${this.session.user()?.fullName ?? ''}:name:`);
  protected readonly showIndicators = computed(
    () => this.session.can(PERMISSIONS.dashboardView) && this.session.mode() === 'online',
  );
  protected readonly availableProducts = computed(
    () => this.catalogue.products().filter(({ availableStock }) => availableStock > 0).length,
  );
  protected readonly alerts = computed(() =>
    this.catalogue
      .products()
      .filter((product) => stockStatus(product) !== 'AVAILABLE')
      .slice(0, ALERTS)
      .map((product) => ({ ...product, status: stockStatus(product) })),
  );
  protected readonly recentSales = resource({
    params: () => this.queue.operations(),
    loader: async () =>
      (await this.saleRepository.getAll())
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, RECENT_SALES),
  });
}
