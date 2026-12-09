// Builds the system card backgrounds and (optionally) uploads them to the card-templates bucket.
//   node scripts/card-assets.mjs                 -> writes supabase/seed-assets/*.png
//   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/card-assets.mjs --upload
import sharp from 'sharp';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Detailed flat vectors from Microsoft Fluent Emoji Flat (MIT), baked into the PNGs at build time.
const fluent = createRequire(import.meta.url)('@iconify-json/fluent-emoji-flat/icons.json');
/** A Fluent icon centred on (x, y), `size` px wide. */
const icon = (name, x, y, size, rot = 0) => {
  const ic = fluent.icons[name];
  if (!ic) throw new Error(`no fluent icon: ${name}`);
  const w = ic.width ?? fluent.width, h = ic.height ?? fluent.height;
  // Wrapped so the soft contact shadow (#ds, defined per card) is the same in pixels whatever the icon's scale.
  return `<g filter="url(#ds)"><g transform="translate(${x} ${y}) rotate(${rot}) scale(${size / w}) translate(${-w / 2} ${-h / 2})">${ic.body}</g></g>`;
};

/** Hand-drawn marks (sparkles, spirals, squiggles, hearts, rings, dots) scattered in a box, never inside `avoid` boxes. */
function doodles(n, color, [x0, y0, x1, y1], avoid = []) {
  const sw = (s, k) => `stroke="${color}" stroke-width="${(s * k).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  const kinds = [
    (x, y, s) => `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z" fill="${color}"/>`,
    (x, y, s) => `<path d="M${x - s * 0.7} ${y} H${x + s * 0.7} M${x} ${y - s * 0.7} V${y + s * 0.7}" ${sw(s, 0.3)}/>`,
    (x, y, s) => `<circle cx="${x}" cy="${y}" r="${s * 0.6}" ${sw(s, 0.26)}/>`,
    (x, y, s) => `<path d="M${x - s * 1.6} ${y} q${s * 0.4} ${-s * 0.9} ${s * 0.8} 0 t${s * 0.8} 0 t${s * 0.8} 0 t${s * 0.8} 0" ${sw(s, 0.26)}/>`,
    (x, y, s) => `<path d="M${x} ${y} a${s * 0.2} ${s * 0.2} 0 1 1 ${s * 0.4} 0 a${s * 0.4} ${s * 0.4} 0 1 1 ${-s * 0.8} 0 a${s * 0.6} ${s * 0.6} 0 1 1 ${s * 1.2} 0" ${sw(s, 0.2)}/>`,
    (x, y, s) => [0, 1, 2].map((i) => `<circle cx="${x + (i - 1) * s * 0.7}" cy="${y + (i % 2) * s * 0.5}" r="${s * 0.17}" fill="${color}"/>`).join(''),
    (x, y, s) => `<path d="M${x} ${y + s * 0.6} C${x - s * 1.2} ${y - s * 0.2} ${x - s * 0.5} ${y - s * 1.1} ${x} ${y - s * 0.35} C${x + s * 0.5} ${y - s * 1.1} ${x + s * 1.2} ${y - s * 0.2} ${x} ${y + s * 0.6}Z" ${sw(s, 0.22)}/>`,
  ];
  let out = '';
  for (let tries = 0; n > 0 && tries < 400; tries++) {
    const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0);
    if (avoid.some(([ax, ay, bx, by]) => x > ax && x < bx && y > ay && y < by)) continue;
    out += `<g transform="rotate(${((rnd() - 0.5) * 50).toFixed(0)} ${x.toFixed(0)} ${y.toFixed(0)})">${kinds[Math.floor(rnd() * kinds.length)](x, y, 10 + rnd() * 14)}</g>`;
    n--;
  }
  return `<g opacity=".8">${out}</g>`;
}

const out = 'supabase/seed-assets';
mkdirSync(out, { recursive: true });

