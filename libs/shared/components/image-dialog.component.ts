import { Component, DestroyRef, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { saveBlob } from '../utilities';

export interface ImageDialogData {
  readonly image: Blob;
  readonly fileName: string;
}

/** Shows a photo inside the application, because a phone has no other window to open it in. */
@Component({
  selector: 'cdv-image-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title i18n>Bill or receipt</h2>
    <mat-dialog-content>
      <img [src]="address" [alt]="data.fileName" />
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button matButton type="button" (click)="save()" i18n>Download</button>
      <button matButton="filled" type="button" mat-dialog-close i18n>Close</button>
    </mat-dialog-actions>
  `,
  styles: `
    img {
      display: block;
      max-width: 100%;
      margin: auto;
    }
  `,
})
export class ImageDialogComponent {
  protected readonly data = inject<ImageDialogData>(MAT_DIALOG_DATA);
  protected readonly address = URL.createObjectURL(this.data.image);

  constructor() {
    inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(this.address));
  }

  protected save(): void {
    saveBlob(this.data.image, this.data.fileName);
  }
}
