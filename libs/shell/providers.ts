import {
  type EnvironmentProviders,
  inject,
  makeEnvironmentProviders,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MAT_SNACK_BAR_DEFAULT_OPTIONS } from '@angular/material/snack-bar';
import { type Routes, provideRouter, withComponentInputBinding } from '@angular/router';
import { type AppConfig, provideCore } from '@cave/core';
import { AppStartupService } from '@cave/state';

/** Everything the web and mobile applications have in common. */
export function provideShell(config: AppConfig, routes: Routes): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideBrowserGlobalErrorListeners(),
    provideCore(config),
    provideRouter(routes, withComponentInputBinding()),
    provideAppInitializer(() => inject(AppStartupService).start()),
    { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
    { provide: MAT_SNACK_BAR_DEFAULT_OPTIONS, useValue: { duration: 4000 } },
  ]);
}
