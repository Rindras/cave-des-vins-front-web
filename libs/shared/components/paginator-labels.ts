import { Injectable } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';

/** Angular Material's own texts are not part of the application's translations. */
@Injectable()
export class PaginatorLabels extends MatPaginatorIntl {
  override itemsPerPageLabel = $localize`Items per page:`;
  override nextPageLabel = $localize`Next page`;
  override previousPageLabel = $localize`Previous page`;
  override getRangeLabel = (page: number, size: number, total: number): string => {
    const first = Math.min(page * size + 1, total);
    const last = Math.min((page + 1) * size, total);
    return $localize`${first}:first: – ${last}:last: of ${total}:total:`;
  };
}
