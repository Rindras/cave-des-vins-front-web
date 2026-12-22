import { FormControl, FormGroup, type ValidatorFn, Validators } from '@angular/forms';
import type { Permission } from '@cave/domain';
import { integerValidator, notBlankValidator } from '../validators';

export interface Option {
  readonly value: string;
  readonly label: string;
}

export type FieldType =
  | 'text'
  | 'textarea'
  | 'email'
  | 'tel'
  | 'password'
  | 'number'
  | 'money'
  | 'percent'
  | 'date'
  | 'month'
  | 'select'
  | 'multiselect'
  | 'checkbox'
  | 'file';

export interface FieldDef {
  readonly key: string;
  readonly label: string;
  readonly type: FieldType;
  readonly required?: boolean;
  readonly min?: number;
  readonly max?: number;
  readonly minLength?: number;
  readonly hint?: string;
  readonly options?: readonly Option[];
  /** Backend list that provides the options, resolved by the page. */
  readonly optionsFrom?: { readonly path: string; readonly label: string };
  readonly defaultValue?: unknown;
  readonly createOnly?: boolean;
  readonly permission?: Permission;
  readonly accept?: readonly string[];
}

const NUMERIC: readonly FieldType[] = ['number', 'money', 'percent'];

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
