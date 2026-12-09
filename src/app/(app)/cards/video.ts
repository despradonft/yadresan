// Birthday video: the card's own layers animated on a canvas and recorded with its music (MediaRecorder, in real time).
import type { CardSticker } from "@/core/index.ts";

/** A full-card transparent layer (one text box) and the point it grows from. */
export type Layer = { img: CanvasImageSource; x: number; y: number; pulse?: boolean };
export type Scene = {
  cardW: number; cardH: number; story: boolean;
  bg: CanvasImageSource; boxes: Layer[]; stickers: { img: CanvasImageSource; k: CardSticker; scale?: number }[];
  seconds: number; fx: Fx;
};
export const FX = ["confetti", "balloons", "hearts", "stars"] as const;
export type Fx = (typeof FX)[number];

const OUT_W = 720;
const COLORS = ["#ce2854", "#f2b33d", "#2f9e8f", "#5b6cf0", "#ff8fb1", "#ffffff"];
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const easeOutBack = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;
const even = (n: number) => Math.round(n / 2) * 2; // H.264 wants even sizes

export function outSize(s: Pick<Scene, "cardW" | "cardH" | "story">) {
  const h = even((OUT_W * s.cardH) / s.cardW);
  return { w: OUT_W, h: s.story ? Math.max(h, even((OUT_W * 16) / 9)) : h };
}

// Seeded so every frame (and every re-record) shows the same confetti.
function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}
const r = rng(7);
const PIECES = Array.from({ length: 90 }, () => ({ x: r(), y: r(), v: 0.12 + r() * 0.18, sway: r() * 6, rot: r() * 6, spin: (r() - 0.5) * 8, c: COLORS[Math.floor(r() * COLORS.length)], w: 6 + r() * 8 }));

function heart(ctx: CanvasRenderingContext2D, z: number) {
  ctx.beginPath();
  ctx.moveTo(0, z * 0.35);
  ctx.bezierCurveTo(-z * 1.1, -z * 0.35, -z * 0.45, -z * 1.05, 0, -z * 0.45);
  ctx.bezierCurveTo(z * 0.45, -z * 1.05, z * 1.1, -z * 0.35, 0, z * 0.35);
  ctx.fill();
}

/** The festive layer over the whole frame, running from the first moment. */
function drawFx(ctx: CanvasRenderingContext2D, fx: Fx, t: number, w: number, h: number) {
  PIECES.forEach((c, i) => {
    ctx.save();
    if (fx === "confetti") {
      ctx.translate(c.x * w + Math.sin(t * 2 + c.sway) * 14, ((c.y + t * c.v) % 1.1) * h - 0.05 * h);
      ctx.rotate(c.rot + t * c.spin);
      ctx.fillStyle = c.c;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-c.w / 2, -c.w / 4, c.w, c.w / 2);
    } else if (fx === "balloons" && i < 16) {
      // Balloons float up from below the frame, each on its string.
      const z = 22 + c.w * 2.6;
      ctx.translate(c.x * w + Math.sin(t * 1.2 + c.sway) * 18, h * 1.15 - ((c.y + t * c.v * 0.7) % 1.35) * h);
      ctx.rotate(Math.sin(t * 1.5 + c.sway) * 0.12);
      ctx.strokeStyle = "rgba(255,255,255,.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, z * 1.2);
      ctx.quadraticCurveTo(z * 0.3, z * 1.9, 0, z * 2.6);
      ctx.stroke();
      ctx.fillStyle = c.c === "#ffffff" ? "#f2b33d" : c.c;
      ctx.beginPath();
      ctx.ellipse(0, 0, z * 0.85, z * 1.05, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-z * 0.12, z * 1.2);
      ctx.lineTo(z * 0.12, z * 1.2);
      ctx.lineTo(0, z * 1.02);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)";
      ctx.beginPath();
      ctx.ellipse(-z * 0.32, -z * 0.4, z * 0.16, z * 0.3, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (fx === "hearts" && i < 36) {
      const p = (c.y + t * c.v * 0.6) % 1;
      ctx.translate(c.x * w + Math.sin(t * 2 + c.sway) * 20, h * (1.05 - p * 1.1));
      ctx.rotate(Math.sin(t * 2 + c.sway) * 0.25);
      ctx.globalAlpha = Math.min(1, (1 - p) * 2.5) * 0.85;
      ctx.fillStyle = i % 3 ? "#ff4d7d" : "#ffb3c7";
      heart(ctx, 10 + c.w * 1.6);
    } else if (fx === "stars" && i < 45) {
      // Sparkles twinkle in place: each grows and fades on its own beat.
      const k = Math.max(0, Math.sin(t * 2.4 + c.sway * 3));
      const z = (16 + c.w * 2.6) * k;
      ctx.translate(c.x * w, c.y * h);
      ctx.rotate(t * 0.6 + c.rot);
      ctx.globalAlpha = k;
      ctx.fillStyle = i % 2 ? "#ffd166" : "#fff6c9";
      ctx.shadowColor = "#ffb300";
      ctx.shadowBlur = 12;
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4, rr = j % 2 ? z * 0.22 : z;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.fill();
    }
    ctx.restore();
  });
}

