"use client";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import type { ThemePref } from "@/types/domain";

/** Applies the theme saved in the profile (next-themes keeps it in localStorage afterwards). */
export function ThemeSync({ theme }: { theme: ThemePref }) {
  const { setTheme } = useTheme();
  useEffect(() => setTheme(theme), [theme, setTheme]);
  return null;
}
