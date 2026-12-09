// Draws a card SVG into a canvas in the browser; shared by the card studio and the wish-wall story image.
import { buildCardSvg, type CardData, type CardLayout } from "@/core/index.ts";

// Fonts, art and stickers are fetched once per page and reused by every export (a video renders several layers).
const inlined = new Map<string, Promise<string>>();
export function toDataUrl(url: string) {
  if (url.startsWith("data:")) return Promise.resolve(url);
  let p = inlined.get(url);
  if (!p) {
    p = fetch(url).then((r) => r.blob()).then((blob) => new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(blob);
    }));
    p.catch(() => inlined.delete(url));
    inlined.set(url, p);
  }
  return p;
}

/** Rasterizes the card in the browser: background and font are inlined so the SVG is self-contained. bgHref '' = transparent layer. */
export async function rasterize(tpl: { width: number; height: number }, bgHref: string, layout: CardLayout, data: CardData, rtl: boolean): Promise<HTMLCanvasElement> {
  // An SVG drawn into a canvas can't load outside files, so the background, stickers and font go in as data URLs.
  const [bg, font, display, stickers] = await Promise.all([
    bgHref ? toDataUrl(bgHref).catch(() => null) : "",
    toDataUrl("/fonts/Vazirmatn-Variable.woff2"),
    toDataUrl("/fonts/Lalezar-Regular.ttf"),
    Promise.all((data.stickers ?? []).map(async (k) => (k.text ? k : { ...k, href: await toDataUrl(k.href) }))),
  ]);
  const svg = buildCardSvg({ width: tpl.width, height: tpl.height, layout, data: { ...data, stickers }, backgroundHref: bg, rtl })
    .replace(/^<svg([^>]*)>/, `<svg$1><style>@font-face{font-family:Vazirmatn;src:url(${font}) format("woff2");font-weight:100 900}@font-face{font-family:Lalezar;src:url(${display}) format("truetype")}</style>`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  await new Promise((r) => setTimeout(r, 150)); // let the embedded font settle before drawing
  const canvas = Object.assign(document.createElement("canvas"), { width: tpl.width, height: tpl.height });
  canvas.getContext("2d")!.drawImage(img, 0, 0);
  return canvas;
}
