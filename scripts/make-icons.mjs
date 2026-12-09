// Generates every brand image from one SVG mark (sharp ships with Next.js): PWA icons, favicon,
// notification badge, logos and the Android launcher icons + splash screens.
//   npm run icons
// Mark: a cream bell, tilted as if ringing, with a gold gift bow on a pomegranate tile — reminder + celebration.
// Flat shapes only, no gradients: it has to read at 16px.
import sharp from 'sharp';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';

const ROSE = '#ce2854', CREAM = '#f8f1e4', GOLD = '#e9c46a', INK = '#2a1519';
// Two-tone wordmark: «یاد» (remembering) in the accent, «رسان» in the text color. «د» never joins the next letter,
// so the color split does not break the word's shaping.
const WORD = ['یاد', 'رسان'];
const ROSE_ON_DARK = '#f0657f';
const WORD_FONT = 'public/fonts/Vazirmatn-Black.ttf';

// The bell in a 512 box; the clapper starts below the rim, leaving a see-through gap (works on any background).
const bell = (body = CREAM, bow = GOLD) => `<g transform="rotate(-9 256 268)">
    <path d="M226.07 374a30 30 0 0 0 59.86 0z" fill="${body}"/>
    <path d="M256 158c-56 0-88 44-88 102v40c0 20-10 34-26 44h228c-16-10-26-24-26-44v-40c0-58-32-102-88-102z" fill="${body}"/>
    <rect x="124" y="334" width="264" height="30" rx="15" fill="${body}"/>
    <path d="M256 146c-14-30-52-50-70-38-16 12 0 40 26 44 18 3 32-2 44-6zM256 146c14-30 52-50 70-38 16 12 0 40-26 44-18 3-32-2-44-6z" fill="${bow}"/>
    <circle cx="256" cy="148" r="17" fill="${bow}"/>
  </g>`;
const scaled = (s, art) => `<g transform="translate(256 268) scale(${s}) translate(-256 -268)">${art}</g>`;
const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${inner}</svg>`);

// pad = maskable / apple / Android round: full-bleed tile, artwork inside the safe zone.
const tile = (pad) => svg(`<rect width="512" height="512" rx="${pad ? 0 : 112}" fill="${ROSE}"/>${scaled(pad ? 0.76 : 0.94, bell())}`);
// Notification badge: Android reads only the alpha channel, so a plain white silhouette.
const badge = svg(scaled(1.05, bell('#fff', '#fff')));
// Android adaptive-icon foreground: transparent 108dp canvas, art within the 66dp safe circle.
const foreground = svg(scaled(0.56, bell()));

const png = (input, size, file) => sharp(input).resize(size, size).png().toFile(file);
const round = async (size) => sharp(await sharp(tile(true)).resize(size, size).png().toBuffer())
  .composite([{ input: Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`), blend: 'dest-in' }]).png();

// ---- web / PWA ----
const dir = 'public/icons';
mkdirSync(dir, { recursive: true });
writeFileSync(`${dir}/icon.svg`, tile(false));
for (const [name, size, pad] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['apple-touch-icon.png', 180, true], ['icon-maskable-512.png', 512, true]]) {
  await png(tile(pad), size, `${dir}/${name}`);
}
await png(badge, 72, `${dir}/badge-72.png`);
await png(tile(false), 48, 'src/app/icon.png');

// ---- logos: mark on the right of the wordmark (RTL), transparent background ----
const word = ([accent, color], px) => sharp({ text: { text: `<span foreground="${accent}">${WORD[0]}</span><span foreground="${color}">${WORD[1]}</span>`, font: `Vazirmatn Black ${px}`, fontfile: WORD_FONT, rgba: true, dpi: 72 } }).png().toBuffer();
mkdirSync('public/brand', { recursive: true });
for (const [file, color] of [['logo.png', [ROSE, INK]], ['logo-dark.png', [ROSE_ON_DARK, CREAM]]]) {
  const mark = 200, gap = 36, pad = 24;
  const text = await word(color, 150);
  const { width: tw, height: th } = await sharp(text).metadata();
  const h = Math.max(mark, th) + pad * 2;
  await sharp({ create: { width: tw + gap + mark + pad * 2, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([
      { input: text, left: pad, top: Math.round((h - th) / 2) },
      { input: await sharp(tile(false)).resize(mark, mark).png().toBuffer(), left: pad + tw + gap, top: Math.round((h - mark) / 2) },
    ]).png().toFile(`public/brand/${file}`);
}
await png(tile(false), 512, 'public/brand/icon-512.png'); // store listings (Cafe Bazaar wants a 512 PNG)
// Link preview (Telegram, WhatsApp, X): 1200x630, the bell and the two-tone name on the rose background.
{
  const W = 1200, H = 630, m = 260;
  const text = await word([GOLD, CREAM], 120);
  const { width: tw, height: th } = await sharp(text).metadata();
  const gap = 40, left = Math.round((W - m - gap - tw) / 2);
  await sharp({ create: { width: W, height: H, channels: 4, background: ROSE } })
    .composite([
      { input: text, left, top: Math.round((H - th) / 2) },
      { input: await sharp(svg(bell())).resize(m, m).png().toBuffer(), left: left + tw + gap, top: Math.round((H - m) / 2) },
    ]).png().toFile('public/brand/og.png');
}
// The APK's offline page (mobile-shell) ships its own copy: it shows before the site can load.
writeFileSync('mobile-shell/icon.svg', tile(false));

// ---- Android (Capacitor project) ----
const res = 'android/app/src/main/res';
for (const [dpi, size] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  // legacy launcher: the rounded tile with the small margin launchers expect
  const inset = Math.round(size * 0.08);
  await sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await sharp(tile(false)).resize(size - inset * 2, size - inset * 2).png().toBuffer(), left: inset, top: inset }])
    .png().toFile(`${res}/mipmap-${dpi}/ic_launcher.png`);
  await (await round(size)).toFile(`${res}/mipmap-${dpi}/ic_launcher_round.png`);
  await png(foreground, Math.round(size * 2.25), `${res}/mipmap-${dpi}/ic_launcher_foreground.png`);
}
// Status-bar icon for reminders (local notifications): Android draws only its alpha, so the white badge silhouette.
for (const [dpi, size] of [['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]]) {
  mkdirSync(`${res}/drawable-${dpi}`, { recursive: true });
  await png(badge, size, `${res}/drawable-${dpi}/ic_stat_notify.png`);
}
writeFileSync(`${res}/values/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">${ROSE}</color>
</resources>
`);
// Splash: the bell and the name in cream on the rose background, sized to each existing splash.png.
for (const d of readdirSync(res).filter((d) => d.startsWith('drawable'))) {
  if (!readdirSync(`${res}/${d}`).includes('splash.png')) continue;
  const file = `${res}/${d}/splash.png`;
  const { width, height } = await sharp(file).metadata();
  const m = Math.round(Math.min(width, height) * 0.34);
  const text = await word([GOLD, CREAM], Math.round(m * 0.3));
  const { width: tw, height: th } = await sharp(text).metadata();
  const top = Math.round((height - m - th) / 2);
  const out = await sharp({ create: { width, height, channels: 4, background: ROSE } })
    .composite([
      { input: await sharp(svg(bell())).resize(m, m).png().toBuffer(), left: Math.round((width - m) / 2), top },
      { input: text, left: Math.round((width - tw) / 2), top: top + m },
    ]).png().toBuffer();
  writeFileSync(file, out);
}
console.log('brand images written');
