"use client";
import Image from "next/image";
import { CalendarDays, Images, LayoutDashboard, LogOut, MessageSquareText, PartyPopper, Plus, Send, Settings, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AppName } from "@/components/app-name";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

/** Saved pages hold personal data: drop them when the user signs out (cache name matches public/sw.js). */
const clearPageCache = () => { if ("caches" in window) void caches.delete("birthday-pages-v1"); };

const ITEMS = [
  { href: "/dashboard", key: "dashboard", icon: LayoutDashboard, mobile: true },
  { href: "/contacts", key: "contacts", icon: Users, mobile: true },
  { href: "/calendar", key: "calendar", icon: CalendarDays, mobile: true },
  { href: "/templates", key: "templates", icon: MessageSquareText, mobile: false },
  { href: "/cards", key: "cards", icon: Images, mobile: false },
  { href: "/walls", key: "walls", icon: PartyPopper, mobile: false },
  { href: "/jobs", key: "jobs", icon: Send, mobile: true },
  { href: "/settings", key: "settings", icon: Settings, mobile: true },
] as const;

export function AppNav({ logout, me }: { logout: () => Promise<void>; me: { name: string | null; avatar: string | null } }) {
  const path = usePathname();
  const { t } = useT();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <>
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e bg-card p-4 md:flex">
        <Link href="/dashboard" className="mb-6 flex items-center gap-2.5 px-2 pt-1 text-lg font-extrabold">
          <Image src="/icons/icon.svg" alt="" width={32} height={32} className="rounded-lg" /> <AppName parts={t.brand} />
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {ITEMS.map(({ href, key, icon: Icon }) => (
            <Link
              key={href} href={href}
              className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", active(href) && "bg-accent text-accent-foreground hover:bg-accent hover:text-accent-foreground")}
            >
              <Icon className="size-[18px]" strokeWidth={active(href) ? 2.3 : 1.9} />
              {t.nav[key]}
            </Link>
          ))}
        </nav>
        <Link href="/settings#account" className="mb-1 flex items-center gap-3 rounded-lg border-t p-2 pt-3 hover:bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL */}
          {me.avatar ? <img src={me.avatar} alt="" className="size-9 rounded-full object-cover" />
            : <span className="grid size-9 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">{me.name?.trim()[0] ?? "🙂"}</span>}
          <span className="truncate text-sm font-medium">{me.name ?? t.profile.title}</span>
        </Link>
        <form action={logout} onSubmit={clearPageCache}>
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-muted">
            <LogOut className="size-4" /> {t.nav.logout}
          </button>
        </form>
      </aside>

      {/* Android-style floating add button on the screens where adding a person is the next step */}
      {["/dashboard", "/contacts", "/calendar"].includes(path) && (
        <Link
          href="/contacts/new" aria-label={t.contacts.new} title={t.contacts.new}
          className="fixed end-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-black/20 transition-transform active:scale-95 md:hidden"
        >
          <Plus className="size-6" strokeWidth={2.4} />
        </Link>
      )}

      {/* mobile bottom bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {ITEMS.filter((i) => i.mobile).map(({ href, key, icon: Icon }) => (
          <Link key={href} href={href} className={cn("flex flex-1 flex-col items-center gap-1 pt-2 pb-1.5 text-[11px] font-medium text-muted-foreground", active(href) && "text-accent-foreground")}>
            <span className={cn("grid h-8 w-14 place-items-center rounded-full transition-colors", active(href) && "bg-accent")}>
              <Icon className="size-5" strokeWidth={active(href) ? 2.4 : 2} />
            </span>
            {t.nav[key]}
          </Link>
        ))}
      </nav>
    </>
  );
}

export function MobileHeader({ logout }: { logout: () => Promise<void> }) {
  const { t } = useT();
  const path = usePathname();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card px-4 md:hidden">
      <Link href="/dashboard" className="flex items-center gap-2 font-bold">
        <Image src="/icons/icon.svg" alt="" width={28} height={28} className="rounded-lg" /> <AppName parts={t.brand} />
      </Link>
      {/* Pages that do not fit in the bottom bar */}
      <div className="flex gap-1">
        {ITEMS.filter((i) => !i.mobile).map(({ href, key, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-label={t.nav[key]}
            title={t.nav[key]}
            className={cn("grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted", path.startsWith(href) && "bg-accent text-accent-foreground")}
          >
            <Icon className="size-5" />
          </Link>
        ))}
        <form action={logout} onSubmit={clearPageCache}>
          <button aria-label={t.nav.logout} title={t.nav.logout} className="grid size-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted">
            <LogOut className="size-5" />
          </button>
        </form>
      </div>
    </header>
  );
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
