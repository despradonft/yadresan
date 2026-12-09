"use client";
import { Camera, Check, PenLine, Pencil, Share2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { STICKER_PACKS, stickerSrc } from "@/app/(app)/cards/sticker-packs";
import { Button } from "@/components/ui/button";
import { confetti } from "@/lib/confetti";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { addWishAction, takeBackWishAction } from "../actions";
import { VoiceRecorder } from "./voice-recorder";

/** Phone photos are several MB: shrink to ≤ 1080px JPEG in the browser so the upload stays under 800 KB. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const k = Math.min(1, 1080 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
    // 800 KB leaves room for the other fields inside the 1 MB Server Action body limit
    if (b && b.size < 800 * 1024) return b;
  }
  throw new Error("too big");
}

// The writer's own wishes on this wall, kept in this browser only: the key is their proof for taking one back.
type Mine = { id: string; key: string; author: string; message: string; sticker: string | null; photo: boolean; voice?: boolean };
const CHANGED = "wish-wall-mine";
export const subscribe = (cb: () => void) => {
  addEventListener("storage", cb);
  addEventListener(CHANGED, cb);
  return () => { removeEventListener("storage", cb); removeEventListener(CHANGED, cb); };
};
export function readMine(raw: string): Mine[] {
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v : []; } catch { return []; } // hand-edited or corrupted storage
}
function saveMine(storeKey: string, list: Mine[]) {
  try { localStorage.setItem(storeKey, JSON.stringify(list)); } catch { /* private mode: editing just won't survive a reload */ }
  dispatchEvent(new Event(CHANGED));
}

