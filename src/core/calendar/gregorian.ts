import { d2g, g2d, type YMD } from './jalali.ts';

export const isGregorianLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

export function gregorianMonthLength(y: number, m: number): number {
  if (m === 2) return isGregorianLeap(y) ? 29 : 28;
  return [4, 6, 9, 11].includes(m) ? 30 : 31;
}

/** Day number for ordering / differences between Gregorian dates. */
export const dayNumber = (g: YMD): number => g2d(g.y, g.m, g.d);
export const addDays = (g: YMD, days: number): YMD => d2g(g2d(g.y, g.m, g.d) + days);
export const diffDays = (from: YMD, to: YMD): number => dayNumber(to) - dayNumber(from);

export const toISODate = (g: YMD): string =>
  `${String(g.y).padStart(4, '0')}-${String(g.m).padStart(2, '0')}-${String(g.d).padStart(2, '0')}`;

export function parseISODate(s: string): YMD {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`Invalid ISO date ${s}`);
  return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
}
