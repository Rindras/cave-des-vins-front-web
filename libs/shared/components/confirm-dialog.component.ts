import { Component, inject } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { FormFieldsComponent, buildForm, readForm } from '../forms';
import type { ConfirmDialogData } from './confirm.service';

@Component({
  selector: 'cdv-confirm-dialog',
  imports: [ReactiveFormsModule, MatButtonModule, MatDialogModule, FormFieldsComponent],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form [formGroup]="form" (ngSubmit)="confirm()">
      <mat-dialog-content>
        @if (data.message) {
          <p>{{ data.message }}</p>
        }
        <cdv-form-fields [fields]="fields" [form]="form" [options]="data.options ?? {}" />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button matButton type="button" mat-dialog-close i18n>Back</button>
        <button matButton="filled" type="submit">{{ data.confirmLabel ?? defaultLabel }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    mat-dialog-content {
      padding-top: var(--spacing-sm) !important;
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
  private readonly dialog =
    inject<MatDialogRef<ConfirmDialogComponent, Record<string, unknown>>>(MatDialogRef);
  protected readonly fields = this.data.fields ?? [];
  protected readonly form = buildForm(this.fields);
  protected readonly defaultLabel = $localize`Confirm`;

  protected confirm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.dialog.close(readForm(this.fields, this.form));
  }
}
