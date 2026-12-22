import { Component, computed, input } from '@angular/core';
import { statusPresentation } from '../utilities';

@Component({
  selector: 'cdv-status-badge',
  template: `<span [class]="presentation().tone">{{ presentation().label }}</span>`,
  styles: `
    span {
      display: inline-block;
      padding: 2px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .success {
      color: var(--color-success);
      background: var(--color-success-soft);
    }
    .warning {
      color: var(--color-warning-text);
      background: var(--color-warning-soft);
    }
    .danger {
      color: var(--color-danger);
      background: var(--color-danger-soft);
    }
    .info {
      color: var(--color-info);
      background: var(--color-info-soft);
    }
    .neutral {
      color: var(--color-text-muted);
      background: var(--color-background);
    }
  `,
})
export class StatusBadgeComponent {
  readonly status = input.required<unknown>();
  protected readonly presentation = computed(() => statusPresentation(this.status()));
}
