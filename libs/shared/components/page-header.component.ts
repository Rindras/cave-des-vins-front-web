import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'cdv-page-header',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  template: `
    <header class="row">
      @if (backLink(); as link) {
        <a matIconButton [routerLink]="link" aria-label="Back" i18n-aria-label>
          <mat-icon>arrow_back</mat-icon>
        </a>
      }
      <h1>{{ heading() }}</h1>
      <span class="spacer"></span>
      <ng-content />
    </header>
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: var(--spacing-md);
    }
    h1 {
      font-size: 1.4rem;
    }
  `,
})
export class PageHeaderComponent {
  readonly heading = input.required<string>();
  readonly backLink = input<string>();
}
