import { Component, DestroyRef, type OnInit, inject, input, output } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { debounceTime } from 'rxjs';
import { type FieldDef, FormFieldsComponent, type Option, buildForm, readForm } from '../forms';

@Component({
  selector: 'cdv-filter-panel',
  imports: [MatButtonModule, FormFieldsComponent],
  template: `
    <cdv-form-fields [fields]="fields()" [form]="form" [options]="options()" />
    <button matButton type="button" (click)="form.reset()" i18n>Clear filters</button>
  `,
  styles: `
    :host {
      display: block;
    }
  `,
})
export class FilterPanelComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  readonly fields = input.required<readonly FieldDef[]>();
  readonly options = input<Readonly<Record<string, readonly Option[]>>>({});
  readonly filtersChange = output<Record<string, unknown>>();
  protected form: FormGroup = new FormGroup({});

  ngOnInit(): void {
    this.form = buildForm(this.fields());
    this.form.valueChanges
      .pipe(debounceTime(150), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.filtersChange.emit(readForm(this.fields(), this.form)));
  }
}
