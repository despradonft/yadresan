"use client";
import { ChevronDown, Download, Heart, Pause, Play, Printer, RotateCcw, Send, Volume2, VolumeX, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { stickerSrc } from "@/app/(app)/cards/sticker-packs";
import { buildCardSvg, type CardLayout } from "@/core/index.ts";
import { confetti } from "@/lib/confetti";
import { useT } from "@/lib/i18n/client";
import { renderTune, type TuneId } from "@/lib/tunes";
import { cn } from "@/lib/utils";
import { Shamseh } from "@/components/shamseh";
import { loveWishAction, replyWishAction, seenAction, thanksAction } from "../actions";
import { ReplyBubble, WishNotes } from "./notes";
import { storyImage } from "./story-image";
import { AddToCalendar } from "./add-to-calendar";

type Wish = { id: string; author: string; message: string; sticker: string | null; photo: string | null; voice: string | null; reply?: string | null; loved: boolean };
type Love = { loved: Record<string, boolean>; love: (id: string, on: boolean) => void };
type Card = { width: number; height: number; layout: CardLayout; background: string };

const STAGE = "relative min-h-dvh overflow-hidden bg-[#131012] text-white"; // same neutral wall as /w
const SCENES = ["#5a1530", "#123a52", "#3a2163", "#5a3208", "#0f4a40", "#611642"];

/** Twinkling dots behind every scene; positions are fixed so server and browser render the same. */
function Stars() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <Shamseh className="absolute top-[8%] left-1/2 w-[46rem] max-w-none -translate-x-1/2 text-white/[0.06] motion-safe:animate-[spin_240s_linear_infinite]" />
      {Array.from({ length: 44 }, (_, i) => (
        <i key={i} className="absolute rounded-full bg-white motion-safe:animate-[twinkle_3s_ease-in-out_infinite]"
          style={{ left: `${(i * 37 + 11) % 100}%`, top: `${(i * 61 + 7) % 100}%`, width: 2 + (i % 3), height: 2 + (i % 3), animationDelay: `${(i % 9) * 0.37}s`, opacity: 0.4 }} />
      ))}
    </div>
  );
}

const fa = (n: number, locale: string) => n.toLocaleString(locale === "fa" ? "fa-IR" : "en", { minimumIntegerDigits: 2 });

export function Countdown({ wallId, honoree, revealAt, count, initials }: { wallId: string; honoree: string; revealAt: string; count: number; initials: string[] }) {
  const { t, locale } = useT();
  const router = useRouter();
  const target = new Date(revealAt).getTime();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const ms = target - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) router.refresh(); // the server now sends the wishes
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(id); };
  }, [target, router]);
  const s = Math.floor((left ?? 0) / 1000);
  const parts = [[Math.floor(s / 86400), t.walls.units.d], [Math.floor(s / 3600) % 24, t.walls.units.h], [Math.floor(s / 60) % 60, t.walls.units.m], [s % 60, t.walls.units.s]] as const;
  return (
    <main className={STAGE}>
      <Stars />
      <div className="relative grid min-h-dvh place-content-center gap-8 px-4 text-center">
        <img src={stickerSrc("wrapped-gift")} alt="" className="mx-auto size-36 drop-shadow-[0_20px_40px_rgba(206,40,84,.45)] motion-safe:animate-[float_3.2s_ease-in-out_infinite]" />
        <h1 className="font-[Lalezar] text-4xl leading-snug sm:text-5xl">{t.walls.waiting.replace("{name}", honoree)}</h1>
        <div className="flex justify-center gap-2 sm:gap-3" dir="ltr">
          {parts.map(([v, label]) => (
            <div key={label} className="grid w-16 gap-1 rounded-2xl border border-white/10 bg-white/[.06] py-3 backdrop-blur sm:w-20">
              <span className="font-[Lalezar] text-4xl tabular-nums sm:text-5xl">{left == null ? "–" : fa(v, locale)}</span>
              <span className="text-xs text-white/60">{label}</span>
            </div>
          ))}
        </div>
        <p className="text-white/70">{t.walls.left}</p>
        <AddToCalendar at={revealAt} uid={`wall-${wallId}-mine`} summary={t.walls.calMine} />
        {count > 0 && (
          <div className="mx-auto flex items-center gap-3 rounded-full bg-white/10 py-1.5 pe-4 ps-1.5 text-sm">
            <span className="flex -space-x-2 rtl:space-x-reverse">
              {initials.map((c, k) => (
                <span key={k} className="grid size-8 place-items-center rounded-full border-2 border-[#1c0b15] text-xs font-bold motion-safe:animate-[pop-in_.5s_both]"
                  style={{ background: ["#ce2854", "#e08a1e", "#2a9d8f", "#6c5ce7", "#d63384", "#3a86ff"][k % 6], animationDelay: `${k * 90}ms` }}>{c}</span>
              ))}
            </span>
            💌 {t.walls.people.replace("{n}", count.toLocaleString(locale === "fa" ? "fa-IR" : "en"))}
          </div>
        )}
      </div>
    </main>
  );
}

