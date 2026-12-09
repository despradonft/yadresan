"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { normalizeIranMobile } from "@/core/index.ts";
import { getDict } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import { SMS_ENABLED } from "@/types/domain";

const creds = z.object({ email: z.email().max(254), password: z.string().min(8).max(72) });

async function origin() {
  // the address the user is actually on (vercel.app before the domain is connected); Supabase only
  // redirects to allow-listed URLs, so a forged Host header cannot send the link elsewhere
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return host ? `${h.get("x-forwarded-proto") ?? "https"}://${host}` : process.env.NEXT_PUBLIC_APP_URL!;
}

type Dict = Awaited<ReturnType<typeof getDict>>["t"];

/** Supabase answers in English: show the user their own language. */
function authError(error: { status?: number; code?: string; message: string }, t: Dict) {
  if (error.status === 429) return t.auth.tooMany;
  if (error.code === "user_already_exists" || /already registered/i.test(error.message)) return t.auth.exists;
  if (error.code === "weak_password") return t.auth.shortPassword;
  return t.common.error;
}

/** email/name are echoed back so the form can refill them after React resets it. */
export type AuthState = { error?: string; message?: string; email?: string; name?: string; step?: "code" };

export async function signIn(_: AuthState, fd: FormData): Promise<AuthState> {
  const { t } = await getDict();
  const email = String(fd.get("email") ?? "").slice(0, 254);
  const parsed = creds.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: t.auth.invalid, email };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { error: t.auth.notConfirmed, email };
    if (error.code === "invalid_credentials") return { error: t.auth.invalid, email };
    console.error("signIn failed", error.status, error.code, error.message);
    return { error: authError(error, t), email };
  }
  redirect("/dashboard");
}

export async function signUp(_: AuthState, fd: FormData): Promise<AuthState> {
  const { t, locale } = await getDict();
  const back = { email: String(fd.get("email") ?? "").slice(0, 254), name: String(fd.get("name") ?? "").slice(0, 100) };
  const parsed = creds.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.path[0] === "email" ? t.auth.badEmail : t.auth.shortPassword, ...back };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    ...parsed.data,
    options: {
      emailRedirectTo: `${await origin()}/auth/callback`,
      data: { display_name: String(fd.get("name") ?? "").slice(0, 100), locale },
    },
  });
  if (error) return { error: authError(error, t), ...back };
  if (data.session) redirect("/dashboard"); // email confirmation disabled
  return { message: t.auth.confirmEmail };
}

export async function magicLink(_: AuthState, fd: FormData): Promise<AuthState> {
  const { t, locale } = await getDict();
  const email = z.email().safeParse(fd.get("email"));
  if (!email.success) return { error: t.auth.badEmail, email: String(fd.get("email") ?? "").slice(0, 254) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { emailRedirectTo: `${await origin()}/auth/callback`, data: { locale } },
  });
  if (error) return { error: authError(error, t), email: email.data };
  return { message: t.auth.checkEmail, email: email.data, step: "code" };
}

/**
 * The 6-digit code from the same email. The link only works in the browser that asked for it (PKCE), so inside the
 * Android app, whose mail opens in Chrome, the code is the way in.
 */
export async function verifyEmailCode(_: AuthState, fd: FormData): Promise<AuthState> {
  const { t } = await getDict();
  const email = z.email().safeParse(fd.get("email"));
  if (!email.success) return { error: t.auth.badEmail };
  const token = String(fd.get("code") ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "");
  if (!/^\d{6,10}$/.test(token)) return { error: t.auth.badCode, email: email.data, step: "code" };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token, type: "email" });
  if (error) return { error: error.status === 429 ? t.auth.tooMany : t.auth.badCode, email: email.data, step: "code" };
  const { data: profile } = await supabase.from("profiles").select("display_name").maybeSingle();
  redirect(profile?.display_name ? "/dashboard" : "/welcome");
}

export type PhoneState = { error?: string; phone?: string; step?: "code"; sentAt?: number };

/** Step 1: text a one-time code (Supabase Auth → send-sms-hook → SMS panel). New numbers get an account. */
export async function sendPhoneCode(_: PhoneState, fd: FormData): Promise<PhoneState> {
  const { t, locale } = await getDict();
  if (!SMS_ENABLED) return { error: t.auth.smsFailed }; // the hidden form can still be posted to
  const raw = String(fd.get("phone") ?? "").slice(0, 30);
  const phone = normalizeIranMobile(raw);
  if (!phone) return { error: t.auth.badPhone, phone: raw };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ phone, options: { data: { locale } } });
  if (error) return { error: error.status === 429 ? t.auth.tooMany : t.auth.smsFailed, phone: raw };
  return { step: "code", phone, sentAt: Date.now() };
}

/** Step 2: check the code; first-time users go to /welcome to set up their profile. */
export async function verifyPhoneCode(_: PhoneState, fd: FormData): Promise<PhoneState> {
  const { t } = await getDict();
  const phone = normalizeIranMobile(String(fd.get("phone") ?? ""));
  if (!phone) return { error: t.auth.badPhone };
  const token = String(fd.get("code") ?? "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "");
  if (!/^\d{6}$/.test(token)) return { error: t.auth.badCode, phone, step: "code" };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
  if (error) return { error: error.status === 429 ? t.auth.tooMany : t.auth.badCode, phone, step: "code" };
  const { data: profile } = await supabase.from("profiles").select("display_name").maybeSingle();
  redirect(profile?.display_name ? "/dashboard" : "/welcome");
}
