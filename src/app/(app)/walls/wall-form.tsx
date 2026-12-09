"use client";
import { PartyPopper } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ActionForm, CheckboxField, Field, NativeSelect, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n/client";
import { TUNES } from "@/lib/tunes";
import { WALL_OCCASIONS, type CalendarType, type WallOccasion } from "@/types/domain";
import { createWallAction } from "../actions";

type Person = { id: string; label: string };

/** New wall: for a contact or for me, any occasion, opening on the birthday, on a date, or right away. */
/** existing: contact id → a birthday wall of theirs still running, so the user opens it instead of starting a twin. */
export function WallForm({ people, cards, meName, calendar, initialTarget, existing = {} }: { people: Person[]; cards: { id: string; name: string }[]; meName: string; calendar: CalendarType; initialTarget?: string; existing?: Record<string, string> }) {
  const { t } = useT();
  const [target, setTarget] = useState(initialTarget ?? people[0]?.id ?? "me");
  const [occasion, setOccasion] = useState<WallOccasion>("birthday");
  const canAuto = target !== "me" && occasion === "birthday";
  const [whenPick, setWhen] = useState<"auto" | "date" | "now">("auto");
  const when = !canAuto && whenPick === "auto" ? "date" : whenPick; // the birthday option only exists for a contact's birthday
  const months = calendar === "jalali" ? t.jalaliMonths : t.gregorianMonths;

  return (
    <ActionForm action={createWallAction} className="grid gap-4">
      <Field label={t.walls.forWho} htmlFor="target">
        <NativeSelect id="target" name="target" value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="me">{t.walls.meName.replace("{name}", meName)}</option>
          {people.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t.walls.occasion} htmlFor="occasion">
        <NativeSelect id="occasion" name="occasion" value={occasion} onChange={(e) => setOccasion(e.target.value as WallOccasion)}>
          {WALL_OCCASIONS.map((o) => <option key={o} value={o}>{t.walls.occasions[o].label}</option>)}
        </NativeSelect>
      </Field>
      {occasion === "birthday" && existing[target] && (
        <p className="rounded-lg bg-primary/10 p-3 text-sm">
          {t.walls.alreadyHas} <Link href={`/walls/${existing[target]}`} className="font-semibold text-primary underline">{t.walls.openIt}</Link>
        </p>
      )}
      <Field label={t.walls.opens} htmlFor="when">
        <NativeSelect id="when" name="when" value={when} onChange={(e) => setWhen(e.target.value as typeof whenPick)}>
          {canAuto && <option value="auto">{t.walls.opensAuto}</option>}
          <option value="date">{t.walls.opensDate}</option>
          <option value="now">{t.walls.opensNow}</option>
        </NativeSelect>
      </Field>
      {when !== "now" && (
        <Field label={t.walls.atTime} htmlFor="time">
          <Input id="time" name="time" type="time" dir="ltr" defaultValue="00:00" required className="w-32" />
        </Field>
      )}
      {when === "date" && (
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <NativeSelect name="month" aria-label={t.walls.month} defaultValue="1">
            {months.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </NativeSelect>
          <NativeSelect name="day" aria-label={t.walls.day} defaultValue="1">
            {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{(i + 1).toLocaleString(calendar === "jalali" ? "fa-IR" : "en")}</option>)}
          </NativeSelect>
        </div>
      )}
      <Field label={t.walls.card} htmlFor="card_template_id">
        <NativeSelect id="card_template_id" name="card_template_id" defaultValue="">
          <option value="">{t.walls.autoCard}</option>
          {cards.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </NativeSelect>
      </Field>
      <Field label={t.walls.tune} htmlFor="tune">
        {/* keyed so the default follows the occasion: Happy Birthday only suits a birthday */}
        <NativeSelect key={occasion} id="tune" name="tune" defaultValue={occasion === "birthday" ? "hb-piano" : "party"}>
          <option value="">{t.cards.tunes.none}</option>
          {TUNES.map((id) => <option key={id} value={id}>{t.cards.tunes[id]}</option>)}
        </NativeSelect>
      </Field>
      {target !== "me" && <CheckboxField name="require_approval" label={t.walls.approval} />}
      <SubmitButton><PartyPopper /> {t.walls.create}</SubmitButton>
    </ActionForm>
  );
}
