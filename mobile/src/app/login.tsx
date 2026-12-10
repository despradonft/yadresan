import * as WebBrowser from "expo-web-browser";
import { ArrowRight, BellRing, CalendarDays, ImagePlus, Eye, EyeOff, LockKeyhole, Mail, MailCheck, UserRound } from "lucide-react-native";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { SvgXml } from "react-native-svg";
import { WEB_URL } from "~/lib/config";
import { t } from "~/lib/i18n";
import { supabase } from "~/lib/supabase";
import { BRAND, font, radius, space, useColors, useElevation } from "~/theme";
import { Button, Field, Notice, Segmented, T, type TextInputRef } from "~/ui";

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
const FA = "۰۱۲۳۴۵۶۷۸۹";

// the app icon's bell (same mark as the launcher icon and the website), rose on white
const BELL = `<svg viewBox="96 96 320 320" xmlns="http://www.w3.org/2000/svg"><g transform="rotate(-9 256 268)">
<path d="M226.07 374a30 30 0 0 0 59.86 0z" fill="${BRAND}"/>
<path d="M256 158c-56 0-88 44-88 102v40c0 20-10 34-26 44h228c-16-10-26-24-26-44v-40c0-58-32-102-88-102z" fill="${BRAND}"/>
<rect x="124" y="334" width="264" height="30" rx="15" fill="${BRAND}"/>
<path d="M256 146c-14-30-52-50-70-38-16 12 0 40 26 44 18 3 32-2 44-6zM256 146c14-30 52-50 70-38 16 12 0 40-26 44-18 3-32-2-44-6z" fill="#e9c46a"/>
<circle cx="256" cy="148" r="17" fill="#e9c46a"/></g></svg>`;

