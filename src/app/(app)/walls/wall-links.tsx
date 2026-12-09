"use client";
import { Copy, Send, Share2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";

const noop = () => () => {};

/** One shareable link: the full URL, copy, the phone share sheet, and Telegram/WhatsApp deep links. */
export function WallLink({ path, title, hint, text }: { path: string; title: string; hint: string; text: string }) {
  const { t } = useT();
  // the page is rendered without knowing its host; the browser fills it in after hydration
  const origin = useSyncExternalStore(noop, () => location.origin, () => "");
  const canShare = useSyncExternalStore(noop, () => !!navigator.share, () => false);
  const url = `${origin}${path}`;
  const enc = encodeURIComponent;
  return (
    <div className="grid gap-2 rounded-xl border bg-card p-4">
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <div dir="ltr" className="truncate rounded-lg bg-muted px-3 py-2 font-mono text-xs text-muted-foreground" title={url}>{url}</div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success(t.walls.copied))}><Copy /> {t.walls.copy}</Button>
        {/* no text = a private link (the owner's own wall): copy only, nothing that posts it to a group */}
        {text && canShare && <Button size="sm" variant="outline" onClick={() => navigator.share({ url, text }).catch(() => {})}><Share2 /> {t.walls.share}</Button>}
        {text && <a className={buttonVariants({ size: "sm", variant: "outline" })} href={`https://t.me/share/url?url=${enc(url)}&text=${enc(text)}`} target="_blank" rel="noreferrer"><Send /> {t.walls.telegram}</a>}
        {text && <a className={buttonVariants({ size: "sm", variant: "outline" })} href={`https://wa.me/?text=${enc(`${text}\n${url}`)}`} target="_blank" rel="noreferrer">{t.walls.whatsapp}</a>}
      </div>
    </div>
  );
}
