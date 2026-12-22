import { Component, input, output } from '@angular/core';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { PAGE_SIZES } from '@cave/core';

@Component({
  selector: 'cdv-pagination',
  imports: [MatPaginatorModule],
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
