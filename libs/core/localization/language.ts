/** Languages of the interface, named in their own language. */
export const LANGUAGES = [
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
] as const;
export type Language = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'cave-des-vins.language';

/** The person's choice on this device, or the device's own language. English when neither is available. */
export function preferredLanguage(): Language {
  return known(storedLanguage()) ?? known(navigator.language) ?? 'en';
}

export function rememberLanguage(language: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Storage can be blocked: the device's language is used again next time.
  }
}

/** Language the texts were loaded in, which does not change while the application runs. */
export function loadedLanguage(): Language {
  return known(document.documentElement.lang) ?? 'en';
}

function storedLanguage(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function known(tag: string | null): Language | undefined {
  return LANGUAGES.find(({ code }) => code === tag?.slice(0, 2).toLowerCase())?.code;
}
