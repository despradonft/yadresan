// A 1080×1920 image of the wall for the birthday person's Instagram/WhatsApp story: their card, the count and
// a couple of wishes (hearted ones first). Drawn on a canvas in the browser; nothing is uploaded.
import { stickerSrc } from "@/app/(app)/cards/sticker-packs";
import { type CardLayout } from "@/core/index.ts";
import { rasterize } from "@/lib/card-raster";

type Note = { author: string; message: string; sticker: string | null; loved: boolean };
type Card = { width: number; height: number; layout: CardLayout; background: string };
const W = 1080, H = 1920;
const PAPERS = ["#fff6e8", "#ffe9ef", "#e8f4ff"];

let fonts: Promise<unknown> | null = null;
/** Canvas text needs the faces registered under names we know (next/font renames Vazirmatn on the page). */
function loadFonts() {
  return (fonts ??= Promise.all([
    new FontFace("StoryText", "url(/fonts/Vazirmatn-Variable.woff2)", { weight: "100 900" }).load(),
    new FontFace("StoryDisplay", "url(/fonts/Lalezar-Regular.ttf)").load(),
  ]).then((faces) => faces.forEach((f) => document.fonts.add(f))));
}

function image(src: string) {
  const img = new Image();
  img.src = src;
  return img.decode().then(() => img);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Greedy word wrap; the last allowed line gets an ellipsis when text is left over. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, lines: number) {
  const out: string[] = [];
  let line = "";
  const words = text.replace(/\s+/g, " ").trim().split(" ");
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width <= max || !line) { line = next; continue; }
    out.push(line);
    line = words[i];
    if (out.length === lines) return [...out.slice(0, -1), `${out[lines - 1]}…`];
  }
  if (line) out.push(line);
  return out.length > lines ? [...out.slice(0, lines - 1), `${out[lines - 1]}…`] : out;
}

export async function storyImage(o: { card: Card | null; honoree: string; title: string; age: string; headline: string; wishes: Note[]; rtl: boolean; brand: string }): Promise<Blob> {
  await loadFonts();
  const c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const ctx = c.getContext("2d")!;
  ctx.direction = o.rtl ? "rtl" : "ltr";

  const bg = ctx.createRadialGradient(W / 2, 0, 0, W / 2, 0, H);
  bg.addColorStop(0, "#4a1430");
  bg.addColorStop(0.55, "#1c0b15");
  bg.addColorStop(1, "#0f070c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 80; i++) {
    ctx.globalAlpha = 0.2 + (i % 5) * 0.12;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(((i * 37 + 11) % 100) * W / 100, ((i * 61 + 7) % 100) * H / 100, 1.5 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the card, with a glow
  const cw = 720, ch = o.card ? Math.round((cw * o.card.height) / o.card.width) : 950, cx = (W - cw) / 2, cy = 110;
  ctx.save();
  ctx.shadowColor = "rgba(206,40,84,.55)";
  ctx.shadowBlur = 90;
  roundRect(ctx, cx, cy, cw, ch, 36);
  ctx.fillStyle = "#ce2854";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, cx, cy, cw, ch, 36);
  ctx.clip();
  if (o.card) {
    const card = await rasterize(o.card, o.card.background, o.card.layout, { name: o.honoree, title: o.title, message: o.headline, age: o.age }, o.rtl);
    ctx.drawImage(card, cx, cy, cw, ch);
  } else {
    ctx.fillStyle = "#fff";
    ctx.font = "120px StoryDisplay";
    ctx.textAlign = "center";
    ctx.fillText(o.honoree, W / 2, cy + ch / 2);
  }
  ctx.restore();

  let y = cy + ch + 70;

  // up to three wishes, the ones they hearted first and short ones before long
  const picks = [...o.wishes].sort((a, b) => Number(b.loved) - Number(a.loved) || a.message.length - b.message.length).slice(0, 3);
  const nx = 110, nw = W - 2 * nx, pad = 36, sticker = 84;
  for (const [k, w] of picks.entries()) {
    ctx.font = "500 38px StoryText";
    const textW = nw - pad * 2 - (w.sticker ? sticker + 24 : 0);
    const lines = wrap(ctx, w.message, textW, 3);
    const nh = pad * 2 + lines.length * 58 + 56;
    if (y + nh > H - 90) break;
    ctx.save();
    ctx.translate(W / 2, y + nh / 2);
    ctx.rotate(((k % 2 ? 1 : -1) * 1.2 * Math.PI) / 180);
    ctx.translate(-W / 2, -(y + nh / 2));
    ctx.shadowColor = "rgba(0,0,0,.5)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    roundRect(ctx, nx, y, nw, nh, 30);
    ctx.fillStyle = PAPERS[k % PAPERS.length];
    ctx.fill();
    ctx.shadowColor = "transparent";
    const start = o.rtl ? nx + nw - pad : nx + pad; // where a line begins
    const dir = o.rtl ? -1 : 1;
    if (w.sticker) ctx.drawImage(await image(stickerSrc(w.sticker)), o.rtl ? start - sticker : start, y + pad - 4, sticker, sticker);
    const tx = w.sticker ? start + dir * (sticker + 24) : start;
    ctx.textAlign = o.rtl ? "right" : "left";
    ctx.fillStyle = "#2a1a1f";
    lines.forEach((l, i) => ctx.fillText(l, tx, y + pad + 40 + i * 58));
    ctx.font = "40px StoryDisplay";
    ctx.fillStyle = "#b51e45";
    ctx.fillText(`— ${w.author}${w.loved ? " ❤️" : ""}`, start, y + nh - pad + 4);
    ctx.restore();
    y += nh + 34;
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,.5)";
  ctx.font = "34px StoryDisplay";
  ctx.fillText(o.brand, W / 2, H - 60);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("png"))), "image/png"));
}
