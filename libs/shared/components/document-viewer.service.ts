import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { saveBlob } from '../utilities';
import type { ImageDialogData } from './image-dialog.component';

@Injectable({ providedIn: 'root' })
export class DocumentViewer {
  private readonly dialog = inject(MatDialog);

  /** Shows a photo; any other document is downloaded. */
  async open(content: Blob, fileName: string): Promise<void> {
    if (!content.type.startsWith('image/')) {
      saveBlob(content, fileName);
      return;
    }
    const { ImageDialogComponent } = await import('./image-dialog.component');
    const data: ImageDialogData = { image: content, fileName };
    this.dialog.open(ImageDialogComponent, { data, maxWidth: '95vw' });
  }
}
