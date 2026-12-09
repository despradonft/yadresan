"use client";
import { ArrowRight, MessageSquareText, Smartphone } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { SubmitButton } from "@/components/form";
import { Input } from "@/components/ui/input";
import { formatIranMobile } from "@/core/index.ts";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { sendPhoneCode, verifyPhoneCode, type PhoneState } from "./actions";

const RESEND_SECONDS = 60;

/** Two steps: mobile number → 6-digit code. The code form keeps the number so a wrong code can be retried. */
export function PhoneLogin({ demo }: { demo: boolean }) {
  const { t, locale } = useT();
  const [sendState, sendAction] = useActionState(sendPhoneCode, {});
  const [verifyState, verifyAction] = useActionState(verifyPhoneCode, {});
  const [editing, setEditing] = useState(false);
  const onCode = sendState.step === "code" && !editing;

  if (!onCode) {
    return (
      <form action={(fd) => { setEditing(false); return sendAction(fd); }} className="grid gap-3">
        <label htmlFor="phone" className="text-sm font-medium">{t.auth.phone}</label>
        <div className="flex items-center gap-2 rounded-xl border bg-background px-3 focus-within:ring-2 focus-within:ring-primary/40" dir="ltr">
          <Smartphone className="size-4 text-muted-foreground" />
          <span className="text-sm text-muted-foreground">+98</span>
          <Input
            id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" required autoFocus
            placeholder={t.auth.phoneHint} defaultValue={sendState.phone ? sendState.phone.replace(/^\+98/, "0") : undefined}
            className="h-12 border-0 px-0 text-lg tracking-wide shadow-none focus-visible:ring-0"
          />
        </div>
        <Status state={sendState} />
        <SubmitButton className="h-12 w-full text-base">{t.auth.sendCode} <ArrowRight className="rtl:rotate-180" /></SubmitButton>
      </form>
    );
  }

  const phone = sendState.phone!;
  return (
    <div className="grid gap-3">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <MessageSquareText className="size-4 text-primary" />
        <span>
          {t.auth.codeSentTo.split("{phone}")[0]}
          <bdi dir="ltr" className="font-medium text-foreground">{num(formatIranMobile(phone), locale)}</bdi>
          {t.auth.codeSentTo.split("{phone}")[1]}
        </span>
      </p>
      <form action={verifyAction} className="grid gap-3">
        <input type="hidden" name="phone" value={phone} />
        <label htmlFor="code" className="sr-only">{t.auth.code}</label>
        <Input
          id="code" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={6} pattern="[0-9۰-۹]{6}"
          placeholder="••••••" dir="ltr" className="h-14 text-center text-2xl font-bold tracking-[0.6em]"
        />
        {demo && <p className="text-center text-xs text-muted-foreground">{t.auth.demoCode}</p>}
        <Status state={verifyState} />
        <SubmitButton className="h-12 w-full text-base">{t.auth.verify}</SubmitButton>
      </form>
      <div className="flex items-center justify-between text-sm">
        <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setEditing(true)}>{t.auth.editPhone}</button>
        <Resend phone={phone} sentAt={sendState.sentAt ?? 0} resend={sendAction} />
      </div>
    </div>
  );
}

function Resend({ phone, sentAt, resend }: { phone: string; sentAt: number; resend: (fd: FormData) => void }) {
  const { t, locale } = useT();
  const left = () => Math.max(0, RESEND_SECONDS - Math.floor((Date.now() - sentAt) / 1000));
  const [secs, setSecs] = useState(left);
  useEffect(() => {
    const id = setInterval(() => setSecs(left()), 1000);
    return () => clearInterval(id);
  });
  if (secs > 0) return <span className="text-muted-foreground tabular">{t.auth.resendIn.replace("{s}", num(secs, locale))}</span>;
  return (
    <form action={resend}>
      <input type="hidden" name="phone" value={phone} />
      <button className="font-medium text-primary">{t.auth.resend}</button>
    </form>
  );
}

function Status({ state }: { state: PhoneState }) {
  if (!state.error) return null;
  return <p className="text-sm text-destructive" role="alert">{state.error}</p>;
}
