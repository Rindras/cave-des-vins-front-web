import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { OperationQueueService, SyncEngineService, SyncSchedulerService } from '@cave/data-access';
import {
  type ExpenseDraft,
  type OperationType,
  PERMISSIONS,
  type PendingOperation,
  type Permission,
  type ReceptionDraft,
} from '@cave/domain';
import {
  CanDirective,
  ConfirmService,
  EmptyStateComponent,
  PageHeaderComponent,
  StatCardComponent,
  StatusBadgeComponent,
  SyncStatusComponent,
  ValuePipe,
} from '@cave/shared';

/** Given to whoever may undo the same work on the server. */
const DISCARD_PERMISSIONS: Readonly<Record<OperationType, Permission>> = {
  SALE_CREATE: PERMISSIONS.saleCancel,
  INVENTORY_SUBMIT: PERMISSIONS.inventoryManage,
  EXPENSE_CREATE: PERMISSIONS.expenseCreate,
  EXPENSE_PAY: PERMISSIONS.expenseCreate,
  PURCHASE_RECEIVE: PERMISSIONS.stockAdjust,
};

@Component({
  selector: 'cdv-sync-page',
  imports: [
    MatButtonModule,
    MatIconModule,
    CanDirective,
    EmptyStateComponent,
    PageHeaderComponent,
    StatCardComponent,
    StatusBadgeComponent,
    SyncStatusComponent,
    ValuePipe,
  ],
  templateUrl: './sync.page.html',
})
export class SyncPage {
  private readonly scheduler = inject(SyncSchedulerService);
  private readonly confirm = inject(ConfirmService);
  protected readonly engine = inject(SyncEngineService);
  protected readonly queue = inject(OperationQueueService);

  protected synchronize(): void {
    void this.scheduler.trigger();
  }

  protected canRetry({ status }: PendingOperation): boolean {
    return status === 'FAILED' || status === 'CONFLICT';
  }

  protected discardPermission({ operationType }: PendingOperation): Permission {
    return DISCARD_PERMISSIONS[operationType];
  }

  /** An expense has no other record on the device, so what it is must be readable here. */
  protected expenseOf({
    entityType,
    payload,
  }: PendingOperation): Pick<ExpenseDraft, 'description' | 'amount'> | null {
    return entityType === 'EXPENSE' ? (payload as ExpenseDraft) : null;
  }

  /** The same goes for a reception: these quantities must be readable to record it again. */
  protected receptionOf({ operationType, payload }: PendingOperation): ReceptionDraft | null {
    return operationType === 'PURCHASE_RECEIVE' ? (payload as ReceptionDraft) : null;
  }

  protected async discard(operation: PendingOperation): Promise<void> {
    const answer = await this.confirm.ask({
      title: $localize`Give up this operation`,
      message: $localize`It will never be sent to the server. A sale stays on this device, marked as cancelled; an inventory can be corrected and submitted again; an expense, a payment or a reception is removed from this device.`,
      confirmLabel: $localize`Give up`,
      fields: [{ key: 'reason', label: $localize`Reason`, type: 'textarea', required: true }],
    });
    if (answer) {
      await this.queue.discard(operation, String(answer['reason']));
    }
  }
}
