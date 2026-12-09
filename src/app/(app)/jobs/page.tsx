import { BellRing, Forward, Mail, MessageCircle, Send, Smartphone, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/form";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { Card, CardContent } from "@/components/ui/card";
import { g2d, gregorianToJalali, localDate, type YMD } from "@/core/index.ts";
import { daysLabel, formatDate, num } from "@/lib/format";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { listJobs } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";
import { cn } from "@/lib/utils";
import type { Channel, JobStatus } from "@/types/domain";
import { cancelJobAction } from "../actions";

export const generateMetadata = pageTitle((t) => t.nav.jobs);

/** Skipped by the scheduler only because another channel carries it (the phone app's own alarm, or the rule's email). */
const handed = (j: { status: string; last_error: string | null }) => j.status === "skipped" && (j.last_error === "phone_app" || j.last_error === "email_rule");

const STATUS_DOT: Record<JobStatus, string> = {
  pending: "bg-sky-500", awaiting_approval: "bg-amber-500", approved: "bg-emerald-500", processing: "bg-sky-500 animate-pulse",
  sent: "bg-emerald-500", failed: "bg-red-500", cancelled: "bg-muted-foreground", skipped: "bg-muted-foreground",
};

const CHANNEL_ICON: Record<Channel, LucideIcon> = {
  email: Mail, sms: Smartphone, telegram: Send, whatsapp_link: MessageCircle, whatsapp_api: MessageCircle, web_push: BellRing, rubika: MessageCircle, forward: Forward,
};

export default async function JobsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const upcoming = tab !== "history";
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const [profile, jobs] = await Promise.all([getProfile(supabase), listJobs(supabase, { upcoming })]);
  const tz = profile.timezone;
  const now = localDate(new Date(), tz);
  const today = g2d(now.y, now.m, now.d);
  const time = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR" : "en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });

  // Jobs arrive sorted by time; consecutive ones on the same local day share one node on the line.
  type Day = { key: string; date: YMD; day: number; weekday: string; diff: number; jobs: typeof jobs };
  const days: Day[] = [];
  for (const j of jobs) {
    const date = localDate(new Date(j.sent_at ?? j.run_at), tz);
    const key = `${date.y}-${date.m}-${date.d}`;
    let d = days.at(-1);
    if (d?.key !== key) {
      const shown = profile.default_calendar === "jalali" ? gregorianToJalali(date).d : date.d;
      const weekday = t.weekdaysLong[(new Date(Date.UTC(date.y, date.m - 1, date.d)).getUTCDay() + 1) % 7];
      days.push((d = { key, date, day: shown, weekday, diff: g2d(date.y, date.m, date.d) - today, jobs: [] }));
    }
    d.jobs.push(j);
  }

  return (
    <>
      <PageHeader title={t.jobs.title}>
        <div className="flex rounded-lg border bg-muted/40 p-0.5">
          <LinkButton size="sm" variant={upcoming ? "default" : "ghost"} href="/jobs">{t.jobs.upcoming}</LinkButton>
          <LinkButton size="sm" variant={!upcoming ? "default" : "ghost"} href="/jobs?tab=history">{t.jobs.history}</LinkButton>
        </div>
      </PageHeader>
      <p className="mb-4 text-sm text-muted-foreground">{t.jobs.plannerNote}</p>
      {jobs.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground"><img src="/illustrations/wrapped-gift.svg" alt="" className="mx-auto mb-3 size-16" />{t.jobs.empty}</CardContent></Card>}
      {days.length > 0 && (
        <ol className="relative overflow-x-clip">
          {/* Same spine as the contacts timeline: one line on the start (right in RTL) side */}
          <span aria-hidden className="absolute inset-y-6 start-[1.6875rem] w-0.5 rounded-full bg-border" />
          {days.map((d) => {
            const today0 = d.diff === 0;
            const failed = d.jobs.some((j) => j.status === "failed");
            return (
              <li key={d.key} className="mb-5 grid grid-cols-[3.5rem_minmax(0,1fr)] items-start gap-3">
                <div className="relative size-14">
                  {today0 && <span aria-hidden className="absolute inset-0 animate-ping rounded-2xl bg-primary/25 [animation-duration:2s] motion-reduce:hidden" />}
                  <div className={cn(
                    "relative grid size-14 place-items-center content-center rounded-2xl border-2 leading-none",
                    today0 ? "border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/25"
                      : failed ? "border-destructive bg-card text-destructive" : "border-border bg-card",
                  )}>
                    <span className="tabular text-xl font-black">{num(d.day, locale)}</span>
                    <span className={cn("mt-1 text-[9px] font-medium", !today0 && "text-muted-foreground")}>{d.weekday}</span>
                  </div>
                </div>
                <div className="grid gap-2">
                  <div className="flex h-14 items-center gap-2">
                    <h2 className="text-sm font-extrabold">{formatDate(d.date, profile.default_calendar, locale)}</h2>
                    {Math.abs(d.diff) <= 1 && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{d.diff === -1 ? t.jobs.yesterday : daysLabel(d.diff, locale)}</span>}
                    <span className="ms-auto text-xs text-muted-foreground tabular">{num(d.jobs.length, locale)} {t.jobs.items}</span>
                  </div>
                  {d.jobs.map((j) => {
                    const Icon = CHANNEL_ICON[j.channel];
                    return (
                      <article
                        key={j.id}
                        className={cn(
                          "relative grid gap-2 rounded-2xl border bg-card p-3",
                          "before:absolute before:-start-3 before:top-7 before:h-0.5 before:w-3 before:bg-border",
                          j.status === "failed" && "border-destructive/40",
                          (j.status === "cancelled" || j.status === "skipped") && "opacity-60",
                        )}
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground" title={t.channels[j.channel]}><Icon className="size-5" /></span>
                          <div className="min-w-0 flex-1">
                            <Link href={j.contact_id ? `/contacts/${j.contact_id}` : "/calendar#dates"} className="block truncate font-bold hover:underline">{j.payload.contact_name ?? j.payload.title ?? t.jobs.reminder}</Link>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="inline-flex items-center gap-1">
                                <span className={cn("size-2 rounded-full", STATUS_DOT[handed(j) ? "sent" : j.status])} />
                                {handed(j) ? t.jobs.handed : t.jobs.status[j.status]}
                              </span>
                              <span>· {t.channels[j.channel]}</span>
                            </div>
                          </div>
                          <span className="tabular shrink-0 rounded-full bg-muted px-2.5 py-1 text-xs font-bold">{time.format(new Date(j.sent_at ?? j.run_at))}</span>
                        </div>
                        <p className="w-fit max-w-full rounded-2xl rounded-ss-sm bg-muted/60 px-3 py-2 text-sm whitespace-pre-line" dir="auto">
                          {[j.payload.title, j.payload.body].filter(Boolean).join(" — ")}
                          {j.payload.suggestion && <span className="mt-2 block border-t pt-2 text-muted-foreground">✍️ {j.payload.suggestion}</span>}
                        </p>
                        {handed(j) ? (
                          <p className="text-xs text-muted-foreground">{j.last_error === "phone_app" ? t.jobs.byPhone : t.jobs.byEmail}</p>
                        ) : j.last_error && <p className="rounded-md bg-destructive/10 px-2 py-1 text-xs text-destructive" dir="ltr">{j.last_error}</p>}
                        {j.status === "pending" && (
                          <ActionButton action={cancelJobAction.bind(null, j.id)} variant="ghost" size="sm" className="w-fit" confirmText={t.common.confirmDelete}>{t.jobs.cancelJob}</ActionButton>
                        )}
                      </article>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
