// Copies the few Fluent Emoji (MIT) illustrations the UI uses into public/, so the 9 MB package never reaches the bundle.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { icons, width = 32, height = 32 } = createRequire(import.meta.url)('@iconify-json/fluent-emoji-flat/icons.json');
for (const name of ['birthday-cake', 'balloon', 'party-popper', 'wrapped-gift', 'confetti-ball']) {
  const i = icons[name];
  if (!i) throw new Error(`missing icon ${name}`);
  writeFileSync(`public/illustrations/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${i.width ?? width} ${i.height ?? height}">${i.body}</svg>`);
}
console.log('illustrations written');
