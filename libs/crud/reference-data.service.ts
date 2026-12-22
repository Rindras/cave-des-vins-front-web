import { Injectable, inject } from '@angular/core';
import { ResourceApiService } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import type { FieldDef, Option } from '@cave/shared';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ReferenceDataService {
  private readonly api = inject(ResourceApiService);

  /** Loads the options of every field that takes them from the backend. */
  async optionsFor(fields: readonly FieldDef[]): Promise<Readonly<Record<string, readonly Option[]>>> {
    const entries = await Promise.all(
      fields.flatMap(({ key, optionsFrom }) =>
        optionsFrom ? [this.load(optionsFrom.path, optionsFrom.label).then((options) => [key, options])] : [],
      ),
    );
    return Object.fromEntries(entries) as Record<string, readonly Option[]>;
  }

  private async load(path: string, label: string): Promise<readonly Option[]> {
    const rows = await firstValueFrom(this.api.all<Identifiable & Record<string, unknown>>(path));
    return rows.map((row) => ({ value: row.id, label: String(row[label]) }));
  }
}