// Deterministic pseudo-random so the files are stable between runs.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Flat, print-like art: limited palettes, paper grain, Persian craft motifs; every card leaves a calm
// area for its text (see src/core/cards/system.ts for where the text sits).
const grain = (w, h, op, light = false) => {
  const c = light ? 1 : 0;
  return `<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3" stitchTiles="stitch"/>
    <feColorMatrix values="0 0 0 0 ${c}  0 0 0 0 ${c}  0 0 0 0 ${c}  0 0 0 2.4 -1.25"/></filter><rect width="${w}" height="${h}" filter="url(#grain)" opacity="${op}"/>`;
};
const khatam = (cx, cy, r, attrs) => `<g transform="translate(${cx} ${cy})" ${attrs}><path d="M${-r} ${-r}H${r}V${r}H${-r}Z"/><path d="M${-r} ${-r}H${r}V${r}H${-r}Z" transform="rotate(45)"/></g>`;
// The one-line card's heart (centered near 540,400), reused for its small hearts.
const HEART = 'M540 308 C540 272 564 245 598 245 C640 245 700 280 700 350 C700 430 610 500 540 560 C470 500 380 430 380 350 C380 280 440 245 482 245 C516 245 540 272 540 308Z';
const starPath = (n, r1, r2) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = (Math.PI * i) / n - Math.PI / 2;
    d += `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
  }
  return d + 'Z';
};

const designs = {
  // Lapis and gold shamseh rosette inside a girih-star border.
  'shamseh.png': [1080, 1350, (w, h) => {
    const cx = w / 2, cy = 370;
    const petal = (a, r1, r2, wd, fill) => `<path transform="rotate(${a} ${cx} ${cy})" d="M${cx} ${cy - r2} C${cx + wd} ${cy - r2 + (r2 - r1) * 0.4} ${cx + wd * 0.9} ${cy - r1 - 8} ${cx} ${cy - r1} C${cx - wd * 0.9} ${cy - r1 - 8} ${cx - wd} ${cy - r2 + (r2 - r1) * 0.4} ${cx} ${cy - r2}Z" fill="${fill}"/>`;
    let outer = '', inner = '', rays = '', band = '';
    for (let i = 0; i < 16; i++) outer += petal(i * 22.5, 118, 236, 46, i % 2 ? '#123274' : '#0d2559');
    for (let i = 0; i < 16; i++) inner += petal(i * 22.5 + 11.25, 76, 168, 30, i % 2 ? '#1c9aa0' : '#f3e6c4');
    for (let i = 0; i < 48; i++) {
      const a = (i * 7.5 * Math.PI) / 180, r1 = 252, r2 = i % 2 ? 278 : 300;
      rays += `<line x1="${cx + r1 * Math.sin(a)}" y1="${cy - r1 * Math.cos(a)}" x2="${cx + r2 * Math.sin(a)}" y2="${cy - r2 * Math.cos(a)}"/>`;
    }
    for (let x = 85; x <= w - 85; x += 54) band += khatam(x, 85, 11, '') + khatam(x, h - 85, 11, '');
    for (let y = 139; y <= h - 139; y += 54) band += khatam(85, y, 11, '') + khatam(w - 85, y, 11, '');
    return `<rect width="${w}" height="${h}" fill="#0c1f4d"/>${grain(w, h, 0.35, true)}
      <rect x="56" y="56" width="${w - 112}" height="${h - 112}" fill="none" stroke="#d9b45a" stroke-width="3"/>
      <rect x="114" y="114" width="${w - 228}" height="${h - 228}" fill="none" stroke="#d9b45a" stroke-width="2"/>
      <g fill="none" stroke="#d9b45a" stroke-width="2">${band}</g>
      <g stroke="#d9b45a" stroke-width="3" stroke-linecap="round">${rays}</g>
      <circle cx="${cx}" cy="${cy}" r="244" fill="#0a1a40" stroke="#d9b45a" stroke-width="3"/>
      <g stroke="#d9b45a" stroke-width="2.5">${outer}</g>
      <circle cx="${cx}" cy="${cy}" r="120" fill="#0d2559" stroke="#d9b45a" stroke-width="2.5"/>
      <g stroke="#d9b45a" stroke-width="2">${inner}</g>
      <circle cx="${cx}" cy="${cy}" r="74" fill="#d9b45a"/>
      ${khatam(cx, cy, 44, 'fill="#0c1f4d"')}<circle cx="${cx}" cy="${cy}" r="22" fill="#f3e6c4"/>
      <g fill="#d9b45a" transform="translate(${cx} 1215)"><rect x="-150" y="-1.5" width="120" height="3"/><rect x="30" y="-1.5" width="120" height="3"/>${khatam(0, 0, 9, '')}</g>`;
  }],

  // Paper-cut dusk: layered hills casting shadows upward, saffron sun, cream mat.
  'paper-cut.png': [1080, 1350, (w, h) => {
    const layer = (d, fill) => `<path d="${d} V${h} H0Z" fill="${fill}" filter="url(#up)"/>`;
    const bird = (x, y, s) => `<path d="M${x - 14 * s} ${y} q${7 * s} ${-8 * s} ${14 * s} 0 q${7 * s} ${-8 * s} ${14 * s} 0" fill="none" stroke="#7a2a2a" stroke-width="${3 * s}" stroke-linecap="round"/>`;
    return `<defs><filter id="up" x="-10%" y="-20%" width="120%" height="140%"><feDropShadow dx="0" dy="-10" stdDeviation="9" flood-color="#3b0f1a" flood-opacity=".35"/></filter></defs>
      <rect width="${w}" height="${h}" fill="#f6e3c4"/>
      <circle cx="${w / 2}" cy="330" r="215" fill="#f4cd8e"/><circle cx="${w / 2}" cy="330" r="150" fill="#f0a23e"/>
      ${bird(300, 230, 1.4)}${bird(360, 200, 1)}${bird(780, 260, 1.2)}
      ${layer('M0 610 C180 540 360 650 560 590 S900 520 1080 600', '#e8894a')}
      ${layer('M0 690 C220 630 430 740 650 670 S960 630 1080 690', '#c9533a')}
      ${layer('M0 770 C240 720 470 810 700 750 S990 720 1080 770', '#8e2c3a')}
      ${layer('M0 850 C260 800 520 880 780 830 S1000 810 1080 840', '#43172a')}
      ${grain(w, h, 0.45)}
      <rect x="18" y="18" width="${w - 36}" height="${h - 36}" fill="none" stroke="#f6e3c4" stroke-width="36"/>`;
  }],

  // Risograph poster: pink halftone disc, blue ring and starburst printed slightly off-register.
  'riso.png': [1080, 1350, (w, h) => {
    const burst = (x, y, r, c) => `<path transform="translate(${x} ${y}) rotate(8)" d="${starPath(12, r, r * 0.72)}" fill="${c}"/>`;
    const squiggle = (y, c) => `<path d="M700 ${y} q30 -40 60 0 t60 0 t60 0 t60 0" fill="none" stroke="${c}" stroke-width="14" stroke-linecap="round"/>`;
    let bits = '';
    for (let i = 0; i < 26; i++) {
      const x = 90 + rnd() * (w - 180), y = 880 + rnd() * 380;
      if (Math.abs(x - w / 2) < 360 && y < 1260) continue;
      bits += `<rect x="${x}" y="${y}" width="22" height="9" fill="${i % 2 ? '#2f55d4' : '#ff5ea8'}" transform="rotate(${rnd() * 180} ${x} ${y})"/>`;
    }
    return `<defs><pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><circle cx="10" cy="10" r="5.5" fill="#ff5ea8"/></pattern></defs>
      <rect width="${w}" height="${h}" fill="#f3ede2"/>
      <circle cx="520" cy="590" r="300" fill="url(#dots)"/>
      <circle cx="562" cy="606" r="262" fill="none" stroke="#2f55d4" stroke-width="26"/>
      ${burst(196, 236, 104, '#2f55d4')}${burst(186, 226, 104, '#ffd23f')}
      ${squiggle(250, '#2f55d4')}${squiggle(242, '#ff5ea8')}
      ${bits}${grain(w, h, 0.5)}`;
  }],

  // Fireworks over the Alborz and a Tehran skyline.
  'fireworks.png': [1080, 1350, (w, h) => {
    const burst = (cx, cy, r, c, n) => {
      let s = '';
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n, r1 = r * (i % 2 ? 0.35 : 0.22), r2 = r * (i % 2 ? 0.8 : 1);
        s += `<line x1="${cx + r1 * Math.cos(a)}" y1="${cy + r1 * Math.sin(a)}" x2="${cx + r2 * Math.cos(a)}" y2="${cy + r2 * Math.sin(a)}" stroke="${c}" stroke-width="${i % 2 ? 4 : 6}" stroke-linecap="round"/>`;
        s += `<circle cx="${cx + r * 1.12 * Math.cos(a)}" cy="${cy + r * 1.12 * Math.sin(a)}" r="${i % 2 ? 2.5 : 4}" fill="${c}"/>`;
      }
      return s;
    };
    let stars = '', city = '';
    for (let i = 0; i < 90; i++) stars += `<circle cx="${rnd() * w}" cy="${rnd() * 760}" r="${0.8 + rnd() * 1.8}" fill="#fff" opacity="${0.25 + rnd() * 0.5}"/>`;
    for (let x = 0; x < w; x += 46 + Math.floor(rnd() * 30)) {
      const bh = 50 + rnd() * 120, bw = 40 + rnd() * 30;
      city += `<rect x="${x}" y="${h - 60 - bh}" width="${bw}" height="${bh + 60}"/>`;
    }
    let windows = '';
    for (let i = 0; i < 60; i++) windows += `<rect x="${rnd() * w}" y="${h - 40 - rnd() * 140}" width="5" height="7" fill="#ffd27a" opacity="${0.4 + rnd() * 0.5}"/>`;
    return `<rect width="${w}" height="${h}" fill="#0b1030"/>${stars}
      ${burst(300, 300, 190, '#ffcf5a', 28)}${burst(800, 230, 150, '#ff6f9f', 24)}${burst(640, 530, 110, '#5ee0c8', 20)}
      ${burst(160, 610, 80, '#ff6f9f', 16)}${burst(950, 560, 90, '#ffcf5a', 18)}${icon('sparkles', 520, 150, 80)}${icon('sparkles', 970, 380, 64, 15)}${icon('sparkles', 110, 420, 56, -10)}
      <path d="M0 1120 L120 1060 L210 1090 L330 1010 L420 1070 L520 1030 L640 1090 L760 1000 L880 1060 L980 1030 L1080 1080 V${h} H0Z" fill="#141c4a"/>
      <g fill="#050818">${city}
        <path fill-rule="evenodd" d="M175 ${h} L205 1180 Q300 1110 395 1180 L425 ${h}Z M262 ${h} L262 1270 Q300 1205 338 1270 L338 ${h}Z"/>
        <rect x="232" y="1128" width="136" height="22"/>
        <rect x="851" y="960" width="18" height="${h - 960}"/><ellipse cx="860" cy="1000" rx="50" ry="26"/><rect x="858" y="860" width="4" height="110"/>
      </g>${windows}${grain(w, h, 0.3, true)}`;
  }],

  // Gol-o-morgh: crimson roses and leaves on gold-edged branches, deep wine ground.
  'gol-o-morgh.png': [1080, 1350, (w, h) => {
    const rose = (x, y, r) => {
      let p = '';
      for (let i = 0; i < 6; i++) p += `<ellipse cx="0" cy="${-r * 0.5}" rx="${r * 0.5}" ry="${r * 0.42}" transform="rotate(${i * 60})" fill="#c2253d" stroke="#e9b67a" stroke-width="2"/>`;
      return `<g transform="translate(${x} ${y})">${p}<circle r="${r * 0.56}" fill="#e0475a" stroke="#e9b67a" stroke-width="2"/>
        <path d="M${-r * 0.3} 0 A${r * 0.3} ${r * 0.3} 0 1 1 ${r * 0.18} ${r * 0.22} M${-r * 0.12} ${-r * 0.02} A${r * 0.14} ${r * 0.14} 0 1 1 ${r * 0.08} ${r * 0.1}" fill="none" stroke="#7d1024" stroke-width="${Math.max(3, r * 0.06)}" stroke-linecap="round"/></g>`;
    };
    const leaf = (x, y, a, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0 C18 -22 52 -22 74 0 C52 22 18 22 0 0Z" fill="#2f6b45" stroke="#e9b67a" stroke-width="1.5"/><path d="M4 0 H66" stroke="#e9b67a" stroke-width="1.2"/></g>`;
    const cluster = `<path d="M30 420 C120 330 160 220 300 170 S430 110 470 80" fill="none" stroke="#9a7440" stroke-width="6" stroke-linecap="round"/>
      <path d="M130 320 C190 300 230 330 260 300" fill="none" stroke="#9a7440" stroke-width="4"/>
      ${leaf(90, 360, -60, 1)}${leaf(170, 260, 200, 0.9)}${leaf(250, 200, -20, 1)}${leaf(330, 150, 150, 0.8)}${leaf(410, 105, -30, 0.8)}${leaf(260, 300, 20, 0.7)}
      ${rose(230, 205, 72)}${rose(400, 120, 46)}${rose(110, 300, 50)}
      <circle cx="455" cy="88" r="12" fill="#e0475a" stroke="#e9b67a" stroke-width="2"/><circle cx="300" cy="300" r="10" fill="#e0475a" stroke="#e9b67a" stroke-width="2"/>`;
    let petals = '';
    for (let i = 0; i < 18; i++) {
      const x = 120 + rnd() * (w - 240), y = 140 + rnd() * (h - 280);
      if (Math.abs(x - w / 2) < 380 && y > 470 && y < 960) continue;
      petals += `<ellipse cx="${x}" cy="${y}" rx="7" ry="4" transform="rotate(${rnd() * 180} ${x} ${y})" fill="#e9b67a" opacity=".55"/>`;
    }
    return `<rect width="${w}" height="${h}" fill="#3a0c1b"/>${grain(w, h, 0.3, true)}
      <rect x="48" y="48" width="${w - 96}" height="${h - 96}" fill="none" stroke="#c99a4b" stroke-width="2.5"/>
      <rect x="62" y="62" width="${w - 124}" height="${h - 124}" fill="none" stroke="#c99a4b" stroke-width="1"/>
      ${petals}<g transform="scale(1.15)">${cluster}</g><g transform="rotate(180 ${w / 2} ${h / 2}) scale(1.15)">${cluster}</g>`;
  }],

  // One continuous red line that loops into a heart, on warm paper.
  'one-line.png': [1080, 1350, (w, h) => `
    <rect width="${w}" height="${h}" fill="#f6eee4"/>
    <path d="M90 560 C260 560 400 560 540 560 C470 500 380 430 380 350 C380 280 440 245 482 245 C516 245 540 272 540 308 C540 272 564 245 598 245 C640 245 700 280 700 350 C700 430 610 500 540 560 C640 560 700 590 700 620 C700 650 660 660 640 640 C620 620 660 560 760 560 C840 560 900 560 990 560"
      fill="none" stroke="#c8102e" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    ${[[250, 330, 0.22, -14], [835, 290, 0.16, 12], [905, 420, 0.1, 20]].map(([x, y, s, r]) => `<path transform="translate(${x} ${y}) rotate(${r}) scale(${s}) translate(-540 -400)" d="${HEART}" fill="none" stroke="#c8102e" stroke-width="${3 / s}" stroke-linejoin="round" opacity=".75"/>`).join('')}
    <path d="M320 1200 C380 1200 430 1170 470 1188 C500 1202 515 1226 540 1226 C565 1226 580 1202 610 1188 C650 1170 700 1200 760 1200" fill="none" stroke="#c8102e" stroke-width="3" stroke-linecap="round"/>
    <rect x="60" y="60" width="${w - 120}" height="${h - 120}" fill="none" stroke="#c8102e" stroke-width="1.5"/>
    <path transform="translate(540 1226) scale(.06) translate(-540 -400)" d="${HEART}" fill="#c8102e"/>${grain(w, h, 0.4)}`],

  // Executive: charcoal head block with pinstripes, gold rule, cream paper.
  'executive-v2.png': [1080, 1350, (w, h) => {
    let stripes = '';
    for (let x = -600; x < w; x += 22) stripes += `<path d="M${x} 560 L${x + 560} 0" stroke="#252b33" stroke-width="2"/>`;
    const br = (x, y, sx, sy) => `<path transform="translate(${x} ${y}) scale(${sx} ${sy})" d="M0 70 V0 H70" stroke="#1d2228" stroke-width="5" fill="none"/>`;
    return `<rect width="${w}" height="${h}" fill="#f4f1ea"/>${grain(w, h, 0.3)}
      <rect width="${w}" height="560" fill="#1d2228"/>${stripes}
      <rect y="560" width="${w}" height="6" fill="#b8913a"/>
      <g transform="translate(${w / 2} 300)" fill="none" stroke="#b8913a">
        <g stroke-width="1.3" opacity=".42">${Array.from({ length: 36 }, (_, i) => `<ellipse rx="196" ry="74" transform="rotate(${i * 5})"/>`).join('')}</g>
        <circle r="208" stroke-width="2" opacity=".7"/><circle r="218" stroke-width="1" stroke-dasharray="2 7" opacity=".7"/>
        <circle r="158" fill="#1d2228" stroke-width="3"/>
        <g transform="scale(2.4)" stroke-width=".8" opacity=".35">${khatam(0, 0, 22, "")}</g>
        <g transform="translate(0 -208)"><circle r="22" fill="#1d2228" stroke="none"/><path d="${starPath(8, 18, 8)}" fill="#b8913a" stroke="none"/></g>
      </g>
      ${br(90, 640, 1, 1)}${br(w - 90, 640, -1, 1)}${br(90, h - 90, 1, -1)}${br(w - 90, h - 90, -1, -1)}
      <g transform="translate(${w / 2} 1215)"><circle r="28" fill="none" stroke="#b8913a" stroke-width="2"/>${khatam(0, 0, 13, 'fill="#1d2228"')}<rect x="-200" y="-1" width="150" height="2" fill="#b8913a"/><rect x="50" y="-1" width="150" height="2" fill="#b8913a"/></g>`;
  }],

  // Memphis: black-outlined shapes with hard shadows around a tilted white panel.
  'memphis.png': [1080, 1350, (w, h) => {
    const sh = (shape) => `<g transform="translate(10 10)" fill="#111" stroke="#111">${shape}</g>${shape}`;
    let dots = '';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) dots += `<circle cx="${760 + i * 34}" cy="${330 + j * 34}" r="6" fill="#111"/>`;
    const zig = (x, y, c) => `<path d="M${x} ${y} l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30" fill="none" stroke="#111" stroke-width="26" stroke-linejoin="round" stroke-linecap="round"/><path d="M${x} ${y} l30 -30 l30 30 l30 -30 l30 30 l30 -30 l30 30" fill="none" stroke="${c}" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/>`;
    return `<rect width="${w}" height="${h}" fill="#ffcf3d"/>
      <g stroke="#111" stroke-width="6">
        ${sh(`<circle cx="190" cy="210" r="88" fill="#ff5c8a"/>`)}
        ${sh(`<path d="M820 110 L940 300 L700 300Z" fill="#3d7bff"/>`)}
        ${sh(`<rect x="420" y="360" width="150" height="60" rx="30" fill="#14c4a8" transform="rotate(-18 495 390)"/>`)}
        ${sh(`<path d="M80 1240 A130 130 0 0 1 340 1240Z" fill="#3d7bff"/>`)}
        ${sh(`<circle cx="960" cy="1230" r="54" fill="#fff"/>`)}
      </g>
      <path d="M400 190 q40 -60 80 0 t80 0 t80 0" fill="none" stroke="#111" stroke-width="26" stroke-linecap="round"/>
      <path d="M400 190 q40 -60 80 0 t80 0 t80 0" fill="none" stroke="#14c4a8" stroke-width="14" stroke-linecap="round"/>
      ${dots}${zig(90, 470, '#ff5c8a')}${zig(640, 1300, '#ff5c8a')}
      <g fill="#111"><path d="M150 360 h12 v-24 h12 v24 h12 v12 h-12 v24 h-12 v-24 h-12z"/><path d="M930 470 h10 v-20 h10 v20 h10 v10 h-10 v20 h-10 v-20 h-10z"/></g>
      <g transform="rotate(-2 540 880)">
        <rect x="136" y="576" width="840" height="640" fill="#111"/>
        <rect x="120" y="560" width="840" height="640" fill="#fff" stroke="#111" stroke-width="6"/>
      </g>
      ${icon('party-popper', 330, 300, 140, -10)}${icon('balloon', 650, 300, 150, 10)}${icon('wrapped-gift', 540, 1280, 100, -6)}
      <g transform="translate(905 545) rotate(24)" stroke="#111" stroke-width="5">
        <path d="M0 -110 L62 40 H-62Z" fill="#ff5c8a"/><path d="M-30 -40 H30 M-46 0 H46" stroke="#fff" stroke-width="12"/><path d="M0 -110 L62 40 H-62Z" fill="none"/>
        <circle cy="-116" r="16" fill="#14c4a8"/></g>`;
  }],

  // Turquoise girih tiles behind a cream Persian arch (taq).
  'kashi.png': [1080, 1350, (w, h) => {
    const tile = `${khatam(60, 60, 30, 'fill="#0f3f86" stroke="#f3ead8" stroke-width="3"')}
      ${[[0, 0], [120, 0], [0, 120], [120, 120]].map(([x, y]) => khatam(x, y, 30, 'fill="#0f3f86" stroke="#f3ead8" stroke-width="3"')).join('')}
      <circle cx="60" cy="60" r="9" fill="#f3ead8"/>
      <path d="M60 0 l14 14 -14 14 -14 -14Z M0 60 l14 14 -14 14 -14 -14Z M120 60 l14 14 -14 14 -14 -14Z M60 120 l14 14 -14 14 -14 -14Z" fill="#f2b33d" transform="translate(0 -14)"/>`;
    const arch = (i) => `M${170 + i} 540 C${170 + i} ${340 + i} ${420 + i * 0.4} ${300 + i} 540 ${196 + i * 1.4} C${660 - i * 0.4} ${300 + i} ${910 - i} ${340 + i} ${910 - i} 540 V${1236 - i} H${170 + i}Z`;
    return `<defs><pattern id="t" width="120" height="120" patternUnits="userSpaceOnUse"><rect width="120" height="120" fill="#1597a5"/>${tile}</pattern></defs>
      <rect width="${w}" height="${h}" fill="url(#t)"/>
      <rect x="34" y="34" width="${w - 68}" height="${h - 68}" fill="none" stroke="#f3ead8" stroke-width="5"/>
      <path d="${arch(0)}" fill="#0b2f63"/>
      <path d="${arch(14)}" fill="#f7f0e1" stroke="#d4a24c" stroke-width="6"/>
      <path d="${arch(34)}" fill="none" stroke="#d4a24c" stroke-width="2"/>
      <g transform="translate(540 395)"><path d="${starPath(8, 40, 22)}" fill="#1597a5" stroke="#d4a24c" stroke-width="3"/><circle r="10" fill="#d4a24c"/></g>
      <g transform="translate(540 1130)" fill="#d4a24c"><rect x="-130" y="-1.5" width="100" height="3"/><rect x="30" y="-1.5" width="100" height="3"/>${khatam(0, 0, 8, '')}</g>
      ${grain(w, h, 0.25)}`;
  }],
  // Birthday cake (Fluent vector) among balloons, gifts and party poppers, with doodles.
  'cake.png': [1080, 1350, (w, h) => {
    const cx = w / 2;
    const cols = ['#f0b13a', '#4fb3a9', '#e5566f', '#7a6fd6'];
    let confetti = '';
    for (let i = 0; i < 30; i++) {
      const x = 80 + rnd() * (w - 160), y = 80 + rnd() * 560;
      if (Math.abs(x - cx) < 300) continue;
      confetti += `<circle cx="${x}" cy="${y}" r="${4 + rnd() * 6}" fill="${cols[i % 4]}"/>`;
    }
    return `<rect width="${w}" height="${h}" fill="#fbf1e1"/>${doodles(16, '#e5566f', [70, 70, 1010, 760], [[300, 160, 780, 720]])}${confetti}
      ${icon('birthday-cake', 540, 430, 560)}
      ${icon('balloon', 165, 290, 210, -12)}${icon('balloon', 250, 210, 150, 8)}${icon('party-popper', 165, 620, 150, -15)}
      ${icon('wrapped-gift', 920, 610, 150, 8)}${icon('sparkles', 870, 150, 90)}
      ${grain(w, h, 0.35)}`;
  }],

  // Termeh: rows of gold and turquoise boteh on crimson, a cream medallion panel.
  'termeh.png': [1080, 1350, (w, h) => {
    const boteh = (fill, line) => `<path d="M0 46 C-34 40 -40 0 -18 -22 C-2 -38 22 -46 30 -66 C38 -40 34 -14 22 4 C10 26 18 40 0 46Z" fill="${fill}" stroke="${line}" stroke-width="2.5"/>
      <path d="M-4 30 C-20 24 -22 2 -8 -10 C4 -20 16 -26 20 -38" fill="none" stroke="${line}" stroke-width="2"/><circle cx="-4" cy="12" r="5" fill="${line}"/>`;
    const tile = `<rect width="160" height="180" fill="#7a1424"/>
      <g transform="translate(48 90) rotate(-12)">${boteh('#d6a648', '#f6e7c1')}</g>
      <g transform="translate(128 0) scale(-1 1) rotate(-12)">${boteh('#1f8a8a', '#f6e7c1')}</g>
      <g transform="translate(128 180) scale(-1 1) rotate(-12)">${boteh('#1f8a8a', '#f6e7c1')}</g>
      <circle cx="128" cy="90" r="4" fill="#d6a648"/><circle cx="48" cy="0" r="4" fill="#d6a648"/><circle cx="48" cy="180" r="4" fill="#d6a648"/>`;
    const px = 150, py = 290, pw = w - 300, ph = 900;
    return `<defs><pattern id="t" width="160" height="180" patternUnits="userSpaceOnUse">${tile}</pattern></defs>
      <rect width="${w}" height="${h}" fill="url(#t)"/>
      <rect x="40" y="40" width="${w - 80}" height="${h - 80}" fill="none" stroke="#d6a648" stroke-width="4"/>
      <rect x="${px - 16}" y="${py - 16}" width="${pw + 32}" height="${ph + 32}" rx="60" fill="#4d0b16"/>
      <rect x="${px}" y="${py}" width="${pw}" height="${ph}" rx="48" fill="#f6ead2" stroke="#d6a648" stroke-width="6"/>
      <rect x="${px + 20}" y="${py + 20}" width="${pw - 40}" height="${ph - 40}" rx="34" fill="none" stroke="#d6a648" stroke-width="2"/>
      <g transform="translate(540 ${py + ph - 70})" fill="#7a1424"><g transform="rotate(90) scale(.5)">${boteh('#7a1424', '#d6a648')}</g></g>
      ${grain(w, h, 0.3)}`;
  }],

  // Pomegranates in detail: a whole shaded fruit with its crown and a halved one packed with glossy arils.
  'pomegranate.png': [1080, 1350, (w, h) => {
    // A slightly lumpy outline: pomegranates are never quite round.
    const lumpy = (cx, cy, r) => {
      let d = '';
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2, rr = r * (1 + 0.035 * Math.sin(a * 6) + 0.02 * Math.sin(a * 3 + 1));
        d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a)).toFixed(1)}`;
      }
      return d + 'Z';
    };
    const crown = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M-34 6 L-46 -40 L-24 -18 L-14 -58 L0 -26 L14 -58 L24 -18 L46 -40 L34 6Z" fill="#8c1420"/>
      <path d="M-24 4 L-30 -26 L-14 -12 L-6 -38 L0 -18 L6 -38 L14 -12 L30 -26 L24 4Z" fill="#5c0b14"/>
      <ellipse cy="6" rx="36" ry="10" fill="#a3182a"/></g>`;
    const aril = (x, y, r, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 ${-r} C${r * 0.9} ${-r * 0.5} ${r * 0.85} ${r * 0.7} 0 ${r} C${-r * 0.85} ${r * 0.7} ${-r * 0.9} ${-r * 0.5} 0 ${-r}Z" fill="#c8102e" stroke="#7a0a18" stroke-width="1.6"/>
      <path d="M${-r * 0.2} ${-r * 0.45} C${r * 0.15} ${-r * 0.55} ${r * 0.35} ${-r * 0.2} ${r * 0.3} ${r * 0.05}" stroke="#ff8e98" stroke-width="${r * 0.18}" fill="none" stroke-linecap="round"/>
      <circle cx="${-r * 0.25}" cy="${-r * 0.35}" r="${r * 0.14}" fill="#fff" opacity=".85"/></g>`;
    const leaf = (x, y, a, s) => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0 C30 -18 90 -20 130 0 C90 18 30 18 0 0Z" fill="#2f7d4a"/><path d="M0 0 C30 -18 90 -20 130 0" fill="#3f9a5c"/><path d="M6 0 H120" stroke="#1d5a34" stroke-width="2.5"/></g>`;

    // Halved fruit: rind, cream pith, chambers of arils.
    const hx = 715, hy = 450, hr = 158;
    let arils = '';
    for (let i = 0; i < 190; i++) {
      const a = rnd() * Math.PI * 2, r = 16 + Math.sqrt(rnd()) * (hr - 52);
      const x = hx + r * Math.cos(a), y = hy + r * Math.sin(a);
      // keep the pith partitions clear
      if ([0.3, 1.9, 3.4, 4.9].some((p) => Math.abs(((a - p + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > Math.PI - 0.12)) continue;
      arils += aril(x, y, 15 + rnd() * 5, rnd() * 360);
    }
    const partitions = [0.3, 1.9, 3.4, 4.9].map((p) => `<path d="M${hx} ${hy} Q${hx + 60 * Math.cos(p + 0.3)} ${hy + 60 * Math.sin(p + 0.3)} ${hx + (hr - 22) * Math.cos(p)} ${hy + (hr - 22) * Math.sin(p)}" stroke="#f1dcc0" stroke-width="10" fill="none" stroke-linecap="round"/>`).join('');
    let loose = '';
    for (let i = 0; i < 14; i++) loose += aril(140 + rnd() * (w - 280), 1195 + rnd() * 70, 14, rnd() * 360);

    return `<rect width="${w}" height="${h}" fill="#0f4744"/>${grain(w, h, 0.3, true)}
      <circle cx="540" cy="430" r="310" fill="#135753"/>
      <path d="M180 170 C320 120 470 140 600 110" stroke="#5b3a2a" stroke-width="10" fill="none" stroke-linecap="round"/>
      ${leaf(230, 160, -150, 1)}${leaf(330, 140, -20, 0.9)}${leaf(470, 130, -165, 0.85)}${leaf(560, 115, -30, 0.8)}
      <ellipse cx="400" cy="640" rx="150" ry="18" fill="#0a3533"/><ellipse cx="715" cy="625" rx="140" ry="16" fill="#0a3533"/>
      <path d="${lumpy(390, 450, 175)}" fill="#b5121b"/>
      <path d="M520 360 C560 470 520 590 400 625 C520 620 600 520 560 400Z" fill="#8a0c14" opacity=".9"/>
      <path d="M300 360 C330 310 380 290 430 295" stroke="#e8434d" stroke-width="22" fill="none" stroke-linecap="round" opacity=".7"/>
      <ellipse cx="318" cy="345" rx="16" ry="10" fill="#fff" opacity=".55" transform="rotate(-35 318 345)"/>
      ${crown(390, 280, 1.5)}
      <path d="${lumpy(hx, hy, hr)}" fill="#a3101c"/>
      <circle cx="${hx}" cy="${hy}" r="${hr - 12}" fill="#f6e3c9"/>
      <circle cx="${hx}" cy="${hy}" r="${hr - 24}" fill="#e9cfae"/>
      ${partitions}${arils}
      <circle cx="${hx}" cy="${hy}" r="10" fill="#f1dcc0"/>
      ${crown(hx, hy - hr + 6, 1.15)}
      ${loose}
      <rect x="60" y="60" width="${w - 120}" height="${h - 120}" fill="none" stroke="#e9c46a" stroke-width="2"/>`;
  }],

  // Iranian courtyard: arched niche, geranium pots on a ledge, brick floor.
  'courtyard.png': [1080, 1350, (w, h) => {
    const pot = (x, s) => {
      let fl = '';
      for (let i = 0; i < 9; i++) {
        const a = rnd() * Math.PI * 2, r = rnd() * 46 * s;
        fl += `<circle cx="${x + r * Math.cos(a)}" cy="${1010 - 70 * s + r * Math.sin(a) * 0.7}" r="${15 * s}" fill="${i % 2 ? '#e63946' : '#ff6b6b'}"/>`;
      }
      return `<g><path d="M${x} ${1080 - 50 * s} q-40 -40 -60 -20 M${x} ${1080 - 50 * s} q40 -50 64 -26" stroke="#2f7d4f" stroke-width="5" fill="none"/>
        <ellipse cx="${x - 40 * s}" cy="${1030 - 30 * s}" rx="${34 * s}" ry="${22 * s}" fill="#3f8f5a"/><ellipse cx="${x + 40 * s}" cy="${1030 - 30 * s}" rx="${34 * s}" ry="${22 * s}" fill="#3f8f5a"/>
        <ellipse cx="${x}" cy="${1040 - 60 * s}" rx="${44 * s}" ry="${26 * s}" fill="#2f7d4f"/>${fl}
        <path d="M${x - 54 * s} ${1080 - 50 * s} H${x + 54 * s} L${x + 42 * s} 1080 H${x - 42 * s}Z" fill="#c8693e"/><rect x="${x - 60 * s}" y="${1080 - 62 * s}" width="${120 * s}" height="${16 * s}" rx="4" fill="#a8532e"/></g>`;
    };
    let bricks = '';
    for (let y = 1110, r = 0; y < h; y += 40, r++) for (let x = r % 2 ? -50 : 0; x < w; x += 100) bricks += `<rect x="${x + 3}" y="${y + 3}" width="94" height="34" fill="#c9744a"/>`;
    let tiles = '';
    for (let x = 0; x < w; x += 60) tiles += `<rect x="${x}" y="1080" width="60" height="30" fill="${(x / 60) % 2 ? '#1f6f8b' : '#f3ead8'}"/>`;
    return `<rect width="${w}" height="${h}" fill="#e7efe9"/>
      <rect x="0" y="1080" width="${w}" height="${h - 1080}" fill="#9c5434"/>${bricks}${tiles}
      <path d="M380 470 V210 C380 130 460 90 540 60 C620 90 700 130 700 210 V470Z" fill="#1f6f8b"/>
      <path d="M404 452 V218 C404 150 470 116 540 90 C610 116 676 150 676 218 V452Z" fill="#9fd3d6"/>
      <path d="M540 90 V452 M404 300 H676" stroke="#1f6f8b" stroke-width="8"/>
      <rect x="360" y="466" width="360" height="22" rx="4" fill="#c8693e"/>
      <rect x="70" y="1076" width="${w - 140}" height="10" fill="#7a3f24"/>
      ${pot(200, 1)}${pot(400, 0.8)}${pot(680, 0.85)}${pot(880, 1)}
      ${grain(w, h, 0.35)}`;
  }],

  // Seventies: stacked rainbow arcs rising from the bottom, bold cream poster.
  'retro.png': [1080, 1350, (w, h) => {
    const bands = ['#5b2a16', '#c8501f', '#e98a2c', '#f2b63b', '#e7867d', '#f7e6c4'];
    const arcs = bands.map((c, i) => `<circle cx="540" cy="1350" r="${620 - i * 80}" fill="${c}"/>`).join('');
    let rays = '';
    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * (i + 0.5)) / 18;
      rays += `<path d="M540 1350 L${540 - 1400 * Math.cos(a - 0.03)} ${1350 - 1400 * Math.sin(a - 0.03)} L${540 - 1400 * Math.cos(a + 0.03)} ${1350 - 1400 * Math.sin(a + 0.03)}Z" fill="#f1dcb2"/>`;
    }
    const flower = (x, y, r) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<circle cx="0" cy="${-r * 0.6}" r="${r * 0.5}" transform="rotate(${a})" fill="#e7867d"/>`).join('')}<circle r="${r * 0.38}" fill="#f2b63b"/></g>`;
    return `<rect width="${w}" height="${h}" fill="#f7e6c4"/>${rays}
      <rect x="70" y="70" width="${w - 140}" height="640" rx="40" fill="#f7e6c4" stroke="#5b2a16" stroke-width="6"/>
      ${arcs}${icon('hibiscus', 160, 820, 170, -12)}${icon('blossom', 920, 800, 130, 10)}${doodles(10, '#5b2a16', [90, 90, 990, 690], [[150, 160, 930, 680]])}
      ${grain(w, h, 0.4)}`;
  }],

  // A letter slipping out of a kraft envelope, sealed with red wax.
  'envelope.png': [1080, 1350, (w, h) => {
    let lines = '';
    for (let y = 420; y < 820; y += 46) lines += `<path d="M230 ${y} H850" stroke="#efe6d4" stroke-width="2"/>`;
    return `<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#5a3b1c" flood-opacity=".35"/></filter></defs>
      <rect width="${w}" height="${h}" fill="#c9a37a"/>${grain(w, h, 0.55)}${doodles(16, '#7c1414', [50, 50, 1030, 1300], [[150, 150, 930, 1270]])}
      <path d="M120 820 L540 560 L960 820Z" fill="#a9804f"/>
      <rect x="170" y="170" width="740" height="900" rx="10" fill="#fbf6ec" filter="url(#sh)"/>${lines}
      <rect x="196" y="196" width="688" height="848" rx="6" fill="none" stroke="#b6413a" stroke-width="2" stroke-dasharray="14 10"/>
      <path d="M120 820 H960 V1250 H120Z" fill="#d6b48a" filter="url(#sh)"/>
      <path d="M120 820 L540 1080 L960 820" fill="none" stroke="#b8925f" stroke-width="5"/>
      <path d="M120 1250 L460 1010 M960 1250 L620 1010" stroke="#c49e70" stroke-width="5"/>
      <g transform="translate(540 1070)"><path d="${starPath(14, 70, 60)}" fill="#a3201f"/><circle r="54" fill="#b8262a"/><circle r="40" fill="none" stroke="#7c1414" stroke-width="4"/>
        <path d="M0 18 C-30 -2 -18 -30 0 -14 C18 -30 30 -2 0 18Z" fill="#7c1414"/></g>
      ${icon('rose', 420, 1090, 140, -35)}${icon('sparkles', 680, 1010, 80)}`;
  }],
};

