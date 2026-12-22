import { Component, input } from '@angular/core';
import { ValuePipe } from '../pipes';
import type { ValueFormat } from '../utilities';

@Component({
  selector: 'cdv-stat-card',
  imports: [ValuePipe],
  host: { class: 'card' },
  template: `
    <span class="muted">{{ label() }}</span>
    <strong>{{ value() | cdvValue: format() }}</strong>
  `,
  styles: `
    :host {
      display: grid;
      gap: var(--spacing-xs);
    }
    span {
      font-size: 0.85rem;
    }
    strong {
      font-size: 1.35rem;
      overflow-wrap: anywhere;
    }
  `,
})
export class StatCardComponent {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly format = input<ValueFormat>('money');
}
