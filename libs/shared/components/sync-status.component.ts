import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import type { SyncState } from '@cave/domain';
import type { Tone } from '../utilities';

const STATES: Record<SyncState, { icon: string; label: string; tone: Tone }> = {
  SYNCED: { icon: 'cloud_done', label: $localize`Up to date`, tone: 'success' },
  PENDING: { icon: 'cloud_upload', label: $localize`Waiting to send`, tone: 'warning' },
  SYNCING: { icon: 'sync', label: $localize`Synchronizing`, tone: 'info' },
  OFFLINE: { icon: 'cloud_off', label: $localize`Offline`, tone: 'neutral' },
  ERROR: { icon: 'error_outline', label: $localize`Sync error`, tone: 'danger' },
  CONFLICT: { icon: 'report_problem', label: $localize`Needs attention`, tone: 'danger' },
};

@Component({
  selector: 'cdv-sync-status',
  imports: [MatIconModule],
  host: { role: 'status', '[class]': 'view().tone' },
  template: `
    <mat-icon aria-hidden="true">{{ view().icon }}</mat-icon>
    <span>{{ view().label }}</span>
    @if (pending() > 0) {
      <strong>{{ pending() }}</strong>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      gap: 6px;
      align-items: center;
      font-size: 0.85rem;
      white-space: nowrap;
    }
    :host(.success) {
      color: var(--color-success);
    }
    :host(.warning) {
      color: var(--color-warning-text);
    }
    :host(.danger) {
      color: var(--color-danger);
    }
    :host(.info) {
      color: var(--color-info);
    }
    :host(.neutral) {
      color: var(--color-text-muted);
    }
  `,
})
export class SyncStatusComponent {
  readonly state = input.required<SyncState>();
  readonly pending = input(0);
  protected readonly view = computed(() => STATES[this.state()]);
}
