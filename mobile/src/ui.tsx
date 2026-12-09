// Small house components: Vazirmatn everywhere, 44px touch targets, the web app's tokens (theme.ts).
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, type PressableProps, type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { font, radius, useColors } from "./theme";

type Weight = keyof typeof font;
export function T({ w = "regular", size = 15, color, style, ...p }: TextProps & { w?: Weight; size?: number; color?: string }) {
  const c = useColors();
  // writingDirection keeps mixed Persian/Latin lines (emails, numbers) ordered right-to-left
  return <Text {...p} style={[{ fontFamily: font[w], fontSize: size, color: color ?? c.text, writingDirection: "rtl", lineHeight: w === "display" ? size * 1.5 : size * 1.65 }, style]} />;
}

export function Screen({ children, scroll = true, style }: { children: ReactNode; scroll?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const body = <View style={[{ padding: 16, gap: 14 }, style]}>{children}</View>;
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      {scroll ? <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">{body}</ScrollView> : body}
    </SafeAreaView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ backgroundColor: c.card, borderRadius: radius + 4, borderWidth: 1, borderColor: c.border, padding: 14, gap: 10 }, style]}>{children}</View>;
}

export function Button({ title, variant = "primary", loading, icon, style, ...p }: PressableProps & { title: string; variant?: "primary" | "outline" | "ghost" | "danger"; loading?: boolean; icon?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const bg = variant === "primary" ? c.primary : variant === "danger" ? c.danger : "transparent";
  const fg = variant === "primary" ? c.primaryText : variant === "danger" ? "#fff" : variant === "outline" ? c.text : c.primary;
  return (
    <Pressable
      accessibilityRole="button" disabled={loading || p.disabled} {...p}
      style={({ pressed }) => [{
        minHeight: 46, borderRadius: radius, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8,
        backgroundColor: bg, borderWidth: variant === "outline" ? 1 : 0, borderColor: c.border, opacity: pressed || p.disabled ? 0.75 : 1,
      }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>{icon}<T w="bold" color={fg}>{title}</T></>}
    </Pressable>
  );
}

export function Field({ label, hint, ltr, style, ...p }: TextInputProps & { label?: string; hint?: string; ltr?: boolean; style?: StyleProp<TextStyle> }) {
    const c = useColors();
    return (
      <View style={{ gap: 6 }}>
        {label && <T w="medium" size={14}>{label}</T>}
        <TextInput
          placeholderTextColor={c.mutedText} {...p}
          style={[{
            minHeight: 46, borderRadius: radius, borderWidth: 1, borderColor: c.input, backgroundColor: c.card, color: c.text,
            paddingHorizontal: 12, fontFamily: font.regular, fontSize: 15, writingDirection: ltr ? "ltr" : "rtl",
          }, p.multiline && { minHeight: 90, paddingTop: 10, textAlignVertical: "top" }, style]}
        />
        {hint && <T size={12} color={c.mutedText}>{hint}</T>}
      </View>
    );
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ paddingHorizontal: 14, minHeight: 38, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: on ? c.primary : c.border, backgroundColor: on ? c.accent : c.card }}>
      <T w={on ? "bold" : "regular"} size={14} color={on ? c.accentText : c.text}>{label}</T>
    </Pressable>
  );
}

export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: "row", alignItems: "center", gap: 10 }, style]}>{children}</View>;

export function Notice({ text, tone = "error" }: { text?: string | null; tone?: "error" | "ok" }) {
  const c = useColors();
  if (!text) return null;
  return <T size={14} color={tone === "ok" ? c.ok : c.danger} accessibilityLiveRegion="polite">{text}</T>;
}

export function Loading() {
  const c = useColors();
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: c.bg, padding: 40 }}><ActivityIndicator color={c.primary} size="large" /></View>;
}
