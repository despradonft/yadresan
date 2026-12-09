import { AlertTriangle, BellRing, ImageIcon, PartyPopper, Trash2 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { contactsFor, g2d, gregorianToJalali, jalaliToGregorian, localDate, nextBirthday, OCCASIONS, occasionsAhead, planJobs } from "@/core/index.ts";
import { OccasionShare } from "@/components/birthday/occasion-share";
import { ContactAvatar } from "@/components/birthday/contact-avatar";
import { ContactForm } from "@/components/contacts/contact-form";
import { EventsEditor } from "@/components/contacts/events-editor";
import { RemindersEditor } from "@/components/contacts/reminders-editor";
import { ActionButton } from "@/components/form";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { daysLabel, formatDate, formatDateTime, num } from "@/lib/format";
import { getDict } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { eventDate, getContact, listEvents, toBirthDate } from "@/services/contacts.service";
import { cn } from "@/lib/utils";
import { signedAvatarUrls } from "@/services/content.service";
import { activeWalls } from "@/services/wishes.service";
import { getProfile, listReminderRules } from "@/services/settings.service";
import { deleteContactAction, updateContactAction } from "../../actions";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return {};
  const { supabase } = await requireUser();
  return { title: (await getContact(supabase, id))?.full_name };
}

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const contact = await getContact(supabase, id);
  if (!contact) notFound();

  const [profile, rules, defaultRules, avatars, pushSubs, events, walls] = await Promise.all([
    getProfile(supabase),
    listReminderRules(supabase, id),
    listReminderRules(supabase, null),
    signedAvatarUrls(supabase, contact.avatar_path ? [contact.avatar_path] : []),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
    listEvents(supabase, id),
    activeWalls(supabase),
  ]);
  const wall = walls.find((w) => w.contact_id === id && !w.for_me && w.occasion === "birthday"); // one already running: open it, don't start a second
  // The same planner the server uses, over a year, so the user sees exactly when they will be reminded.
  const schedule = planJobs({
    now: new Date(),
    timezone: profile.timezone,
    contacts: [{ id, birth: toBirthDate(contact), is_archived: contact.is_archived, relation: contact.relation, occupation: contact.occupation, gender: contact.gender }],
    rules: [...rules, ...defaultRules],
    events: events.map((e) => ({ id: e.id, contact_id: id, date: eventDate(e) })),
    horizonHours: 366 * 24,
    graceMinutes: 0,
  }).sort((a, b) => a.run_at.getTime() - b.run_at.getTime()).slice(0, 8);
  const usesPush = schedule.some((j) => j.channel === "web_push");
  const today = localDate(new Date(), profile.timezone);
  const next = nextBirthday(toBirthDate(contact), today);
  // Small facts people like to look up: zodiac sign (a Jalali month is one sign), the weekday they were born, days lived.
  const birthG = contact.birth_year == null ? null : contact.birth_calendar === "jalali"
    ? jalaliToGregorian({ y: contact.birth_year, m: contact.birth_month, d: contact.birth_day })
    : { y: contact.birth_year, m: contact.birth_month, d: contact.birth_day };
  const signMonth = contact.birth_calendar === "jalali" ? contact.birth_month : gregorianToJalali({ y: contact.birth_year ?? 2001, m: contact.birth_month, d: contact.birth_day }).m;
  const facts = [
    { label: t.contacts.zodiac, value: t.zodiacs[signMonth - 1] },
    ...(birthG ? [
      { label: t.contacts.bornOn, value: t.weekdaysLong[(new Date(Date.UTC(birthG.y, birthG.m - 1, birthG.d)).getUTCDay() + 1) % 7] },
      { label: t.contacts.daysLived, value: num(g2d(today.y, today.m, today.d) - g2d(birthG.y, birthG.m, birthG.d), locale) },
    ] : []),
  ];
  // This person's relation and job days over the coming year, next occurrence of each, with a ready greeting.
  const me = { ...contact, birth: toBirthDate(contact) };
  const seen = new Set<string>();
  const specialDays = occasionsAhead(today, 366).filter(({ date, occasion: o }) =>
    !seen.has(o.key) && contactsFor(o, [me], date).length > 0 && seen.add(o.key));
  const callName = contact.nickname || contact.full_name;
  const occasionOf = (key: string) => OCCASIONS.find((o) => o.key === key);
  const eventLabel = (eid: string) => { const e = events.find((x) => x.id === eid); return e?.title ?? t.contacts.eventKinds.anniversary; };
  const update = updateContactAction.bind(null, id);
  const remove = deleteContactAction.bind(null, id);

  return (
    <>
      <PageHeader title={contact.full_name}>
        <ActionButton action={remove} variant="destructive" confirmText={t.common.confirmDelete}><Trash2 /> {t.common.delete}</ActionButton>
      </PageHeader>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card className="gap-0 overflow-hidden py-0">
          <CardContent className="grid h-full content-between gap-5 py-5">
            <div className="flex items-center gap-4">
              <ContactAvatar
                name={contact.full_name}
                url={contact.avatar_path ? avatars.get(contact.avatar_path) : null}
                gender={contact.gender} age={next.age} seed={contact.id}
                className="size-20 ring-1 ring-border sm:size-24"
              />
              <div className="grid min-w-0 gap-1.5">
                <span className="truncate text-xl font-extrabold">{contact.full_name}{contact.nickname && <span className="ms-1.5 text-base font-medium text-muted-foreground">({contact.nickname})</span>}</span>
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-muted px-2.5 py-0.5">{t.relations[contact.relation]}</span>
                  {contact.occupation && <span className="rounded-full bg-muted px-2.5 py-0.5">{t.occupations[contact.occupation]}</span>}
                </div>
              </div>
            </div>
            {/* The countdown is the point of this card, so it gets the big type. */}
            <div className="flex items-end justify-between gap-4 border-t pt-4">
              <div className="grid gap-0.5">
                <span className="text-xs text-muted-foreground">{t.contacts.nextBirthday}</span>
                <span className="font-bold">{formatDate(next.date, profile.default_calendar, locale)}</span>
                {next.age != null && <span className="text-sm text-muted-foreground">{num(next.age, locale)} {t.dashboard.turns}</span>}
              </div>
              <div className="text-end">
                {next.daysUntil === 0 ? (
                  <span className="text-2xl font-black text-primary">{t.dashboard.isToday}</span>
                ) : (
                  <>
                    <span className="tabular text-5xl font-black leading-none tracking-tight text-primary">{num(next.daysUntil, locale)}</span>
                    <span className="ms-1.5 text-sm text-muted-foreground">{t.dashboard.daysLeft}</span>
                  </>
                )}
              </div>
            </div>
            <dl className="grid grid-flow-col divide-x rounded-lg bg-muted/60 py-2 text-center">
              {facts.map((f) => (
                <div key={f.label} className="grid gap-0.5 px-2">
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="tabular text-sm font-semibold">{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-wrap gap-2">
              <LinkButton href={`/cards?contact=${contact.id}`} variant="outline" className="flex-1 sm:flex-none"><ImageIcon /> {t.dashboard.makeCard}</LinkButton>
              {wall
                ? <LinkButton href={`/walls/${wall.id}`} variant="outline" className="flex-1 sm:flex-none"><PartyPopper /> {t.walls.openWall.replace("{n}", num(wall.count + wall.pending, locale))}</LinkButton>
                : <LinkButton href={`/walls?contact=${contact.id}`} variant="outline" className="flex-1 sm:flex-none"><PartyPopper /> {t.walls.startFor}</LinkButton>}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.contacts.schedule}</CardTitle>
            <CardDescription>{t.contacts.scheduleHint}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            {schedule.length === 0 && <p className="text-sm text-muted-foreground">{t.contacts.noSchedule}</p>}
            {/* Same right-hand line as the contacts timeline; the next reminder is the lit node */}
            <ol className="relative grid gap-3">
              {schedule.length > 1 && <span aria-hidden className="absolute inset-y-4 start-[0.9375rem] w-0.5 rounded-full bg-border" />}
            {schedule.map((j, i) => (
              <li key={`${j.source_id}-${j.channel}-${j.occurrence_date}-${j.event_id}`} className="flex items-center gap-3 text-sm">
                <div className={cn(
                  "relative grid size-8 shrink-0 place-items-center rounded-full border-2",
                  i === 0 ? "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/25" : "border-border bg-card text-muted-foreground",
                )}><BellRing className="size-3.5" /></div>
                <div className={cn("min-w-0 flex-1", i === 0 && "rounded-xl bg-primary/5 px-2.5 py-1.5")}>
                  <div className="truncate font-medium">
                    {j.event_id && <span className="text-primary">{eventLabel(j.event_id)} · </span>}
                    {j.occasion_key && <span className="text-primary">{(locale === "fa" ? occasionOf(j.occasion_key)?.fa : occasionOf(j.occasion_key)?.en)} · </span>}
                    {j.days_before === 0 ? (j.event_id || j.occasion_key ? t.reminders.onEventDay : t.reminders.onDay)
                      : `${num(j.days_before, locale)} ${j.event_id || j.occasion_key ? t.reminders.daysBeforeEvent : t.reminders.daysBefore}`}
                    <span className="font-normal text-muted-foreground"> · {t.channels[j.channel]}</span>
                  </div>
                  <div className="tabular text-xs text-muted-foreground">{formatDateTime(j.run_at.toISOString(), locale, profile.timezone)}</div>
                </div>
              </li>
            ))}
            </ol>
            {usesPush && !pushSubs.count && (
              <Link href="/settings" className="mt-1 flex items-start gap-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-600 hover:bg-amber-500/15 dark:text-amber-400">
                <AlertTriangle className="size-4 shrink-0" /> {t.contacts.pushOffWarn}
              </Link>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.contacts.specialDays}</CardTitle>
            <CardDescription>{t.contacts.specialDaysHint}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-1">
            {specialDays.length === 0 && <p className="text-sm text-muted-foreground">{t.contacts.noSpecialDays}</p>}
            {specialDays.map(({ date, daysUntil, occasion: o }) => (
              <div key={o.key} className="flex items-center gap-3 rounded-lg p-1.5">
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-muted text-xl">{o.emoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{locale === "fa" ? o.fa : o.en}</div>
                  <div className="text-xs text-muted-foreground">
                    {formatDate(date, profile.default_calendar, locale)} · {daysLabel(daysUntil, locale)}
                    {o.kind === "lunar" && <span title={t.dashboard.lunarNote}> *</span>}
                  </div>
                </div>
                <OccasionShare text={locale === "fa" ? `${callName} عزیز، ${o.greetingFa}` : `Dear ${callName}, ${o.greetingEn}`} />
              </div>
            ))}
            {specialDays.some((x) => x.occasion.kind === "lunar") && <p className="px-1.5 pt-1 text-[11px] text-muted-foreground">* {t.dashboard.lunarNote}</p>}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ContactForm contact={contact} defaultCalendar={profile.default_calendar} action={update} />
        <div className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t.contacts.reminders}</CardTitle>
              <CardDescription>{t.contacts.remindersHint}</CardDescription>
            </CardHeader>
            <CardContent><RemindersEditor rules={rules} contactId={id} /></CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{t.contacts.events}</CardTitle>
              <CardDescription>{t.contacts.eventsHint}</CardDescription>
            </CardHeader>
            <CardContent><EventsEditor events={events} contactId={id} defaultCalendar={profile.default_calendar} /></CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
