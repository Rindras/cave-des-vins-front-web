import { Component, input } from '@angular/core';
import { type FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { CALENDAR_PROVIDERS, CalendarDirective, MonthCalendarDirective } from '../calendar';
import { errorMessage } from '../validators';
import type { FieldDef, FieldType, Option } from './field';

const INPUT_TYPES: Partial<Record<FieldType, string>> = { money: 'number', percent: 'number' };
const AUTOCOMPLETE: Partial<Record<FieldType, string>> = { password: 'new-password' };

/** Renders field definitions as a responsive, accessible reactive form section. */
@Component({
  selector: 'cdv-form-fields',
  imports: [
    ReactiveFormsModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    CalendarDirective,
    MonthCalendarDirective,
  ],
  providers: CALENDAR_PROVIDERS,
  templateUrl: './form-fields.component.html',
  styles: `
    .fields {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
      gap: var(--spacing-xs) var(--spacing-md);
    }
    .wide {
      grid-column: 1 / -1;
    }
  `,
})
export class FormFieldsComponent {
  readonly fields = input.required<readonly FieldDef[]>();
  readonly form = input.required<FormGroup>();
  /** Options loaded at runtime, by field key. */
  readonly options = input<Readonly<Record<string, readonly Option[]>>>({});
  readonly currency = input('Ar');

  protected readonly errorMessage = errorMessage;

  protected inputType(field: FieldDef): string {
    return INPUT_TYPES[field.type] ?? field.type;
  }

  protected inputMode(field: FieldDef): string | null {
    return this.inputType(field) === 'number' ? (field.type === 'percent' ? 'decimal' : 'numeric') : null;
  }

  protected autocomplete(field: FieldDef): string {
    return AUTOCOMPLETE[field.type] ?? 'off';
  }

  protected suffix(field: FieldDef): string {
    return field.type === 'money' ? this.currency() : field.type === 'percent' ? '%' : '';
  }

  protected optionsOf(field: FieldDef): readonly Option[] {
    return field.options ?? this.options()[field.key] ?? [];
  }
}
