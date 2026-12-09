"use client";
import { useState } from "react";
import { ActionForm, CheckboxField, Field, NativeSelect, SubmitButton, type ActionResult } from "@/components/form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilePick } from "@/components/file-pick";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { maxDayOf } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { OCCUPATIONS } from "@/core/occasions/people.ts";
import { GENDERS, RELATION_GROUPS, TONES, type CalendarType, type Contact } from "@/types/domain";

export function ContactForm({
  contact, defaultCalendar, action,
}: { contact?: Contact; defaultCalendar: CalendarType; action: (fd: FormData) => Promise<ActionResult> }) {
  const { t, locale } = useT();
  const [cal, setCal] = useState<CalendarType>(contact?.birth_calendar ?? defaultCalendar);
  const [yearUnknown, setYearUnknown] = useState(contact ? contact.birth_year === null : false);
  const months = cal === "jalali" ? t.jalaliMonths : t.gregorianMonths;
  const [month, setMonth] = useState(contact?.birth_month ?? 1);
  const [day, setDay] = useState(contact?.birth_day ?? 1);
  const maxDay = maxDayOf(cal, month);

  return (
    <ActionForm action={action} className="grid content-start gap-6">
      <Card>
        <CardHeader><CardTitle>{t.contacts.basics}</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={t.contacts.fullName} htmlFor="full_name">
            <Input id="full_name" name="full_name" required maxLength={120} defaultValue={contact?.full_name} />
          </Field>
          <Field label={`${t.contacts.nickname} (${t.common.optional})`} htmlFor="nickname">
            <Input id="nickname" name="nickname" maxLength={60} defaultValue={contact?.nickname ?? ""} />
          </Field>
          <Field label={t.contacts.relation} htmlFor="relation">
            <NativeSelect id="relation" name="relation" defaultValue={contact?.relation ?? "friend"}>
              {RELATION_GROUPS.map((g) => (
                <optgroup key={g.key} label={t.relationGroups[g.key]}>
                  {g.items.map((r) => <option key={r} value={r}>{t.relations[r]}</option>)}
                </optgroup>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t.contacts.gender} htmlFor="gender">
            <NativeSelect id="gender" name="gender" defaultValue={contact?.gender ?? "unspecified"}>
              {GENDERS.map((g) => <option key={g} value={g}>{t.genders[g]}</option>)}
            </NativeSelect>
          </Field>
          <Field label={`${t.contacts.occupation} (${t.common.optional})`} htmlFor="occupation">
            <NativeSelect id="occupation" name="occupation" defaultValue={contact?.occupation ?? ""}>
              <option value="">{t.contacts.occupationNone}</option>
              {[...OCCUPATIONS].sort((a, b) => t.occupations[a].localeCompare(t.occupations[b], locale)).map((o) => <option key={o} value={o}>{t.occupations[o]}</option>)}
            </NativeSelect>
          </Field>
          <p className="self-end pb-2 text-xs text-muted-foreground">{t.contacts.occupationHint}</p>

          <fieldset className="grid gap-3 rounded-lg border p-3 sm:col-span-2">
            <legend className="px-1 text-sm font-medium">{t.contacts.birthDate}</legend>
            <div className="flex gap-2">
              {(["jalali", "gregorian"] as const).map((c) => (
                <label key={c} className="inline-flex items-center gap-1.5 text-sm">
                  <input type="radio" name="birth_calendar" value={c} checked={cal === c} onChange={() => setCal(c)} className="accent-primary" />
                  {t.calendars[c]}
                </label>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <Field label={t.contacts.day} htmlFor="birth_day">
                <NativeSelect id="birth_day" name="birth_day" value={Math.min(day, maxDay)} onChange={(e) => setDay(Number(e.target.value))} required>
                  {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                </NativeSelect>
              </Field>
              <Field label={t.contacts.month} htmlFor="birth_month">
                <NativeSelect id="birth_month" name="birth_month" value={month} onChange={(e) => setMonth(Number(e.target.value))} required>
                  {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                </NativeSelect>
              </Field>
              <Field label={t.contacts.year} htmlFor="birth_year">
                <Input
                  id="birth_year" name="birth_year" inputMode="numeric" dir="ltr" disabled={yearUnknown}
                  placeholder={cal === "jalali" ? "1370" : "1991"} defaultValue={contact?.birth_year ?? ""}
                  required={!yearUnknown}
                />
              </Field>
            </div>
            <CheckboxField name="year_unknown" label={t.contacts.yearUnknown} checked={yearUnknown} onChange={(e) => setYearUnknown(e.target.checked)} />
          </fieldset>

          <Field label={t.contacts.tone} htmlFor="preferred_tone">
            <NativeSelect id="preferred_tone" name="preferred_tone" defaultValue={contact?.preferred_tone ?? ""}>
              <option value="">{t.auto.randomTemplate}</option>
              {TONES.map((x) => <option key={x} value={x}>{t.tones[x]}</option>)}
            </NativeSelect>
          </Field>
          <Field label={t.contacts.avatar} htmlFor="avatar">
            <FilePick id="avatar" name="avatar" accept="image/jpeg,image/png,image/webp" />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>{t.contacts.contactInfo}</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={t.contacts.phone} htmlFor="phone">
            <Input id="phone" name="phone" type="tel" dir="ltr" placeholder="+989121234567" defaultValue={contact?.phone ?? ""} />
          </Field>
          <Field label={t.contacts.email} htmlFor="email">
            <Input id="email" name="email" type="email" dir="ltr" defaultValue={contact?.email ?? ""} />
          </Field>
          <Field label={t.contacts.telegramUsername} htmlFor="telegram_username">
            <Input id="telegram_username" name="telegram_username" dir="ltr" placeholder="@username" defaultValue={contact?.telegram_username ?? ""} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field label={t.contacts.giftIdeas} htmlFor="gift_ideas">
            <Textarea id="gift_ideas" name="gift_ideas" rows={4} maxLength={4000} defaultValue={contact?.gift_ideas ?? ""} />
          </Field>
          <Field label={t.contacts.notes} htmlFor="notes">
            <Textarea id="notes" name="notes" rows={4} maxLength={4000} defaultValue={contact?.notes ?? ""} />
          </Field>
          {contact && <CheckboxField name="is_archived" label={t.contacts.archived} defaultChecked={contact.is_archived} />}
        </CardContent>
      </Card>

      {/* Sticky so Save stays reachable in the long form; sits above the mobile bottom nav. */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex h-fit justify-end rounded-xl border bg-card p-2 shadow-lg md:bottom-4">
        <SubmitButton className="w-full md:w-auto md:min-w-32">{t.common.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}
