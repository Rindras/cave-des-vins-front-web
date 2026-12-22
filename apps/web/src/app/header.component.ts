import { Component, inject, input, output } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { PERMISSIONS } from '@cave/domain';
import { CanDirective, SearchInputComponent, SyncStatusComponent, ValuePipe } from '@cave/shared';
import { ShellStore } from '@cave/shell';

@Component({
  selector: 'cdv-header',
  imports: [
    RouterLink,
    MatBadgeModule,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    CanDirective,
    SearchInputComponent,
    SyncStatusComponent,
    ValuePipe,
  ],
  templateUrl: './header.component.html',
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  readonly showMenu = input(false);
  readonly menuToggled = output();
  protected readonly shell = inject(ShellStore);
  private readonly router = inject(Router);
  protected readonly permissions = PERMISSIONS;

  protected search(term: string): void {
    void this.router.navigate(['/products'], { queryParams: { search: term.trim() || null } });
  }
}
