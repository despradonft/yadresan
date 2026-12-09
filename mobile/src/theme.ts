import { useColorScheme } from "react-native";

// The web app's tokens (src/app/globals.css) in hex: one rose primary, warm neutrals, amber only for celebration.
const light = {
  bg: "#f6f4f2", card: "#ffffff", text: "#1f1a19", muted: "#f1edeb", mutedText: "#6f6764", border: "#ebe6e3", input: "#e0dad7", field: "#faf9f8",
  primary: "#ce2854", primaryText: "#ffffff", accent: "#fbeef1", accentText: "#8e1f3d", celebrate: "#efbe52", celebrateText: "#4a3816",
  danger: "#c92a2a", ok: "#0f8a5f",
};
const dark: typeof light = {
  bg: "#121010", card: "#1b1918", text: "#f2efee", muted: "#262322", mutedText: "#aaa29f", border: "#2b2827", input: "#3a3533", field: "#201d1c",
  primary: "#ee6f87", primaryText: "#2a0d15", accent: "#33211f", accentText: "#f3c6cf", celebrate: "#efbe52", celebrateText: "#3d2e12",
  danger: "#ff7b72", ok: "#3fbf8a",
};
export type Colors = typeof light;
export const useColors = () => (useColorScheme() === "dark" ? dark : light);
export const BRAND = "#ce2854";

export const font = { regular: "Vazirmatn-Regular", medium: "Vazirmatn-Medium", bold: "Vazirmatn-Bold", black: "Vazirmatn-ExtraBold", display: "Lalezar-Regular" } as const;
export const radius = 14;
/** One spacing scale for every screen. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const;
/** Control heights: comfortable thumb targets, same everywhere. */
export const size = { control: 52, compact: 40 } as const;
/** A quiet lift for cards in light mode; dark mode separates with borders only. */
export const useElevation = () => (useColorScheme() === "dark" ? {} : { boxShadow: "0px 1px 2px rgba(31,26,25,0.04), 0px 6px 20px rgba(31,26,25,0.05)" });
