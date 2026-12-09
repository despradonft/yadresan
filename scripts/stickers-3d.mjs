// Fetches the card studio's stickers from Microsoft Fluent Emoji 3D (MIT, github.com/microsoft/fluentui-emoji)
// into public/stickers/3d/<key>.png. Run once after changing src/app/(app)/cards/sticker-packs.ts:
//   node --experimental-strip-types scripts/stickers-3d.mjs
import sharp from 'sharp';
import { existsSync, mkdirSync } from 'node:fs';
import { STICKER_PACKS } from '../src/app/(app)/cards/sticker-packs.ts';

const BASE = 'https://raw.githubusercontent.com/microsoft/fluentui-emoji/main/assets';
const out = 'public/stickers/3d';
mkdirSync(out, { recursive: true });

// "smiling-face-with-hearts" -> folder "Smiling face with hearts", file "smiling_face_with_hearts_3d.png"
// Names whose own spelling has a hyphen or accent are listed as they are in the repo.
const NAMES = { pinata: 'Piñata', 'smiling-face-with-heart-eyes': 'Smiling face with heart-eyes', 'star-struck': 'Star-struck' };
const folder = (k) => NAMES[k] ?? k[0].toUpperCase() + k.slice(1).replace(/-/g, ' ');
const file = (k) => `${folder(k).toLowerCase().replace(/ /g, '_')}_3d.png`;

const missing = [];
for (const key of [...new Set(STICKER_PACKS.flatMap((p) => p.items))]) {
  if (existsSync(`${out}/${key}.png`)) continue;
  const urls = [`${BASE}/${folder(key)}/3D/${file(key)}`, `${BASE}/${folder(key)}/Default/3D/${file(key).replace('_3d', '_3d_default')}`];
  let buf = null;
  for (const u of urls) {
    const r = await fetch(encodeURI(u));
    if (r.ok) { buf = Buffer.from(await r.arrayBuffer()); break; }
  }
  if (!buf) { missing.push(key); continue; }
  // Re-encode: proves it is a real image, drops metadata, fixes the size.
  await sharp(buf).resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png({ compressionLevel: 9 }).toFile(`${out}/${key}.png`);
  console.log('ok', key);
}
if (missing.length) console.log('MISSING', missing.join(' '));
