"use client";
import { useEffect, useState } from "react";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";

/** Live countdown to `target` (ISO instant: local midnight of the birthday). */
export function Countdown({ target }: { target: string }) {
  const { t, locale } = useT();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now === null) return <div className="h-16" />;

  const ms = new Date(target).getTime() - now;
  if (ms <= 0) return <p className="text-xl font-bold text-primary">{t.dashboard.isToday}</p>;
  const s = Math.floor(ms / 1000);
  const parts = [
    [Math.floor(s / 86400), t.common.days],
    [Math.floor((s % 86400) / 3600), t.dashboard.hours],
    [Math.floor((s % 3600) / 60), t.dashboard.minutes],
    [s % 60, t.dashboard.seconds],
  ] as const;
  return (
    <div className="flex gap-2" dir="ltr">
      {(locale === "fa" ? [...parts].reverse() : parts).map(([v, label]) => (
        <div key={label} className="min-w-16 rounded-xl bg-primary/10 px-3 py-2 text-center">
          <div className="tabular text-2xl font-bold text-primary">{num(String(v).padStart(2, "0"), locale)}</div>
          <div className="text-xs text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  );
}
