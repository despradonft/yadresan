import { BellRing, CalendarHeart, Images } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppName } from "@/components/app-name";
import { LocaleSwitch } from "@/components/layout/locale-switch";
import { ContactAvatar } from "@/components/birthday/contact-avatar";
import { num } from "@/lib/format";
import { getDict } from "@/lib/i18n/server";
import { isDemo } from "@/lib/supabase/demo";
import { ClearPhone } from "./clear-phone";
import { LoginForms } from "./login-forms";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t, locale } = await getDict();
  const linkError = (await searchParams).error === "link";
  const features = [
    { icon: CalendarHeart, text: t.auth.feature1 },
    { icon: BellRing, text: t.auth.feature2 },
    { icon: Images, text: t.auth.feature3 },
  ];
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <ClearPhone />
      {/* Brand panel: fixed light-theme rose in both themes (dark --primary is a pale pink), product preview as the visual */}
      <section className="relative hidden flex-col justify-between gap-10 overflow-hidden bg-[oklch(0.56_0.2_12)] p-12 text-white lg:flex xl:p-16 [@media(max-height:900px)]:gap-6 [@media(max-height:900px)]:py-8">
        <div className="flex items-center gap-3 text-lg font-bold">
          <Image src="/icons/icon.svg" alt="" width={40} height={40} className="rounded-xl ring-2 ring-white/30" /> <AppName parts={t.brand} accentClass="opacity-70" />
        </div>
        <div className="grid max-w-lg gap-10 [@media(max-height:900px)]:gap-7">
          <div className="rise grid gap-4">
            <h2 className="text-5xl leading-[1.35] xl:text-6xl" style={{ fontFamily: "Lalezar, var(--font-sans)" }}>{t.auth.heroTitle}</h2>
            <p className="text-lg leading-relaxed text-white/85">{t.auth.heroLead}</p>
          </div>
          <div className="rise [--d:150ms]"><PreviewCard t={t} locale={locale} /></div>
          <ul className="rise mt-6 grid gap-3.5 [--d:300ms] [@media(max-height:900px)]:hidden">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-white/90">
                <span className="grid size-8 place-items-center rounded-lg bg-white/12"><Icon className="size-4.5" strokeWidth={1.75} /></span> {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-white/65">{t.auth.heroFoot}</p>
      </section>

      {/* Form */}
      <section className="flex flex-col lg:p-10">
        {/* Phone header band: kept short so the first field stays above the keyboard */}
        <div className="relative overflow-hidden rounded-b-[2rem] bg-[oklch(0.56_0.2_12)] px-6 pt-5 pb-7 text-white lg:hidden">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2.5 font-bold">
              <Image src="/icons/icon.svg" alt="" width={32} height={32} className="rounded-lg ring-2 ring-white/30" priority /> <AppName parts={t.brand} accentClass="opacity-70" />
            </span>
            <span className="text-white/85 [&_button]:text-white/85"><LocaleSwitch /></span>
          </div>
          <p className="mt-5 max-w-[14rem] text-[1.7rem] leading-snug" style={{ fontFamily: "Lalezar, var(--font-sans)" }}>{t.auth.heroTitle}</p>
          <img src="/illustrations/birthday-cake.svg" alt="" aria-hidden className="pointer-events-none absolute end-5 bottom-4 size-24" />
        </div>
        <div className="hidden justify-end lg:flex"><LocaleSwitch /></div>
        <div className="rise mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-7 px-6 py-6 sm:px-0 lg:py-8">
          <div className="grid gap-2">
            <h1 className="text-2xl font-bold sm:text-3xl">{t.auth.welcomeBack}</h1>
            <p className="text-sm text-muted-foreground">{t.auth.loginLead}</p>
          </div>
          {linkError && <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">{t.auth.linkExpired}</p>}
          <LoginForms demo={isDemo} />
          <Link href="/privacy" className="text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">{t.auth.terms}</Link>
        </div>
      </section>
    </main>
  );
}

type T = Awaited<ReturnType<typeof getDict>>["t"];

/** Decorative app preview with sample Persian names; no real data. */
function PreviewCard({ t, locale }: { t: T; locale: "fa" | "en" }) {
  const rows = [
    { name: "سارا احمدی", age: 28, days: 0, gender: "female" },
    { name: "علی رضایی", age: 35, days: 3, gender: "male" },
    { name: "مریم کریمی", age: 41, days: 6, gender: "female" },
  ] as const;
  // live Jalali date in Iran time, so the sample reads like today's real screen
  const today = new Intl.DateTimeFormat(locale === "fa" ? "fa-IR-u-ca-persian" : "en-US-u-ca-persian", { day: "numeric", month: "long", timeZone: "Asia/Tehran" }).format(new Date());
  return (
    <div aria-hidden className="relative me-14 mb-6 rounded-2xl bg-card p-5 text-card-foreground shadow-2xl shadow-black/20">
      <img src="/illustrations/birthday-cake.svg" alt="" className="absolute -top-9 -end-10 size-24 rotate-6" />
      <p className="mb-3 grid gap-0.5 text-sm"><span className="font-semibold">{t.auth.previewTitle}</span><span className="text-xs text-muted-foreground">{t.common.today}{locale === "fa" ? "،" : ","} {today}</span></p>
      <ul className="grid gap-1">
        {rows.map((r, i) => (
          <li key={r.name} className={i === 0 ? "flex items-center gap-3 rounded-xl bg-accent p-2.5" : "flex items-center gap-3 p-2.5"}>
            <ContactAvatar name={r.name} gender={r.gender} age={r.age} seed={r.name} className={i === 0 ? "size-11 ring-2 ring-celebrate ring-offset-2 ring-offset-accent" : "size-11"} />
            <span className="grid flex-1 gap-0.5">
              <span className="font-semibold">{r.name}</span>
              <span className="text-xs text-muted-foreground">{t.auth.previewAge.replace("{n}", num(r.age, locale))}</span>
            </span>
            {r.days === 0
              ? <span className="rounded-full bg-celebrate px-2.5 py-1 text-xs font-bold text-celebrate-foreground">{t.common.today}</span>
              : <span className="text-xs text-muted-foreground">{t.auth.previewIn.replace("{n}", num(r.days, locale))}</span>}
          </li>
        ))}
      </ul>
      {/* the reminder itself, as it lands on the phone */}
      <div className="rise absolute -bottom-12 -start-8 flex w-[85%] items-start gap-3 rounded-2xl bg-card/95 p-3.5 shadow-xl shadow-black/25 ring-1 ring-black/5 [--d:450ms] dark:ring-white/10">
        <span className="relative shrink-0"><ContactAvatar name={rows[1].name} gender={rows[1].gender} age={rows[1].age} seed={rows[1].name} /><img src="/icons/icon.svg" alt="" className="absolute -end-1 -bottom-1 size-5 rounded-md ring-2 ring-card" /></span>
        <span className="grid gap-0.5 text-sm">
          <span className="flex justify-between text-xs text-muted-foreground"><b className="font-semibold text-foreground">{t.brand.join("")}</b>{t.auth.previewNow}</span>
          {t.auth.previewNotify.replace("{name}", rows[1].name)}
        </span>
      </div>
    </div>
  );
}
