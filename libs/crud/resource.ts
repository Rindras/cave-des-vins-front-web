import type { ValidatorFn } from '@angular/forms';
import type { Identifiable, Permission } from '@cave/domain';
import type { ColumnDef, FieldDef } from '@cave/shared';

/** Button shown on a record's page. It sends its fields to `{endpoint}/{id}/{path}`. */
export interface ResourceAction<T> {
  readonly label: string;
  readonly icon: string;
  readonly path: string;
  /** Record the action applies to, when it is not this one. */
  readonly target?: (row: T) => string;
  /** `POST` by default. */
  readonly method?: 'post' | 'put' | 'patch';
  /** Sent with the fields. */
  readonly body?: Readonly<Record<string, unknown>>;
  readonly permission: Permission;
  readonly visible?: (row: T) => boolean;
  readonly confirm: string | ((row: T) => string);
  /** A function when they depend on the record, such as a maximum. */
  readonly fields?: readonly FieldDef[] | ((row: T) => readonly FieldDef[]);
}

/** One document kept with the record. It is sent to `{endpoint}/{id}/attachment`. */
export interface ResourceDocument<T> {
  /** Address of the current document. */
  readonly current: (row: T) => string | undefined;
  readonly permission: Permission;
  readonly visible?: (row: T) => boolean;
}

/** Navigation to a dedicated screen, relative to the record's page. */
export interface ResourceLink<T> {
  readonly label: string;
  readonly icon: string;
  readonly route: string;
  readonly permission: Permission;
  readonly visible?: (row: T) => boolean;
}

export interface DetailSection<T> {
  readonly title: string;
  readonly permission?: Permission;
  readonly rows: readonly ColumnDef<T>[];
}

/** Table on a record's page, either embedded in the record or loaded from the backend. */
export interface RelatedList<T> {
  readonly title: string;
  readonly permission?: Permission;
  // Each list has its own row type, which the page only passes through to its columns.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readonly columns: readonly ColumnDef<any>[];
  readonly path?: (row: T) => string;
  readonly rows?: (row: T) => readonly Identifiable[];
  /** Said when there is no row. */
  readonly empty?: string;
}

export interface ResourceForm<T> {
  readonly fields: readonly FieldDef[];
  /** Where new records are sent, when it is not the list itself. */
  readonly createPath?: string;
  readonly createPermission: Permission;
  /** Defaults to `createPermission`; `null` makes existing records read-only. */
  readonly updatePermission?: Permission | null;
  readonly editable?: (row: T) => boolean;
  readonly validators?: readonly ValidatorFn[];
}

/** Everything the generic list, details and form pages need to know about a business resource. */
export interface ResourceDefinition<T extends Identifiable = Identifiable> {
  readonly endpoint: string;
  readonly title: string;
  readonly singular: string;
  readonly columns: readonly ColumnDef<T>[];
  readonly searchable?: boolean;
  readonly defaultSort?: string;
  readonly filters?: readonly FieldDef[];
  readonly form?: ResourceForm<T>;
  readonly createLabel?: string;
  /** Dedicated creation screen, when a simple form is not enough. */
  readonly createLink?: { readonly route: string; readonly permission: Permission };
  readonly sections?: readonly DetailSection<T>[];
  readonly related?: readonly RelatedList<T>[];
  readonly actions?: readonly ResourceAction<T>[];
  readonly links?: readonly ResourceLink<T>[];
  readonly document?: ResourceDocument<T>;
  readonly heading?: (row: T) => string;
  /** Changes products or stock, which are then synchronized without waiting. */
  readonly affectsCatalogue?: boolean;
}

export const DATE_RANGE_FILTERS: readonly FieldDef[] = [
  { key: 'from', label: $localize`From`, type: 'date' },
  { key: 'to', label: $localize`To`, type: 'date' },
];

export function hasDetails(definition: ResourceDefinition): boolean {
  return Boolean(definition.sections ?? definition.related);
}
