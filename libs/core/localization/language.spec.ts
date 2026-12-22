import { TestBed } from '@angular/core/testing';
import { provideTesting } from '@cave/testing';
import { RestartService } from '../platform';
import { LanguageService } from './language.service';
import { preferredLanguage, rememberLanguage } from './language';

describe('language', () => {
  const device = (language: string) => vi.spyOn(navigator, 'language', 'get').mockReturnValue(language);
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('follows the device until someone chooses', () => {
    device('fr-MG');
    expect(preferredLanguage()).toBe('fr');
    device('de-DE');
    expect(preferredLanguage()).toBe('en');
    rememberLanguage('fr');
    expect(preferredLanguage()).toBe('fr');
  });

  it('still starts when the storage is blocked', () => {
    device('fr-FR');
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Blocked');
    });
    expect(preferredLanguage()).toBe('fr');
  });

  it('remembers the choice, then restarts the application', async () => {
    TestBed.configureTestingModule({ providers: provideTesting() });
    const restart = vi.spyOn(TestBed.inject(RestartService), 'restart').mockResolvedValue();
    await TestBed.inject(LanguageService).change('fr');
    expect(preferredLanguage()).toBe('fr');
    expect(restart).toHaveBeenCalledOnce();
  });
});
