import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { IonItem, IonLabel, IonList } from '@ionic/angular';
import { ShellStore } from '@cave/shell';
import { moreItems } from './tabs';

@Component({
  selector: 'cdv-more-page',
  imports: [RouterLink, MatIconModule, IonItem, IonLabel, IonList],
  template: `
    <p>
      <strong>{{ shell.user()?.fullName }}</strong>
    </p>
    <ion-list [inset]="true">
      @for (item of items(); track item.path) {
        <ion-item [button]="true" [detail]="true" [routerLink]="item.path">
          <mat-icon slot="start" aria-hidden="true">{{ item.icon }}</mat-icon>
          <ion-label>{{ item.label }}</ion-label>
        </ion-item>
      }
      @for (language of shell.otherLanguages; track language.code) {
        <ion-item [button]="true" [attr.lang]="language.code" (click)="shell.changeLanguage(language)">
          <mat-icon slot="start" aria-hidden="true">language</mat-icon>
          <ion-label>{{ language.name }}</ion-label>
        </ion-item>
      }
      <ion-item [button]="true" (click)="shell.logout()">
        <mat-icon slot="start" aria-hidden="true">logout</mat-icon>
        <ion-label i18n>Sign out</ion-label>
      </ion-item>
    </ion-list>
  `,
})
export class MorePage {
  protected readonly shell = inject(ShellStore);
  protected readonly items = computed(() => moreItems(this.shell.navigation()));
}
