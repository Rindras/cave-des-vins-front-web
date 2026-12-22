import { Component, input, output } from '@angular/core';
import { MatPaginatorIntl, MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { PAGE_SIZES } from '@cave/core';
import { PaginatorLabels } from './paginator-labels';

@Component({
  selector: 'cdv-pagination',
  imports: [MatPaginatorModule],
  providers: [{ provide: MatPaginatorIntl, useClass: PaginatorLabels }],
  template: `
    <mat-paginator
      [length]="total()"
      [pageIndex]="page()"
      [pageSize]="size()"
      [pageSizeOptions]="sizes"
      (page)="changed.emit($event)"
    />
  `,
})
export class PaginationComponent {
  readonly total = input.required<number>();
  readonly page = input.required<number>();
  readonly size = input.required<number>();
  readonly changed = output<PageEvent>();
  protected readonly sizes = [...PAGE_SIZES];
}
