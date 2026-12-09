"use client";
import { Camera, Check, Smartphone } from "lucide-react";
import { useState } from "react";
import { saveIdentityAction } from "@/app/(app)/actions";
import { ActionForm, Field, SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { formatIranMobile } from "@/core/index.ts";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { ACCENTS, type Accent, type Profile } from "@/types/domain";

const SWATCH: Record<Accent, string> = {
  anar: "bg-[oklch(0.56_0.2_12)]", firuzeh: "bg-[oklch(0.5_0.09_200)]", lajvard: "bg-[oklch(0.5_0.15_265)]",
  zafaran: "bg-[oklch(0.52_0.13_50)]", pesteh: "bg-[oklch(0.5_0.12_145)]", bademjan: "bg-[oklch(0.5_0.16_320)]",
};

/** Name, photo and accent color. `next="dashboard"` is the onboarding variant. */
export function IdentityForm({ profile, avatarUrl, next }: { profile: Pick<Profile, "display_name" | "accent" | "phone">; avatarUrl: string | null; next?: "dashboard" }) {
  const { t, locale } = useT();
  const [preview, setPreview] = useState(avatarUrl);
  const [name, setName] = useState(profile.display_name ?? "");
  const [accent, setAccent] = useState<Accent>(profile.accent);
  const initials = name.trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "🙂";

  return (
    <ActionForm action={saveIdentityAction} className="grid gap-5">
      {next && <input type="hidden" name="next" value={next} />}
      <div className="flex items-center gap-4">
        <label className="group relative size-24 shrink-0 cursor-pointer overflow-hidden rounded-full bg-primary/15 text-3xl font-bold text-primary ring-4 ring-primary/20">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL or local blob preview */}
          {preview ? <img src={preview} alt="" className="size-full object-cover" /> : <span className="grid size-full place-items-center">{initials}</span>}
          <span className="absolute inset-0 grid place-items-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
            <Camera className="size-6" />
          </span>
          <input
            type="file" name="avatar" accept="image/jpeg,image/png,image/webp" className="sr-only" aria-label={t.profile.photo}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) setPreview(URL.createObjectURL(f)); }}
          />
        </label>
        <div className="grid gap-1 text-sm">
          <span className="font-medium">{t.profile.photo}</span>
          <span className="text-muted-foreground">{t.profile.photoHint}</span>
          {profile.phone && (
            <span className="mt-1 flex items-center gap-1 text-muted-foreground">
              <Smartphone className="size-4" /><bdi dir="ltr">{num(formatIranMobile(profile.phone.startsWith("+") ? profile.phone : `+${profile.phone}`), locale)}</bdi>
            </span>
          )}
        </div>
      </div>

      <Field label={t.profile.name}>
        <Input name="display_name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder={t.profile.namePh} className="h-11" />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{t.profile.accent}</legend>
        <div className="flex flex-wrap gap-3" role="radiogroup">
          {ACCENTS.map((a) => (
            <label key={a} className="cursor-pointer" title={t.profile.accents[a]}>
              <input
                type="radio" name="accent" value={a} checked={accent === a} className="peer sr-only"
                onChange={(e) => {
                  setAccent(a);
                  // live preview: <html> and the nearest shell that carries its own data-accent
                  document.documentElement.dataset.accent = a;
                  e.currentTarget.parentElement?.closest<HTMLElement>("[data-accent]")?.setAttribute("data-accent", a);
                }}
              />
              <span className={cn("grid size-10 place-items-center rounded-full text-white ring-offset-2 ring-offset-background transition peer-focus-visible:ring-2 peer-focus-visible:ring-foreground", SWATCH[a], accent === a && "ring-2 ring-foreground")}>
                {accent === a && <Check className="size-5" />}
              </span>
              <span className="sr-only">{t.profile.accents[a]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <SubmitButton className={cn(next && "h-12 w-full text-base")}>{next ? t.profile.start : t.common.save}</SubmitButton>
    </ActionForm>
  );
}