/** editable: the wall is still sealed, so the writer may take a fresh wish back to fix it. */
export function WishForm({ token, heading, shareText, editable = false }: { token: string; heading: string; shareText: string; editable?: boolean }) {
  const { t, locale } = useT();
  const [pack, setPack] = useState(STICKER_PACKS[0].id);
  const [sticker, setSticker] = useState<string | null>("party-popper");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [voice, setVoice] = useState<{ blob: Blob; url: string } | null>(null);
  const [message, setMessage] = useState("");
  const [author, setAuthor] = useState("");
  const [sent, setSent] = useState<null | { pending: boolean; author: string; message: string; sticker: string | null; photo: string | null; voice: string | null; id?: string; key?: string }>(null);
  const [pending, start] = useTransition();
  const router = useRouter(); // refresh keeps this form's state and updates the "n people wrote" line above
  const storeKey = `wish-wall:${token}`;
  const mineRaw = useSyncExternalStore(subscribe, () => localStorage.getItem(storeKey) ?? "[]", () => "[]");
  const mine = readMine(mineRaw);
  const field = "w-full rounded-xl border border-white/15 bg-white/[.06] px-4 py-3 text-base text-white placeholder:text-white/40 outline-none focus:border-primary focus:ring-2 focus:ring-primary/40";

  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    try {
      const blob = await shrink(f);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      toast.error(t.walls.badPhoto);
    }
  }

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (sticker) fd.set("sticker", sticker);
    if (photo) fd.set("photo", photo.blob, "photo.jpg");
    if (voice) {
      if (voice.blob.size > 700 * 1024) { toast.error(t.walls.badVoice); return; }
      fd.set("voice", voice.blob, "voice");
    }
    start(async () => {
      const r = await addWishAction(token, fd);
      if (!r.ok) { toast.error(r.error ?? t.common.error); return; }
      setSent({ pending: !!r.pending, author, message, sticker, photo: photo?.url ?? null, voice: voice?.url ?? null, id: r.id, key: r.key });
      if (r.id && r.key) saveMine(storeKey, [...mine, { id: r.id, key: r.key, author, message, sticker, photo: !!photo, voice: !!voice }]);
      confetti(80);
      router.refresh();
    });
  }

  // back to the form with everything filled in (photo included: it is still in state)
  // fresh = the one just sent, whose photo is still in state; an older one's photo has to be picked again
  function edit(m: Mine, fresh: boolean) {
    start(async () => {
      const r = await takeBackWishAction(token, m.id, m.key);
      saveMine(storeKey, mine.filter((x) => x.id !== m.id)); // gone either way: taken back, or no longer changeable
      if (!r.ok) { toast.error(r.error ?? t.common.error); return; }
      setSent(null);
      router.refresh();
      setAuthor(m.author);
      setMessage(m.message);
      setSticker(m.sticker);
      if (!fresh) { setPhoto(null); setVoice(null); }
      if (!fresh && (m.photo || m.voice)) toast.info(t.walls.photoAgain);
    });
  }

  function again() {
    setSent(null);
    setMessage("");
    setPhoto(null);
    setVoice(null); // author stays: the same friend writing again
  }

  if (sent) {
    const share = () => navigator.share?.({ url: location.href, text: shareText }).catch(() => {});
    return (
      <div className="grid gap-5 text-center">
        <article className="mx-auto w-full max-w-sm rotate-[-2deg] rounded-2xl bg-[#fff6e8] p-5 text-start text-[#2a1a1f] shadow-2xl shadow-black/40 motion-safe:animate-[pin_.6s_cubic-bezier(.2,1.4,.4,1)]">
          {sent.photo && <img src={sent.photo} alt="" className="mb-3 aspect-[4/3] w-full rounded-lg object-cover" />}
          <div className="flex gap-3">
            {sent.sticker && <img src={stickerSrc(sent.sticker)} alt="" className="size-12 shrink-0" />}
            <p className="whitespace-pre-line leading-7">{sent.message}</p>
          </div>
          {sent.voice && <audio src={sent.voice} controls className="mt-3 h-10 w-full" />}
          <p className="mt-3 text-sm font-bold text-primary">— {sent.author}</p>
        </article>
        <div>
          <p className="flex items-center justify-center gap-2 text-lg font-bold"><Check className="size-5 text-emerald-400" /> {sent.pending ? t.walls.thanksPending : t.walls.thanks}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={share} className="h-11 px-5"><Share2 /> {t.walls.invite}</Button>
          <Button variant="outline" onClick={again} className="h-11 border-white/20 bg-transparent px-5 text-white hover:bg-white/10"><PenLine /> {t.walls.another}</Button>
          {editable && sent.id && sent.key && <Button variant="ghost" disabled={pending} onClick={() => edit({ id: sent.id!, key: sent.key!, author: sent.author, message: sent.message, sticker: sent.sticker, photo: !!sent.photo, voice: !!sent.voice }, true)} className="h-11 px-4 text-white/70 hover:bg-white/10 hover:text-white"><Pencil /> {t.walls.edit}</Button>}
        </div>
      </div>
    );
  }

  return (
    // method=post: a tap before hydration must not put the name and message in the URL (history, logs)
    <>
    {editable && mine.length > 0 && (
      <section className="grid min-w-0 gap-2 rounded-3xl border border-white/10 bg-white/[.04] p-4">
        <h3 className="text-sm font-bold text-white/70">{t.walls.yours}</h3>
        {mine.map((m) => (
          <div key={m.id} className="flex items-center gap-3 rounded-xl bg-white/[.06] p-3">
            {m.sticker && <img src={stickerSrc(m.sticker)} alt="" className="size-8 shrink-0" />}
            <p className="min-w-0 flex-1 truncate text-sm">{m.message}</p>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => edit(m, false)} className="text-white/70 hover:bg-white/10 hover:text-white"><Pencil /> {t.walls.edit}</Button>
          </div>
        ))}
      </section>
    )}
    <form method="post" onSubmit={submit} className="grid gap-4 rounded-3xl border border-white/10 bg-white/[.04] p-4 backdrop-blur sm:p-6">
      <div className="grid gap-1 text-center">
        <h2 className="text-lg font-bold">{heading}</h2>
        <p className="text-xs text-white/50">{t.walls.afterReveal}</p>
      </div>
      {/* honeypot: hidden from people and screen readers, bots fill it */}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden className="pointer-events-none absolute size-px opacity-0" />
      <label className="grid gap-1.5 text-sm text-white/80">
        {t.walls.yourName}
        <input name="author" required maxLength={40} autoComplete="given-name" value={author} onChange={(e) => setAuthor(e.target.value)} className={field} />
      </label>
      <label className="grid gap-1.5 text-sm text-white/80">
        <span className="flex justify-between">{t.walls.message}<span className="tabular-nums text-white/40">{(500 - message.length).toLocaleString(locale === "fa" ? "fa-IR" : "en")}</span></span>
        <textarea name="message" required maxLength={500} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={t.walls.messagePh} className={cn(field, "resize-none leading-7")} />
      </label>

      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm text-white/80">{t.walls.sticker}</legend>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
          {STICKER_PACKS.map((p) => (
            <button key={p.id} type="button" onClick={() => setPack(p.id)}
              className={cn("flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-colors", pack === p.id ? "border-primary bg-primary text-primary-foreground" : "border-white/15 text-white/70 hover:bg-white/10")}>
              <img src={stickerSrc(p.items[0])} alt="" className="size-5" /> {locale === "fa" ? p.fa : p.en}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-8 gap-1">
          {STICKER_PACKS.find((p) => p.id === pack)!.items.map((k) => (
            <button key={k} type="button" aria-pressed={sticker === k} aria-label={k.replaceAll("-", " ")} onClick={() => setSticker(sticker === k ? null : k)}
              className={cn("grid aspect-square place-items-center rounded-xl transition-all", sticker === k ? "scale-110 bg-primary/25 ring-2 ring-primary" : "hover:bg-white/10")}>
              <img src={stickerSrc(k)} alt="" className="size-[80%]" loading="lazy" />
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-1.5 text-sm text-white/80">
        <span>{t.walls.photo} <span className="text-white/40">({t.walls.photoHint})</span></span>
        {photo ? (
          <div className="relative w-fit">
            <img src={photo.url} alt="" className="h-36 rounded-xl object-cover" />
            <button type="button" onClick={() => setPhoto(null)} aria-label={t.common.delete} className="absolute -top-2 -end-2 grid size-7 place-items-center rounded-full bg-black/80 text-white"><X className="size-4" /></button>
          </div>
        ) : (
          <label className="flex h-20 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-white/60 hover:bg-white/5">
            <Camera className="size-5" /> {t.walls.photo}
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
          </label>
        )}
      </div>

      <div className="grid gap-1.5 text-sm text-white/80">
        <span>{t.walls.voice} <span className="text-white/40">({t.walls.voiceHint})</span></span>
        <VoiceRecorder value={voice} onChange={setVoice} />
      </div>

      <Button type="submit" disabled={pending} className="h-12 text-base">{pending ? "…" : <>📌 {t.walls.send}</>}</Button>
    </form>
    </>
  );
}
