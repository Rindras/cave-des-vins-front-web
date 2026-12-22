import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { IonContent, IonFooter, IonHeader, IonProgressBar, IonTitle, IonToolbar } from '@ionic/angular';
import { SyncStatusComponent } from '@cave/shared';
import { ShellStore } from '@cave/shell';
import { MobileTabBarComponent } from './mobile-tab-bar.component';
import { tabsFor } from './tabs';

@Component({
  selector: 'cdv-mobile-layout',
  imports: [
    RouterLink,
    RouterOutlet,
    IonContent,
    IonFooter,
    IonHeader,
    IonProgressBar,
    IonTitle,
    IonToolbar,
    MobileTabBarComponent,
    SyncStatusComponent,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ shell.active()?.label ?? 'La Cave des Vins' }}</ion-title>
        <a slot="end" routerLink="/sync">
          <cdv-sync-status [state]="shell.syncState()" [pending]="shell.pendingCount()" />
        </a>
        @if (shell.loading()) {
          <ion-progress-bar type="indeterminate" />
        }
      </ion-toolbar>
    </ion-header>
    <ion-content><router-outlet /></ion-content>
    <ion-footer><cdv-mobile-tab-bar [tabs]="tabs()" [activePath]="shell.active()?.path" /></ion-footer>
  `,
  styles: `
    :host {
      --app-chrome: 160px;
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
    }
    ion-content {
      flex: 1;
      --background: var(--color-background);
      --padding-top: var(--spacing-md);
      --padding-bottom: var(--spacing-md);
      --padding-start: var(--spacing-md);
      --padding-end: var(--spacing-md);
    }
    a {
      padding-inline-end: var(--spacing-md);
      text-decoration: none;
    }
  `,
})
export class MobileLayoutComponent {
  protected readonly shell = inject(ShellStore);
  protected readonly tabs = computed(() => tabsFor(this.shell.navigation()));
}
