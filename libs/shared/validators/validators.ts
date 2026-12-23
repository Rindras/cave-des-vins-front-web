import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

export const integerValidator: ValidatorFn = ({ value }: AbstractControl): ValidationErrors | null =>
  isEmpty(value) || Number.isSafeInteger(Number(value)) ? null : { integer: true };

export const notBlankValidator: ValidatorFn = ({ value }: AbstractControl): ValidationErrors | null =>
  typeof value === 'string' && value.length > 0 && value.trim() === '' ? { required: true } : null;

export const isWebAddress = (value: unknown): value is string =>
  typeof value === 'string' && /^https?:\/\/\S+$/i.test(value.trim());

export const webAddressValidator: ValidatorFn = ({ value }: AbstractControl): ValidationErrors | null =>
  isEmpty(value) || isWebAddress(value) ? null : { webAddress: true };

/** ISO dates compare correctly as text. */
export function dateOrderValidator(startKey: string, endKey: string): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const start = group.get(startKey)?.value as string | null;
    const end = group.get(endKey)?.value as string | null;
    return start && end && end < start ? { dateOrder: { startKey, endKey } } : null;
  };
}

export function errorMessage(errors: ValidationErrors | null): string {
  if (!errors) {
    return '';
  }
  if (errors['server']) {
    return errors['server'] as string;
  }
  // Before `required`: a date that cannot be read counts as empty.
  if (errors['matDatepickerParse']) {
    return $localize`Enter a date that exists, or choose it in the calendar.`;
  }
  if (errors['required']) {
    return $localize`This field is required.`;
  }
  if (errors['email']) {
    return $localize`Enter a valid email address.`;
  }
  if (errors['webAddress']) {
    return $localize`Enter an address starting with https://`;
  }
  if (errors['min']) {
    return $localize`The minimum is ${(errors['min'] as { min: number }).min}:min:.`;
  }
  if (errors['max']) {
    return $localize`The maximum is ${(errors['max'] as { max: number }).max}:max:.`;
  }
  if (errors['integer']) {
    return $localize`Enter a whole number.`;
  }
  if (errors['minlength']) {
    return $localize`Enter at least ${(errors['minlength'] as { requiredLength: number }).requiredLength}:length: characters.`;
  }
  if (errors['maxlength']) {
    return $localize`Enter at most ${(errors['maxlength'] as { requiredLength: number }).requiredLength}:length: characters.`;
  }
  return $localize`This value is not valid.`;
}