type Phase = "sealed" | "opening" | "card" | "stories" | "wall";

export function Reveal({ token, preview = false, thanks, honoree, age, title, tune, card, wishes }: { token: string; preview?: boolean; thanks: string | null; honoree: string; age: number | null; title: string; tune: TuneId | null; card: Card | null; wishes: Wish[] }) {
  const { t, locale } = useT();
  const [phase, setPhase] = useState<Phase>("sealed");
  const [muted, setMuted] = useState(false);
  const [loved, setLoved] = useState(() => Object.fromEntries(wishes.map((w) => [w.id, w.loved])));
  const love = (id: string, on: boolean) => {
    setLoved((l) => ({ ...l, [id]: on }));
    if (preview) return; // the owner's look-ahead changes nothing
    void loveWishAction(token, id, on).then((r) => { if (!r.ok) setLoved((l) => ({ ...l, [id]: !on })); });
  };
  const audio = useRef<AudioContext | null>(null);
  const tuneP = useRef<Promise<AudioBuffer> | null>(null);
  const n = wishes.length.toLocaleString(locale === "fa" ? "fa-IR" : "en");
  const headline = t.walls.headline.replace("{n}", n);
  const ageText = age ? age.toLocaleString(locale === "fa" ? "fa-IR" : "en") : "";
  const [making, setMaking] = useState(false);
  async function shareStory() {
    setMaking(true);
    try {
      const blob = await storyImage({ card, honoree, title, age: ageText, headline: t.walls.storyMine.replace("{n}", n), wishes: wishes.map((w) => ({ ...w, loved: !!loved[w.id] })), rtl: locale === "fa", brand: t.appName });
      const file = new File([blob], "wish-wall-story.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] }).catch(() => {});
      else {
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: file.name });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      }
    } catch (e) {
      console.error(e);
      toast.error(t.common.error);
    } finally {
      setMaking(false);
    }
  }
  const svg = card && buildCardSvg({
    width: card.width, height: card.height, layout: card.layout, backgroundHref: card.background, rtl: locale === "fa",
    data: { name: honoree, title, message: wishes.length ? headline : "", age: ageText },
  });

  // Render the tune while the envelope waits, so it starts the instant it is opened.
  useEffect(() => { if (tune) tuneP.current = renderTune(tune); return () => void audio.current?.close(); }, [tune]);

  // The card holds the stage for a moment, then the wishes take over.
  useEffect(() => {
    if (phase !== "card" || !wishes.length) return;
    const id = setTimeout(() => setPhase("stories"), 5200);
    return () => clearTimeout(id);
  }, [phase, wishes.length]);

  function open() {
    if (tune && tuneP.current) {
      // created inside the tap: browsers only allow sound that a gesture started
      const ac = (audio.current = new AudioContext());
      void tuneP.current.then((b) => {
        const src = Object.assign(ac.createBufferSource(), { buffer: b });
        const gain = ac.createGain();
        gain.gain.value = 0.85;
        src.connect(gain).connect(ac.destination);
        src.start();
      });
    }
    if (!preview) void seenAction(token).catch(() => {});
    setPhase("opening");
    setTimeout(() => {
      setPhase("card");
      confetti(110);
      setTimeout(() => confetti(70), 450);
      setTimeout(() => confetti(70), 950);
    }, 1900);
  }

  const toggleSound = () => {
    const ac = audio.current;
    if (!ac) return;
    if (muted) void ac.resume(); else void ac.suspend();
    setMuted(!muted);
  };
  const soundBtn = tune && phase !== "sealed" && (
    <button onClick={toggleSound} aria-label={muted ? "unmute" : "mute"} className="grid size-10 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20">
      {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
    </button>
  );

  const banner = preview && (
    <p className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-full bg-amber-300 px-4 py-2 text-center text-xs font-bold text-amber-950 shadow-lg">
      👀 {t.walls.previewBanner.replace("{name}", honoree)}
    </p>
  );
  if (phase === "stories") return <>{banner}<Stories wishes={wishes} loved={loved} love={love} onDone={() => setPhase("wall")} extra={soundBtn} /></>;
  if (phase === "wall") return <>{banner}<Wall onStory={shareStory} making={making} token={token} preview={preview} thanks={thanks} honoree={honoree} headline={headline} svg={svg} wishes={wishes} loved={loved} love={love} replay={() => setPhase(wishes.length ? "stories" : "card")} /></>;

  const opening = phase === "opening";
  return (
    <main className={STAGE}>
      {banner}
      <Stars />
      <div className="absolute end-4 top-4 z-20">{soundBtn}</div>
      {phase === "card" ? (
        <div className="relative grid min-h-dvh place-content-center gap-6 px-5 py-10 text-center">
          <CardView svg={svg} honoree={honoree} className="motion-safe:animate-[pop-in_.9s_cubic-bezier(.2,1.2,.4,1)]" />
          {wishes.length > 0 && (
            <button onClick={() => setPhase("stories")} className="mx-auto flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-bold text-primary-foreground motion-safe:animate-[rise-in_.6s_.8s_both]">
              <Play className="size-4 fill-current" /> {headline}
            </button>
          )}
        </div>
      ) : (
        <div className="relative grid min-h-dvh place-content-center justify-items-center gap-10 px-6 text-center">
          <div className={cn("transition-all duration-700", opening && "translate-y-24 opacity-0 delay-1000")}>
            <h1 className="font-[Lalezar] text-5xl leading-tight drop-shadow-lg sm:text-6xl">{honoree}</h1>
            {wishes.length > 0 && <p className="mt-2 text-white/75">{t.walls.people.replace("{n}", n)}</p>}
          </div>
          <Envelope svg={svg} initial={[...honoree][0]} open={opening} />
          <div className={cn("grid gap-3 transition-opacity duration-300", opening && "opacity-0")}>
            <button onClick={open} disabled={opening} className="mx-auto rounded-full bg-primary px-10 py-4 text-lg font-bold text-primary-foreground motion-safe:animate-[glow-pulse_2s_ease-in-out_infinite]">
              {t.walls.tap}
            </button>
            {tune && <p className="flex items-center justify-center gap-1.5 text-sm text-white/55"><Volume2 className="size-4" /> {t.walls.tapHint}</p>}
          </div>
        </div>
      )}
    </main>
  );
}

