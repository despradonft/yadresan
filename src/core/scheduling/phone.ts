// Reminders scheduled on the phone itself (the Android app): no server push, no Google services.
// The phone gets the "notification" channel (web_push) jobs that planJobs makes for the server, so a user
// sees the same reminders whether they come through the browser's push or the app's local alarms.
import type { PlannedJob } from './plan.ts';
/** Most reminders kept on the phone: iOS keeps only 64 pending; Android allows ~500 alarms per app (Samsung), so 400 leaves room. */
export const PHONE_MAX = 64;
export const ANDROID_MAX = 400;
/** How far ahead the phone schedules: Android holds a whole year, so the app need not be opened for months. */
export const PHONE_HORIZON_DAYS = { ios: 62, android: 366 } as const;

/**
 * Stable positive 31-bit id for a reminder (FNV-1a over what makes it unique), so scheduling again
 * replaces a reminder instead of adding a second copy.
 */
export function noticeId(j: Pick<PlannedJob, 'source_id' | 'event_id' | 'occasion_key' | 'occurrence_date' | 'days_before' | 'contact_id'>): number {
  const key = [j.source_id, j.contact_id ?? '', j.event_id ?? '', j.occasion_key ?? '', j.occurrence_date, j.days_before].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 1) || 1; // positive Java int, never 0
}

/** The phone's share of a plan: notification-channel jobs, earliest first, one per id, at most `max`. */
export function phoneJobs(jobs: PlannedJob[], max = PHONE_MAX): (PlannedJob & { notice_id: number })[] {
  const seen = new Set<number>();
  const out: (PlannedJob & { notice_id: number })[] = [];
  for (const j of [...jobs].filter((j) => j.channel === 'web_push').sort((a, b) => a.run_at.getTime() - b.run_at.getTime())) {
    const notice_id = noticeId(j);
    if (seen.has(notice_id)) continue;
    seen.add(notice_id);
    out.push({ ...j, notice_id });
    if (out.length === max) break;
  }
  return out;
}
