import type { Report } from '@cave/domain';

const SEPARATOR = ';';
/** Tells spreadsheet programs that the file is UTF-8. */
const BYTE_ORDER_MARK = '\uFEFF';

/** Semicolons, because French-language spreadsheets use the comma for decimals. */
export function toCsv({ columns, rows }: Report): string {
  const lines = [
    columns.map(({ label }) => cell(label)),
    ...rows.map((row) => columns.map(({ key }) => cell(row[key]))),
  ];
  return BYTE_ORDER_MARK + lines.map((line) => line.join(SEPARATOR)).join('\r\n');
}

function cell(value: string | number | null | undefined): string {
  if (typeof value === 'number') {
    return String(value).replace('.', ',');
  }
  // A leading operator would make the spreadsheet run the text as a formula.
  const text = (value ?? '').replace(/^(?=[=+\-@\t\r])/, "'");
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
