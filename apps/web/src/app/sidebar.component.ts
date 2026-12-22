import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import type { NavigationItem } from '@cave/shell';

@Component({
  selector: 'cdv-sidebar',
  imports: [RouterLink, MatIconModule],
  template: `
    <a class="brand" routerLink="/dashboard">
      <mat-icon aria-hidden="true">wine_bar</mat-icon>
      <!-- eslint-disable-next-line @angular-eslint/template/i18n -->
      La Cave des Vins
    </a>
    <nav aria-label="Main menu" i18n-aria-label>
      @for (item of items(); track item.path) {
        <a
          [routerLink]="item.path"
          [class.active]="item === active()"
          [attr.aria-current]="item === active() ? 'page' : null"
          (click)="navigated.emit()"
        >
          <mat-icon aria-hidden="true">{{ item.icon }}</mat-icon>{{ item.label }}
        </a>
      }
    </nav>
  `,
  styles: `
    a {
      display: flex;
      gap: 12px;
      align-items: center;
      color: inherit;
      text-decoration: none;
    }
    .brand {
      padding: var(--spacing-md);
      color: var(--color-primary);
      font-size: 1.1rem;
      font-weight: 700;
    }
    nav {
      display: grid;
      gap: 2px;
      padding: 0 var(--spacing-sm) var(--spacing-md);
    }
    nav a {
      min-height: 42px;
      padding: 0 12px;
      border-radius: 8px;
    }
    nav a:hover {
      background: var(--color-background);
    }
    nav a.active {
      color: var(--color-primary);
      background: var(--color-primary-soft);
      font-weight: 600;
    }
  `,
})
export class SidebarComponent {
  readonly items = input.required<readonly NavigationItem[]>();
  readonly active = input<NavigationItem>();
  readonly navigated = output();
}
