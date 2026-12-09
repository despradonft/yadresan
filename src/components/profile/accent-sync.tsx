"use client";
import { useEffect } from "react";

/** Puts the profile's accent on <html> so portals (dialogs, toasts) use it too. */
export function AccentSync({ accent }: { accent: string }) {
  useEffect(() => { document.documentElement.dataset.accent = accent; }, [accent]);
  return null;
}