function CardView({ svg, honoree, className }: { svg: string | null; honoree: string; className?: string }) {
  return (
    <div className={cn("relative mx-auto w-[min(86vw,420px)] overflow-hidden rounded-2xl shadow-[0_30px_80px_-20px_rgba(0,0,0,.8),0_0_60px_-10px_rgba(206,40,84,.5)]", className)}>
      {svg
        ? <div role="img" aria-label={honoree} className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        : <div className="grid aspect-[4/5] place-items-center bg-gradient-to-br from-[#ce2854] to-[#6b1238] font-[Lalezar] text-5xl">{honoree}</div>}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/35 to-transparent motion-safe:animate-[shine_1.6s_.6s_ease-out_both]" />
    </div>
  );
}

/** Paper envelope with a wax seal; opening flips the flap and slides the card out. */
function Envelope({ svg, initial, open }: { svg: string | null; initial: string; open: boolean }) {
  return (
    <div className={cn("relative w-[min(80vw,340px)] [perspective:1000px] transition-all duration-700 motion-safe:animate-[float_4s_ease-in-out_infinite]", open && "delay-1000 translate-y-10 scale-90 opacity-0")} style={{ aspectRatio: "3 / 2" }}>
      <div className="absolute inset-0 rounded-lg bg-[#d9c09f] shadow-[0_25px_60px_-15px_rgba(0,0,0,.7)]" />
      {/* clipped at the envelope's bottom edge only, so the card can rise out of the top */}
      <div className="absolute inset-0 [clip-path:inset(-400%_0_0_0)]">
        <div className={cn("absolute inset-x-[7%] top-[5%] overflow-hidden rounded-md bg-white transition-transform duration-[900ms] ease-out", open ? "-translate-y-[62%] delay-500" : "translate-y-0")}>
          {svg && <div className="[&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />}
        </div>
      </div>
      <div className="absolute inset-0 rounded-lg bg-[#efe0c8] [clip-path:polygon(0_0,50%_58%,100%_0,100%_100%,0_100%)]" />
      <div className="absolute inset-0 rounded-lg bg-gradient-to-t from-black/10 to-transparent [clip-path:polygon(0_100%,50%_52%,100%_100%)]" />
      <div className={cn("absolute inset-x-0 top-0 h-[62%] origin-top bg-[#e6d3b6] transition-transform duration-500 [backface-visibility:hidden] [clip-path:polygon(0_0,100%_0,50%_100%)]", open ? "z-0 [transform:rotateX(180deg)]" : "z-10")} />
      <div className={cn("absolute start-1/2 top-[62%] z-20 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[radial-gradient(circle_at_35%_30%,#e8506f,#a3173b_70%)] font-[Lalezar] text-3xl text-white/95 shadow-[inset_0_-4px_8px_rgba(0,0,0,.35),0_6px_14px_rgba(0,0,0,.4)] ring-4 ring-[#b51e45]/60 transition-all duration-300 rtl:translate-x-1/2", open && "scale-150 opacity-0")}>
        {initial}
      </div>
    </div>
  );
}

/** One wish at a time, full screen, like stories: tap a side to move, hold to pause. */
/** Tap-to-play voice note inside a story; taps on it never reach the story's tap-to-advance. */
function StoryVoice({ src, label, onChange }: { src: string; label: string; onChange: (playing: boolean) => void }) {
  const el = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const set = (p: boolean) => { setPlaying(p); onChange(p); };
  return (
    <button type="button" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
      onClick={() => (el.current?.paused ? void el.current.play() : el.current?.pause())}
      className="mx-auto flex items-center gap-2 rounded-full bg-white/15 px-5 py-3 font-bold backdrop-blur hover:bg-white/25 motion-safe:animate-[rise-in_.6s_.5s_both]">
      {playing ? <Pause className="size-5" /> : <Play className="size-5" />} 🎤 {label}
      {playing && <span aria-hidden className="flex h-4 items-end gap-0.5">{[0, 1, 2, 3].map((k) => <span key={k} className="w-1 animate-pulse rounded-full bg-white" style={{ height: `${40 + k * 15}%`, animationDelay: `${k * 120}ms` }} />)}</span>}
      <audio ref={el} src={src} preload="auto" onPlay={() => set(true)} onPause={() => set(false)} onEnded={() => set(false)} />
    </button>
  );
}

function Stories({ wishes, loved, love, onDone, extra }: Love & { wishes: Wish[]; onDone: () => void; extra: React.ReactNode }) {
  const { t, locale } = useT();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [listening, setListening] = useState(false); // a voice note holds the story until it ends
  const down = useRef(0);
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [burst, setBurst] = useState(0);
  const w = wishes[i];
  const len = [...w.message].length;
  const ms = Math.min(11000, 3800 + len * 55 + (w.photo ? 1500 : 0));
  const rtl = locale === "fa";
  const go = (d: number) => { setListening(false); if (i + d >= wishes.length) onDone(); else setI(Math.max(0, i + d)); };

  return (
    <main
      className="relative flex min-h-dvh select-none flex-col overflow-hidden text-white transition-colors duration-700"
      style={{ background: `radial-gradient(120% 90% at 50% 20%, ${SCENES[i % SCENES.length]} 0%, #0f070c 75%)` }}
      onPointerDown={() => { down.current = performance.now(); setPaused(true); }}
      onPointerUp={(e) => {
        setPaused(false);
        const now = performance.now();
        if (now - down.current > 280) return; // that was a hold
        if (now - lastTap.current < 300) { // double tap: a heart, like on Instagram
          clearTimeout(tapTimer.current);
          lastTap.current = 0;
          love(w.id, true);
          setBurst((b) => b + 1);
          return;
        }
        lastTap.current = now;
        const step = (e.clientX < window.innerWidth / 2) === rtl ? 1 : -1;
        tapTimer.current = setTimeout(() => go(step), 260);
      }}
      onKeyDown={(e) => { if (e.key === "ArrowLeft") go(rtl ? 1 : -1); if (e.key === "ArrowRight") go(rtl ? -1 : 1); }}
      tabIndex={0}
    >
      <Stars />
      <header className="relative z-10 grid gap-3 p-4" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <div className="flex gap-1" dir={rtl ? "rtl" : "ltr"}>
          {wishes.map((x, k) => (
            <span key={x.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
              {k < i && <span className="block h-full w-full bg-white" />}
              {k === i && (
                <span key={i} onAnimationEnd={() => go(1)} className="block h-full w-full bg-white"
                  style={{ transformOrigin: rtl ? "right" : "left", animation: `story-fill ${ms}ms linear both`, animationPlayState: paused || listening ? "paused" : "running" }} />
              )}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-white/70">{(i + 1).toLocaleString(rtl ? "fa-IR" : "en")} / {wishes.length.toLocaleString(rtl ? "fa-IR" : "en")}</span>
          <span className="ms-auto flex gap-2">
            <button onClick={() => setPaused(!paused)} aria-label={paused ? "play" : "pause"} className="grid size-10 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20">
              {paused ? <Play className="size-5" /> : <Pause className="size-5" />}
            </button>
            {extra}
            <button onClick={onDone} aria-label={t.walls.all} className="grid size-10 place-items-center rounded-full bg-white/10 backdrop-blur hover:bg-white/20"><X className="size-5" /></button>
          </span>
        </div>
      </header>

      <div key={w.id} className="relative z-10 mx-auto grid w-full max-w-lg flex-1 content-center gap-6 px-7 pb-16 text-center">
        {w.photo && (
          <img src={w.photo} alt="" className="mx-auto w-[min(72vw,300px)] rotate-[-3deg] rounded-sm border-[10px] border-b-[34px] border-white bg-white object-cover shadow-2xl motion-safe:animate-[pin_.7s_cubic-bezier(.2,1.3,.4,1)_both]" style={{ aspectRatio: "4 / 5" }} />
        )}
        {w.sticker && <img src={stickerSrc(w.sticker)} alt="" className={cn("mx-auto drop-shadow-[0_14px_30px_rgba(0,0,0,.5)] motion-safe:animate-[pop-in_.8s_cubic-bezier(.2,1.2,.4,1)_both]", w.photo ? "-mt-14 size-20" : "size-32")} />}
        <p className="whitespace-pre-line font-bold leading-[1.75] motion-safe:animate-[rise-in_.6s_.15s_both]" style={{ fontSize: len < 50 ? "2rem" : len < 140 ? "1.5rem" : "1.2rem" }}>{w.message}</p>
        <p className="font-[Lalezar] text-2xl text-white/85 motion-safe:animate-[rise-in_.6s_.35s_both]">— {w.author}</p>
        {w.voice && <StoryVoice src={w.voice} label={t.walls.listen} onChange={setListening} />}
      </div>
      {burst > 0 && (
        <span key={burst} aria-hidden className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
          <Heart className="size-40 fill-[#ff3b5c] text-[#ff3b5c] drop-shadow-[0_10px_30px_rgba(255,59,92,.6)] motion-safe:animate-[heart-burst_.9s_both]" />
        </span>
      )}
      <footer className="relative z-10 grid justify-items-center gap-2 pb-8" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}>
        <HeartButton on={!!loved[w.id]} onClick={() => love(w.id, !loved[w.id])} className="size-14 bg-white/10 backdrop-blur" />
        {i === 0 && <p className="text-xs text-white/55">{t.walls.doubleTap}</p>}
      </footer>
    </main>
  );
}

/** Everything at once: the card on top and every wish pinned below it. */
function Wall({ onStory, making, token, preview, thanks, honoree, headline, svg, wishes, loved, love, replay }: Love & { onStory: () => void; making: boolean; token: string; preview: boolean; thanks: string | null; honoree: string; headline: string; svg: string | null; wishes: Wish[]; replay: () => void }) {
  const { t } = useT();
  return (
    // print: a keepsake booklet of the card and every note (Save as PDF in the print dialog)
    <main className={cn(STAGE, "pb-16 print:min-h-0 print:overflow-visible print:bg-none print:bg-white print:pb-0 print:text-black")}>
      <div className="print:hidden"><Stars /></div>
      <div className="relative mx-auto grid max-w-4xl gap-8 px-4 pt-10 print:pt-0">
        <CardView svg={svg} honoree={honoree} className="w-[min(78vw,340px)]" />
        <div className="grid justify-items-center gap-3 text-center">
          <h1 className="font-[Lalezar] text-4xl">{headline}</h1>
          <div className="flex flex-wrap justify-center gap-2 print:hidden">
            <button onClick={onStory} disabled={making} className="flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-lg disabled:opacity-60">
              <Download className={cn("size-4", making && "animate-bounce")} /> {t.walls.story}
            </button>
            <button onClick={replay} className="flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold backdrop-blur hover:bg-white/20"><RotateCcw className="size-4" /> {t.walls.replay}</button>
            <button onClick={() => print()} className="flex items-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-sm font-semibold backdrop-blur hover:bg-white/20"><Printer className="size-4" /> {t.walls.keepsake}</button>
          </div>
          <ChevronDown className="size-5 text-white/50 motion-safe:animate-bounce print:hidden" />
        </div>
        <WishNotes wishes={wishes}
          below={(w) => preview ? (w.reply ? <ReplyBubble by={honoree} text={w.reply} /> : null) : <NoteReply token={token} id={w.id} initial={w.reply ?? null} by={honoree} />}
          corner={(w) => (
          <HeartButton on={!!loved[w.id]} onClick={() => love(w.id, !loved[w.id])} className="absolute bottom-2 end-2 size-10 text-[#b51e45]/50 hover:bg-black/5 print:hidden" />
        )} />
        {!preview && <div className="print:hidden"><Thanks token={token} initial={thanks} /></div>}
        <Link href="/" className="mx-auto text-sm text-white/45 hover:text-white/80 print:text-black/50">{t.walls.made} ✨</Link>
      </div>
    </main>
  );
}

/** The birthday person answers one wish; friends see it under that note on their page. */
function NoteReply({ token, id, initial, by }: { token: string; id: string; initial: string | null; by: string }) {
  const { t } = useT();
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState<string | null>(null); // null = not editing
  const [pending, start] = useTransition();
  if (text === null) {
    return (
      <div>
        {saved && <ReplyBubble by={by} text={saved} />}
        <button onClick={() => setText(saved ?? "")} className="mt-2 text-xs font-bold text-[#b51e45]/70 hover:text-[#b51e45] print:hidden">↩ {saved ? t.walls.edit : t.walls.reply}</button>
      </div>
    );
  }
  const save = () => start(async () => {
    if ((await replyWishAction(token, id, text)).ok) { setSaved(text.trim() || null); setText(null); }
    else toast.error(t.common.error);
  });
  return (
    <div className="mt-3 grid gap-2 print:hidden">
      <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={200} rows={2} placeholder={t.walls.replyPh}
        className="w-full resize-none rounded-xl border border-black/10 bg-white/70 px-3 py-2 text-sm leading-6 outline-none focus:border-[#b51e45]" />
      <div className="flex justify-end gap-2">
        <button onClick={() => setText(null)} className="px-3 py-1.5 text-xs font-semibold text-black/50">✕</button>
        <button onClick={save} disabled={pending} className="rounded-full bg-[#b51e45] px-4 py-1.5 text-xs font-bold text-white disabled:opacity-60">{t.walls.replySave}</button>
      </div>
    </div>
  );
}

function HeartButton({ on, onClick, className }: { on: boolean; onClick: () => void; className?: string }) {
  const { t } = useT();
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={t.walls.love} className={cn("grid place-items-center rounded-full transition-transform active:scale-90", className)}>
      <Heart className={cn("size-[55%] transition-all", on && "scale-110 fill-[#ff3b5c] text-[#ff3b5c]")} />
    </button>
  );
}

/** The birthday person's one reply; friends see it on the page they wrote from. */
function Thanks({ token, initial }: { token: string; initial: string | null }) {
  const { t } = useT();
  const [text, setText] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [pending, start] = useTransition();
  const send = () => start(async () => {
    const r = await thanksAction(token, text);
    if (!r.ok) { toast.error(t.common.error); return; }
    setSaved(text.trim());
    confetti(40);
  });
  return (
    <section className="mx-auto grid w-full max-w-lg gap-3 rounded-3xl border border-white/10 bg-white/[.05] p-5 backdrop-blur">
      <div>
        <h2 className="font-[Lalezar] text-2xl">💌 {t.walls.thanksTitle}</h2>
        <p className="text-sm text-white/60">{t.walls.thanksHint}</p>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={300} rows={3} placeholder={t.walls.thanksPh}
        className="w-full resize-none rounded-xl border border-white/15 bg-white/[.06] px-4 py-3 leading-7 text-white outline-none placeholder:text-white/35 focus:border-primary focus:ring-2 focus:ring-primary/40" />
      {saved && text.trim() === saved
        ? <p className="text-center text-sm text-emerald-300">✓ {t.walls.thanksSaved}</p>
        : <button onClick={send} disabled={pending || !text.trim()} className="flex items-center justify-center gap-2 rounded-full bg-primary py-3 font-bold text-primary-foreground disabled:opacity-50"><Send className="size-4" /> {t.walls.thanksSend}</button>}
    </section>
  );
}
