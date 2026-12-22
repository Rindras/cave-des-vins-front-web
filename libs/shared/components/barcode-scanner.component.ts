import { Component, inject, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { BarcodeScanner } from '@cave/core';

/** Camera scanning; renders nothing on platforms without a scanner. */
@Component({
  selector: 'cdv-barcode-scanner',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (scanner.supported) {
      <button matButton="tonal" type="button" [disabled]="busy()" (click)="scan()">
        <mat-icon>qr_code_scanner</mat-icon><ng-container i18n>Scan</ng-container>
      </button>
    }
  `,
})
export class BarcodeScannerComponent {
  protected readonly scanner = inject(BarcodeScanner);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly busy = signal(false);
  readonly scanned = output<string>();

  protected async scan(): Promise<void> {
    this.busy.set(true);
    try {
      const code = await this.scanner.scan();
      if (code) {
        this.scanned.emit(code);
      }
    } catch {
      this.snackBar.open($localize`The camera cannot be used. Check the camera permission.`);
    } finally {
      this.busy.set(false);
    }
  }
}
