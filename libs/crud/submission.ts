import { Injectable, inject, signal } from '@angular/core';
import type { FormGroup } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { type AppError, toAppError } from '@cave/core';
import { type Observable, firstValueFrom } from 'rxjs';

/**
 * Guards one screen's submissions. The backend applies a repeated request a second time, so double
 * clicks are ignored, and a lost answer is reported as such instead of inviting to try again.
 */
@Injectable()
export class Submission {
  private readonly snackBar = inject(MatSnackBar);
  private readonly state = signal(false);

  readonly busy = this.state.asReadonly();

  /** Resolves with the response, or `null` when the request was ignored or failed. */
  async send<T>(
    request: () => Observable<T>,
    options: { readonly form?: FormGroup; readonly success?: string } = {},
  ): Promise<{ readonly value: T } | null> {
    if (this.state()) {
      return null;
    }
    this.state.set(true);
    try {
      const value = await firstValueFrom(request(), { defaultValue: undefined as T });
      if (options.success) {
        this.snackBar.open(options.success);
      }
      return { value };
    } catch (error) {
      this.show(toAppError(error), options.form);
      return null;
    } finally {
      this.state.set(false);
    }
  }

  /** Same for a request that changes nothing: a lost connection leaves no doubt behind. */
  async read<T>(request: () => Observable<T>): Promise<{ readonly value: T } | null> {
    if (this.state()) {
      return null;
    }
    this.state.set(true);
    try {
      return { value: await firstValueFrom(request()) };
    } catch (error) {
      this.snackBar.open(toAppError(error).message, $localize`Close`, { duration: 8_000 });
      return null;
    } finally {
      this.state.set(false);
    }
  }

  private show({ kind, message, fieldErrors }: AppError, form?: FormGroup): void {
    const others: string[] = [];
    for (const [field, text] of Object.entries(fieldErrors)) {
      const control = form?.get(field);
      if (control) {
        control.setErrors({ server: text });
        control.markAsTouched();
      } else {
        others.push(`${field}: ${text}`);
      }
    }
    const text =
      kind === 'network'
        ? $localize`The connection was lost before the server answered. It may have been saved: check the list before trying again.`
        : [message, ...others].join(' ');
    this.snackBar.open(text, $localize`Close`, { duration: kind === 'network' ? 20_000 : 8_000 });
  }
}
