export type DateOrder = 'MDY' | 'DMY';

const shortDate = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/;
const yearFirstDate = /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/i;

export function observedDateOrder(value: unknown): DateOrder | undefined {
  if (typeof value !== 'string') return undefined;
  const match = value.trim().match(shortDate);
  if (!match) return undefined;
  const first = Number(match[1]);
  const second = Number(match[3]);
  if (first > 12 && first <= 31 && second >= 1 && second <= 12) return 'DMY';
  return second > 12 && second <= 31 && first >= 1 && first <= 12 ? 'MDY' : undefined;
}

export function normalizeSpreadsheetDate(value: unknown, order?: DateOrder): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim();
  const yearFirst = text.match(yearFirstDate);
  const short = yearFirst ? null : text.match(shortDate);
  if (!yearFirst && !short) return undefined;

  const format = observedDateOrder(text) ?? order;
  if (short && !format && Number(short[1]) !== Number(short[3])) return undefined;

  const year = yearFirst?.[1] ?? short![4];
  const month = Number(yearFirst?.[3] ?? short![format === 'DMY' ? 3 : 1]);
  const day = Number(yearFirst?.[4] ?? short![format === 'DMY' ? 1 : 3]);
  const leapYear = Number(year) % 4 === 0 && (Number(year) % 100 !== 0 || Number(year) % 400 === 0);
  const monthLengths = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (month < 1 || month > 12 || day < 1 || day > monthLengths[month - 1]) return undefined;

  const pad = (part: number | string) => String(part).padStart(2, '0');
  const iso = [year, pad(month), pad(day)].join('-');
  if (!yearFirst?.[5]) return iso;
  const [, , , , , hour, minute, seconds = '00', fraction = '', zone = ''] = yearFirst;
  if (Number(hour) > 23 || Number(minute) > 59 || Number(seconds) > 59) return undefined;
  const timestamp = iso + 'T' + pad(hour) + ':' + minute + ':' + seconds + fraction;
  if (!zone) return timestamp;

  const offset = zone.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, '$1:$2');
  const offsetParts = offset.match(/^[+-](\d{2}):(\d{2})$/);
  if (offsetParts && (Number(offsetParts[1]) > 23 || Number(offsetParts[2]) > 59)) return undefined;
  const utc = Date.parse(timestamp + offset);
  return Number.isFinite(utc) ? new Date(utc).toISOString() : undefined;
}
