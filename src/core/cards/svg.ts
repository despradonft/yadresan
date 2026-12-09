// Greeting card as SVG. The browser previews this SVG directly; the server rasterizes the
// same SVG to PNG with resvg (which shapes Persian/Arabic text correctly, unlike Satori).

export type CardTextBox = {
  bind: 'name' | 'message' | 'age' | 'title' | 'custom';
  text?: string; // for bind = 'custom'
  x: number;
  y: number;
  size: number;
  color: string;
  font?: string;
  weight?: number;
  align?: 'start' | 'center' | 'end';
  maxWidth?: number;
  /** Short rules with a diamond on both sides of a centered line, like an engraved headline. */
  flank?: boolean;
  /** Max lines: the text shrinks (down to half size) to fit in this many lines of maxWidth; never cut. */
  lines?: number;
  /** Fill of a circle drawn behind the text (an age badge); appears only when there is text. */
  badge?: string;
  /** Soft drop shadow, for text over photos or busy art. */
  shadow?: boolean;
};

/** Where a photo the user adds goes: a circle, drawn over the art and under the text. */
export type CardPhotoSlot = { x: number; y: number; r: number; ring?: string; /** drop the age numeral when a photo takes its place */ hideAge?: boolean };

/** scrim: a dark fade over the lower half, so light text reads on a full-card photo. */
export type CardLayout = { text?: CardTextBox[]; background?: string; photo?: CardPhotoSlot; scrim?: boolean; bgFilter?: BgFilter };

/** Color treatment of the background image (photo cards). */
export type BgFilter = 'warm' | 'mono' | 'vivid' | 'fade';
const BG_FILTERS: Record<BgFilter, string> = {
  warm: '<feColorMatrix type="matrix" values="1.08 0 0 0 .04  0 1 0 0 .01  0 0 .86 0 0  0 0 0 1 0"/>',
  mono: '<feColorMatrix type="saturate" values="0"/>',
  vivid: '<feColorMatrix type="saturate" values="1.45"/>',
  fade: '<feColorMatrix type="matrix" values=".82 0 0 0 .1  0 .82 0 0 .1  0 0 .82 0 .13  0 0 0 1 0"/>',
};

/** A picture placed on the card (centre x, y and width in card pixels; rot in degrees). Drawn on top of everything. */
/**
 * outline: a white die-cut edge and a soft shadow, like a printed sticker.
 * text: a lettering sticker instead of an image (one line per "\n"), in a LETTER_PALETTES color and a LetterLook.
 */
export type CardSticker = { href: string; x: number; y: number; size: number; rot?: number; outline?: boolean; text?: string; palette?: LetterPalette; look?: LetterLook };

/** Lettering colors: [light top, deep bottom, extrusion/edge]. */
export const LETTER_PALETTES = {
  pink: ['#ff9cc6', '#e8336f', '#7a1236'], gold: ['#ffe58a', '#f29d12', '#7a4300'], red: ['#ff7a7a', '#d7263d', '#5e0b17'],
  teal: ['#8ff3dc', '#14a085', '#08443a'], purple: ['#d2b6ff', '#7b4bd6', '#33186b'], blue: ['#9edbff', '#2f80ed', '#123a73'],
  silver: ['#ffffff', '#aeb6c2', '#3f4752'], rose: ['#ffe1ea', '#e38aa5', '#7a3550'],
} as const;
export type LetterPalette = keyof typeof LETTER_PALETTES;
/** pop: glossy 3D candy; foil: metallic with a hard shine line; neon: a glowing tube on a dark plate; ribbon: on a folded banner. */
export const LETTER_LOOKS = ['pop', 'foil', 'neon', 'ribbon'] as const;
export type LetterLook = (typeof LETTER_LOOKS)[number];

