import { FormControl, FormGroup, type ValidatorFn, Validators } from '@angular/forms';
import type { Permission } from '@cave/domain';
import { integerValidator, notBlankValidator, webAddressValidator } from '../validators';

export interface Option {
  readonly value: string;
  readonly label: string;
}

export type FieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'tel'
  | 'url'
  | 'password'
  | 'number'
  | 'money'
  | 'percent'
  | 'date'
  | 'month'
  | 'select'
  | 'multiselect'
  | 'checkbox';

export interface FieldDef {
  readonly key: string;
  readonly label: string;
  readonly type: FieldType;
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly minLength?: number;
  /** Size of the column in the backend, which fails without a clear message beyond it. */
  readonly maxLength?: number;
  readonly hint?: string;
  readonly options?: readonly Option[];
  /** Backend list that provides the options, resolved by the page. */
  readonly optionsFrom?: {
    readonly path: string;
    readonly label: string;
    /** Property sent to the backend; the identifier by default. */
    readonly value?: string;
    /** The label is a backend code to put into words. */
    readonly code?: boolean;
  };
  readonly defaultValue?: unknown;
  readonly createOnly?: boolean;
  readonly updateOnly?: boolean;
  /** Shown when a record is edited, but cannot be changed any more. */
  readonly fixedAfterCreation?: boolean;
  /** Unique in the database, where several records cannot all be empty: it cannot be erased. */
  readonly unique?: boolean;
  readonly permission?: Permission;
}

const NUMERIC: readonly FieldType[] = ['number', 'money', 'percent'];
const ERASABLE: readonly FieldType[] = ['text', 'textarea', 'tel', 'url', 'email'];

export function buildForm(
  fields: readonly FieldDef[],
  value: Readonly<Record<string, unknown>> = {},
  validators: readonly ValidatorFn[] = [],
): FormGroup<Record<string, FormControl<unknown>>> {
  const controls = Object.fromEntries(
    fields.map((field) => [
      field.key,
      new FormControl<unknown>(toControlValue(field, value[field.key]), validatorsFor(field)),
    ]),
  );
  return new FormGroup(controls, [...validators]);
}

/** Trims text, turns numeric inputs into numbers and empty optional values into `null`. */
export function readForm(fields: readonly FieldDef[], form: FormGroup): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((field) => [field.key, fromControlValue(field, form.get(field.key)?.value)]),
  );
}

function validatorsFor(field: FieldDef): ValidatorFn[] {
  const validators: ValidatorFn[] = [];
  if (field.required) {
    validators.push(Validators.required, notBlankValidator);
  }
  if (field.type === 'email') {
    validators.push(Validators.email);
  }
  if (field.type === 'url') {
    validators.push(webAddressValidator);
  }
  if (field.type === 'money' || field.type === 'number') {
    validators.push(integerValidator);
  }
  if (NUMERIC.includes(field.type)) {
    validators.push(Validators.min(field.min ?? 0));
  }
  if (field.type === 'percent') {
    validators.push(Validators.max(100));
  }
  if (field.max !== undefined) {
    validators.push(Validators.max(field.max));
  }
  if (field.minLength) {
    validators.push(Validators.minLength(field.minLength));
  }
  if (field.maxLength) {
    validators.push(Validators.maxLength(field.maxLength));
  }
  return validators;
}

/** Percentages travel as basis points and are edited as percentages. */
function toControlValue(field: FieldDef, value: unknown): unknown {
  if (value === undefined || value === null) {
    return (
      field.defaultValue ?? (field.type === 'checkbox' ? false : field.type === 'multiselect' ? [] : null)
    );
  }
  return field.type === 'percent' ? Number(value) / 100 : value;
}

function fromControlValue(field: FieldDef, value: unknown): unknown {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  if (field.type === 'percent') {
    return Math.round(Number(value) * 100);
  }
  if (NUMERIC.includes(field.type)) {
    return Number(value);
  }
  return typeof value === 'string' && field.type !== 'password' ? value.trim() : value;
}

export interface FormChanges {
  readonly body: Readonly<Record<string, unknown>>;
  /** Fields that were emptied although the backend has no way to erase them. */
  readonly notErasable: readonly string[];
}

/**
 * Only what the user changed. The backend reads `null` as "leave as it is", and records a price
 * change whenever it receives a price, even the same one.
 */
export function readChanges(
  fields: readonly FieldDef[],
  form: FormGroup,
  original: Readonly<Record<string, unknown>>,
): FormChanges {
  const values = readForm(fields, form);
  const changed = fields.filter(
    ({ key }) =>
      JSON.stringify(values[key]) !== JSON.stringify(original[key] === '' ? null : (original[key] ?? null)),
  );
  const erased = (field: FieldDef) => values[field.key] === null;
  return {
    body: Object.fromEntries(changed.map((field) => [field.key, erased(field) ? '' : values[field.key]])),
    notErasable: changed
      .filter((field) => erased(field) && (field.unique || !ERASABLE.includes(field.type)))
      .map(({ key }) => key),
  };
}
