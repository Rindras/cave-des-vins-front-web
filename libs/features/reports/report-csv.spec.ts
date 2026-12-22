import { type Report, displayDate } from '@cave/domain';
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
    expect(toCsv(report, String)).toBe('\uFEFFName;Value\r\n"a;""b""";1,5\r\n\'=SUM(A1);-3\r\n;0');
  });

  it('writes dates as they are displayed', () => {
    const report: Report = {
      columns: [
        { key: 'day', label: 'Day', format: 'date' },
        { key: 'total', label: 'Total', format: 'money' },
      ],
      rows: [{ day: '2026-03-01', total: 4000 }],
    };
    expect(toCsv(report, displayDate)).toBe('\uFEFFDay;Total\r\n01/03/2026;4000');
  });
});
