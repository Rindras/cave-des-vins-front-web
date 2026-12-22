import { DOCUMENT, Injectable, inject } from '@angular/core';
import { LANGUAGES, type Language, loadedLanguage, rememberLanguage } from './language';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);

  readonly languages = LANGUAGES;
  readonly current = loadedLanguage();

  /** Texts are read when the application starts, so it has to start again. Works offline. */
  change(language: Language): void {
    rememberLanguage(language);
    this.document.location.reload();
  }
}
