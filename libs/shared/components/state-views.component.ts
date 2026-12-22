import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

const STYLES = `
  :host {
    display: grid;
    justify-items: center;
    gap: var(--spacing-sm);
    padding: var(--spacing-xl) var(--spacing-md);
    color: var(--color-text-muted);
    text-align: center;
  }
`;

@Component({
  selector: 'cdv-empty-state',
  imports: [MatIconModule],
  template: `
    <mat-icon aria-hidden="true">{{ icon() }}</mat-icon>
    <p>{{ message() }}</p>
    <ng-content />
  `,
  styles: STYLES,
})
export class EmptyStateComponent {
  readonly message = input($localize`Nothing to show yet.`);
  readonly icon = input('wine_bar');
}

@Component({
  selector: 'cdv-loading-state',
  imports: [MatProgressSpinnerModule],
  template: `<mat-spinner diameter="36" aria-label="Loading" i18n-aria-label />`,
  styles: STYLES,
})
export class LoadingStateComponent {}

@Component({
  selector: 'cdv-error-state',
  imports: [MatButtonModule, MatIconModule],
  host: { role: 'alert' },
  template: `
    <mat-icon aria-hidden="true">error_outline</mat-icon>
    <p>{{ message() }}</p>
    <button matButton="outlined" type="button" (click)="retry.emit()" i18n>Try again</button>
  `,
  styles: STYLES,
})
export class ErrorStateComponent {
  readonly message = input.required<string>();
  readonly retry = output();
}
