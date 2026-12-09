// Renders a greeting card PNG: core SVG builder + resvg (proper Persian shaping).
import { initWasm, Resvg } from 'npm:@resvg/resvg-wasm@2.6.2';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { buildCardSvg, pickCard, type CardLayout } from './core/index.ts';
import { toBase64 } from './providers/types.ts';

let wasmReady: Promise<void> | null = null;
let fonts: Uint8Array[] | null = null;

async function ready() {
  wasmReady ??= initWasm(fetch('https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm'));
  await wasmReady;
  if (!fonts) {
    const base = Deno.env.get('APP_URL');
    if (!base) throw new Error('APP_URL is not set (fonts are served from the web app)');
    fonts = await Promise.all(
      ['Vazirmatn-Regular.ttf', 'Vazirmatn-Bold.ttf', 'Vazirmatn-Black.ttf', 'Lalezar-Regular.ttf'].map(async (f) => {
        const res = await fetch(`${base}/fonts/${f}`);
        if (!res.ok) throw new Error(`font ${f}: ${res.status}`);
        return new Uint8Array(await res.arrayBuffer());
      }),
    );
  }
}

export async function renderCardPng(
  admin: SupabaseClient,
  opts: { cardTemplateId: string | null; tone: string; month?: number | null; title: string; name: string; message: string; age: string; rtl: boolean },
): Promise<Uint8Array> {
  await ready();
  const cols = 'user_id, tone, month, background_path, width, height, layout';
  const { data: cards, error } = opts.cardTemplateId
    ? await admin.from('card_templates').select(cols).eq('is_active', true).eq('id', opts.cardTemplateId)
    : await admin.from('card_templates').select(cols).eq('is_active', true).is('user_id', null).order('created_at');
  if (error) throw error;
  const tpl = opts.cardTemplateId ? cards?.[0] : pickCard(cards ?? [], opts.tone, opts.name, opts.month);

  let backgroundHref: string | null = null;
  if (tpl?.background_path) {
    const { data: file } = await admin.storage.from('card-templates').download(tpl.background_path);
    if (file) backgroundHref = `data:${file.type || 'image/png'};base64,${toBase64(new Uint8Array(await file.arrayBuffer()))}`;
  }

  const svg = buildCardSvg({
    width: tpl?.width ?? 1080,
    height: tpl?.height ?? 1080,
    layout: (tpl?.layout as CardLayout) ?? { text: [{ bind: 'name', x: 540, y: 520, size: 88, color: '#111827', weight: 800 }, { bind: 'message', x: 540, y: 660, size: 40, color: '#374151', maxWidth: 880 }] },
    data: { name: opts.name, message: opts.message, age: opts.age, title: opts.title },
    backgroundHref,
    rtl: opts.rtl,
  });
  const resvg = new Resvg(svg, { font: { fontBuffers: fonts!, defaultFontFamily: 'Vazirmatn', loadSystemFonts: false } });
  return resvg.render().asPng();
}