/** One frame at time t (seconds). Pure drawing, so it can be scrubbed as well as recorded. */
export function drawFrame(ctx: CanvasRenderingContext2D, s: Scene, t: number) {
  const { w, h } = outSize(s);
  const k = w / s.cardW, ch = s.cardH * k, top = (h - ch) / 2;
  ctx.clearRect(0, 0, w, h);

  // Story: the card's own art, blurred and dimmed, fills the space above and below it.
  if (top > 0) {
    ctx.save();
    ctx.filter = "blur(28px) brightness(0.7)";
    ctx.drawImage(s.bg, -40, -40, w + 80, h + 80);
    ctx.restore();
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, w, ch);
  ctx.clip();
  // Slow push-in on the background.
  const z = 1.12 - 0.12 * clamp01(t / s.seconds);
  ctx.drawImage(s.bg, (w - w * z) / 2, top + (ch - ch * z) / 2, w * z, ch * z);
  ctx.translate(0, top);
  ctx.scale(k, k);

  // Text boxes pop in one after another, then the name breathes.
  s.boxes.forEach((b, i) => {
    const p = clamp01((t - 0.35 - i * 0.45) / 0.7);
    if (p <= 0) return;
    const sc = (0.55 + 0.45 * easeOutBack(p)) * (b.pulse && p >= 1 ? 1 + 0.015 * Math.sin((t - 2) * 3) : 1);
    ctx.save();
    ctx.globalAlpha = clamp01(p * 2);
    ctx.translate(b.x, b.y);
    ctx.scale(sc, sc);
    ctx.drawImage(b.img, -b.x, -b.y);
    ctx.restore();
  });

  // Stickers drop in spinning, then bob gently.
  s.stickers.forEach(({ img, k: st }, i) => {
    const p = clamp01((t - 0.6 - i * 0.25) / 0.6);
    if (p <= 0) return;
    const sz = st.size * (0.3 + 0.7 * easeOutBack(p)) * (s.stickers[i].scale ?? 1);
    ctx.save();
    ctx.translate(st.x, st.y + Math.sin(t * 2 + i) * 8 - (1 - p) * 120);
    ctx.rotate((((st.rot ?? 0) + (1 - p) * -90 + Math.sin(t * 1.5 + i) * 4) * Math.PI) / 180);
    ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
    ctx.restore();
  });
  ctx.restore();

  drawFx(ctx, s.fx, t, w, h);
}

/**
 * The sticker with the same white die-cut edge and shadow as the card's #dc filter (9 px edge at card scale),
 * drawn into a canvas; `scale` is how much bigger than the sticker itself it is.
 */
export function dieCutImage(img: HTMLImageElement, cardSize: number) {
  const n = img.naturalWidth || 256, r = (9 * n) / cardSize, pad = Math.ceil(r * 2.6);
  const N = n + pad * 2;
  const white = Object.assign(document.createElement("canvas"), { width: N, height: N });
  const w = white.getContext("2d")!;
  for (let a = 0; a < 16; a++) w.drawImage(img, pad + Math.cos((a * Math.PI) / 8) * r, pad + Math.sin((a * Math.PI) / 8) * r, n, n);
  w.globalCompositeOperation = "source-in";
  w.fillStyle = "#fff";
  w.fillRect(0, 0, N, N);
  const out = Object.assign(document.createElement("canvas"), { width: N, height: N });
  const o = out.getContext("2d")!;
  Object.assign(o, { shadowColor: "rgba(0,0,0,.28)", shadowBlur: r * 1.5, shadowOffsetY: r * 0.8 });
  o.drawImage(white, 0, 0);
  Object.assign(o, { shadowColor: "transparent", shadowBlur: 0, shadowOffsetY: 0 });
  o.drawImage(img, pad, pad, n, n);
  return { img: out, scale: N / n };
}

