import { Directive, TemplateRef, ViewContainerRef, effect, inject, input } from '@angular/core';
import { SessionStore } from '@cave/core';
import type { Permission } from '@cave/domain';

/** Renders its content only when the user holds the permission: `*cdvCan="permissions.saleCancel"`. */
@Directive({ selector: '[cdvCan]' })
export class CanDirective {
  readonly cdvCan = input.required<Permission | undefined>();

  constructor() {
    const session = inject(SessionStore);
    const template = inject(TemplateRef);
    const container = inject(ViewContainerRef);
    effect(() => {
      container.clear();
      if (session.can(this.cdvCan())) {
        container.createEmbeddedView(template);
      }
    });
  }
}
