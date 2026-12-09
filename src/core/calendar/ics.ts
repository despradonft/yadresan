import type { YMD } from './jalali.ts';

export type IcsEvent = { uid: string; date: YMD; summary: string; description?: string };

const ymd = (d: YMD) => `${d.y}${String(d.m).padStart(2, '0')}${String(d.d).padStart(2, '0')}`;
export const icsEscape = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545 folds lines at 75 octets; Persian is 2 bytes a letter, so fold by bytes without splitting a character. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (bytes + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0; }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

/** All-day events with an alarm at 09:00 on the day, importable into Google/Samsung/Apple calendars. */
export function buildIcs(name: string, events: IcsEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yadresan//birthdays//FA', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(name)}`];
  for (const e of events) {
    const end = new Date(Date.UTC(e.date.y, e.date.m - 1, e.date.d + 1));
    lines.push(
      'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(e.date)}`, `DTEND;VALUE=DATE:${ymd({ y: end.getUTCFullYear(), m: end.getUTCMonth() + 1, d: end.getUTCDate() })}`,
      `SUMMARY:${icsEscape(e.summary)}`, ...(e.description ? [`DESCRIPTION:${icsEscape(e.description)}`] : []), 'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT9H', `DESCRIPTION:${icsEscape(e.summary)}`, 'END:VALARM', 'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** One timed event with an alarm at its start: "the wall opens now", opened from a phone's calendar. */
export function buildMomentIcs(e: { uid: string; at: Date; summary: string; url: string }, now = new Date()): string {
  const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//yadresan//walls//FA', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(e.at)}`, 'DURATION:PT30M',
    `SUMMARY:${icsEscape(e.summary)}`, `URL:${e.url}`, `DESCRIPTION:${icsEscape(e.url)}`,
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${icsEscape(e.summary)}`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}