// ---------- Month cards: a scene for each Jalali month above a wave, text on the band below ----------
// Every scene is grounded: things stand on a table, shelf or ground, or hang from a branch or beam. No loose doodles.
const flower5 = (x, y, r, petal, center, rot = 0) =>
  `<g transform="translate(${x} ${y}) rotate(${rot})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="${-r * 0.55}" rx="${r * 0.42}" ry="${r * 0.55}" transform="rotate(${a})" fill="${petal}"/>`).join('')}<circle r="${r * 0.3}" fill="${center}"/></g>`;
const leafM = (x, y, a, s, c, vein = '#00000033') => `<g transform="translate(${x} ${y}) rotate(${a}) scale(${s})"><path d="M0 0 C20 -24 60 -24 84 0 C60 24 20 24 0 0Z" fill="${c}"/><path d="M6 0 H76" stroke="${vein}" stroke-width="3"/></g>`;
const monthCard = (bg, band, frame, scene) => (w, h) => {
  seed = 4242; // each month draws the same whatever else changes
  return `
  <rect width="${w}" height="${h}" fill="${bg}"/>${scene(w, h)}
  <defs>
    <clipPath id="band"><path d="M0 690 C270 630 810 750 1080 680 V${h} H0Z"/></clipPath>
    <pattern id="lattice" width="96" height="96" patternUnits="userSpaceOnUse"><g fill="none" stroke="${frame}" stroke-width="2">${khatam(48, 48, 20, '')}<path d="M0 48 H28 M68 48 H96 M48 0 V28 M48 68 V96"/></g></pattern>
    <linearGradient id="band-shade" x1="0" y1="${680 / h}" x2="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#000" stop-opacity=".22"/><stop offset=".12" stop-color="#000" stop-opacity="0"/><stop offset=".75" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
    <radialGradient id="band-glow" cx="540" cy="980" r="420" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  </defs>
  <path d="M0 690 C270 630 810 750 1080 680 V${h} H0Z" fill="${band}"/>
  <g clip-path="url(#band)">
    <rect y="620" width="${w}" height="${h - 620}" fill="url(#lattice)" opacity=".13"/>
    <rect y="620" width="${w}" height="${h - 620}" fill="url(#band-glow)"/>
    <rect width="${w}" height="${h}" fill="url(#band-shade)"/>
  </g>
  <path d="M0 690 C270 630 810 750 1080 680" fill="none" stroke="${frame}" stroke-width="4"/>
  <path d="M0 712 C270 652 810 772 1080 702" fill="none" stroke="${frame}" stroke-width="2" stroke-dasharray="2 12" stroke-linecap="round" opacity=".8"/>
  <g fill="${frame}" opacity=".55">${Array.from({ length: 11 }, (_, i) => khatam(140 + i * 80, 1272, 7, '')).join('')}</g>
  <rect x="40" y="40" width="${w - 80}" height="${h - 80}" rx="28" fill="none" stroke="${frame}" stroke-width="2.5"/>
  ${grain(w, h, 0.3)}`;
};

// --- shared pieces ---
const mirrorX = (k, v) => (k > 0 ? v : 1080 - v);
// An almond (or blossom) branch growing in from a top corner (k = 1 left, -1 right); flowers sit on the wood.
const almond = (k, petal = '#fde4ec', eye = '#d9467a', wood = '#5a3a28') => {
  const X = (v) => mirrorX(k, v);
  const blossom = (x, y, r, rot) => flower5(X(x), y, r, petal, eye, rot);
  return `<g stroke="${wood}" fill="none" stroke-linecap="round">
      <path d="M${X(-10)} 40 C${X(120)} 60 ${X(220)} 120 ${X(400)} 150" stroke-width="16"/><path d="M${X(250)} 125 C${X(400)} 150 ${X(440)} 158 ${X(470)} 172" stroke-width="7"/>
      <path d="M${X(150)} 75 C${X(190)} 110 ${X(200)} 140 ${X(230)} 170" stroke-width="6"/><path d="M${X(320)} 138 C${X(340)} 110 ${X(360)} 96 ${X(395)} 90" stroke-width="5"/>
    </g>
    ${blossom(160, 88, 22, 40)}${blossom(232, 172, 24, 5)}${blossom(290, 128, 26, 60)}${blossom(398, 88, 22, 25)}${blossom(410, 152, 24, 15)}${blossom(472, 174, 20, 50)}
    <g fill="${petal}" opacity=".9">${[[120, 60], [345, 118], [440, 140]].map(([x, y]) => `<ellipse cx="${X(x)}" cy="${y}" rx="7" ry="10" fill="#f6b7c9"/>`).join('')}</g>
    <g fill="#fbd3df">${[[300, 260, 20], [520, 300, -30], [180, 330, 60]].map(([x, y, a]) => `<ellipse cx="${X(x)}" cy="${y}" rx="6" ry="9" transform="rotate(${a} ${X(x)} ${y})"/>`).join('')}</g>`;
};
// A long table or shelf top at y with a darker front edge and a soft shadow on the wall.
const shelfAt = (y, x1 = 110, x2 = 970, top = '#a8744a', edge = '#7f5232') => `<rect x="${x1 + 8}" y="${y + 24}" width="${x2 - x1 - 16}" height="14" rx="7" fill="#000" opacity=".08"/>
  <rect x="${x1}" y="${y}" width="${x2 - x1}" height="20" rx="4" fill="${top}"/><rect x="${x1}" y="${y + 16}" width="${x2 - x1}" height="10" rx="3" fill="${edge}"/>`;
// A cloth over a table: top surface at y, hanging to the wave, with a stripe and a fringe of triangles.
const clothAt = (y, x1, x2, fill, stripe, hem) => `<rect x="${x1}" y="${y}" width="${x2 - x1}" height="${720 - y}" fill="${fill}"/>
  <rect x="${x1}" y="${y}" width="${x2 - x1}" height="8" fill="#000" opacity=".12"/>
  <rect x="${x1}" y="${y + 26}" width="${x2 - x1}" height="12" fill="${stripe}"/>
  <path d="${Array.from({ length: Math.floor((x2 - x1) / 30) }, (_, i) => `M${x1 + i * 30} ${y + 38} l15 16 l15 -16`).join(' ')}" fill="${hem}"/>`;
// Ground: a soft hill from edge to edge, deep enough that the wave covers its foot.
const groundAt = (y, fill, top = null) => `<path d="M0 ${y + 10} C240 ${y - 18} 520 ${y + 16} 760 ${y - 6} S1000 ${y - 10} 1080 ${y + 4} V730 H0Z" fill="${fill}"/>${top ? `<path d="M0 ${y + 10} C240 ${y - 18} 520 ${y + 16} 760 ${y - 6} S1000 ${y - 10} 1080 ${y + 4}" fill="none" stroke="${top}" stroke-width="8"/>` : ''}`;
// A candle in a brass holder standing on y, with a flame and glow.
// A soft radial glow (its own gradient id, so several can share a card).
const glow = (x, y, r, c = '#ffd27a', o = 0.45) => `<radialGradient id="gl${Math.round(x)}-${Math.round(y)}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><circle cx="${x}" cy="${y}" r="${r}" fill="url(#gl${Math.round(x)}-${Math.round(y)})"/>`;
const candleOn = (x, y, tall, wax = '#fbe9c9') => `${glow(x, y - tall - 40, 70)}
  <ellipse cx="${x}" cy="${y - 3}" rx="34" ry="8" fill="#b8862f"/><rect x="${x - 14}" y="${y - 16}" width="28" height="14" rx="3" fill="#d4a24c"/>
  <rect x="${x - 15}" y="${y - 16 - tall}" width="30" height="${tall}" rx="4" fill="${wax}"/><rect x="${x + 4}" y="${y - 16 - tall}" width="11" height="${tall}" rx="4" fill="#000" opacity=".06"/>
  <path d="M${x - 15} ${y - 10 - tall} q8 12 14 0 q4 16 10 4" fill="${wax}"/>
  <path d="M${x} ${y - 20 - tall} v-8" stroke="#3b2a20" stroke-width="2.5"/>
  <path d="M${x} ${y - 62 - tall} C${x + 14} ${y - 44 - tall} ${x + 12} ${y - 28 - tall} ${x} ${y - 26 - tall} C${x - 12} ${y - 28 - tall} ${x - 14} ${y - 44 - tall} ${x} ${y - 62 - tall}Z" fill="#f6a21e"/>
  <path d="M${x} ${y - 50 - tall} C${x + 7} ${y - 40 - tall} ${x + 6} ${y - 31 - tall} ${x} ${y - 30 - tall} C${x - 6} ${y - 31 - tall} ${x - 7} ${y - 40 - tall} ${x} ${y - 50 - tall}Z" fill="#fff3c4"/>`;
// Size an icon so its bottom rests on y.
const iconOn = (name, x, y, size, rot = 0) => icon(name, x, y - size / 2, size, rot);
// A whole pomegranate resting on y, and a halved one showing its seeds.
const pomOn = (x, y, r) => `<g filter="url(#ds)"><circle cx="${x}" cy="${y - r}" r="${r}" fill="#b5172b"/><circle cx="${x + r * 0.3}" cy="${y - r * 0.8}" r="${r * 0.75}" fill="#8f1020" opacity=".35"/>
  <ellipse cx="${x - r * 0.35}" cy="${y - r * 1.4}" rx="${r * 0.18}" ry="${r * 0.3}" transform="rotate(30 ${x - r * 0.35} ${y - r * 1.4})" fill="#fff" opacity=".35"/>
  <path d="M${x - r * 0.3} ${y - r * 1.9} l${r * 0.1} ${-r * 0.32} l${r * 0.12} ${r * 0.18} l${r * 0.08} ${-r * 0.26} l${r * 0.08} ${r * 0.26} l${r * 0.12} ${-r * 0.18} l${r * 0.1} ${r * 0.32}Z" fill="#7a0d1a"/></g>`;
const pomHalfOn = (x, y, r) => {
  let seeds = '';
  for (let i = 0; i < 26; i++) { const a = i * 2.4, d = r * 0.72 * Math.sqrt((i + 0.5) / 26); seeds += `<ellipse cx="${(x + d * Math.cos(a)).toFixed(1)}" cy="${(y - r * 0.55 + d * 0.55 * Math.sin(a)).toFixed(1)}" rx="${r * 0.09}" ry="${r * 0.07}" fill="#e0213f"/>`; }
  return `<g filter="url(#ds)"><path d="M${x - r} ${y - r * 0.55} A${r} ${r * 0.55} 0 0 0 ${x + r} ${y - r * 0.55} L${x + r} ${y - r * 0.5} A${r} ${r * 0.62} 0 0 1 ${x - r} ${y - r * 0.5}Z" fill="#b5172b"/>
    <ellipse cx="${x}" cy="${y - r * 0.55}" rx="${r}" ry="${r * 0.55}" fill="#f4d9c4"/><ellipse cx="${x}" cy="${y - r * 0.55}" rx="${r * 0.86}" ry="${r * 0.46}" fill="#9e1426"/>${seeds}</g>`;
};
// A soft cartoon cloud.
const cloud = (x, y, s, fill = '#fff', shade = '#dfe6ec') => `<g transform="translate(${x} ${y}) scale(${s})" filter="url(#ds)"><path d="M-110 20 C-140 20 -140 -24 -104 -22 C-104 -60 -50 -66 -36 -36 C-24 -80 46 -80 52 -30 C88 -46 126 -10 104 20Z" fill="${fill}"/><path d="M-110 20 H104 C100 30 -104 32 -110 20Z" fill="${shade}"/></g>`;

Object.assign(designs, {
  // Farvardin: the Haft-sin table: sabzeh tied with a ribbon, a standing mirror, candles, painted eggs, apple, goldfish bowl.
  'm01-farvardin.png': [1080, 1350, monthCard('#e3eed8', '#2f6b45', '#e9b8c8', () => {
    const T = 580;
    let grass = '';
    for (let i = 0; i < 90; i++) { const x = 448 + rnd() * 184, top = 430 + rnd() * 50; grass += `<path d="M${x.toFixed(1)} ${T - 22} Q${(x + (rnd() - 0.5) * 30).toFixed(1)} ${((T + top) / 2).toFixed(1)} ${(x + (rnd() - 0.5) * 44).toFixed(1)} ${top.toFixed(1)}" stroke="${i % 3 ? '#4f9a3c' : '#7cc05a'}" stroke-width="5" fill="none" stroke-linecap="round"/>`; }
    const egg = (x, c1, c2) => `<g filter="url(#ds)"><ellipse cx="${x}" cy="${T - 46}" rx="26" ry="34" fill="${c1}"/><path d="M${x - 25} ${T - 50} q12 -12 25 0 t25 0" stroke="${c2}" stroke-width="5" fill="none"/><circle cx="${x}" cy="${T - 28}" r="4" fill="${c2}"/></g>`;
    const goldfish = (x, y) => `<path d="M${x + 22} ${y} l22 -16 v32Z" fill="#f2862e"/><ellipse cx="${x}" cy="${y}" rx="28" ry="17" fill="#f6a03c"/><circle cx="${x - 14}" cy="${y - 4}" r="3.5" fill="#2a1a10"/><path d="M${x - 4} ${y - 16} q10 -10 18 0" fill="#f2862e"/>`;
    return `${almond(1)}${almond(-1)}
      ${clothAt(T, 120, 960, '#f7efe0', '#2f6fa8', '#c8102e')}
      <g filter="url(#ds)"><path d="M520 ${T - 4} l-30 -70 M560 ${T - 4} l30 -70" stroke="#b8913a" stroke-width="8" stroke-linecap="round"/>
        <ellipse cx="540" cy="376" rx="86" ry="104" fill="#d9b45a"/><ellipse cx="540" cy="376" rx="70" ry="88" fill="#dfeef3"/></g>
      <path d="M500 330 l34 -22 M506 358 l52 -34" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
      ${candleOn(400, T, 70)}${candleOn(680, T, 70)}
      <ellipse cx="540" cy="${T - 14}" rx="112" ry="16" fill="#e8c27a"/>${grass}<path d="M446 ${T - 62} Q540 ${T - 48} 634 ${T - 62}" stroke="#c8102e" stroke-width="12" fill="none"/>
      <path d="M455 ${T - 28} H625 L605 ${T} H475Z" fill="#d9a85a"/>
      <ellipse cx="250" cy="${T - 6}" rx="80" ry="12" fill="#fff" opacity=".9"/>${egg(205, '#e5566f', '#fde68a')}${egg(255, '#4fb3a9', '#fff')}${egg(300, '#f2b33d', '#7a3fb0')}
      ${iconOn('red-apple', 160, T + 2, 84)}
      <g filter="url(#ds)"><circle cx="840" cy="${T - 74}" r="76" fill="#d6eef6" opacity=".9"/></g><path d="M772 ${T - 92} A76 76 0 0 0 908 ${T - 92}Z" fill="#9fd3e6"/>
      ${goldfish(836, T - 66)}<circle cx="840" cy="${T - 74}" r="76" fill="none" stroke="#7fb3c8" stroke-width="5"/><ellipse cx="840" cy="${T - 148}" rx="44" ry="8" fill="none" stroke="#7fb3c8" stroke-width="5"/>
      <path d="M800 ${T - 120} q-20 30 -8 70" stroke="#fff" stroke-width="7" fill="none" stroke-linecap="round" opacity=".7"/>`;
  })],

  // Ordibehesht: the bulbul sings on a branch over a garden of roses and tulips rooted in the earth.
  'm02-ordibehesht.png': [1080, 1350, monthCard('#f2e6ef', '#5b3a75', '#e8b7d3', () => {
    const G = 610;
    const big = (x, y, s, body) => `<g transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${body}</g>`;
    const tulip = (x, y, c, d, s = 1.5) => `<path d="M${x} ${G + 10} C${x + 4} ${(G + y) / 2} ${x - 4} ${y + 40} ${x} ${y + 20}" stroke="#4f8a3c" stroke-width="7" fill="none"/>
      <path d="M${x} ${G} C${x - 40} ${G - 40} ${x - 46} ${G - 110} ${x - 30} ${G - 140} C${x - 22} ${G - 90} ${x - 12} ${G - 50} ${x} ${G}Z" fill="#5a9a4a"/>
      <g filter="url(#ds)">${big(x, y + 20, s, `<ellipse cx="${x}" cy="${y + 2}" rx="24" ry="30" fill="${d}"/>
      <path d="M${x - 27} ${y - 8} Q${x - 30} ${y + 32} ${x} ${y + 36} Q${x + 30} ${y + 32} ${x + 27} ${y - 8} L${x + 14} ${y + 6} L${x} ${y - 16} L${x - 14} ${y + 6}Z" fill="${c}"/>`)}</g>`;
    const rose = (x, y, c, d, s = 1.5) => `<path d="M${x} ${G + 10} C${x - 6} ${(G + y) / 2} ${x + 6} ${y + 40} ${x} ${y + 22}" stroke="#3f7a35" stroke-width="7" fill="none"/>
      ${leafM(x, (G + y) / 2 + 20, -150, 0.55, '#4f8a3c')}${leafM(x, (G + y) / 2 - 10, -30, 0.5, '#5a9a4a')}
      <g filter="url(#ds)">${big(x, y + 22, s, `<path d="M${x - 16} ${y + 26} l-10 10 M${x + 16} ${y + 26} l10 10" stroke="#3f7a35" stroke-width="6" stroke-linecap="round"/>
      <circle cx="${x}" cy="${y}" r="30" fill="${c}"/><path d="M${x - 16} ${y - 4} C${x - 14} ${y - 22} ${x + 16} ${y - 22} ${x + 14} ${y - 2} C${x + 12} ${y + 14} ${x - 10} ${y + 12} ${x - 8} ${y - 2} C${x - 6} ${y - 10} ${x + 6} ${y - 10} ${x + 4} ${y}" stroke="${d}" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M${x - 30} ${y + 2} C${x - 24} ${y + 30} ${x + 24} ${y + 30} ${x + 30} ${y + 2}" stroke="${d}" stroke-width="3" fill="none"/>`)}</g>`;
    const bulbul = (x, y) => `<g filter="url(#ds)"><path d="M${x + 50} ${y} L${x + 128} ${y + 34} L${x + 118} ${y + 58} L${x + 44} ${y + 34}Z" fill="#5b4a3e"/>
      <ellipse cx="${x + 10}" cy="${y + 10}" rx="62" ry="42" fill="#8a7563"/><ellipse cx="${x + 4}" cy="${y + 24}" rx="44" ry="26" fill="#d9cbb8"/>
      <path d="M${x + 6} ${y - 6} C${x + 40} ${y - 10} ${x + 70} ${y + 10} ${x + 64} ${y + 30} C${x + 40} ${y + 26} ${x + 20} ${y + 14} ${x + 6} ${y - 6}Z" fill="#6b5848"/>
      <circle cx="${x - 40}" cy="${y - 26}" r="34" fill="#2b2522"/><path d="M${x - 52} ${y - 58} l10 -26 l14 22Z" fill="#2b2522"/>
      <path d="M${x - 72} ${y - 24} l-24 6 l24 6Z" fill="#3a302a"/><circle cx="${x - 50}" cy="${y - 30}" r="6" fill="#fff"/><circle cx="${x - 51}" cy="${y - 30}" r="3" fill="#111"/>
      <ellipse cx="${x + 34}" cy="${y + 40}" rx="16" ry="9" fill="#f2c230"/></g>
      <path d="M${x - 8} ${y + 50} v18 M${x + 14} ${y + 50} v18" stroke="#c98f5e" stroke-width="5"/>`;
    let grass = '';
    for (let i = 0; i < 60; i++) { const x = 40 + i * 17.3 + rnd() * 8; grass += `<path d="M${x.toFixed(1)} ${G + 14} q${(rnd() * 8 - 4).toFixed(1)} -20 ${(rnd() * 14 - 7).toFixed(1)} ${(-28 - rnd() * 22).toFixed(1)}" stroke="${i % 2 ? '#5a9a4a' : '#78b85a'}" stroke-width="5" fill="none" stroke-linecap="round"/>`; }
    const back = [[110, 430, 't', '#f06aa0', '#c2457a'], [300, 400, 'r'], [470, 380, 't', '#e63950', '#b0213a'], [640, 395, 'r'], [800, 380, 't', '#f7b733', '#d48a14'], [970, 420, 'r']];
    const flowers = [[200, 470, 'r'], [380, 450, 't', '#e63950', '#b0213a'], [560, 480, 't', '#f06aa0', '#c2457a'], [720, 460, 'r'], [890, 470, 't', '#e63950', '#b0213a']];
    return `<path d="M1090 150 C900 150 760 210 520 232" stroke="#5b3a2a" stroke-width="14" fill="none" stroke-linecap="round"/><path d="M900 150 C880 110 870 96 850 84" stroke="#5b3a2a" stroke-width="6" fill="none" stroke-linecap="round"/>
      ${leafM(900, 148, -160, 0.8, '#5a9a5e')}${leafM(850, 84, 200, 0.7, '#3f7d4f')}${leafM(560, 228, 160, 0.75, '#5a9a5e')}${leafM(980, 150, -20, 0.7, '#3f7d4f')}
      ${flower5(760, 196, 22, '#fde4ec', '#d9467a', 10)}${flower5(612, 225, 18, '#fde4ec', '#d9467a', 40)}
      ${bulbul(700, 160)}
      ${groundAt(G, '#7a9a58', '#8fb268')}
      ${back.map(([x, y, k, c, d]) => (k === 'r' ? rose(x, y, '#e0566a', '#a32a3c', 1.25) : tulip(x, y, c, d, 1.25))).join('')}
      ${flowers.map(([x, y, k, c, d]) => (k === 'r' ? rose(x, y, '#d1273b', '#8f1020') : tulip(x, y, c, d))).join('')}
      ${grass}`;
  })],

  // Khordad: cherries hanging from a leafy branch, a summer sun, a bowl of cherries and ripe peaches on a gingham cloth.
  'm03-khordad.png': [1080, 1350, monthCard('#fdebcf', '#a8293e', '#f2b07a', () => {
    const T = 585;
    const cherryPair = (bx, by, len) => `<path d="M${bx} ${by} C${bx - 4} ${by + len * 0.5} ${bx - 18} ${by + len * 0.8} ${bx - 22} ${by + len}" stroke="#6a8a2a" stroke-width="5" fill="none"/>
      <path d="M${bx} ${by} C${bx + 6} ${by + len * 0.5} ${bx + 20} ${by + len * 0.85} ${bx + 22} ${by + len + 6}" stroke="#6a8a2a" stroke-width="5" fill="none"/>
      <g filter="url(#ds)"><circle cx="${bx - 22}" cy="${by + len + 24}" r="30" fill="#d0263a"/><circle cx="${bx + 22}" cy="${by + len + 30}" r="30" fill="#b81d30"/></g>
      <ellipse cx="${bx - 30}" cy="${by + len + 12}" rx="6" ry="9" fill="#fff" opacity=".5"/><ellipse cx="${bx + 14}" cy="${by + len + 18}" rx="6" ry="9" fill="#fff" opacity=".45"/>`;
    const heap = [[440, 470], [480, 452], [520, 444], [560, 446], [600, 454], [640, 470], [460, 494], [500, 478], [540, 472], [580, 476], [620, 492]];
    return `${icon('sun', 880, 170, 230)}
      <path d="M-10 120 C200 150 420 110 700 150" stroke="#5b3a2a" stroke-width="14" fill="none" stroke-linecap="round"/>
      ${leafM(150, 132, -40, 0.9, '#5a9a4a')}${leafM(330, 126, 30, 0.85, '#3f7d3f')}${leafM(520, 128, -30, 0.9, '#5a9a4a')}${leafM(640, 146, 20, 0.8, '#3f7d3f')}
      ${cherryPair(200, 136, 110)}${cherryPair(410, 124, 150)}${cherryPair(600, 140, 100)}
      ${clothAt(T, 100, 980, '#fff7ee', '#e5566f', '#e5566f')}
      <g opacity=".2" fill="#e5566f">${Array.from({ length: 28 }, (_, i) => `<rect x="${100 + i * 32}" y="${T + 54}" width="16" height="${720 - T - 54}"/>`).join('')}${Array.from({ length: 4 }, (_, i) => `<rect x="100" y="${T + 54 + i * 32}" width="880" height="16"/>`).join('')}</g>
      ${heap.map(([x, y], i) => `<circle cx="${x}" cy="${y + 40}" r="28" fill="${i % 2 ? '#b81d30' : '#d0263a'}"/><ellipse cx="${x - 8}" cy="${y + 30}" rx="5" ry="8" fill="#fff" opacity=".35"/>`).join('')}
      <path d="M520 482 C516 450 504 426 490 414 M560 486 C566 452 582 434 598 428" stroke="#6a8a2a" stroke-width="5" fill="none"/>
      <g filter="url(#ds)"><path d="M380 510 H700 C690 580 620 ${T} 540 ${T} C460 ${T} 390 580 380 510Z" fill="#3f6fb0"/></g><path d="M394 532 H686" stroke="#f3ead8" stroke-width="7" stroke-dasharray="20 13"/>
      ${iconOn('peach', 205, T + 4, 160, -6)}${iconOn('peach', 320, T + 4, 112, 10)}${iconOn('peach', 840, T + 4, 160, 6)}${iconOn('peach', 950, T + 4, 104, -10)}`;
  })],

  // Tir: Tirgan at the sea: a watermelon bobbing in the waves with a splash, sun, gulls and clouds.
  'm04-tir.png': [1080, 1350, monthCard('#bfe5f1', '#1b6fa8', '#ffd76a', () => {
    const drop = (x, y, a, s) => `<path transform="translate(${x} ${y}) rotate(${a}) scale(${s})" d="M0 -20 C10 -6 12 4 0 12 C-12 4 -10 -6 0 -20Z" fill="#e8f7fd"/>`;
    const gull = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M-30 0 Q-15 -16 0 0 Q15 -16 30 0" stroke="#3a4a5a" stroke-width="4" fill="none" stroke-linecap="round"/>`;
    return `${icon('sun', 190, 160, 210)}${cloud(720, 130, 0.9)}${cloud(930, 230, 0.6)}${gull(420, 150, 1)}${gull(500, 120, 0.7)}${gull(620, 250, 0.8)}
      <path d="M0 470 C180 440 360 500 540 470 S900 440 1080 470 V720 H0Z" fill="#4aa3d6"/>
      ${icon('watermelon', 540, 452, 330, -8)}
      <path d="M0 530 C160 505 330 560 470 535 C520 526 560 526 610 535 C760 560 920 505 1080 530 V720 H0Z" fill="#2b86c2"/>
      <g fill="none" stroke="#e8f7fd" stroke-width="5" stroke-linecap="round" opacity=".8"><path d="M380 540 Q540 518 700 540"/><path d="M330 562 Q540 536 750 562" opacity=".6"/></g>
      ${drop(360, 470, -50, 1.2)}${drop(330, 420, -35, 0.9)}${drop(390, 390, -20, 0.8)}${drop(720, 470, 50, 1.2)}${drop(752, 418, 35, 0.9)}${drop(700, 388, 20, 0.8)}
      <g fill="none" stroke="#e8f7fd" stroke-width="4" stroke-linecap="round" opacity=".7"><path d="M120 600 q20 -12 40 0 t40 0"/><path d="M860 610 q20 -12 40 0 t40 0"/><path d="M250 640 q20 -12 40 0"/></g>`;
  })],

  // Mordad: a field of sunflowers on tall stems under the high summer sun.
  'm05-mordad.png': [1080, 1350, monthCard('#fff1c4', '#b8671a', '#7a4a12', () => {
    const G = 620;
    const sunflower = (x, y, r, lean = 0) => {
      let petals = '', seeds = '';
      for (let i = 0; i < 22; i++) petals += `<ellipse cy="${-r * 0.95}" rx="${r * 0.17}" ry="${r * 0.42}" transform="rotate(${i * (360 / 22) + 8})" fill="#e9a51c"/>`;
      for (let i = 0; i < 22; i++) petals += `<ellipse cy="${-r * 0.88}" rx="${r * 0.15}" ry="${r * 0.38}" transform="rotate(${i * (360 / 22)})" fill="#f7c531"/>`;
      for (let i = 0; i < 70; i++) { const a = i * 2.4, d = r * 0.5 * Math.sqrt((i + 0.5) / 70); seeds += `<circle cx="${(d * Math.cos(a)).toFixed(1)}" cy="${(d * Math.sin(a)).toFixed(1)}" r="${r * 0.035}" fill="#3e2410"/>`; }
      return `<path d="M${x} ${G + 20} C${x - lean * 0.3} ${(G + y) / 2} ${x + lean} ${y + r} ${x + lean} ${y}" stroke="#5a8a2e" stroke-width="${r * 0.14}" fill="none"/>
        ${leafM(x - lean * 0.2, (G + y) / 2 + 30, -160, r / 90, '#5a9a3a')}${leafM(x - lean * 0.1, (G + y) / 2 - 10, -20, r / 100, '#6aaa44')}
        <g filter="url(#ds)" transform="translate(${x + lean} ${y})">${petals}<circle r="${r * 0.56}" fill="#6b3f1f"/>${seeds}</g>`;
    };
    return `<circle cx="860" cy="150" r="90" fill="#ffd86b"/><circle cx="860" cy="150" r="120" fill="#ffd86b" opacity=".3"/>
      <g stroke="#e8a21a" stroke-width="5" stroke-linecap="round" fill="none" opacity=".55"><path d="M180 110 q14 -12 28 0 q14 -12 28 0"/><path d="M260 160 q10 -9 20 0 q10 -9 20 0"/></g>
      ${groundAt(G, '#b9a24a', '#cdb85a')}
      ${sunflower(160, 380, 70, -10)}${sunflower(910, 360, 74, 12)}${sunflower(340, 300, 92, -6)}${sunflower(730, 290, 96, 8)}${sunflower(540, 230, 110)}`;
  })],

  // Shahrivar: grape harvest: bunches hanging from a vine on a wooden trellis, a basket heaped with grapes on the table.
  'm06-shahrivar.png': [1080, 1350, monthCard('#f0e5f2', '#4b2a5c', '#c9a6d6', () => {
    const T = 600;
    const grapeLeaf = (x, y, s, rot, c) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" filter="url(#ds)">${[-60, -30, 0, 30, 60].map((a) => `<ellipse cy="-30" rx="22" ry="34" transform="rotate(${a})" fill="${c}"/>`).join('')}<path d="M0 0 V-50 M0 -8 L-30 -36 M0 -8 L30 -36" stroke="#00000033" stroke-width="3"/></g>`;
    const bunch = (x, top, rows, c1, c2) => {
      let g = `<path d="M${x} 130 C${x + 10} ${top - 30} ${x - 8} ${top - 20} ${x} ${top}" stroke="#6b4a2a" stroke-width="5" fill="none"/><g filter="url(#ds)">`;
      for (let k = 0; k < rows; k++) { const n = rows - k, y = top + 18 + k * 30; for (let i = 0; i < n; i++) { const gx = x + (i - (n - 1) / 2) * 32; g += `<circle cx="${gx}" cy="${y}" r="18" fill="${(i + k) % 2 ? c1 : c2}"/><circle cx="${gx - 6}" cy="${y - 6}" r="4.5" fill="#fff" opacity=".35"/>`; } }
      return g + '</g>';
    };
    let vine = '';
    for (let i = 0; i < 9; i++) vine += grapeLeaf(80 + i * 118, 150 + (i % 2) * 16, 0.85, (i % 2 ? 20 : -20) + 180, i % 2 ? '#5b8f3a' : '#77a84a');
    return `<rect x="40" y="96" width="1000" height="22" rx="6" fill="#8a5a36"/><rect x="40" y="114" width="1000" height="8" fill="#6b4428"/>
      ${Array.from({ length: 6 }, (_, i) => `<rect x="${80 + i * 184}" y="86" width="16" height="44" rx="3" fill="#7a4e2e"/>`).join('')}
      ${vine}${bunch(150, 210, 5, '#5b2a6e', '#7a3f8f')}${bunch(320, 190, 5, '#6aa84f', '#8cc063')}${bunch(760, 205, 5, '#5b2a6e', '#7a3f8f')}${bunch(930, 195, 5, '#4a1f5a', '#6b3080')}
      <path d="M470 118 L510 200 M610 118 L570 200" stroke="#6b4a2a" stroke-width="4"/>
      <circle cx="540" cy="292" r="98" fill="none" stroke="#6b8f3a" stroke-width="12"/>
      ${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return grapeLeaf((540 + Math.cos(a) * 100).toFixed(1), (292 + Math.sin(a) * 100).toFixed(1), 0.38, (a * 180) / Math.PI + 90, i % 2 ? '#5b8f3a' : '#77a84a'); }).join('')}
      <g filter="url(#ds)">${[[468, 372], [490, 384], [478, 396], [612, 372], [590, 384], [602, 396]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="13" fill="${i % 2 ? '#7a3f8f' : '#5b2a6e'}"/>`).join('')}</g>
      <circle cx="540" cy="292" r="86" fill="#efe4f1"/>
      ${shelfAt(T)}
      <ellipse cx="540" cy="${T + 2}" rx="230" ry="12" fill="#000" opacity=".12"/><g transform="translate(540 ${T}) scale(1.3) translate(-540 ${-T})">
      ${[[440, 520], [480, 500], [520, 492], [560, 494], [600, 502], [640, 520], [460, 540], [500, 526], [540, 520], [580, 524], [620, 538]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="20" fill="${i % 3 ? '#5b2a6e' : '#7a3f8f'}"/>`).join('')}
${grapeLeaf(600, 490, 0.5, 30, '#77a84a')}
      <g filter="url(#ds)"><path d="M340 540 H740 L700 ${T} H380Z" fill="#b07a40"/></g>
      <g stroke="#8a5a2c" stroke-width="4"><path d="M346 560 H734 M356 580 H724"/>${Array.from({ length: 10 }, (_, i) => `<path d="M${370 + i * 38} 542 l-4 56"/>`).join('')}</g>
      <rect x="330" y="530" width="420" height="18" rx="9" fill="#8a5a2c"/></g>
      <g fill="#5b2a6e"><circle cx="230" cy="${T - 16}" r="17"/><circle cx="262" cy="${T - 16}" r="17" fill="#7a3f8f"/><circle cx="820" cy="${T - 16}" r="17"/></g>`;
  })],

  // Mehr: an autumn tree in full color, leaves drifting down onto a carpet of fallen leaves.
  'm07-mehr.png': [1080, 1350, monthCard('#f6e4c8', '#7c3518', '#e8a04a', () => {
    const G = 612, CX = 720, CY = 250;
    const leafCols = ['maple-leaf', 'maple-leaf', 'fallen-leaf'];
    let canopy = '';
    // Leaves fill an ellipse around the crown, back ones first; deterministic spiral so nothing piles up.
    // Soft foliage masses in three autumn colors under the leaves, so the crown reads red, orange and gold.
    canopy += [[-150, 20, 130, '#e8762c'], [140, -10, 140, '#f2b33d'], [0, -70, 150, '#d9452b'], [-40, 70, 120, '#f2a03a'], [190, 80, 100, '#e8762c'], [-210, -50, 90, '#f2b33d']]
      .map(([dx, dy, r, c]) => `<circle cx="${CX + dx}" cy="${CY + dy}" r="${r}" fill="${c}"/>`).join('');
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996, d = Math.sqrt((i + 0.5) / 40);
      const x = CX + Math.cos(a) * d * 270, y = CY + Math.sin(a) * d * 170;
      canopy += icon(leafCols[i % 3], x, y, 78 + (i % 5) * 8, (i * 47) % 360);
    }
    const falling = [[330, 230, 62, 30], [220, 330, 56, -40], [400, 400, 58, 80], [170, 470, 50, 140], [470, 500, 52, -20], [300, 540, 48, 60]];
    return `${groundAt(G, '#d8b98a', '#e6c99a')}
      <path d="M${CX - 40} ${G + 20} C${CX - 30} 480 ${CX - 50} 380 ${CX - 20} 300 L${CX + 20} 300 C${CX + 30} 380 ${CX + 30} 480 ${CX + 50} ${G + 20}Z" fill="#6b4430"/>
      <g stroke="#6b4430" stroke-linecap="round" fill="none"><path d="M${CX - 10} 360 C${CX - 80} 300 ${CX - 160} 260 ${CX - 220} 250" stroke-width="16"/><path d="M${CX + 10} 340 C${CX + 70} 290 ${CX + 150} 260 ${CX + 210} 230" stroke-width="16"/><path d="M${CX} 300 C${CX - 10} 220 ${CX + 10} 160 ${CX} 110" stroke-width="14"/></g>
      ${canopy}
      ${falling.map(([x, y, sz, r], i) => icon(leafCols[i % 3], x, y, sz, r)).join('')}
      ${[[120, 56, 70], [190, 50, -20], [260, 60, 120], [880, 54, 40], [950, 50, -60], [600, 46, 10], [820, 44, 150]].map(([x, sz, r], i) => iconOn(leafCols[i % 3], x, G + 16, sz, r)).join('')}`;
  })],

  // Aban: autumn rain: soft clouds, slanting rain, a paper boat sailing in a puddle with ripples.
  'm08-aban.png': [1080, 1350, monthCard('#cfd8de', '#2e4a5c', '#f2b33d', (w) => {
    const G = 560;
    let rain = '';
    for (let i = 0; i < 70; i++) { const x = 40 + rnd() * (w - 60), y = 210 + rnd() * 330; if (Math.abs(x - 560) < 150 && y > 380) continue; rain += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} l-9 24" stroke="#7d98ad" stroke-width="4" stroke-linecap="round"/>`; }
    return `${cloud(260, 150, 1.3, '#f4f7f9', '#d9e1e7')}${cloud(780, 120, 1.1, '#eef2f5', '#d3dce3')}${cloud(560, 210, 0.8, '#f8fafb', '#dde4ea')}${rain}
      <path d="M0 ${G} C300 ${G - 20} 780 ${G + 14} 1080 ${G - 6} V730 H0Z" fill="#8d9ea8"/>
      <ellipse cx="560" cy="${G + 62}" rx="300" ry="40" fill="#6f8798"/><ellipse cx="560" cy="${G + 62}" rx="300" ry="40" fill="none" stroke="#a9bccb" stroke-width="3"/>
      <g fill="none" stroke="#c4d3de" stroke-width="3"><ellipse cx="400" cy="${G + 64}" rx="34" ry="7"/><ellipse cx="740" cy="${G + 58}" rx="40" ry="8"/><ellipse cx="740" cy="${G + 58}" rx="18" ry="4"/></g>
      <g filter="url(#ds)"><path d="M470 ${G + 30} H650 L620 ${G + 66} H500Z" fill="#fdfdfb"/><path d="M560 ${G - 70} L560 ${G + 30} L490 ${G + 30}Z" fill="#f1f1ec"/><path d="M560 ${G - 70} L560 ${G + 30} L636 ${G + 30}Z" fill="#e2e4dd"/></g>
      <path d="M500 ${G + 66} H620" stroke="#a9bccb" stroke-width="3"/>
      ${iconOn('fallen-leaf', 200, G + 40, 60, 30)}${iconOn('maple-leaf', 920, G + 30, 54, -40)}${iconOn('fallen-leaf', 860, G + 50, 44, 100)}`;
  })],

  // Azar: Yalda night: a korsi cloth with pomegranates, a watermelon slice, tangerines, lit candles and the Divan of Hafez.
  'm09-azar.png': [1080, 1350, monthCard('#2c1a26', '#f4e3c6', '#e8a04a', (w) => {
    const T = 520;
    let stars = '';
    for (let i = 0; i < 40; i++) stars += `<circle cx="${(60 + rnd() * (w - 120)).toFixed(1)}" cy="${(60 + rnd() * 260).toFixed(1)}" r="${(1.2 + rnd() * 2.2).toFixed(1)}" fill="#f6d9a0" opacity="${(0.3 + rnd() * 0.5).toFixed(2)}"/>`;
    const boteh = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 20 C-18 20 -22 -4 -8 -14 C4 -22 14 -24 12 -34 C26 -22 22 20 0 20Z" fill="#e8a04a"/>`;
    return `${stars}${glow(860, 150, 150, '#fbe7c0', 0.35)}<circle cx="860" cy="150" r="64" fill="#fbe7c0"/>
      ${candleOn(300, T, 90)}${candleOn(380, T, 120)}${candleOn(780, T, 100)}
      <rect x="100" y="${T}" width="880" height="${720 - T}" fill="#8c1d2c"/><rect x="100" y="${T}" width="880" height="10" fill="#000" opacity=".2"/>
      <rect x="100" y="${T + 36}" width="880" height="34" fill="#6e1522"/>${Array.from({ length: 14 }, (_, i) => boteh(132 + i * 62, T + 53, 0.6)).join('')}
      <g filter="url(#ds)"><rect x="150" y="${T - 46}" width="120" height="46" rx="4" fill="#5b2a16"/><rect x="156" y="${T - 52}" width="112" height="12" rx="3" fill="#f4e6c8"/><rect x="162" y="${T - 40}" width="96" height="34" fill="none" stroke="#e8a04a" stroke-width="2"/></g>
      <path d="M190 ${T - 23} h40" stroke="#e8a04a" stroke-width="3"/>
      ${iconOn('watermelon', 560, T + 6, 200, 8)}
      ${pomOn(450, T + 6, 52)}${pomHalfOn(680, T + 6, 50)}${iconOn('tangerine', 870, T + 6, 90, -8)}${iconOn('tangerine', 940, T + 6, 72, 12)}`;
  })],

  // Dey: a snowy winter night: a crescent moon, gentle snowfall, mountains, snowy pines and a cabin with a warm window.
  'm10-dey.png': [1080, 1350, monthCard('#1c2c48', '#eef2f6', '#9fb8d6', (w) => {
    const G = 600;
    let snow = '';
    for (let i = 0; i < 90; i++) { const x = rnd() * w, y = 50 + rnd() * 560; if (Math.hypot(x - 830, y - 170) < 110) continue; snow += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.6 + rnd() * 3.4).toFixed(1)}" fill="#fff" opacity="${(0.45 + rnd() * 0.5).toFixed(2)}"/>`; }
    const pine = (x, s) => `<g transform="translate(${x} ${G + 8}) scale(${s})" filter="url(#ds)"><rect x="-9" y="-30" width="18" height="34" fill="#5b3a2a"/>
      ${[[0, 130], [-40, 104], [-80, 78]].map(([y, wd]) => `<path d="M${-wd / 2} ${y - 20} L0 ${y - 120} L${wd / 2} ${y - 20}Z" fill="#2f5a46"/><path d="M${-wd / 2} ${y - 20} Q0 ${y - 40} ${wd / 2} ${y - 20} L${wd / 2 - 10} ${y - 30} Q0 ${y - 48} ${-wd / 2 + 10} ${y - 30}Z" fill="#f2f6fa"/>`).join('')}</g>`;
    return `${icon('crescent-moon', 830, 170, 170, -20)}
      <path d="M0 560 L200 330 L320 440 L520 250 L700 460 L840 360 L1080 560Z" fill="#30486e"/>
      <path d="M200 330 L250 390 L225 386 L200 410 L172 376Z M520 250 L585 326 L552 318 L520 352 L482 312Z M840 360 L885 410 L860 406 L840 430 L815 400Z" fill="#f2f6fa"/>
      ${snow}
      ${groundAt(G, '#e8eef5', '#ffffff')}
      <g filter="url(#ds)"><rect x="430" y="${G - 100}" width="170" height="104" fill="#7a4a2e"/><path d="M410 ${G - 96} L515 ${G - 170} L620 ${G - 96}Z" fill="#5b3420"/><path d="M404 ${G - 96} L515 ${G - 176} L626 ${G - 96} L612 ${G - 92} L515 ${G - 160} L418 ${G - 92}Z" fill="#f2f6fa"/>
        <rect x="560" y="${G - 172}" width="24" height="44" fill="#5b3420"/><rect x="556" y="${G - 178}" width="32" height="10" fill="#f2f6fa"/></g>
      <rect x="456" y="${G - 74}" width="46" height="40" fill="#ffd27a"/><path d="M479 ${G - 74} v40 M456 ${G - 54} h46" stroke="#7a4a2e" stroke-width="4"/><rect x="530" y="${G - 70}" width="40" height="70" fill="#4a2c1a"/>
      ${glow(479, G - 54, 80, '#ffd27a', 0.35)}
      <g fill="none" stroke="#c9d6e6" stroke-width="5" stroke-linecap="round" opacity=".7"><path d="M572 ${G - 188} q14 -16 0 -32 q-14 -16 0 -32"/></g>
      ${pine(150, 1.25)}${pine(270, 0.95)}${pine(820, 1.15)}${pine(940, 1.35)}`;
  })],

  // Bahman: the Sadeh bonfire: a stacked log pile burning on snow under the stars, its glow on the snow.
  'm11-bahman.png': [1080, 1350, monthCard('#101a33', '#1b2645', '#f2a03a', (w) => {
    const G = 560;
    let stars = '', sparks = '';
    for (let i = 0; i < 90; i++) stars += `<circle cx="${(rnd() * w).toFixed(1)}" cy="${(40 + rnd() * 400).toFixed(1)}" r="${(0.8 + rnd() * 2).toFixed(1)}" fill="#fff" opacity="${(0.3 + rnd() * 0.6).toFixed(2)}"/>`;
    for (let i = 0; i < 36; i++) { const y = 130 + rnd() * 220; sparks += `<circle cx="${(540 + (rnd() - 0.5) * (360 - y * 0.5)).toFixed(1)}" cy="${y.toFixed(1)}" r="${(2 + rnd() * 3).toFixed(1)}" fill="${i % 2 ? '#ffd27a' : '#ff8a3a'}" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`; }
    const log = (x1, y1, x2, y2) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#5b3420" stroke-width="30" stroke-linecap="round"/><path d="M${x1} ${y1} L${x2} ${y2}" stroke="#7a4a2e" stroke-width="10" stroke-linecap="round" opacity=".6"/>`;
    const flame = (s, c) => `<path transform="translate(540 ${G + 10}) scale(${s})" d="M0 0 C-120 0 -150 -90 -100 -170 C-90 -110 -60 -100 -50 -120 C-70 -200 -20 -270 20 -330 C10 -250 60 -220 80 -180 C90 -210 110 -220 120 -250 C160 -160 140 0 0 0Z" fill="${c}"/>`;
    return `${stars}
      ${groundAt(G, '#e8eef6', '#ffffff')}
      <g transform="translate(540 ${G + 30}) scale(1 .22)">${glow(0, 0, 420, '#ffb25a', 0.6)}</g>${glow(540, G - 120, 300, '#ff9a3a', 0.25)}
      ${log(390, G + 30, 520, G - 120)}${log(690, G + 30, 560, G - 120)}
      ${flame(1, '#e8501e')}${flame(0.75, '#f6a21e')}${flame(0.45, '#ffe27a')}
      ${log(400, G + 34, 680, G - 6)}${log(680, G + 34, 400, G - 6)}
      ${sparks}`;
  })],

  // Esfand: three potted hyacinths (Nowruz colors) on a wooden shelf under almond blossom.
  'm12-esfand.png': [1080, 1350, monthCard('#edf3e3', '#34558a', '#c9b6e8', () => {
    const SOIL = 548, SHELF = 650;
    const leaf = (x0, tx, ty, wd, c) => `<path d="M${x0 - wd} ${SOIL} Q${(x0 + tx) / 2 - wd * 1.4} ${(SOIL + ty) / 2} ${tx} ${ty} Q${(x0 + tx) / 2 + wd * 1.4} ${(SOIL + ty) / 2} ${x0 + wd} ${SOIL}Z" fill="${c}"/>`;
    const floret = (x, y, r, petal, eye) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${[0, 60, 120, 180, 240, 300].map((a) => `<ellipse cy="${-r * 0.55}" rx="${r * 0.32}" ry="${r * 0.55}" transform="rotate(${a})" fill="${petal}"/>`).join('')}<circle r="${r * 0.22}" fill="${eye}"/></g>`;
    const hyacinth = (x, tall, [light, mid, dark]) => {
      const top = SOIL - tall, spikeBottom = SOIL - tall * 0.42, rows = 8, maxW = 62;
      let back = '', front = '';
      for (let k = 0; k < rows; k++) {
        const t = k / (rows - 1), y = spikeBottom - t * (spikeBottom - top - 22), half = maxW * (1 - 0.62 * t ** 1.4), r = 21 - t * 6;
        for (let i = -1; i <= 1; i++) back += floret(x + i * half * 0.8 + (k % 2 ? half * 0.4 : 0) - half * 0.2, y - 9, r, dark, mid);
        for (let i = -1; i <= 1; i += 2) front += floret(x + i * half * 0.55 + (k % 2 ? 6 : -6), y, r, mid, light);
        front += floret(x + (k % 2 ? -4 : 4), y + 4, r * 1.05, k % 2 ? light : mid, k % 2 ? mid : light);
      }
      const buds = `<ellipse cx="${x - 7}" cy="${top + 8}" rx="8" ry="12" fill="${dark}"/><ellipse cx="${x + 8}" cy="${top + 14}" rx="7" ry="10" fill="${mid}"/>`;
      return `${leaf(x - 10, x - 92, SOIL - 150, 13, '#4f8a3c')}${leaf(x + 10, x + 96, SOIL - 165, 13, '#4f8a3c')}
        <rect x="${x - 8}" y="${spikeBottom}" width="16" height="${SOIL - spikeBottom}" fill="#6aa84f"/>
        <g filter="url(#ds)">${buds}${back}${front}</g>
        ${leaf(x - 4, x - 52, SOIL - 120, 14, '#6aa84f')}${leaf(x + 4, x + 58, SOIL - 110, 14, '#78b85a')}`;
    };
    const pot = (x) => `<ellipse cx="${x}" cy="${SHELF + 4}" rx="70" ry="9" fill="#3d2a1a" opacity=".28"/>
      <path d="M${x - 70} 566 H${x + 70} L${x + 54} ${SHELF} H${x - 54}Z" fill="#c8693e"/>
      <path d="M${x + 22} 566 H${x + 70} L${x + 54} ${SHELF} H${x + 16}Z" fill="#a8532e" opacity=".55"/>
      <path d="M${x - 64} 590 H${x + 64} L${x + 61} 606 H${x - 61}Z" fill="#2f6fa8"/>
      <g fill="#fff">${[-44, -22, 0, 22, 44].map((d) => `<circle cx="${x + d}" cy="598" r="3.2"/>`).join('')}</g>
      <rect x="${x - 80}" y="540" width="160" height="26" rx="6" fill="#b85a32"/><rect x="${x - 80}" y="558" width="160" height="8" rx="3" fill="#94452a"/>
      <rect x="${x - 70}" y="545" width="40" height="5" rx="2.5" fill="#fff" opacity=".25"/>`;
    const soil = (x) => `<ellipse cx="${x}" cy="${SOIL}" rx="72" ry="12" fill="#4a3020"/>`;
    const PLANTS = [[300, 290, ['#ffd6e6', '#f08bb4', '#c24f82']], [540, 335, ['#e2d2fb', '#9b6cf0', '#6440c0']], [780, 300, ['#d6e4ff', '#7d9cf0', '#4562c4']]];
    return `${almond(1)}${almond(-1)}${shelfAt(SHELF)}${PLANTS.map(([x]) => soil(x)).join('')}${PLANTS.map(([x, t, c]) => hyacinth(x, t, c)).join('')}${PLANTS.map(([x]) => pot(x)).join('')}`;
  })],
});

// ---------- Later cards (kept last so the earlier cards' random sequence never moves) ----------
// A balloon: body, highlight, knot, and a string curving down to (sx, sy).
const balloon = (x, y, r, fill, sx, sy, string = '#8a6f5a') => `
  <path d="M${x} ${y + r * 1.15} C${x + (sx - x) * 0.2 + 30} ${y + r * 1.15 + (sy - y) * 0.35} ${sx - 30} ${sy - (sy - y) * 0.3} ${sx} ${sy}" stroke="${string}" stroke-width="2.5" fill="none"/>
  <g filter="url(#ds)"><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="${fill}"/><path d="M${x - 11} ${y + r * 1.15 + 14} L${x} ${y + r * 1.12} L${x + 11} ${y + r * 1.15 + 14}Z" fill="${fill}"/></g>
  <ellipse cx="${x - r * 0.38}" cy="${y - r * 0.45}" rx="${r * 0.2}" ry="${r * 0.34}" transform="rotate(28 ${x - r * 0.38} ${y - r * 0.45})" fill="#fff" opacity=".45"/>`;

Object.assign(designs, {
  // Gold: black-tie party: gold-foil balloons and confetti falling on near-black, a gold medallion for the photo.
  'gold.png': [1080, 1350, (w, h) => {
    seed = 977;
    const foil = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    let conf = '';
    for (let i = 0; i < 130; i++) {
      const x = 40 + rnd() * (w - 80), y = 30 + rnd() * 1220, k = rnd();
      if (Math.hypot(x - 540, y - 380) < 200 || (y > 640 && x > 190 && x < 890) || (y > 1000 && rnd() < 0.5)) continue; // medallion and text stay clear; thins out downward
      const f = i % 3 ? 'url(#g1)' : 'url(#g2)', rot = (rnd() * 180).toFixed(0);
      conf += k < 0.45 ? `<rect x="${x}" y="${y}" width="${8 + rnd() * 10}" height="${4 + rnd() * 5}" fill="${f}" transform="rotate(${rot} ${x} ${y})"/>`
        : k < 0.8 ? `<circle cx="${x}" cy="${y}" r="${2.5 + rnd() * 5}" fill="${f}"/>`
        : `<path d="M${x} ${y} q12 -10 24 0 t24 0" stroke="${f}" stroke-width="4" fill="none" stroke-linecap="round" transform="rotate(${rot} ${x} ${y})"/>`;
    }
    return `<defs>${foil('g1', '#f8e7a8', '#c9993d', '#fff4c8')}${foil('g2', '#e9cf8a', '#9e7428', '#f6dc95')}
        <radialGradient id="gold-bg" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#26241f"/><stop offset="1" stop-color="#0b0b0a"/></radialGradient></defs>
      <rect width="${w}" height="${h}" fill="url(#gold-bg)"/>${conf}
      ${balloon(170, 250, 105, 'url(#g1)', 300, 700, '#b8913a')}${balloon(310, 150, 78, '#16150f', 300, 700, '#b8913a')}
      ${balloon(900, 230, 110, 'url(#g2)', 780, 700, '#b8913a')}${balloon(780, 120, 70, 'url(#g1)', 780, 700, '#b8913a')}
      <circle cx="540" cy="380" r="172" fill="none" stroke="url(#g1)" stroke-width="3"/><circle cx="540" cy="380" r="184" fill="none" stroke="#c9993d" stroke-width="1" stroke-dasharray="3 9"/>
      <g fill="url(#g1)"><path transform="translate(540 1205)" d="${starPath(8, 14, 6)}"/></g>
      <path d="M380 1205 H500 M580 1205 H700" stroke="#c9993d" stroke-width="1.5"/>
      <rect x="44" y="44" width="${w - 88}" height="${h - 88}" rx="6" fill="none" stroke="#c9993d" stroke-width="1.5" opacity=".7"/>
      ${grain(w, h, 0.25, true)}`;
  }],

  // Balloons: a pastel bunch tied with a bow; the photo is the biggest balloon.
  'balloons.png': [1080, 1350, (w, h) => {
    seed = 977;
    const tie = [540, 720];
    const bunch = [[250, 300, 120, '#f7a8b8'], [400, 165, 100, '#a8d8f0'], [700, 170, 105, '#c9b6ec'], [850, 320, 118, '#ffd57a'], [330, 500, 92, '#b5e3c4'], [760, 505, 95, '#ffb89a']];
    let dots = '';
    for (let i = 0; i < 40; i++) dots += `<circle cx="${60 + rnd() * (w - 120)}" cy="${60 + rnd() * (h - 120)}" r="${3 + rnd() * 5}" fill="${bunch[i % 6][3]}" opacity=".55"/>`;
    return `<rect width="${w}" height="${h}" fill="#fdf0ee"/>${dots}
      ${bunch.map(([x, y, r, c]) => balloon(x, y, r, c, ...tie)).join('')}
      <path d="M540 520 C548 600 530 660 540 720" stroke="#8a6f5a" stroke-width="2.5" fill="none"/>
      <g transform="translate(540 724)" fill="#e5566f"><path d="M0 0 C-30 -26 -62 -10 -54 10 C-46 28 -14 14 0 0Z M0 0 C30 -26 62 -10 54 10 C46 28 14 14 0 0Z"/><path d="M0 0 L-22 46 L-10 44 L0 6 L10 44 L22 46Z"/><circle r="9"/></g>
      <ellipse cx="540" cy="370" rx="160" ry="160" fill="#fff" stroke="#f3c6cf" stroke-width="8"/><ellipse cx="480" cy="300" rx="30" ry="52" transform="rotate(28 480 300)" fill="#f3c6cf" opacity=".35"/><path d="M529 536 L540 530 L551 536Z" fill="#f3c6cf"/>
      <rect x="48" y="48" width="${w - 96}" height="${h - 96}" rx="34" fill="none" stroke="#f3c6cf" stroke-width="3"/>
      ${grain(w, h, 0.3)}`;
  }],
});

// Small WebP next to each background for the studio's template list (the full PNG is ~1 MB).
const thumbOf = (name) => name.replace(/\.png$/, '.thumb.webp');

// The print finish every card shares: soft shadows under objects, light falling from the top, a gentle vignette.
const FINISH_DEFS = `<defs><filter id="ds" x="-25%" y="-25%" width="150%" height="160%"><feDropShadow dx="0" dy="9" stdDeviation="8" flood-color="#2a1608" flood-opacity=".24"/></filter>
<linearGradient id="fin-light" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
<radialGradient id="fin-vig" cx=".5" cy=".46" r=".78"><stop offset=".6" stop-color="#1c0f06" stop-opacity="0"/><stop offset="1" stop-color="#1c0f06" stop-opacity=".2"/></radialGradient></defs>`;
const finish = (w, h) => `<rect width="${w}" height="${h}" fill="url(#fin-light)"/><rect width="${w}" height="${h}" fill="url(#fin-vig)"/>`;
// Fine paper grain, blended soft-light; its own seeded generator so the designs' random sequence is untouched.
function paper(w, h) {
  let s = 99;
  const px = Buffer.alloc(w * h);
  for (let i = 0; i < px.length; i++) { s = (s * 16807) % 2147483647; px[i] = 128 + ((s % 3) - 1) * 10; } // three levels: reads as grain, keeps the PNG small
  return sharp(px, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
}

const only = process.argv.filter((a) => a.endsWith(".png")); // e.g. `node scripts/card-assets.mjs cake.png` redraws just that card
for (const [name, [w, h, body]] of Object.entries(designs)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${FINISH_DEFS}${body(w, h)}${finish(w, h)}</svg>`;
  if (only.length && !only.includes(name)) continue; // after body(): skipped cards still advance rnd, so the others draw the same
  await sharp(Buffer.from(svg)).composite([{ input: await paper(w, h), blend: 'soft-light' }]).png({ palette: true, colors: 256, dither: 0.8, effort: 8 }).toFile(`${out}/${name}`); // flat art fits a palette; the grain hides banding
  await sharp(`${out}/${name}`).resize(270).webp({ quality: 72 }).toFile(`${out}/${thumbOf(name)}`);
  console.log('wrote', `${out}/${name}`);
}

if (process.argv.includes('--upload')) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for --upload');
  for (const name of Object.keys(designs).flatMap((n) => [n, thumbOf(n)])) {
    const res = await fetch(`${url}/storage/v1/object/card-templates/system/${name}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': name.endsWith('.webp') ? 'image/webp' : 'image/png', 'x-upsert': 'true' },
      body: readFileSync(`${out}/${name}`),
    });
    console.log('upload', name, res.status, res.ok ? '' : await res.text());
  }
}
