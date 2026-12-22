import { loadTranslations } from '@angular/localize';
import { preferredLanguage } from './language';
import french from './fr.json';

/**
 * Runs before the application, as a polyfill: `$localize` texts are read once, when each file is
 * evaluated. The French texts are part of the application, so they are available offline.
 */
const language = preferredLanguage();
document.documentElement.lang = language;
if (language === 'fr') {
  loadTranslations(french);
}
