import { Injectable, inject } from '@angular/core';
import { toBusinessDate, type BusinessDate, type UtcTimestamp } from '@cave/domain';
import { APP_CONFIG } from '../configuration';

/** Single source of time and identifiers, so business dates never depend on the device timezone. */
@Injectable({ providedIn: 'root' })
export class Clock {
  private readonly timeZone = inject(APP_CONFIG).businessTimeZone;

  now(): UtcTimestamp {
    return new Date().toISOString();
  }

  today(): BusinessDate {
    return toBusinessDate(new Date(), this.timeZone);
  }

  uuid(): string {
    return crypto.randomUUID();
  }
}