/** A lettering sticker about `size` wide, centred on (x, y). */
function lettering(k: CardSticker, rtl: boolean): string {
  const look: LetterLook = LETTER_LOOKS.includes(k.look as LetterLook) ? k.look! : 'pop';
  const raw = (k.text ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 3);
  // A ribbon carries one line.
  const lines = look === 'ribbon' && raw.length ? [raw.join(' ')] : raw;
  if (!lines.length) return '';
  const pname = k.palette && k.palette in LETTER_PALETTES ? k.palette : 'pink';
  const pal = LETTER_PALETTES[pname];
  const longest = Math.max(...lines.map((l) => l.length));
  const box = look === 'ribbon' ? 0.72 : 0.95; // room for the ribbon's tails
  // Fits a box `size` wide and 0.55·size tall (Lalezar runs ~0.42em a letter); more lines means smaller letters.
  const fs = Math.round(Math.min((k.size * 0.55) / (lines.length * 1.02 + 0.3), (k.size * box) / (longest * 0.42)));
  const gap = Math.round(fs * 1.02), y0 = Math.round(fs * 0.35 - ((lines.length - 1) * gap) / 2);
  const t = (dy: number, attrs: string) => lines.map((l, i) =>
    `<text x="0" y="${y0 + i * gap + dy}" font-family="Lalezar" font-size="${fs}" text-anchor="middle" direction="${rtl ? 'rtl' : 'ltr'}" stroke-linejoin="round" ${attrs}>${esc(l)}</text>`).join('');
  const id = `lg-${look}-${pname}`;
  const sw = (k2: number, min = 1) => Math.max(min, Math.round(fs * k2));
  const edge = k.outline !== false
    ? t(Math.round(fs * 0.12), `fill="#000" stroke="#000" stroke-width="${sw(0.3)}" opacity=".18"`) + t(0, `fill="#fff" stroke="#fff" stroke-width="${sw(0.3)}"`)
    : '';
  const w = Math.round(longest * fs * 0.42 + fs * 0.6), h = Math.round(lines.length * gap + fs * 0.45);
  let body: string;
  if (look === 'foil') {
    // Metal: light-mid-dark with a hard shine break across the middle.
    body = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf0"/><stop offset=".3" stop-color="${pal[0]}"/><stop offset=".5" stop-color="${pal[1]}"/><stop offset=".52" stop-color="${pal[2]}"/><stop offset=".62" stop-color="${pal[1]}"/><stop offset=".85" stop-color="${pal[0]}"/><stop offset="1" stop-color="${pal[1]}"/></linearGradient></defs>`
      + edge + t(sw(0.06), `fill="${pal[2]}" stroke="${pal[2]}" stroke-width="${sw(0.05, 2)}"`)
      + t(0, `fill="url(#${id})" stroke="${pal[2]}" stroke-width="${sw(0.02)}"`)
      + t(0, `fill="none" stroke="#fff" stroke-width="${sw(0.012)}" opacity=".7" transform="translate(${-sw(0.015)} ${-sw(0.015)})"`);
  } else if (look === 'neon') {
    // A sign: dark rounded plate, a blurred glow, the coloured tube and its white-hot core.
    body = `<defs><filter id="${id}" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="${sw(0.09)}"/></filter></defs>`
      + `<rect x="${-w / 2 - fs * 0.25}" y="${-h / 2 - fs * 0.2}" width="${w + fs * 0.5}" height="${h + fs * 0.4}" rx="${Math.round(fs * 0.35)}" fill="#120a1c" opacity=".92"${k.outline !== false ? ` stroke="#fff" stroke-width="${sw(0.1)}"` : ''}/>`
      + t(0, `fill="none" stroke="${pal[1]}" stroke-width="${sw(0.16)}" filter="url(#${id})" opacity=".95"`)
      + t(0, `fill="none" stroke="${pal[0]}" stroke-width="${sw(0.07, 2)}"`)
      + t(0, `fill="none" stroke="#fff" stroke-width="${sw(0.025)}"`);
  } else if (look === 'ribbon') {
    // A banner with folded tails behind one line of white text.
    const rw = w / 2 + fs * 0.2, rh = fs * 0.62, tail = fs * 0.9, dip = fs * 0.28;
    const r = (n: number) => Math.round(n);
    body = (k.outline !== false ? `<path d="M${r(-rw - tail)} ${r(-rh + dip)} H${r(rw + tail)} L${r(rw + tail * 0.6)} ${r(dip + rh * 0.3)} L${r(rw + tail)} ${r(rh + dip)} H${r(-rw - tail)} L${r(-rw - tail * 0.6)} ${r(dip + rh * 0.3)}Z" fill="#fff" stroke="#fff" stroke-width="${sw(0.22)}" stroke-linejoin="round"/>` : '')
      + [-1, 1].map((s2) => `<path d="M${r(s2 * rw)} ${r(-rh + dip)} H${r(s2 * (rw + tail))} L${r(s2 * (rw + tail * 0.6))} ${r(dip + rh * 0.3)} L${r(s2 * (rw + tail))} ${r(rh + dip)} H${r(s2 * rw)}Z" fill="${pal[2]}"/><path d="M${r(s2 * rw)} ${r(rh)} L${r(s2 * (rw - fs * 0.3))} ${r(rh)} L${r(s2 * rw)} ${r(rh + dip)}Z" fill="${pal[2]}" opacity=".8"/>`).join('')
      + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal[0]}"/><stop offset=".55" stop-color="${pal[1]}"/></linearGradient></defs>`
      + `<rect x="${r(-rw)}" y="${r(-rh)}" width="${r(rw * 2)}" height="${r(rh * 2)}" fill="url(#${id})"/>`
      + t(sw(0.05), `fill="${pal[2]}" opacity=".55"`) + t(0, `fill="#fff"`);
  } else {
    body = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${pal[0]}"/><stop offset="1" stop-color="${pal[1]}"/></linearGradient></defs>`
      + edge + t(sw(0.07), `fill="${pal[2]}" stroke="${pal[2]}" stroke-width="${sw(0.05, 2)}"`)
      + t(0, `fill="url(#${id})" stroke="${pal[2]}" stroke-width="${sw(0.025)}"`);
  }
  return `<g transform="translate(${Math.round(k.x)} ${Math.round(k.y)}) rotate(${Math.round(k.rot ?? 0)})">${body}</g>`;
}

