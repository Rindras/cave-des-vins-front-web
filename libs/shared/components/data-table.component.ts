import { Component, computed, inject, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { SessionStore } from '@cave/core';
import type { Identifiable, Permission } from '@cave/domain';
import { ValuePipe } from '../pipes';
import type { ValueFormat } from '../utilities';
import { StatusBadgeComponent } from './status-badge.component';

export interface ColumnDef<T> {
  readonly key: string;
  readonly label: string;
  readonly format?: ValueFormat;
  /** Defaults to the property named by `key`. */
  readonly value?: (row: T) => unknown;
  readonly sortable?: boolean;
  readonly permission?: Permission;
}

/** Button at the end of each row. */
export interface RowAction {
  readonly label: string;
  readonly disabled?: boolean;
}

export function columnValue<T>(column: ColumnDef<T>, row: T): unknown {
  return column.value ? column.value(row) : (row as Record<string, unknown>)[column.key];
}

/** Table on large screens, list of cards on phones. */
@Component({
  selector: 'cdv-data-table',
  imports: [MatButtonModule, MatIconModule, StatusBadgeComponent, ValuePipe],
  templateUrl: './data-table.component.html',
  styleUrl: './data-table.component.scss',
})
export class DataTableComponent<T extends Identifiable> {
  private readonly session = inject(SessionStore);

  readonly columns = input.required<readonly ColumnDef<T>[]>();
  readonly rows = input.required<readonly T[]>();
  readonly caption = input.required<string>();
  /** Spring syntax: `name,asc`. */
  readonly sort = input<string>();
  readonly clickable = input(false);
  readonly action = input<RowAction>();

  readonly sortChange = output<string>();
  readonly rowClick = output<T>();
  readonly actionClick = output<T>();

  protected readonly visibleColumns = computed(() =>
    this.columns().filter(({ permission }) => this.session.can(permission)),
  );
  protected readonly valueOf = columnValue;

  protected isNumeric({ format }: ColumnDef<T>): boolean {
    return format === 'money' || format === 'number' || format === 'percent';
  }

  protected ariaSort(column: ColumnDef<T>): 'ascending' | 'descending' | null {
    const [key, direction] = this.sort()?.split(',') ?? [];
    return key === column.key ? (direction === 'desc' ? 'descending' : 'ascending') : null;
  }

  protected toggleSort(column: ColumnDef<T>): void {
    const direction = this.ariaSort(column) === 'ascending' ? 'desc' : 'asc';
    this.sortChange.emit(`${column.key},${direction}`);
  }

  protected open(row: T): void {
    if (this.clickable()) {
      this.rowClick.emit(row);
    }
  }
}