/** Plays the scene on a canvas, looping with its music, without recording. Returns a stop function. */
export function playScene(canvas: HTMLCanvasElement, s: Scene, audio: AudioBuffer | null): () => void {
  const { w, h } = outSize(s);
  Object.assign(canvas, { width: w, height: h });
  const ctx = canvas.getContext("2d")!;
  const ac = new AudioContext();
  let src: AudioBufferSourceNode | null = null;
  let start = 0, raf = 0;
  const loop = () => {
    src?.stop();
    start = performance.now();
    if (audio) {
      src = Object.assign(ac.createBufferSource(), { buffer: audio });
      src.connect(ac.destination);
      src.start(0, 0, s.seconds);
    }
  };
  const tick = () => {
    const t = (performance.now() - start) / 1000;
    if (t > s.seconds + 0.6) loop(); // hold the last frame a moment, then start over
    drawFrame(ctx, s, Math.min((performance.now() - start) / 1000, s.seconds));
    raf = requestAnimationFrame(tick);
  };
  loop();
  raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); src?.stop(); ac.close(); };
}

/** MP4 where the browser can record it (WhatsApp and Instagram need it), WebM otherwise. */
export function videoType() {
  const types = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
  const type = typeof MediaRecorder === "undefined" ? undefined : types.find((x) => MediaRecorder.isTypeSupported(x));
  return type && { type, ext: type.startsWith("video/mp4") ? "mp4" : "webm" };
}

/** Plays the scene in real time into a recorder; the music is heard while it records. */
export async function recordVideo(s: Scene, audio: AudioBuffer | null, onProgress: (p: number) => void): Promise<{ blob: Blob; ext: string }> {
  const fmt = videoType();
  if (!fmt) throw new Error("no_recorder");
  const { w, h } = outSize(s);
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const ctx = canvas.getContext("2d")!;
  drawFrame(ctx, s, 0);
  const stream = canvas.captureStream(30);

  const ac = new AudioContext();
  if (audio) {
    const dest = ac.createMediaStreamDestination();
    const g = ac.createGain();
    const src = Object.assign(ac.createBufferSource(), { buffer: audio });
    const now = ac.currentTime + 0.05;
    g.gain.setValueAtTime(1, now);
    g.gain.setValueAtTime(1, now + s.seconds - 1);
    g.gain.linearRampToValueAtTime(0, now + s.seconds); // custom songs get cut, so fade them out
    src.connect(g);
    g.connect(dest);
    g.connect(ac.destination);
    src.start(now);
    dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
  }

  const rec = new MediaRecorder(stream, { mimeType: fmt.type, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((res) => (rec.onstop = () => res()));
  rec.start(250);

  // Recording is real time: keep the screen on, and give up if the app goes to the background (frames would stop).
  const lock = await navigator.wakeLock?.request("screen").catch(() => null);
  let left = document.hidden;
  const onHide = () => { if (document.hidden) left = true; };
  document.addEventListener("visibilitychange", onHide);
  const start = performance.now();
  try {
    await new Promise<void>((res) => {
      const tick = () => {
        const t = (performance.now() - start) / 1000;
        drawFrame(ctx, s, Math.min(t, s.seconds));
        onProgress(clamp01(t / s.seconds));
        if (t < s.seconds && !left) requestAnimationFrame(tick);
        else res();
      };
      requestAnimationFrame(tick);
    });
  } finally {
    document.removeEventListener("visibilitychange", onHide);
    lock?.release().catch(() => {});
    rec.stop();
    await done;
    stream.getTracks().forEach((tr) => tr.stop());
    await ac.close();
  }
  if (left) throw new Error("left");
  return { blob: new Blob(chunks, { type: fmt.type.split(";")[0] }), ext: fmt.ext };
}
