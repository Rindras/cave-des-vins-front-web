import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { EmptyStateComponent } from '@cave/shared';

@Component({
  selector: 'cdv-message-page',
  imports: [RouterLink, MatButtonModule, EmptyStateComponent],
  template: `
    <cdv-empty-state [message]="message()" [icon]="icon()">
      <a matButton="filled" routerLink="/dashboard" i18n>Go to the dashboard</a>
    </cdv-empty-state>
  `,
})
export class MessagePage {
  readonly message = input.required<string>();
  readonly icon = input.required<string>();
}
