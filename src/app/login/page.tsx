import { BellRing, CalendarHeart, Images } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { AppName } from "@/components/app-name";
import { LocaleSwitch } from "@/components/layout/locale-switch";
import { getDict } from "@/lib/i18n/server";
import { isDemo } from "@/lib/supabase/demo";
import { ClearPhone } from "./clear-phone";
import { LoginForms } from "./login-forms";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { t } = await getDict();
  const linkError = (await searchParams).error === "link";
  const features = [
    { icon: CalendarHeart, text: t.auth.feature1 },
    { icon: BellRing, text: t.auth.feature2 },
    { icon: Images, text: t.auth.feature3 },
  ];
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <ClearPhone />
      {/* Brand panel: solid brand color, one illustration cluster */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-primary p-12 text-primary-foreground lg:flex">
        <div className="pointer-events-none absolute -end-6 top-24 flex items-end gap-2 opacity-95" aria-hidden>
          <img src="/illustrations/balloon.svg" alt="" className="size-20 -rotate-12" />
          <img src="/illustrations/birthday-cake.svg" alt="" className="size-36" />
          <img src="/illustrations/wrapped-gift.svg" alt="" className="size-20" />
        </div>
        <div className="flex items-center gap-3 text-lg font-bold">
          <Image src="/icons/icon.svg" alt="" width={40} height={40} className="rounded-lg ring-2 ring-primary-foreground/30" /> <AppName parts={t.brand} accentClass="opacity-65" />
        </div>
        <div className="grid max-w-md gap-6">
          <h2 className="text-4xl leading-snug font-extrabold">{t.auth.heroTitle}</h2>
          <p className="text-lg leading-relaxed text-primary-foreground/80">{t.auth.heroLead}</p>
          <ul className="grid gap-4 border-t border-primary-foreground/20 pt-6">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-primary-foreground/90">
                <Icon className="size-5 text-celebrate" strokeWidth={1.75} /> {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-primary-foreground/60">{t.auth.heroFoot}</p>
      </section>

      {/* Form */}
      <section className="flex flex-col p-6 sm:p-10">
        <div className="flex justify-end"><LocaleSwitch /></div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 py-8">
          <div className="grid gap-2 text-center lg:text-start">
            <div className="mb-2 grid justify-items-center lg:hidden">
              <Image src="/icons/icon.svg" alt="" width={64} height={64} className="rounded-2xl shadow-md shadow-primary/20" priority />
            </div>
            <h1 className="text-2xl font-bold">{t.auth.welcomeBack}</h1>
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