export default function Login() {
  const c = useColors();
  const lift = useElevation();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [step, setStep] = useState<"form" | "code">("form");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"submit" | "code" | null>(null);
  const [msg, setMsg] = useState<{ text: string; tone: "error" | "ok" } | null>(null);
  const pwRef = useRef<TextInputRef>(null);

  async function run(kind: "submit" | "code", fn: () => Promise<void>) {
    setBusy(kind); setMsg(null);
    try { await fn(); } finally { setBusy(null); }
  }
  const mail = email.trim().toLowerCase();

  const submit = () => run("submit", async () => {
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

  const sendCode = () => run("code", async () => {
    if (!okEmail(mail)) return setMsg({ text: t.auth.badEmail, tone: "error" });
    const { error } = await supabase.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: `${WEB_URL}/auth/callback`, data: { locale: "fa" } } });
    if (error) return setMsg({ text: authError(error), tone: "error" });
    setCode(""); setStep("code");
  });

  const verify = (value = code) => run("submit", async () => {
    const token = latinDigits(value);
    if (!/^\d{6,10}$/.test(token)) return setMsg({ text: t.auth.badCode, tone: "error" });
    const { error } = await supabase.auth.verifyOtp({ email: mail, token, type: "email" });
    if (error) setMsg({ text: error.status === 429 ? t.auth.tooMany : t.auth.badCode, tone: "error" });
  });

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl }}>
          {/* brand band: flat rose, the one place the app wears its color in full */}
          <SafeAreaView edges={["top"]} style={{ backgroundColor: BRAND, paddingHorizontal: 24, paddingBottom: 76 }}>
            <View style={{ paddingTop: space.xxl, gap: space.md, alignItems: "flex-start" }}>
              <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}>
                <SvgXml xml={BELL} width={36} height={36} />
              </View>
              <View>
                <T w="display" size={40} color="#fff">{t.appName}</T>
                <T size={15} color="rgba(255,255,255,0.86)">{t.tagline}</T>
              </View>
            </View>
          </SafeAreaView>

          <View style={[{ marginTop: -44, marginHorizontal: space.lg, backgroundColor: c.card, borderRadius: 26, borderWidth: 1, borderColor: c.border, padding: space.xl, gap: space.lg }, lift]}>
            {step === "code" ? (
              <>
                <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                  <MailCheck color={c.accentText} size={26} />
                </View>
                <View style={{ gap: 4 }}>
                  <T w="black" size={22}>{t.auth.codeTitle}</T>
                  <T size={14} color={c.mutedText}>{t.auth.codeSent.replace("{email}", mail)}</T>
                </View>
                <CodeBoxes value={code} onChange={(v) => { setCode(v); setMsg(null); if (v.length === 6) verify(v); }} error={msg?.tone === "error"} />
                <Notice text={msg?.text} tone={msg?.tone} />
                <Button title={t.auth.verify} loading={busy === "submit"} disabled={code.length < 6} onPress={() => verify()} />
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Button compact variant="ghost" icon={ArrowRight} title={t.auth.changeEmail} onPress={() => { setStep("form"); setMsg(null); }} />
                  <Button compact variant="ghost" title={t.auth.resend} loading={busy === "code"} onPress={sendCode} />
                </View>
              </>
            ) : (
              <>
                <View style={{ gap: 4 }}>
                  <T w="black" size={22}>{mode === "login" ? t.auth.welcomeBack : t.auth.signup}</T>
                  <T size={14} color={c.mutedText}>{t.auth.loginLead}</T>
                </View>
                <Segmented value={mode} onChange={(m) => { setMode(m); setMsg(null); }} options={[{ key: "login", label: t.auth.login }, { key: "signup", label: t.auth.signup }]} />
                <View style={{ gap: space.md }}>
                  {mode === "signup" && <Field icon={UserRound} placeholder={t.auth.name} accessibilityLabel={t.auth.name} value={name} onChangeText={setName} autoComplete="name" maxLength={100} returnKeyType="next" />}
                  <Field icon={Mail} placeholder={t.auth.email} accessibilityLabel={t.auth.email} value={email} onChangeText={setEmail} ltr keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
                    returnKeyType="next" onSubmitEditing={() => pwRef.current?.focus()} />
                  <Field
                    ref={pwRef} icon={LockKeyhole} placeholder={t.auth.password} accessibilityLabel={t.auth.password} value={password} onChangeText={setPassword} ltr secureTextEntry={!showPw}
                    autoComplete={mode === "login" ? "current-password" : "new-password"} hint={mode === "signup" ? t.auth.passwordHint : undefined} returnKeyType="go" onSubmitEditing={submit}
                    trailing={
                      <Pressable onPress={() => setShowPw((v) => !v)} hitSlop={10} accessibilityRole="button" accessibilityLabel={showPw ? t.auth.hidePassword : t.auth.showPassword}>
                        {showPw ? <EyeOff color={c.mutedText} size={18} /> : <Eye color={c.mutedText} size={18} />}
                      </Pressable>
                    }
                  />
                </View>
                <Notice text={msg?.text} tone={msg?.tone} />
                <Button title={t.auth[mode]} loading={busy === "submit"} onPress={submit} />

                <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
                  <T size={12} color={c.mutedText}>{t.auth.orMagic}</T>
                  <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
                </View>
                <Button title={t.auth.sendCode} variant="outline" icon={Mail} loading={busy === "code"} onPress={sendCode} />
              </>
            )}
          </View>

          {step === "form" && (
            <View style={{ paddingHorizontal: space.xl + 4, paddingTop: space.xl, gap: space.md }}>
              {[{ icon: CalendarDays, text: t.auth.feature1 }, { icon: BellRing, text: t.auth.feature2 }, { icon: ImagePlus, text: t.auth.feature3 }].map(({ icon: Icon, text }) => (
                <View key={text} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
                  <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}>
                    <Icon color={c.accentText} size={16} />
                  </View>
                  <T size={14} color={c.mutedText} style={{ flex: 1 }}>{text}</T>
                </View>
              ))}
            </View>
          )}
          <View style={{ flex: 1, minHeight: space.xl }} />
          <Pressable accessibilityRole="link" onPress={() => WebBrowser.openBrowserAsync(`${WEB_URL}/privacy`)} style={{ alignSelf: "center", padding: space.md }}>
            <T size={12} color={c.mutedText} style={{ textDecorationLine: "underline" }}>{t.settings.privacy}</T>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** Six boxes over one hidden input: paste, autofill and the keyboard all keep working. */
function CodeBoxes({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: boolean }) {
  const c = useColors();
  const input = useRef<TextInputRef>(null);
  const [focus, setFocus] = useState(true);
  return (
    <Pressable onPress={() => input.current?.focus()} accessibilityLabel={t.auth.code} style={{ direction: "ltr" }}>
      <View style={{ flexDirection: "row", gap: space.sm, justifyContent: "center" }}>
        {Array.from({ length: 6 }, (_, i) => {
          const ch = value[i];
          const active = focus && i === Math.min(value.length, 5);
          return (
            <View key={i} style={{
              flex: 1, maxWidth: 52, height: 58, borderRadius: radius, alignItems: "center", justifyContent: "center",
              borderWidth: active || error ? 1.5 : 1, borderColor: error ? c.danger : active ? c.primary : c.input, backgroundColor: active ? c.card : c.field,
            }}>
              <T w="bold" size={24}>{ch ? FA[Number(ch)] : ""}</T>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={input} value={value} autoFocus maxLength={6} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
        onChangeText={(v) => onChange(latinDigits(v).slice(0, 6))} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} caretHidden
        style={{ position: "absolute", inset: 0, opacity: 0, fontFamily: font.regular }}
      />
    </Pressable>
  );
}
