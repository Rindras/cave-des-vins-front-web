import { Component, DestroyRef, type ElementRef, effect, inject, input, viewChild } from '@angular/core';
import type { Chart, ChartConfiguration } from 'chart.js';
import { loadedLanguage } from '@cave/core';
import { FormatterService, ValuePipe, type ValueFormat } from '@cave/shared';

export interface ChartSeries {
  readonly label: string;
  readonly values: readonly number[];
}

/** One-axis line or bar chart. Chart.js is only downloaded when a chart is displayed. */
@Component({
  selector: 'cdv-chart',
  imports: [ValuePipe],
  host: { class: 'card' },
  template: `
    <h2>{{ heading() }}</h2>
    <div class="plot"><canvas #canvas role="img" [attr.aria-label]="heading()"></canvas></div>
    <details>
      <summary i18n>View as table</summary>
      <div class="table-scroll">
        <table class="plain-table">
          <thead>
            <tr>
              <th></th>
              @for (item of series(); track item.label) {
                <th class="numeric">{{ item.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (label of labels(); track $index; let row = $index) {
              <tr>
                <th scope="row">{{ label }}</th>
                @for (item of series(); track item.label) {
                  <td class="numeric">{{ item.values[row] | cdvValue: format() }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
    </details>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }
    .plot {
      position: relative;
      height: 260px;
      margin-top: var(--spacing-md);
    }
    summary {
      margin-top: var(--spacing-sm);
      color: var(--color-text-muted);
      cursor: pointer;
    }
  `,
})
export class ChartComponent {
  readonly heading = input.required<string>();
  readonly type = input<'line' | 'bar' | 'horizontal-bar'>('bar');
  readonly labels = input.required<readonly string[]>();
  readonly series = input.required<readonly ChartSeries[]>();
  readonly format = input<ValueFormat>('money');

  private readonly formatter = inject(FormatterService);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;
  private destroyed = false;

  constructor() {
    effect(() => void this.render(this.canvas().nativeElement, this.configuration()));
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.chart?.destroy();
    });
  }

  private async render(canvas: HTMLCanvasElement, configuration: ChartConfiguration): Promise<void> {
    const { Chart: ChartJs, registerables } = await import('chart.js');
    if (this.destroyed) {
      return;
    }
    ChartJs.register(...registerables);
    this.chart?.destroy();
    this.chart = new ChartJs(canvas, configuration);
  }

  private configuration(): ChartConfiguration {
    const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const colors = [token('--chart-1'), token('--chart-2')];
    const horizontal = this.type() === 'horizontal-bar';
    const line = this.type() === 'line';
    const valueAxis = {
      beginAtZero: true,
      border: { display: false },
      grid: { color: token('--color-border') },
      ticks: { color: token('--color-text-muted'), maxTicksLimit: 5, callback: compact },
    };
    const categoryAxis = {
      grid: { display: false },
      ticks: { color: token('--color-text-muted'), autoSkip: !horizontal, maxRotation: 0 },
    };
    return {
      type: line ? 'line' : 'bar',
      data: {
        labels: [...this.labels()],
        datasets: this.series().map((item, index) => ({
          label: item.label,
          data: [...item.values],
          backgroundColor: colors[index],
          borderColor: colors[index],
          borderWidth: line ? 2 : 0,
          borderRadius: line ? 0 : 4,
          maxBarThickness: 28,
          // A single day has no line to draw, so its point is shown instead.
          pointRadius: item.values.length === 1 ? 5 : 0,
          pointHoverRadius: 5,
          pointHitRadius: 12,
        })),
      },
      options: {
        indexAxis: horizontal ? 'y' : 'x',
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', axis: horizontal ? 'y' : 'x', intersect: false },
        scales: horizontal ? { x: valueAxis, y: categoryAxis } : { x: categoryAxis, y: valueAxis },
        plugins: {
          legend: { display: this.series().length > 1, position: 'top', align: 'start' },
          tooltip: {
            callbacks: {
              label: ({ dataset, raw }) =>
                `${this.formatter.format(raw, this.format())} · ${dataset.label ?? ''}`,
            },
          },
        },
      },
    };
  }
}

const COMPACT = new Intl.NumberFormat(loadedLanguage(), { notation: 'compact', maximumFractionDigits: 1 });

function compact(value: string | number): string {
  return COMPACT.format(Number(value));
}
