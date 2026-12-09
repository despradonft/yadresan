import { gregorianMonthLength, isGregorianLeap } from './gregorian.ts';
import { gregorianToJalali, isJalaliLeap, jalaliMonthLength, jalaliToGregorian, type YMD } from './jalali.ts';

export type CalendarType = 'jalali' | 'gregorian';

/** A birth date in its native calendar. Year is optional (age unknown). */
export type BirthDate = { calendar: CalendarType; year: number | null; month: number; day: number };

/** Same rules as the SQL is_valid_birth_date, plus the exact Jalali leap rule. */
export function isValidBirthDate(b: BirthDate, today?: YMD): boolean {
  const { calendar, year, month, day } = b;
  if (!Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) return false;
  if (year !== null && !Number.isInteger(year)) return false;

  if (calendar === 'jalali') {
    if (year !== null && (year < 1278 || year > 1500)) return false;
    const max = month <= 6 ? 31 : month <= 11 ? 30 : year === null || isJalaliLeap(year) ? 30 : 29;
    if (day > max) return false;
  } else {
    if (year !== null && (year < 1900 || year > 2100)) return false;
    const max = month === 2 ? (year === null || isGregorianLeap(year) ? 29 : 28) : gregorianMonthLength(2001, month);
    if (day > max) return false;
  }

  if (today && year !== null) {
    const g = calendar === 'jalali' ? jalaliToGregorian({ y: year, m: month, d: day }) : { y: year, m: month, d: day };
    if (g.y * 10000 + g.m * 100 + g.d > today.y * 10000 + today.m * 100 + today.d) return false;
  }
  return true;
}

/**
 * Gregorian date of the birthday in a given native-calendar year.
 * Feb 29 -> Feb 28 and Esfand 30 -> Esfand 29 in non-leap years.
 */
export function birthdayInNativeYear(b: BirthDate, nativeYear: number): YMD {
  if (b.calendar === 'jalali') {
    const d = Math.min(b.day, jalaliMonthLength(nativeYear, b.month));
    return jalaliToGregorian({ y: nativeYear, m: b.month, d });
  }
  return { y: nativeYear, m: b.month, d: Math.min(b.day, gregorianMonthLength(nativeYear, b.month)) };
}

/** Native-calendar year that contains the given Gregorian date. */
export const nativeYearOf = (calendar: CalendarType, g: YMD): number =>
  calendar === 'jalali' ? gregorianToJalali(g).y : g.y;

/** Converts a native birth date (with year) to its Gregorian date. */
export function birthDateToGregorian(b: BirthDate): YMD | null {
  if (b.year === null) return null;
  return b.calendar === 'jalali' ? jalaliToGregorian({ y: b.year, m: b.month, d: b.day }) : { y: b.year, m: b.month, d: b.day };
}
