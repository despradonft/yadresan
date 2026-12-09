import { useMemo } from "react";
import { Image, View } from "react-native";
import { SvgXml } from "react-native-svg";
import { avatarSvg, type AvatarGender } from "@/lib/avatar";
import { useColors } from "./theme";

/** Photo when there is one, otherwise the website's cartoon face for the person's gender and age. */
export function Avatar({ seed, gender, age, url, size = 44, ring }: { seed: string; gender?: AvatarGender | null; age?: number | null; url?: string | null; size?: number; ring?: boolean }) {
  const c = useColors();
  const xml = useMemo(() => (url ? null : avatarSvg({ gender: gender ?? "unspecified", age, seed })), [url, gender, age, seed]);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", backgroundColor: c.muted, borderWidth: ring ? 2 : 0, borderColor: c.celebrate }}>
      {url ? <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} /> : <SvgXml xml={xml!} width="100%" height="100%" />}
    </View>
  );
}
