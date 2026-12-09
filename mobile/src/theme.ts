import { useColorScheme } from "react-native";

// The web app's tokens (src/app/globals.css) in hex: one rose primary, warm neutrals, amber only for celebration.
const light = {
  bg: "#faf8f6", card: "#ffffff", text: "#211b1a", muted: "#f3f0ef", mutedText: "#6b6361", border: "#e8e4e2", input: "#ddd8d6",
  primary: "#ce2854", primaryText: "#ffffff", accent: "#fbeef1", accentText: "#8e1f3d", celebrate: "#efbe52", celebrateText: "#4a3816",
  danger: "#c92a2a", ok: "#0f8a5f",
};
const dark: typeof light = {
  bg: "#141211", card: "#1c1a19", text: "#f2efee", muted: "#272423", mutedText: "#b3acaa", border: "#2c2928", input: "#353130",
  primary: "#ee6f87", primaryText: "#2a0d15", accent: "#33211f", accentText: "#f3c6cf", celebrate: "#efbe52", celebrateText: "#3d2e12",
  danger: "#ff7b72", ok: "#3fbf8a",
};
export type Colors = typeof light;
export const useColors = () => (useColorScheme() === "dark" ? dark : light);
export const BRAND = "#ce2854";

export const font = { regular: "Vazirmatn-Regular", medium: "Vazirmatn-Medium", bold: "Vazirmatn-Bold", black: "Vazirmatn-ExtraBold", display: "Lalezar-Regular" } as const;
export const radius = 12;
