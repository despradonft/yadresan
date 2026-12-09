"use client";
import { Mic, Square, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/client";

const MAX_S = 30;

/** Records a short voice note in the browser; the parent gets the finished Blob (or null when removed). */
export function VoiceRecorder({ value, onChange }: { value: { blob: Blob; url: string } | null; onChange: (v: { blob: Blob; url: string } | null) => void }) {
  const { t, locale } = useT();
  const [secs, setSecs] = useState<number | null>(null); // null = not recording
  const rec = useRef<MediaRecorder | null>(null);

  async function start() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error(t.walls.noMic);
      return;
    }
    // Chrome/Firefox record Opus in WebM, Safari only MP4; a low bitrate keeps 30 s far under the upload limit
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((m) => MediaRecorder.isTypeSupported(m));
    const r = (rec.current = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32_000 }));
    const chunks: Blob[] = [];
    let n = 0;
    const tick = setInterval(() => { n++; setSecs(n); if (n >= MAX_S && r.state === "recording") r.stop(); }, 1000);
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      clearInterval(tick);
      stream.getTracks().forEach((tr) => tr.stop());
      setSecs(null);
      const blob = new Blob(chunks, { type: r.mimeType });
      if (blob.size) onChange({ blob, url: URL.createObjectURL(blob) });
    };
    r.start();
    setSecs(0);
  }

  const fmt = (s: number) => `0:${String(s).padStart(2, "0")}`.replace(/\d/g, (d) => (locale === "fa" ? "۰۱۲۳۴۵۶۷۸۹"[Number(d)] : d));

  if (value) {
    return (
      <div className="flex items-center gap-2">
        <audio src={value.url} controls className="h-10 min-w-0 flex-1" />
        <button type="button" onClick={() => { URL.revokeObjectURL(value.url); onChange(null); }} aria-label={t.common.delete} className="grid size-9 shrink-0 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"><X className="size-4" /></button>
      </div>
    );
  }
  return secs === null ? (
    <button type="button" onClick={start} className="flex h-14 items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 text-white/60 hover:bg-white/5">
      <Mic className="size-5" /> {t.walls.record}
    </button>
  ) : (
    <button type="button" onClick={() => rec.current?.state === "recording" && rec.current.stop()} className="flex h-14 items-center justify-center gap-3 rounded-xl border border-primary/60 bg-primary/15 text-white">
      <span className="size-2.5 animate-pulse rounded-full bg-primary" aria-hidden />
      <span dir="ltr" className="font-mono tabular-nums">{fmt(secs)} / {fmt(MAX_S)}</span>
      <Square className="size-4 fill-current" /> {t.walls.stopRec}
    </button>
  );
}
