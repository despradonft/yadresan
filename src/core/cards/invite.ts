// Dates for invitation cards: the user picks a month and day in their calendar; the year is the next one that has it.
import type { CalendarType } from '../calendar/birth-date.ts';
import { gregorianMonthLength } from '../calendar/gregorian.ts';
import { gregorianToJalali, jalaliMonthLength, jalaliToGregorian, type YMD } from '../calendar/jalali.ts';

export const calendarMonthLength = (cal: CalendarType, y: number, m: number) => (cal === 'jalali' ? jalaliMonthLength(y, m) : gregorianMonthLength(y, m));

/** The coming m/d (today counts) in the given calendar, as a native-calendar date; a day past the month's end is clamped. */
export function nextOn(cal: CalendarType, today: YMD, m: number, d: number): YMD {
  const now = cal === 'jalali' ? gregorianToJalali(today) : today;
  const y = m < now.m || (m === now.m && d < now.d) ? now.y + 1 : now.y;
  return { y, m, d: Math.min(d, calendarMonthLength(cal, y, m)) };
}

/** Day of the week counted from Saturday (0) to Friday (6), the Iranian week. */
export function weekdayFromSaturday(cal: CalendarType, date: YMD): number {
  const g = cal === 'jalali' ? jalaliToGregorian(date) : date;
  return (new Date(Date.UTC(g.y, g.m - 1, g.d)).getUTCDay() + 1) % 7;
}
