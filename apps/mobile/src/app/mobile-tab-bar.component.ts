import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { IonLabel, IonTabBar, IonTabButton } from '@ionic/angular';
import { MORE_TAB, type Tab } from './tabs';

@Component({
  selector: 'cdv-mobile-tab-bar',
  imports: [MatIconModule, IonLabel, IonTabBar, IonTabButton],
  template: `
    <ion-tab-bar [selectedTab]="selected()">
      @for (tab of tabs(); track tab.path) {
        <ion-tab-button [tab]="tab.path" (click)="open(tab)">
          <mat-icon aria-hidden="true">{{ tab.icon }}</mat-icon>
          <ion-label>{{ tab.label }}</ion-label>
        </ion-tab-button>
      }
    </ion-tab-bar>
  `,
})
export class MobileTabBarComponent {
  private readonly router = inject(Router);
  readonly tabs = input.required<readonly Tab[]>();
  readonly activePath = input<string>();
  /** Screens without a tab of their own were opened from "More". */
  protected readonly selected = computed(
    () => this.tabs().find(({ path }) => path === this.activePath())?.path ?? MORE_TAB.path,
  );

  protected open(tab: Tab): void {
    void this.router.navigateByUrl(tab.path);
  }
}
