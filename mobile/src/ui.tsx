// House components: Vazirmatn everywhere, one control height, the web app's tokens (theme.ts).
import { ChevronLeft, ExternalLink, type LucideIcon } from "lucide-react-native";
import { useEffect, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import { ActivityIndicator, Animated, Pressable, ScrollView, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { font, radius, size, space, useColors, useElevation } from "./theme";

type Weight = keyof typeof font;
export type TextInputRef = ComponentRef<typeof TextInput>;
export function T({ w = "regular", size: fs = 15, color, style, ...p }: TextProps & { w?: Weight; size?: number; color?: string }) {
  const c = useColors();
  // writingDirection keeps mixed Persian/Latin lines (emails, numbers) ordered right-to-left
  return <Text {...p} style={[{ fontFamily: font[w], fontSize: fs, color: color ?? c.text, writingDirection: "rtl", lineHeight: Math.round(fs * (w === "display" ? 1.45 : 1.7)) }, style]} />;
}

/** Page shell: safe area, scrolling, and an optional large title. */
export function Screen({ children, scroll = true, title, subtitle, action, style }: { children: ReactNode; scroll?: boolean; title?: string; subtitle?: string; action?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const body = (
    <View style={[{ paddingHorizontal: space.lg, paddingTop: space.md, gap: space.lg }, style]}>
      {title && (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, paddingTop: space.sm }}>
          <View style={{ flex: 1 }}>
            <T w="black" size={26}>{title}</T>
            {subtitle && <T size={14} color={c.mutedText}>{subtitle}</T>}
          </View>
          {action}
        </View>
      )}
      {children}
    </View>
  );
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function Card({ children, style, flat }: { children: ReactNode; style?: StyleProp<ViewStyle>; flat?: boolean }) {
  const c = useColors();
  const lift = useElevation();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius + 6, borderWidth: 1, borderColor: c.border, padding: space.lg, gap: space.md }, !flat && lift, style]}>{children}</View>;
}

export function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xs }}>
      <T w="bold" size={13} color={c.mutedText}>{children}</T>
      {action}
    </View>
  );
}

type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger";
export function Button({ title, variant = "primary", loading, icon: Icon, compact, style, ...p }: PressableProps & { title: string; variant?: ButtonVariant; loading?: boolean; icon?: LucideIcon; compact?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const bg = { primary: c.primary, secondary: c.accent, outline: c.card, ghost: "transparent", danger: "transparent" }[variant];
  const fg = { primary: c.primaryText, secondary: c.accentText, outline: c.text, ghost: c.primary, danger: c.danger }[variant];
  const off = loading || !!p.disabled;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: off, busy: !!loading }} {...p} disabled={off}
      style={({ pressed }) => [{
        height: compact ? size.compact : size.control, borderRadius: radius, paddingHorizontal: compact ? space.md : space.xl,
        alignItems: "center", justifyContent: "center", flexDirection: "row", gap: space.sm,
        backgroundColor: bg, borderWidth: variant === "outline" ? 1 : 0, borderColor: c.input,
        opacity: p.disabled && !loading ? 0.5 : 1, transform: [{ scale: pressed ? 0.985 : 1 }],
      }, pressed && variant !== "primary" && { backgroundColor: c.muted }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>
        {Icon && <Icon color={fg} size={compact ? 16 : 18} strokeWidth={2.2} />}
        <T w="bold" size={compact ? 14 : 16} color={fg}>{title}</T>
      </>}
    </Pressable>
  );
}

/** Text field: label, optional leading icon and trailing control, visible focus ring. */
export function Field({ ref, label, hint, error, ltr, icon: Icon, trailing, style, ...p }: TextInputProps & { ref?: Ref<TextInputRef>; label?: string; hint?: string; error?: boolean; ltr?: boolean; icon?: LucideIcon; trailing?: ReactNode; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  const [focus, setFocus] = useState(false);
  const ring = error ? c.danger : focus ? c.primary : c.input;
  return (
    <View style={{ gap: 6 }}>
      {label && <T w="medium" size={13} color={c.mutedText} style={{ paddingHorizontal: 2 }}>{label}</T>}
      <View style={{
        flexDirection: "row", alignItems: p.multiline ? "flex-start" : "center", minHeight: size.control, borderRadius: radius,
        borderWidth: focus || error ? 1.5 : 1, borderColor: ring, backgroundColor: focus ? c.card : c.field, paddingHorizontal: space.md, gap: space.sm,
      }}>
        {Icon && <Icon color={focus ? c.primary : c.mutedText} size={18} style={p.multiline ? { marginTop: 15 } : undefined} />}
        <TextInput
          ref={ref} placeholderTextColor={c.mutedText} {...p}
          onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
          style={[{
            flex: 1, minWidth: 0, alignSelf: "stretch", color: c.text, fontFamily: font.regular, fontSize: 16, paddingVertical: 0,
            writingDirection: ltr && p.value ? "ltr" : "rtl", textAlign: ltr && p.value ? "left" : undefined, outlineStyle: "none",
          } as unknown as TextStyle, p.multiline && { minHeight: 96, paddingVertical: 14, textAlignVertical: "top" }, style]}
        />
        {trailing}
      </View>
      {hint && <T size={12} color={c.mutedText} style={{ paddingHorizontal: 2 }}>{hint}</T>}
    </View>
  );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
      style={({ pressed }) => ({ paddingHorizontal: 14, height: 38, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.accent : pressed ? c.muted : c.card })}>
      <T w={on ? "bold" : "medium"} size={14} color={on ? c.accentText : c.text}>{label}</T>
    </Pressable>
  );
}

