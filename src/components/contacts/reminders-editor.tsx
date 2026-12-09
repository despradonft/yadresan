"use client";
import { BellRing, Plus, Trash2 } from "lucide-react";
import { deleteReminderRuleAction, saveReminderRuleAction } from "@/app/(app)/actions";
import { ActionButton, ActionForm, Field, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { USER_CHANNELS, type ReminderRule } from "@/types/domain";

/** CRUD for reminder rules; contactId null edits the user's defaults. */
export function RemindersEditor({ rules, contactId }: { rules: ReminderRule[]; contactId: string | null }) {
  const { t, locale } = useT();
  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {rules.map((r) => (
        <ActionForm key={r.id} action={saveReminderRuleAction} className="grid gap-3 rounded-xl border bg-muted/20 p-3">
          <input type="hidden" name="id" value={r.id} />
          {contactId && <input type="hidden" name="contact_id" value={contactId} />}
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-primary/15 p-1.5 text-primary"><BellRing className="size-4" /></div>
            <span className="flex-1 text-sm font-medium">
              {r.offset_days === 0 ? t.reminders.onDay : `${num(r.offset_days, locale)} ${t.reminders.daysBefore}`}
              <span className="text-muted-foreground"> · {t.reminders.at} <span className="tabular">{num(r.remind_time.slice(0, 5), locale)}</span></span>
            </span>
            <ActionButton action={() => deleteReminderRuleAction(r.id)} variant="ghost" size="icon-sm" confirmText={t.common.confirmDelete}>
              <Trash2 aria-label={t.common.delete} />
            </ActionButton>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <RuleFields rule={r} />
            <SubmitButton variant="outline">{t.common.save}</SubmitButton>
          </div>
        </ActionForm>
      ))}
      <ActionForm action={saveReminderRuleAction} resetOnSuccess className="flex flex-wrap items-end gap-3 rounded-xl border border-dashed p-3 xl:col-span-2">
        {contactId && <input type="hidden" name="contact_id" value={contactId} />}
        <RuleFields />
        <SubmitButton><Plus /> {t.reminders.add}</SubmitButton>
      </ActionForm>
    </div>
  );
}

function RuleFields({ rule }: { rule?: ReminderRule }) {
  const { t } = useT();
  return (
    <>
      <Field label={t.reminders.offset} className="w-24">
        <Input name="offset_days" type="number" min={0} max={60} required defaultValue={rule?.offset_days ?? 1} dir="ltr" />
      </Field>
      {/* Wide enough for a 12-hour "09:00 AM" plus the picker icon, which some browsers show. */}
      <Field label={t.reminders.time} className="w-36">
        <Input name="remind_time" type="time" required defaultValue={rule?.remind_time.slice(0, 5) ?? "09:00"} dir="ltr" />
      </Field>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">{t.reminders.channels}</legend>
        <div className="flex flex-wrap gap-1.5">
          {USER_CHANNELS.map((c) => (
            // Toggle chip: a real checkbox (keyboard + FormData) styled through :has(:checked).
            <label
              key={c}
              className="cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors select-none hover:bg-muted has-checked:border-primary has-checked:bg-primary/15 has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input type="checkbox" name="channels" value={c} defaultChecked={rule ? rule.channels.includes(c) : c === "web_push"} className="sr-only" />
              {t.channels[c]}
            </label>
          ))}
        </div>
      </fieldset>
    </>
  );
}
