import { Injectable, inject } from '@angular/core';
import { ResourceApiService } from '@cave/data-access';
import type { Identifiable } from '@cave/domain';
import { type FieldDef, type Option, codeLabel } from '@cave/shared';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ReferenceDataService {
  private readonly api = inject(ResourceApiService);

  /** Loads the options of every field that takes them from the backend. */
  async optionsFor(fields: readonly FieldDef[]): Promise<Readonly<Record<string, readonly Option[]>>> {
    const entries = await Promise.all(
      fields.flatMap(({ key, optionsFrom }) =>
        optionsFrom ? [this.load(optionsFrom).then((options) => [key, options])] : [],
      ),
    );
    return Object.fromEntries(entries) as Record<string, readonly Option[]>;
  }

  private async load({
    path,
    label,
    value = 'id',
    code = false,
  }: NonNullable<FieldDef['optionsFrom']>): Promise<readonly Option[]> {
    const rows = await firstValueFrom(this.api.all<Identifiable & Record<string, unknown>>(path));
    return rows
      .filter(({ active }) => active !== false)
      .map((row) => {
        const text = String(row[label]);
        return { value: String(row[value]), label: code ? codeLabel(text) : text };
      });
  }
}
