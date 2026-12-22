import { Pipe, type PipeTransform, inject } from '@angular/core';
import { FormatterService, type ValueFormat } from '../utilities';

@Pipe({ name: 'cdvValue' })
export class ValuePipe implements PipeTransform {
  private readonly formatter = inject(FormatterService);

  transform(value: unknown, format: ValueFormat = 'text'): string {
    return this.formatter.format(value, format);
  }
}
