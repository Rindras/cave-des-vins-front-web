import { Component, forwardRef, input, signal } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MAX_UPLOAD_BYTES } from '@cave/core';
import { fileError } from '../validators';

export interface UploadedFile {
  readonly fileName: string;
  readonly contentType: string;
  readonly contentBase64: string;
}

@Component({
  selector: 'cdv-file-upload',
  imports: [MatButtonModule, MatIconModule],
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => FileUploadComponent), multi: true },
  ],
  template: `
    <div class="row">
      <button matButton="outlined" type="button" [disabled]="disabled()" (click)="picker.click()">
        <mat-icon>attach_file</mat-icon>{{ label() }}
      </button>
      <span class="muted">{{ fileName() }}</span>
      @if (fileName()) {
        <button matIconButton type="button" (click)="clear(picker)" aria-label="Remove file" i18n-aria-label>
          <mat-icon>close</mat-icon>
        </button>
      }
    </div>
    <input
      #picker
      hidden
      type="file"
      [accept]="accept().join(',')"
      [attr.aria-label]="label()"
      (change)="select(picker)"
    />
    @if (error()) {
      <p class="error" role="alert">{{ error() }}</p>
    }
  `,
  styles: `
    .error {
      margin: var(--spacing-xs) 0 0;
      color: var(--color-danger);
    }
  `,
})
export class FileUploadComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly accept = input.required<readonly string[]>();

  protected readonly fileName = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly disabled = signal(false);
  private onChange: (value: UploadedFile | null) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: UploadedFile | null): void {
    this.fileName.set(value?.fileName ?? '');
  }
  registerOnChange(callback: (value: UploadedFile | null) => void): void {
    this.onChange = callback;
  }
  registerOnTouched(callback: () => void): void {
    this.onTouched = callback;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  protected async select(picker: HTMLInputElement): Promise<void> {
    const file = picker.files?.[0];
    this.onTouched();
    if (!file) {
      return;
    }
    const error = fileError(file, this.accept(), MAX_UPLOAD_BYTES);
    this.error.set(error);
    if (error) {
      picker.value = '';
      return;
    }
    const value = { fileName: file.name, contentType: file.type, contentBase64: await toBase64(file) };
    this.fileName.set(file.name);
    this.onChange(value);
  }

  protected clear(picker: HTMLInputElement): void {
    picker.value = '';
    this.fileName.set('');
    this.onChange(null);
  }
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('Unreadable file'));
    reader.readAsDataURL(file);
  });
}
