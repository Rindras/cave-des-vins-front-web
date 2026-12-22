import { Injectable, inject, signal } from '@angular/core';
import type { FormGroup } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { type AppError, Clock, toAppError } from '@cave/core';
import { type Observable, firstValueFrom } from 'rxjs';

/**
 * Guards one screen's submissions: ignores double clicks and reuses the idempotency key while the
 * outcome is unknown, so repeating a request after a connection loss cannot apply it twice.
 */
@Injectable()
export class Submission {
  private readonly clock = inject(Clock);
  private readonly snackBar = inject(MatSnackBar);
  private key = this.clock.uuid();
  private lastBody = '';
  private readonly state = signal(false);

  readonly busy = this.state.asReadonly();

  /** Resolves with the response, or `null` when the request was ignored or failed. */
  async send<T>(
    body: unknown,
    request: (idempotencyKey: string) => Observable<T>,
    options: { readonly form?: FormGroup; readonly success?: string } = {},
  ): Promise<{ readonly value: T } | null> {
    if (this.state()) {
      return null;
    }
    const serialized = JSON.stringify(body);
    if (serialized !== this.lastBody) {
      this.key = this.clock.uuid();
      this.lastBody = serialized;
    }
    this.state.set(true);
    try {
      const value = await firstValueFrom(request(this.key), { defaultValue: undefined as T });
      this.lastBody = '';
      if (options.success) {
        this.snackBar.open(options.success);
      }
      return { value };
    } catch (error) {
      const appError = toAppError(error);
      if (!appError.transient) {
        this.lastBody = '';
      }
      this.show(appError, options.form);
      return null;
    } finally {
      this.state.set(false);
    }
  }

  private show(error: AppError, form?: FormGroup): void {
    for (const [field, message] of Object.entries(error.fieldErrors)) {
      const control = form?.get(field);
      control?.setErrors({ server: message });
      control?.markAsTouched();
    }
    this.snackBar.open(error.message, $localize`Close`, { duration: 8000 });
  }
}
