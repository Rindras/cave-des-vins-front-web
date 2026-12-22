import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet } from '@angular/router';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { BREAKPOINTS } from '@cave/shared';
import { ShellStore } from '@cave/shell';
import { map } from 'rxjs';
import { HeaderComponent } from './header.component';
import { SidebarComponent } from './sidebar.component';

@Component({
  selector: 'cdv-layout',
  imports: [RouterOutlet, MatProgressBarModule, MatSidenavModule, HeaderComponent, SidebarComponent],
  template: `
    <mat-sidenav-container>
      <mat-sidenav #sidenav [mode]="compact() ? 'over' : 'side'" [opened]="!compact()">
        <cdv-sidebar
          [items]="shell.navigation()"
          [active]="shell.active()"
          (navigated)="compact() && sidenav.close()"
        />
      </mat-sidenav>
      <mat-sidenav-content>
        <cdv-header (menuToggled)="sidenav.toggle()" [showMenu]="compact()" />
        <div class="progress">
          @if (shell.loading()) {
            <mat-progress-bar mode="indeterminate" />
          }
        </div>
        <main id="content" tabindex="-1"><router-outlet /></main>
      </mat-sidenav-content>
    </mat-sidenav-container>
  `,
  styles: `
    mat-sidenav-container {
      height: 100dvh;
      background: var(--color-background);
    }
    mat-sidenav {
      width: 248px;
      border-right: 1px solid var(--color-border);
      border-radius: 0;
    }
    .progress {
      height: 4px;
    }
    main {
      max-width: 1500px;
      margin: 0 auto;
      padding: var(--spacing-md);
      outline: none;
    }
  `,
})
export class LayoutComponent {
  protected readonly shell = inject(ShellStore);
  protected readonly compact = toSignal(
    inject(BreakpointObserver)
      .observe(BREAKPOINTS.belowDesktop)
      .pipe(map(({ matches }) => matches)),
    { initialValue: false },
  );
}