/** Two or three options side by side, one chosen (login/sign-up, calendar type). */
export function Segmented<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const c = useColors();
  const lift = useElevation();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: c.muted, borderRadius: radius, padding: 4, height: 48 }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityLabel={o.label} accessibilityState={{ selected: on }} onPress={() => onChange(o.key)}
            style={[{ flex: 1, alignItems: "center", justifyContent: "center", borderRadius: radius - 4 }, on && { backgroundColor: c.card }, on && lift]}>
            <T w={on ? "bold" : "medium"} size={15} color={on ? c.text : c.mutedText}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: "row", alignItems: "center", gap: space.md }, style]}>{children}</View>;

/** A tappable row in a grouped list (settings, links). */
/** `external`: opens the website, so it shows a leave-the-app mark instead of the in-app arrow. */
export function ListRow({ icon: Icon, label, detail, onPress, first, tone, external }: { icon?: LucideIcon; label: string; detail?: string; onPress: () => void; first?: boolean; tone?: "danger"; external?: boolean }) {
  const c = useColors();
  const fg = tone === "danger" ? c.danger : c.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 54, paddingHorizontal: space.lg, backgroundColor: pressed ? c.muted : "transparent", borderTopWidth: first ? 0 : 1, borderColor: c.border })}>
      {Icon && (
        <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: tone === "danger" ? c.muted : c.accent, alignItems: "center", justifyContent: "center" }}>
          <Icon color={tone === "danger" ? c.danger : c.accentText} size={17} />
        </View>
      )}
      <T w="medium" color={fg} style={{ flex: 1 }}>{label}</T>
      {detail && <T size={13} color={c.mutedText}>{detail}</T>}
      {tone !== "danger" && (external ? <ExternalLink color={c.mutedText} size={16} /> : <ChevronLeft color={c.mutedText} size={18} />)}
    </Pressable>
  );
}

export function Group({ children }: { children: ReactNode }) {
  const c = useColors();
  const lift = useElevation();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius + 6, borderWidth: 1, borderColor: c.border, overflow: "hidden" }, lift]}>{children}</View>;
}

export function Notice({ text, tone = "error" }: { text?: string | null; tone?: "error" | "ok" }) {
  const c = useColors();
  if (!text) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ borderRadius: radius, paddingHorizontal: space.md, paddingVertical: 10, backgroundColor: tone === "ok" ? "rgba(15,138,95,0.10)" : "rgba(201,42,42,0.08)" }}>
      <T size={14} color={tone === "ok" ? c.ok : c.danger}>{text}</T>
    </View>
  );
}

export function Loading() {
  const c = useColors();
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg, padding: 40 }}><ActivityIndicator color={c.primary} size="large" /></View>;
}

/** Round icon-only button (add, back); the label is for screen readers. */
export function IconButton({ icon: Icon, label, onPress, variant = "primary" }: { icon: LucideIcon; label: string; onPress: () => void; variant?: "primary" | "soft" }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: variant === "primary" ? c.primary : c.accent, opacity: pressed ? 0.85 : 1 })}>
      <Icon color={variant === "primary" ? c.primaryText : c.accentText} size={22} strokeWidth={2.2} />
    </Pressable>
  );
}

/** Small status pill (days left, today). */
export function Pill({ text, tone = "muted" }: { text: string; tone?: "muted" | "accent" | "celebrate" }) {
  const c = useColors();
  const [bg, fg] = { muted: [c.muted, c.mutedText], accent: [c.accent, c.accentText], celebrate: [c.celebrate, c.celebrateText] }[tone];
  return <View style={{ paddingHorizontal: 10, height: 26, justifyContent: "center", borderRadius: 999, backgroundColor: bg }}><T w="bold" size={12} color={fg}>{text}</T></View>;
}

/** Placeholder rows shaped like the content that is loading, gently pulsing. */
/** `inline`: inside a screen that already shows its own title (contacts list). */
export function Skeleton({ rows = 5, inline }: { rows?: number; inline?: boolean }) {
  const c = useColors();
  const [pulse] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  const bar = (w: number | `${number}%`, h = 12) => <View style={{ width: w, height: h, borderRadius: h / 2, backgroundColor: c.muted }} />;
  const body = (
      <Animated.View accessibilityLabel="…" style={{ opacity: pulse, padding: space.lg, gap: space.lg, paddingTop: inline ? space.md : space.lg + space.sm }}>
        {!inline && <View style={{ gap: space.sm }}>{bar("35%", 12)}{bar("60%", 22)}</View>}
        {!inline && <View style={{ height: 96, borderRadius: radius + 6, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }} />}
        <View style={{ borderRadius: radius + 6, backgroundColor: c.card, borderWidth: 1, borderColor: c.border }}>
          {Array.from({ length: rows }, (_, i) => (
            <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space.md, height: 68, paddingHorizontal: space.lg, borderTopWidth: i ? 1 : 0, borderColor: c.border }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.muted }} />
              <View style={{ flex: 1, gap: 8 }}>{bar("45%")}{bar("30%", 10)}</View>
              {bar(56, 22)}
            </View>
          ))}
        </View>
      </Animated.View>
  );
  return inline ? body : <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>{body}</SafeAreaView>;
}
