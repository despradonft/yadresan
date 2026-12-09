"use client";
import { useState } from "react";
import { toast } from "sonner";
import { buySmsAction } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import type { Payment, SmsPackage } from "@/types/domain";

/** Balance, upcoming need, packages (prices in Toman, stored in Rial) and recent payments. */
export function SmsCredit({ credit, upcoming, packages, payments }: { credit: number; upcoming: number; packages: SmsPackage[]; payments: Payment[] }) {
  const { t, locale } = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const low = upcoming > credit;
  const price = (rial: number) => `${num((rial / 10).toLocaleString("en-US"), locale)} ${t.sms.toman}`;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b pb-4">
        <div>
          <div className="text-sm text-muted-foreground">{t.sms.balance}</div>
          <div className={cn("text-4xl font-black tabular leading-tight", low && "text-amber-600 dark:text-amber-400")}>
            {num(credit, locale)} <span className="text-base font-normal text-muted-foreground">{t.sms.units}</span>
          </div>
        </div>
        <div className="text-sm text-muted-foreground">{t.sms.upcoming}: <span className="tabular font-semibold text-foreground">{num(upcoming, locale)}</span></div>
      </div>
      {low && <p className="rounded-lg bg-amber-500/10 p-2 text-sm text-amber-700 dark:text-amber-400">⚠️ {t.sms.low}</p>}
      <p className="text-sm text-muted-foreground">{t.sms.hint}</p>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {packages.map((p, i) => (
          <div key={p.id} className={cn("grid min-w-0 gap-2 rounded-xl border p-2.5 text-center sm:p-4", i === 1 && "border-primary/50 bg-primary/5")}>
            <div className="text-xl font-bold tabular sm:text-2xl">{num(p.sms_count, locale)}</div>
            <div className="text-xs text-muted-foreground">{t.sms.units}</div>
            <div className="text-xs font-medium tabular sm:text-sm">{price(p.price_rial)}</div>
            <Button
              disabled={busy !== null}
              variant={i === 1 ? "default" : "outline"}
              onClick={async () => {
                setBusy(p.id);
                const r = await buySmsAction(p.id);
                if (!r.ok || !r.url) { setBusy(null); return toast.error(r.error ?? t.common.error); }
                window.location.href = r.url; // Zarinpal page
              }}
            >
              {busy === p.id ? "…" : t.sms.buy}
            </Button>
          </div>
        ))}
      </div>

      {payments.length > 0 && (
        <div className="grid gap-1">
          <div className="text-sm font-medium">{t.sms.history}</div>
          {payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-1.5 text-xs">
              <span>{num(p.sms_count, locale)} {t.sms.units} · {price(p.amount_rial)}</span>
              <span className={cn(p.status === "paid" ? "text-emerald-600" : p.status === "failed" ? "text-destructive" : "text-muted-foreground")}>
                {t.sms[p.status]}{p.ref_id && ` · ${t.sms.ref} ${p.ref_id}`}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
