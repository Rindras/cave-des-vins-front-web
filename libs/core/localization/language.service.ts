import { Injectable, inject } from '@angular/core';
import { RestartService } from '../platform';
import { LANGUAGES, type Language, loadedLanguage, rememberLanguage } from './language';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly restart = inject(RestartService);

  readonly languages = LANGUAGES;
  readonly current = loadedLanguage();

  /** Texts are read when the application starts, so it has to start again. Works offline. */
  change(language: Language): Promise<void> {
    rememberLanguage(language);
    return this.restart.restart();
  }
}