/** title = headline such as "تولدت مبارک" (see cardTitle); skipped when empty. */
export type CardData = { name: string; message: string; age: string; title?: string; photo?: string | null; stickers?: CardSticker[] };

/**
 * Card for a contact when none was chosen. Friendly contacts get the card of their birth month
 * (Jalali month) when there is one; otherwise a system card of the contact's tone (formal cards for
 * colleagues), varied per contact but stable for the same contact. Falls back to any system card.
 */
export function pickCard<T extends { user_id: string | null; tone?: string | null; month?: number | null }>(cards: T[], tone: string, key: string, month?: number | null): T | null {
  const system = cards.filter((c) => c.user_id === null);
  const ofMonth = month && tone === 'friendly' ? system.find((c) => c.month === month) : undefined;
  if (ofMonth) return ofMonth;
  const general = system.filter((c) => !c.month);
  const pool = general.filter((c) => c.tone === tone);
  const list = pool.length ? pool : general.filter((c) => !c.tone || c.tone === 'friendly');
  const from = list.length ? list : system;
  if (!from.length) return null;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return from[h % from.length];
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const COLOR = /^#[0-9a-fA-F]{3,8}$/;

function greedyWrap(words: string[], perLine: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > perLine && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Word wrap using an average glyph width estimate (0.55em), balanced: the narrowest width that still
 * needs no more lines, so the lines come out even and the last one isn't a lone word.
 */
export function wrapText(text: string, size: number, maxWidth?: number): string[] {
  // a typed line break starts a new line (an invitation's date, place and closing line)
  if (text.includes('\n')) return text.split('\n').filter((l) => l.trim()).flatMap((l) => wrapText(l, size, maxWidth)).slice(0, 6);
  if (!maxWidth) return [text];
  const words = text.split(/\s+/).filter(Boolean);
  const perLine = Math.max(4, Math.floor(maxWidth / (size * 0.55)));
  const lines = greedyWrap(words, perLine);
  if (lines.length > 1) {
    for (let n = Math.ceil(text.length / lines.length); n < perLine; n++) {
      const even = greedyWrap(words, n);
      if (even.length === lines.length) return even.slice(0, 6);
    }
  }
  return lines.slice(0, 6);
}

/**
 * @param backgroundHref data: URI or URL of the background image (null = plain gradient, '' = none: a text layer over an <img>)
 * @param rtl true for Persian cards
 */
export function buildCardSvg(opts: {
  width: number;
  height: number;
  layout: CardLayout;
  data: CardData;
  backgroundHref: string | null;
  rtl: boolean;
}): string {
  const { width, height, layout, data, backgroundHref, rtl } = opts;
  const anchor = { start: 'start', center: 'middle', end: 'end' } as const;

  const texts = (layout.text ?? []).map((t) => {
    if (t.bind === 'age' && data.photo && layout.photo?.hideAge) return '';
    const raw = t.bind === 'custom' ? t.text ?? '' : data[t.bind] ?? '';
    if (!raw) return '';
    const color = COLOR.test(t.color) ? t.color : '#111111';
    let size = Math.min(Math.max(t.size, 8), 400);
    let lines = wrapText(raw, size, t.maxWidth);
    const tooBig = () => !!t.lines && (lines.length > t.lines || (!!t.maxWidth && Math.max(...lines.map((l) => l.length)) * size * 0.55 > t.maxWidth));
    while (tooBig() && size > t.size * 0.5) lines = wrapText(raw, (size = Math.floor(size * 0.92)), t.maxWidth);
    const badge = t.badge && COLOR.test(t.badge) ? `<circle cx="${t.x}" cy="${t.y - Math.round(size * 0.36)}" r="${Math.round(size * 0.92)}" fill="${t.badge}"/>` : '';
    let flank = '';
    if (t.flank && (t.align ?? 'center') === 'center' && lines.length === 1) {
      // Width is estimated (0.5em a letter), so the rules start with a generous gap.
      const half = (lines[0].length * size * 0.5) / 2 + size * 0.45, len = size * 1.1, my = t.y - Math.round(size * 0.3), d = size * 0.09;
      flank = [-1, 1].map((k) => {
        const a = t.x + k * half, b = t.x + k * (half + len);
        return `<path d="M${Math.round(a)} ${my} H${Math.round(b)}" stroke="${color}" stroke-width="${Math.max(2, Math.round(size * 0.045))}" stroke-linecap="round" opacity=".75"/><path d="M${Math.round(b + k * d * 1.6)} ${my - d} l${d} ${d} l${-d} ${d} l${-d} ${-d}Z" fill="${color}" opacity=".75"/>`;
      }).join('');
    }
    // One <text> per line: resvg mis-shapes RTL text split into positioned <tspan>s.
    return badge + flank + lines
      .map((l, i) => `<text${t.shadow ? ' filter="url(#ts)"' : ''} x="${t.x}" y="${t.y + i * Math.round(size * 1.35)}" font-family="${esc(t.font ?? 'Vazirmatn')}" font-size="${size}" font-weight="${t.weight ?? 400}" fill="${color}" text-anchor="${anchor[t.align ?? 'center']}" direction="${rtl ? 'rtl' : 'ltr'}">${esc(l)}</text>`)
      .join('');
  });

  const bg = backgroundHref === '' ? '' : backgroundHref
    ? (layout.bgFilter && BG_FILTERS[layout.bgFilter] ? `<defs><filter id="bf" color-interpolation-filters="sRGB">${BG_FILTERS[layout.bgFilter]}</filter></defs>` : '') +
      `<image href="${esc(backgroundHref)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice"${layout.bgFilter && BG_FILTERS[layout.bgFilter] ? ' filter="url(#bf)"' : ''}/>`
    : `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fdf2f8"/><stop offset="1" stop-color="#ede9fe"/></linearGradient></defs><rect width="${width}" height="${height}" fill="url(#g)"/>`;

  const ph = layout.photo;
  const photo = ph && data.photo
    ? `<clipPath id="ph"><circle cx="${ph.x}" cy="${ph.y}" r="${ph.r}"/></clipPath><image href="${esc(data.photo)}" x="${ph.x - ph.r}" y="${ph.y - ph.r}" width="${2 * ph.r}" height="${2 * ph.r}" preserveAspectRatio="xMidYMid slice" clip-path="url(#ph)"/><circle cx="${ph.x}" cy="${ph.y}" r="${ph.r}" fill="none" stroke="${COLOR.test(ph.ring ?? '') ? ph.ring : '#ffffff'}" stroke-width="${Math.max(4, Math.round(ph.r * 0.06))}"/>`
    : '';

  const defs = (layout.text ?? []).some((t) => t.shadow)
    ? '<defs><filter id="ts" x="-20%" y="-40%" width="140%" height="180%"><feDropShadow dx="0" dy="4" stdDeviation="7" flood-color="#000" flood-opacity=".5"/></filter></defs>'
    : '';
  const scrim = layout.scrim
    ? `<defs><linearGradient id="sc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".82"/></linearGradient></defs><rect y="${Math.round(height * 0.4)}" width="${width}" height="${height - Math.round(height * 0.4)}" fill="url(#sc)"/>`
    : '';
  const list = (data.stickers ?? []).slice(0, 30);
  // Die-cut: the sticker's shape grown by a few px, filled white, with a soft shadow under it.
  const dieCut = list.some((k) => k.outline && !k.text)
    ? '<defs><filter id="dc" x="-20%" y="-20%" width="140%" height="145%"><feMorphology in="SourceAlpha" operator="dilate" radius="9" result="d"/><feFlood flood-color="#fff"/><feComposite in2="d" operator="in" result="w"/><feGaussianBlur in="d" stdDeviation="7"/><feOffset dy="7" result="b"/><feFlood flood-color="#000" flood-opacity=".28"/><feComposite in2="b" operator="in" result="s"/><feMerge><feMergeNode in="s"/><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'
    : '';
  const stickers = dieCut + list.map((k) => k.text ? lettering(k, rtl) :
    `<image href="${esc(k.href)}" x="${-k.size / 2}" y="${-k.size / 2}" width="${k.size}" height="${k.size}" transform="translate(${Math.round(k.x)} ${Math.round(k.y)}) rotate(${Math.round(k.rot ?? 0)})"${k.outline ? ' filter="url(#dc)"' : ''}/>`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${defs}${bg}${photo}${scrim}${texts.join('')}${stickers}</svg>`;
}
