import type { Report } from '@cave/domain';
import { toCsv } from './report-csv';

describe('toCsv', () => {
  it('quotes separators and never lets a cell run as a formula', () => {
    const report = {
      columns: [
        { key: 'name', label: 'Name' },
        { key: 'value', label: 'Value' },
      ],
      rows: [
        { name: 'a;"b"', value: 1.5 },
        { name: '=SUM(A1)', value: -3 },
        { name: null, value: 0 },
      ],
    } as unknown as Report;
    expect(toCsv(report)).toBe('\uFEFFName;Value\r\n"a;""b""";1,5\r\n\'=SUM(A1);-3\r\n;0');
  });
});
