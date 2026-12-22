import { DOCUMENT, Injectable, inject } from '@angular/core';
import { METADATA_KEYS } from '../configuration';
import { LocalDatabase } from './ports';

interface Kept {
  readonly tab: string;
  readonly at: number;
  readonly values: Readonly<Record<string, unknown>>;
}

type Reader = () => unknown;

const TAB_KEY = 'cave-des-vins.restart';
const MAX_AGE_MS = 60_000;

/**
 * Reloads the application without losing the work in progress. What is kept is written just before
 * the reload and erased as soon as it is read, by the same tab and within a minute only. An ordinary
 * reload or a closed tab therefore keeps nothing.
 */
@Injectable({ providedIn: 'root' })
export class RestartService {
  private readonly metadata = inject(LocalDatabase).repository('metadata');
  private readonly document = inject(DOCUMENT);
  private readonly readers = new Map<string, Reader>();
  private readonly restored = new Map<string, unknown>();

  /** Registers something to carry over. `read` is called just before the restart. */
  keep(key: string, read: Reader): void {
    this.readers.set(key, read);
  }

  /** What was kept under this key before the restart; given once. */
  take(key: string): unknown {
    const value = this.restored.get(key);
    this.restored.delete(key);
    return value;
  }

  async restart(): Promise<void> {
    try {
      // Includes what nobody has asked for yet, such as the cart when no sale screen was opened.
      const values = Object.fromEntries(this.restored);
      for (const [key, read] of this.readers) {
        values[key] = await read();
      }
      const kept: Kept = { tab: crypto.randomUUID(), at: Date.now(), values };
      await this.metadata.save({ id: METADATA_KEYS.restart, value: kept });
      sessionStorage.setItem(TAB_KEY, kept.tab);
    } catch (error) {
      // Restarting matters more: the person signs in again.
      console.error(error);
    }
    this.reload();
  }

  /** To call at startup, before anything asks for what was kept. Never throws. */
  async load(): Promise<void> {
    try {
      const tab = sessionStorage.getItem(TAB_KEY);
      sessionStorage.removeItem(TAB_KEY);
      const kept = (await this.metadata.getById(METADATA_KEYS.restart))?.value as Kept | undefined;
      if (!kept) {
        return;
      }
      const age = Date.now() - kept.at;
      const fresh = age >= 0 && age < MAX_AGE_MS;
      // Another tab may be restarting at this moment: what it kept is left alone.
      if (kept.tab === tab || !fresh) {
        await this.metadata.delete(METADATA_KEYS.restart);
      }
      if (kept.tab === tab && fresh) {
        Object.entries(kept.values).forEach(([key, value]) => this.restored.set(key, value));
      }
    } catch (error) {
      console.error(error);
    }
  }

  protected reload(): void {
    this.document.location.reload();
  }
}
