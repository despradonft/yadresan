"use client";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Copy a ready greeting or open WhatsApp's contact picker with it. */
export function OccasionShare({ text }: { text: string }) {
  const { t } = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex gap-1">
      <a
        href={`https://wa.me/?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t.dashboard.greetWhatsapp}
        title={t.dashboard.greetWhatsapp}
        className="grid size-8 place-items-center rounded-lg text-emerald-600 hover:bg-emerald-500/10"
      >
        <MessageCircle className="size-4" />
      </a>
      <button
        type="button"
        aria-label={copied ? t.dashboard.copied : t.dashboard.copy}
        title={copied ? t.dashboard.copied : t.dashboard.copy}
        className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check className="size-4 text-emerald-600" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}
