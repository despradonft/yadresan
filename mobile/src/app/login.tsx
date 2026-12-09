import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { WEB_URL } from "~/lib/config";
import { t } from "~/lib/i18n";
import { supabase } from "~/lib/supabase";
import { BRAND, useColors } from "~/theme";
import { Button, Card, Field, Notice, T } from "~/ui";

type AuthErr = { status?: number; code?: string; message: string };
// same wording as the website's login (src/app/login/actions.ts)
function authError(e: AuthErr) {
  if (e.status === 429) return t.auth.tooMany;
  if (e.code === "invalid_credentials") return t.auth.invalid;
  if (e.code === "email_not_confirmed") return t.auth.notConfirmed;
  if (e.code === "user_already_exists" || /already registered/i.test(e.message)) return t.auth.exists;
  if (e.code === "weak_password") return t.auth.shortPassword;
  return t.common.error;
}
const okEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const latinDigits = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "");

export default function Login() {
  const c = useColors();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [step, setStep] = useState<"form" | "code">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "ok" } | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setMsg(null);
    try { await fn(); } finally { setBusy(false); }
  }
  const mail = email.trim().toLowerCase();

  const submit = () => run(async () => {
    if (!okEmail(mail)) return setMsg({ text: t.auth.badEmail, tone: "error" });
    if (password.length < 8) return setMsg({ text: t.auth.shortPassword, tone: "error" });
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
      if (error) setMsg({ text: authError(error), tone: "error" });
      return; // the session listener moves on to the dashboard
    }
    const { data, error } = await supabase.auth.signUp({
      email: mail, password,
      options: { emailRedirectTo: `${WEB_URL}/auth/callback`, data: { display_name: name.trim().slice(0, 100), locale: "fa" } },
    });
    if (error) return setMsg({ text: authError(error), tone: "error" });
    if (!data.session) setMsg({ text: t.auth.confirmEmail, tone: "ok" });
  });

  const sendCode = () => run(async () => {
    if (!okEmail(mail)) return setMsg({ text: t.auth.badEmail, tone: "error" });
    const { error } = await supabase.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: `${WEB_URL}/auth/callback`, data: { locale: "fa" } } });
    if (error) return setMsg({ text: authError(error), tone: "error" });
    setCode(""); setStep("code");
  });

  const verify = (value = code) => run(async () => {
    const token = latinDigits(value);
    if (!/^\d{6,10}$/.test(token)) return setMsg({ text: t.auth.badCode, tone: "error" });
    const { error } = await supabase.auth.verifyOtp({ email: mail, token, type: "email" });
    if (error) setMsg({ text: error.status === 429 ? t.auth.tooMany : t.auth.badCode, tone: "error" });
  });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={["bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
          <SafeAreaView edges={["top"]} style={{ backgroundColor: BRAND, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, paddingHorizontal: 24, paddingBottom: 36, paddingTop: 28 }}>
            <T w="display" size={44} color="#fff">{t.appName}</T>
            <T size={16} color="rgba(255,255,255,0.88)">{t.tagline}</T>
          </SafeAreaView>

          <View style={{ padding: 20, gap: 16, marginTop: -20 }}>
            <Card style={{ padding: 18, gap: 14 }}>
              {step === "code" ? (
                <>
                  <T w="bold" size={20}>{t.auth.codeTitle}</T>
                  <T color={c.mutedText}>{t.auth.codeSent.replace("{email}", mail)}</T>
                  <Field
                    value={code} ltr autoFocus keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={10}
                    placeholder="------" style={{ fontSize: 24, letterSpacing: 8, textAlign: "center", minHeight: 56 }} accessibilityLabel={t.auth.code}
                    onChangeText={(v) => { setCode(v); if (latinDigits(v).length === 6) verify(v); }}
                  />
                  <Notice text={msg?.text} tone={msg?.tone} />
                  <Button title={t.auth.verify} loading={busy} onPress={() => verify()} />
                  <Button title={t.auth.changeEmail} variant="ghost" onPress={() => { setStep("form"); setMsg(null); }} />
                  <Button title={t.auth.resend} variant="ghost" disabled={busy} onPress={sendCode} />
                </>
              ) : (
                <>
                  <View style={{ flexDirection: "row", backgroundColor: c.muted, borderRadius: 12, padding: 4 }}>
                    {(["login", "signup"] as const).map((m) => (
                      <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { setMode(m); setMsg(null); }}
                        style={{ flex: 1, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 9, backgroundColor: mode === m ? c.card : "transparent" }}>
                        <T w={mode === m ? "bold" : "medium"} color={mode === m ? c.text : c.mutedText}>{t.auth[m]}</T>
                      </Pressable>
                    ))}
                  </View>
                  {mode === "signup" && <Field label={t.auth.name} value={name} onChangeText={setName} autoComplete="name" maxLength={100} />}
                  <Field label={t.auth.email} value={email} onChangeText={setEmail} ltr keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
                  <Field label={t.auth.password} value={password} onChangeText={setPassword} ltr secureTextEntry autoComplete={mode === "login" ? "current-password" : "new-password"}
                    hint={mode === "signup" ? t.auth.passwordHint : undefined} onSubmitEditing={submit} />
                  <Notice text={msg?.text} tone={msg?.tone} />
                  <Button title={t.auth[mode]} loading={busy} onPress={submit} />
                  <View style={{ height: 1, backgroundColor: c.border, marginVertical: 4 }} />
                  <T size={13} color={c.mutedText} style={{ textAlign: "center" }}>{t.auth.orMagic}</T>
                  <Button title={t.auth.sendCode} variant="outline" disabled={busy} onPress={sendCode} />
                </>
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
