"use client";
import { Eye, EyeOff } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import { Field, SubmitButton } from "@/components/form";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { magicLink, signIn, signUp, verifyEmailCode, type AuthState } from "./actions";
import { PhoneLogin } from "./phone-login";
import { SMS_ENABLED } from "@/types/domain";

function Status({ state }: { state: AuthState }) {
  if (state.error) return <p className="text-sm text-destructive" role="alert">{state.error}</p>;
  if (state.message) return <p className="text-sm text-emerald-600" role="status">{state.message}</p>;
  return null;
}

/** Email first: free to run. Phone + SMS code (each login costs an SMS) comes back with SMS_ENABLED. */
export function LoginForms({ demo }: { demo: boolean }) {
  const { t } = useT();
  const [method, setMethod] = useState<"phone" | "email">("email");
  if (!SMS_ENABLED) return <EmailForms />;
  return (
    <div className="grid gap-5">
      {method === "phone" ? <PhoneLogin demo={demo} /> : <EmailForms />}
      <button type="button" onClick={() => setMethod(method === "phone" ? "email" : "phone")} className="text-center text-sm text-muted-foreground hover:text-foreground">
        {method === "phone" ? t.auth.withEmail : t.auth.withPhone}
      </button>
    </div>
  );
}

function EmailForms() {
  const { t } = useT();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [loginState, loginAction] = useActionState(signIn, {});
  const [signupState, signupAction] = useActionState(signUp, {});
  const [magicState, magicAction] = useActionState(magicLink, {});
  const [codeState, codeAction] = useActionState(verifyEmailCode, {});
  // one email for all three forms: typed once, it is already in the magic-link box when the password is forgotten
  const [email, setEmail] = useState("");
  const magicRef = useRef<HTMLInputElement>(null);
  const emailInput = (id: string) => (
    <Input
      id={id} name="email" type="email" required autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} dir="ltr"
      value={email} onChange={(e) => setEmail(e.target.value.trim())}
    />
  );

  return (
    <Card className="shadow-none ring-0">
      <CardContent className="grid gap-5 px-0">
        <div role="tablist" className="grid grid-cols-2 rounded-lg bg-muted p-1 text-sm">
          {(["login", "signup"] as const).map((m) => (
            <button
              key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
              className={cn("rounded-md py-2 text-muted-foreground transition-colors", mode === m && "bg-background font-semibold text-foreground shadow-sm")}
            >
              {t.auth[m]}
            </button>
          ))}
        </div>

        {mode === "login" ? (
          <form key="login" action={loginAction} className="grid gap-3">
            <Field label={t.auth.email} htmlFor="email">{emailInput("email")}</Field>
            <Field label={t.auth.password} htmlFor="password"><PasswordInput id="password" autoComplete="current-password" /></Field>
            <Status state={loginState} />
            <SubmitButton className="h-10 w-full">{t.auth.login}</SubmitButton>
            <button type="button" onClick={() => magicRef.current?.focus()} className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
              {t.auth.forgot}
            </button>
          </form>
        ) : (
          <form key="signup" action={signupAction} className="grid gap-3">
            <Field label={t.auth.name} htmlFor="name"><Input id="name" name="name" autoComplete="name" maxLength={100} defaultValue={signupState.name} /></Field>
            <Field label={t.auth.email} htmlFor="semail">{emailInput("semail")}</Field>
            <Field label={t.auth.password} htmlFor="spassword">
              <PasswordInput id="spassword" autoComplete="new-password" minLength={8} describedBy="spassword-hint" />
              <span id="spassword-hint" className="text-xs text-muted-foreground">{t.auth.passwordHint}</span>
            </Field>
            <Status state={signupState} />
            <SubmitButton className="h-10 w-full">{t.auth.signup}</SubmitButton>
          </form>
        )}

        <p className="text-center text-sm text-muted-foreground">
          {mode === "login" ? t.auth.noAccount : t.auth.haveAccount}{" "}
          <button type="button" onClick={() => setMode(mode === "login" ? "signup" : "login")} className="font-medium text-primary hover:underline">
            {t.auth[mode === "login" ? "signup" : "login"]}
          </button>
        </p>

        <div className="grid gap-2 border-t pt-4">
          <p className="text-center text-xs text-muted-foreground">{t.auth.orMagic}</p>
          <form action={magicAction} className="flex gap-2">
            <Input
              ref={magicRef} name="email" type="email" required inputMode="email" autoCapitalize="none" spellCheck={false}
              placeholder={t.auth.email} dir="ltr" aria-label={t.auth.email} value={email} onChange={(e) => setEmail(e.target.value.trim())}
            />
            <SubmitButton variant="outline">{t.auth.magicLink}</SubmitButton>
          </form>
          <Status state={magicState} />
          {magicState.step === "code" && (
            <form action={codeAction} className="grid gap-2">
              <input type="hidden" name="email" value={magicState.email} />
              <label htmlFor="email-code" className="text-xs text-muted-foreground">{t.auth.emailCode}</label>
              <div className="flex gap-2">
                <Input
                  id="email-code" name="code" inputMode="numeric" autoComplete="one-time-code" required autoFocus maxLength={10} pattern="[0-9۰-۹]{6,10}"
                  placeholder="••••••" dir="ltr" className="h-10 text-center text-lg font-bold tracking-[0.4em]"
                />
                <SubmitButton className="h-10">{t.auth.verify}</SubmitButton>
              </div>
              <Status state={codeState} />
            </form>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function PasswordInput({ id, autoComplete, minLength, describedBy }: { id: string; autoComplete: string; minLength?: number; describedBy?: string }) {
  const { t } = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id} name="password" type={show ? "text" : "password"} required minLength={minLength} maxLength={72}
        autoComplete={autoComplete} dir="ltr" className="pr-10" aria-describedby={describedBy}
      />
      <button
        type="button" onClick={() => setShow(!show)} aria-label={show ? t.auth.hidePassword : t.auth.showPassword} aria-pressed={show}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
