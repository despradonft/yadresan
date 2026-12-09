import type { YMD } from '../calendar/jalali.ts';

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

function parts(instant: Date, tz: string) {
  const p: Record<string, number> = {};
  for (const { type, value } of fmt(tz).formatToParts(instant)) if (type !== 'literal') p[type] = Number(value);
  return p;
}

export function isValidTimeZone(tz: string): boolean {
  try {
    fmt(tz);
    return true;
  } catch {
    return false;
  }
}

/** Offset of `tz` from UTC at the given instant, in ms. */
function offsetMs(utcMs: number, tz: string): number {
  const p = parts(new Date(utcMs), tz);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(utcMs / 1000) * 1000;
}

/** Calendar date in `tz` at the given instant. */
export function localDate(instant: Date, tz: string): YMD {
  const p = parts(instant, tz);
  return { y: p.year, m: p.month, d: p.day };
}

/** "HH:MM" or "HH:MM:SS" -> [h, m]. */
export function parseTime(t: string): [number, number] {
  const m = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(t);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new RangeError(`Invalid time ${t}`);
  return [Number(m[1]), Number(m[2])];
}

/**
 * The UTC instant of local wall-clock time `date time` in `tz`.
 * A time that does not exist (DST gap) moves forward by the gap length.
 */
export function zonedTimeToUtc(date: YMD, time: string, tz: string): Date {
  const [h, mi] = parseTime(time);
  const guess = Date.UTC(date.y, date.m - 1, date.d, h, mi);
  const off1 = offsetMs(guess - offsetMs(guess, tz), tz);
  let utc = guess - off1;
  const off2 = offsetMs(utc, tz);
  if (off2 !== off1) utc = guess - off2;
  return new Date(utc);
}
