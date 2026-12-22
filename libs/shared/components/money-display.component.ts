import { Component, computed, inject, input } from '@angular/core';
import type { Money } from '@cave/domain';
import { FormatterService } from '../utilities';

@Component({
  selector: 'cdv-money',
  template: `{{ text() }}`,
  host: { '[class.negative]': '(amount() ?? 0) < 0' },
  styles: `
    :host {
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    :host(.negative) {
      color: var(--color-danger);
    }
  `,
})
export class MoneyDisplayComponent {
  private readonly formatter = inject(FormatterService);
  readonly amount = input.required<Money | null | undefined>();
  protected readonly text = computed(() => this.formatter.format(this.amount(), 'money'));
}
