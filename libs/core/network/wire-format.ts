/**
 * Differences of representation between the backend's JSON and the application's models:
 *
 * - answers are wrapped in `{ success, data }`;
 * - identifiers are numbers, while the application treats them as opaque strings;
 * - date-times have no zone: they are the server's local time, while the application uses UTC.
 */
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const IDENTIFIER = /^(id|\w+Id|(opened|closed|changed|created|validated|approved)By)$/;
const MINUTE_MS = 60_000;

export function fromServer(body: unknown, utcOffset: string): unknown {
  const wrapped = isRecord(body) && 'success' in body && 'timestamp' in body;
  return read(wrapped ? (body['data'] ?? null) : body, '', utcOffset);
}

export function toServer(value: unknown, utcOffset: string): unknown {
  if (typeof value === 'string' && INSTANT.test(value)) {
    return new Date(Date.parse(value) + offsetMs(utcOffset)).toISOString().slice(0, -1);
  }
  return mapNested(value, (nested) => toServer(nested, utcOffset));
}

function read(value: unknown, key: string, utcOffset: string): unknown {
  if (typeof value === 'number' && IDENTIFIER.test(key)) {
    return String(value);
  }
  if (typeof value === 'string' && LOCAL_DATE_TIME.test(value)) {
    return new Date(Date.parse(`${value}Z`) - offsetMs(utcOffset)).toISOString();
  }
  return mapNested(value, (nested, nestedKey) => read(nested, nestedKey, utcOffset));
}

function mapNested(value: unknown, convert: (value: unknown, key: string) => unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => convert(item, ''));
  }
  return isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([key, nested]) => [key, convert(nested, key)]))
    : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function offsetMs(utcOffset: string): number {
  const [, sign, hours, minutes] = /^([+-])(\d{2}):(\d{2})$/.exec(utcOffset) ?? [];
  if (!sign) {
    throw new RangeError(`Invalid UTC offset: ${utcOffset}`);
  }
  return (sign === '-' ? -1 : 1) * (Number(hours) * 60 + Number(minutes)) * MINUTE_MS;
}
