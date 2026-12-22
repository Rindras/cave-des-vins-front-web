import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AuthService, LanguageService, NetworkMonitor, OfflineVaultService, toAppError } from '@cave/core';

@Component({
  selector: 'cdv-login-page',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
  ],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  readonly returnUrl = input<string>();

  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly offlineVault = inject(OfflineVaultService);
  protected readonly language = inject(LanguageService);
  protected readonly online = inject(NetworkMonitor).online;

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', Validators.required],
    password: ['', Validators.required],
    rememberDevice: true,
  });
  protected readonly passwordVisible = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly offlineAvailable = signal(false);

  constructor() {
    void this.offlineVault.available().then((available) => this.offlineAvailable.set(available));
  }

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    const { username, password, rememberDevice } = this.form.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.login({ username: username.trim(), password }, rememberDevice);
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()));
    } catch (error) {
      const { kind, message } = toAppError(error);
      this.error.set(
        kind === 'authentication' && this.online() ? $localize`Wrong username or password.` : message,
      );
    } finally {
      this.busy.set(false);
    }
  }
}

/** Only paths inside the application, so a crafted link cannot redirect elsewhere. */
function safeReturnUrl(url: string | undefined): string {
  return url?.startsWith('/') && !url.startsWith('//') ? url : '/';
}
