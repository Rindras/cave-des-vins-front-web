import { Injectable, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import type { FieldDef, Option } from '../forms';

export interface ConfirmDialogData {
  readonly title: string;
  readonly message?: string;
  readonly confirmLabel?: string;
  /** Extra information to collect, such as a cancellation reason. */
  readonly fields?: readonly FieldDef[];
  readonly options?: Readonly<Record<string, readonly Option[]>>;
}

@Injectable({ providedIn: 'root' })
export class ConfirmService {
  private readonly dialog = inject(MatDialog);

  /** Resolves with the collected values, or `null` when the user backs out. */
  async ask(data: ConfirmDialogData): Promise<Record<string, unknown> | null> {
    // Loaded on demand: the dialog brings every form control with it.
    const { ConfirmDialogComponent } = await import('./confirm-dialog.component');
    const reference = this.dialog.open<unknown, ConfirmDialogData, Record<string, unknown>>(
      ConfirmDialogComponent,
      { data, width: '480px' },
    );
    return (await firstValueFrom(reference.afterClosed())) ?? null;
  }
}
