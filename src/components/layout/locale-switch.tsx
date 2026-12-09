"use client";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/client";

/** Switches UI language via cookie (signed-in users also save it in Settings). */
export function LocaleSwitch() {
  const { locale } = useT();
  const router = useRouter();
  const next = locale === "fa" ? "en" : "fa";
  return (
    <button
      type="button"
      className="text-sm text-muted-foreground underline-offset-4 hover:underline"
      onClick={() => {
        document.cookie = `locale=${next}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      }}
    >
      {next === "en" ? "English" : "فارسی"}
    </button>
  );
}
