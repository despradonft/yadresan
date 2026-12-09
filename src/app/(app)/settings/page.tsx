import { CalendarPlus, Download } from "lucide-react";
import Link from "next/link";
import { RemindersEditor } from "@/components/contacts/reminders-editor";
import { ActionForm, Field, NativeSelect, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/layout/app-nav";
import { LinkButton } from "@/components/link-button";
import { PushToggle } from "@/components/pwa/push-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { localDate, nextBirthday } from "@/core/index.ts";
import { listContacts, toBirthDate } from "@/services/contacts.service";
import { getProfile, listPayments, listReminderRules, listSmsPackages } from "@/services/settings.service";
import { deleteAccountAction, saveProfileAction } from "../actions";
import { IdentityForm } from "@/components/profile/identity-form";
import { signedAvatarUrls } from "@/services/content.service";
import { SmsCredit } from "./sms-credit";
import { SMS_ENABLED } from "@/types/domain";
import { ThemeSync } from "./theme-sync";

export const generateMetadata = pageTitle((t) => t.nav.settings);

// An SMS reminder is the title plus a short link: 2 parts keeps the estimate on the safe side.
const SMS_PER_REMINDER = 2;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ pay?: string }> }) {
  const { pay } = await searchParams;
  const { supabase } = await requireUser();
  const { t } = await getDict();
  const [profile, rules, packages, payments, contacts] = await Promise.all([
    getProfile(supabase), listReminderRules(supabase, null), listSmsPackages(supabase), listPayments(supabase), listContacts(supabase),
  ]);
  // SMS reminders due in the next 30 days, paid from the user's credit.
  // shortcut: counts the default rules only, ignoring contact-specific ones; fine for a warning.
  const today = localDate(new Date(), profile.timezone);
  const smsRules = rules.filter((r) => r.enabled && r.channels.includes("sms")).length;
  const upcomingSms = contacts.filter((c) => !c.is_archived && nextBirthday(toBirthDate(c), today).daysUntil <= 30).length * smsRules * SMS_PER_REMINDER;
  const zones = Intl.supportedValuesOf("timeZone");

  return (
    <>
      <PageHeader title={t.settings.title} />
      <ThemeSync theme={profile.theme} />
      {pay && (
        <p role="status" className={`mb-4 rounded-lg p-3 text-sm ${pay === "ok" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-amber-500/10 text-amber-700 dark:text-amber-400"}`}>
          {pay === "ok" ? t.sms.payOk : pay === "cancelled" ? t.sms.payCancelled : t.sms.payFailed}
        </p>
      )}
      <div className="grid gap-6">
        <Card id="account" className="scroll-mt-20">
          <CardHeader><CardTitle>{t.profile.title}</CardTitle></CardHeader>
          <CardContent className="max-w-xl">
            <IdentityForm profile={profile} avatarUrl={profile.avatar_path ? (await signedAvatarUrls(supabase, [profile.avatar_path])).get(profile.avatar_path) ?? null : null} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{t.settings.profile}</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={saveProfileAction} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field label={t.settings.language}>
                <NativeSelect name="locale" defaultValue={profile.locale}><option value="fa">فارسی</option><option value="en">English</option></NativeSelect>
              </Field>
              <Field label={t.settings.defaultCalendar}>
                <NativeSelect name="default_calendar" defaultValue={profile.default_calendar}>
                  <option value="jalali">{t.calendars.jalali}</option><option value="gregorian">{t.calendars.gregorian}</option>
                </NativeSelect>
              </Field>
              <Field label={t.settings.timezone}>
                <NativeSelect name="timezone" defaultValue={profile.timezone} dir="ltr">
                  {zones.map((z) => <option key={z} value={z}>{z}</option>)}
                </NativeSelect>
              </Field>
              <Field label={t.settings.theme}>
                <NativeSelect name="theme" defaultValue={profile.theme}>
                  {(["system", "light", "dark"] as const).map((x) => <option key={x} value={x}>{t.settings.themes[x]}</option>)}
                </NativeSelect>
              </Field>
              <Field label={t.settings.defaultSendTime}>
                <Input name="default_send_time" type="time" required defaultValue={profile.default_send_time.slice(0, 5)} dir="ltr" />
              </Field>
              <div className="flex items-end justify-end sm:col-span-2 lg:col-span-3"><SubmitButton>{t.common.save}</SubmitButton></div>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>{t.reminders.defaults}</CardTitle><CardDescription>{t.reminders.hint}</CardDescription></CardHeader>
          <CardContent><RemindersEditor rules={rules} contactId={null} /></CardContent>
        </Card>

        <Card id="push" className="scroll-mt-20">
          <CardHeader><CardTitle>{t.settings.push}</CardTitle></CardHeader>
          <CardContent><PushToggle /></CardContent>
        </Card>

        {SMS_ENABLED && (
          <Card id="sms" className="scroll-mt-20">
            <CardHeader><CardTitle>{t.sms.title}</CardTitle></CardHeader>
            <CardContent><SmsCredit credit={profile.sms_credit ?? 0} upcoming={upcomingSms} packages={packages} payments={payments} /></CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle>{t.settings.backup}</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <LinkButton variant="outline" href="/api/export?format=json" prefetch={false}><Download /> {t.settings.exportJson}</LinkButton>
            <LinkButton variant="outline" href="/api/export?format=csv" prefetch={false}><Download /> {t.settings.exportCsv}</LinkButton>
            <LinkButton variant="outline" href="/api/export?format=ics" prefetch={false}><CalendarPlus /> {t.settings.exportIcs}</LinkButton>
            <p className="basis-full text-xs text-muted-foreground">{t.settings.exportIcsHint}</p>
          </CardContent>
        </Card>
        <Card id="delete" className="scroll-mt-20 border-destructive/30">
          <CardHeader><CardTitle>{t.settings.deleteTitle}</CardTitle><CardDescription>{t.settings.deleteHint}</CardDescription></CardHeader>
          <CardContent>
            <ActionForm action={deleteAccountAction} className="flex flex-wrap items-end gap-2">
              <Field label={t.settings.deleteLabel.replace("{word}", t.settings.deleteWord)} htmlFor="confirm-delete" className="min-w-0 flex-1 basis-48">
                <Input id="confirm-delete" name="confirm" required autoComplete="off" />
              </Field>
              <SubmitButton variant="destructive">{t.settings.deleteBtn}</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        {/* The avatar license (CC BY 4.0) needs its credit reachable: it lives on /licenses. */}
        <div className="flex gap-4 text-xs text-muted-foreground">
          <Link href="/privacy" className="hover:underline">{t.settings.privacy}</Link>
          <Link href="/licenses" className="hover:underline">مجوزها</Link>
        </div>
      </div>
    </>
  );
}
