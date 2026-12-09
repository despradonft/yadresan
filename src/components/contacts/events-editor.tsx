"use client";
import { CalendarHeart, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { deleteEventAction, saveEventAction } from "@/app/(app)/actions";
import { ActionButton, ActionForm, NativeSelect, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { eventLabel, maxDayOf } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { EVENT_KINDS, type CalendarType, type ContactEvent } from "@/types/domain";

/** Extra dates of one contact, or (contactId null) the user's own dates. */
/** past: ids of one-off dates already gone (no longer reminded); nextReminder: event id → when its next reminder goes out. */
export function EventsEditor({ events, contactId, defaultCalendar, past = [], nextReminder }: { events: ContactEvent[]; contactId: string | null; defaultCalendar: CalendarType; past?: string[]; nextReminder?: Record<string, string> }) {
  const { t, locale } = useT();
  const personal = contactId === null;
  const save = saveEventAction.bind(null, contactId);
  // Remount the add form after a save: its selects are controlled, so form.reset() would not clear them.
  const [addKey, setAddKey] = useState(0);
  return (
    <div className="grid gap-3">
      {events.length === 0 && <p className="text-sm text-muted-foreground">{t.contacts.noEvents}</p>}
      {events.map((e) => (
        <ActionForm key={e.id} action={save} className="grid gap-3 rounded-xl border bg-muted/20 p-3">
          <input type="hidden" name="id" value={e.id} />
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-accent p-1.5 text-accent-foreground"><CalendarHeart className="size-4" /></div>
            <span className="grid flex-1">
              <span className="text-sm font-medium">{eventLabel(e, locale)}</span>
              {nextReminder?.[e.id] && <span className="tabular text-xs text-muted-foreground">{t.contacts.nextReminder} {nextReminder[e.id]}</span>}
            </span>
            {past.includes(e.id) && <span title={t.contacts.expiredHint} className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{t.contacts.expired}</span>}
            <ActionButton action={() => deleteEventAction(e.id)} variant="ghost" size="icon-sm" confirmText={t.common.confirmDelete}>
              <Trash2 aria-label={t.common.delete} />
            </ActionButton>
          </div>
          <EventFields event={e} defaultCalendar={defaultCalendar} personal={personal} />
          <SubmitButton variant="outline" className="justify-self-start">{t.common.save}</SubmitButton>
        </ActionForm>
      ))}
      <ActionForm key={addKey} action={save} onDone={(r) => r.ok && setAddKey((k) => k + 1)} className="grid gap-3 rounded-xl border border-dashed p-3">
        <EventFields defaultCalendar={defaultCalendar} personal={personal} />
        <SubmitButton className="justify-self-start"><Plus /> {t.contacts.addEvent}</SubmitButton>
      </ActionForm>
    </div>
  );
}

function EventFields({ event, defaultCalendar, personal }: { event?: ContactEvent; defaultCalendar: CalendarType; personal: boolean }) {
  const { t } = useT();
  const [kind, setKind] = useState<ContactEvent["kind"]>(event?.kind ?? "anniversary");
  const [cal, setCal] = useState<CalendarType>(event?.calendar ?? defaultCalendar);
  const months = cal === "jalali" ? t.jalaliMonths : t.gregorianMonths;
  const [month, setMonth] = useState(event?.month ?? 1);
  const [day, setDay] = useState(event?.day ?? 1);
  const maxDay = maxDayOf(cal, month);
  const expiry = kind === "expiry";
  const needsTitle = kind === "custom" || (personal && (kind === "memorial" || expiry));
  return (
    <>
    <div className="flex flex-wrap items-end gap-3">
      <NativeSelect name="kind" aria-label={t.contacts.events} value={kind} onChange={(e) => setKind(e.target.value as ContactEvent["kind"])} className="w-40">
        {EVENT_KINDS.filter((k) => personal || k !== "expiry").map((k) => <option key={k} value={k}>{t.contacts.eventKinds[k]}</option>)}
      </NativeSelect>
      {needsTitle && (
        <Input
          name="title" required maxLength={60} aria-label={t.contacts.eventTitle} defaultValue={event?.title ?? ""} className="w-full sm:w-52"
          placeholder={(t.contacts.eventTitlePhs as Partial<Record<ContactEvent["kind"], string>>)[kind] ?? t.contacts.eventTitlePh}
        />
      )}
      <NativeSelect name="calendar" aria-label={t.contacts.birthDate} value={cal} onChange={(e) => setCal(e.target.value as CalendarType)} className="w-28">
        {(["jalali", "gregorian"] as const).map((c) => <option key={c} value={c}>{t.calendars[c]}</option>)}
      </NativeSelect>
      {!expiry && <NativeSelect name="day" aria-label={t.contacts.day} value={Math.min(day, maxDay)} onChange={(e) => setDay(Number(e.target.value))} className="w-20">
        {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
      </NativeSelect>}
      <NativeSelect name="month" aria-label={t.contacts.month} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="w-32">
        {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
      </NativeSelect>
      <Input
        name="year" inputMode="numeric" dir="ltr" required={expiry} aria-label={expiry ? t.contacts.year : `${t.contacts.year} (${t.common.optional})`}
        placeholder={expiry ? (cal === "jalali" ? "1408" : "2029") : `${cal === "jalali" ? "1395" : "2016"} (${t.common.optional})`} defaultValue={event?.year ?? ""} className="w-32"
      />
    </div>
    {expiry && <p className="text-xs text-muted-foreground">{t.contacts.expiryHint}</p>}
    </>
  );
}
