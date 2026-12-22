import { Injectable, inject } from '@angular/core';
import { METADATA_KEYS } from '../configuration';
import { Clock, LocalDatabase } from '../platform';

/** Stable identifier of this installation. It is an identifier, not a credential. */
@Injectable({ providedIn: 'root' })
export class DeviceService {
  private readonly metadata = inject(LocalDatabase).repository('metadata');
  private readonly clock = inject(Clock);
  private pending?: Promise<string>;

  id(): Promise<string> {
    return (this.pending ??= this.load());
  }

  private async load(): Promise<string> {
    const stored = await this.metadata.getById(METADATA_KEYS.deviceId);
    if (stored) {
      return stored.value as string;
    }
    const value = this.clock.uuid();
    await this.metadata.save({ id: METADATA_KEYS.deviceId, value });
    return value;
  }
}
