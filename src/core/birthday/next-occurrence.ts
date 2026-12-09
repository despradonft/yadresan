import { birthdayInNativeYear, nativeYearOf, type BirthDate } from '../calendar/birth-date.ts';
import { dayNumber, diffDays } from '../calendar/gregorian.ts';
import type { YMD } from '../calendar/jalali.ts';

export type Occurrence = {
  /** Gregorian date the birthday falls on. */
  date: YMD;
  /** Year in the contact's own calendar (e.g. 1404). */
  nativeYear: number;
  /** Age turned on that day, null when birth year is unknown. */
  age: number | null;
  /** 0 = today. */
  daysUntil: number;
};

/** Next birthday on or after `from` (a local calendar date of the user). */
/** Age on a given day (null when the birth year is unknown). */
export function ageAt(b: BirthDate, day: YMD): number | null {
  const nb = nextBirthday(b, day);
  if (nb.age == null) return null;
  return nb.date.y === day.y && nb.date.m === day.m && nb.date.d === day.d ? nb.age : nb.age - 1;
}

export function nextBirthday(b: BirthDate, from: YMD): Occurrence {
  let ny = nativeYearOf(b.calendar, from);
  let date = birthdayInNativeYear(b, ny);
  if (dayNumber(date) < dayNumber(from)) {
    ny += 1;
    date = birthdayInNativeYear(b, ny);
  }
  const age = b.year === null ? null : ny - b.year;
  return { date, nativeYear: ny, age: age !== null && age >= 0 ? age : null, daysUntil: diffDays(from, date) };
}

/** Sorts contacts by days until their next birthday. */
export function upcoming<T extends { birth: BirthDate }>(items: T[], from: YMD, limit = Infinity) {
  return items
    .map((item) => ({ item, next: nextBirthday(item.birth, from) }))
    .sort((a, b) => a.next.daysUntil - b.next.daysUntil)
    .slice(0, limit);
}
