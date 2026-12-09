export type Locale = 'fa' | 'en';
export type Tone = 'friendly' | 'formal' | 'funny' | 'romantic';
export type Relation =
  | 'close_friend' | 'friend' | 'family' | 'partner' | 'colleague' | 'acquaintance' | 'other'
  | 'father' | 'mother' | 'spouse' | 'son' | 'daughter' | 'sibling';

/** The broad group a precise relation belongs to; greeting templates and tones are written per group. */
export const relationGroup = (r: Relation): Relation =>
  r === 'father' || r === 'mother' || r === 'son' || r === 'daughter' || r === 'sibling' ? 'family' : r === 'spouse' ? 'partner' : r;

export type TemplateVars = {
  name: string;
  nickname?: string | null;
  age?: number | null;
  sender?: string | null;
};

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const toPersianDigits = (s: string | number): string => String(s).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);

/** Arabic ي/ى/ك → Persian ی/ک (common in Excel exports); repeated ZWNJ and spaces collapsed, so names match in search. */
export const normalizePersian = (s: string): string =>
  s.replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/‌{2,}/g, '‌').replace(/\s+/g, ' ').trim();

/** Replaces {name} {nickname} {age} {sender}. Unknown placeholders are left as is. */
export function renderTemplate(body: string, vars: TemplateVars, locale: Locale = 'fa'): string {
  const age = vars.age == null ? '' : locale === 'fa' ? toPersianDigits(vars.age) : String(vars.age);
  const values: Record<string, string> = {
    name: vars.name,
    nickname: vars.nickname?.trim() || vars.name,
    age,
    sender: vars.sender ?? '',
  };
  return body
    .replace(/\{(name|nickname|age|sender)\}/g, (_, k: string) => values[k])
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export const templateNeedsAge = (body: string): boolean => body.includes('{age}');

export type TemplateRow = { id: string; locale: Locale; tone: Tone; relation: Relation | null; body: string; user_id: string | null };

/**
 * Picks a template for a contact: user's own first, then exact relation, then any relation.
 * Templates needing {age} are skipped when the age is unknown. `rand` is injectable for tests.
 */
export function pickTemplate(
  templates: TemplateRow[],
  want: { locale: Locale; tone: Tone; relation: Relation; hasAge: boolean },
  rand: () => number = Math.random,
): TemplateRow | null {
  const usable = templates.filter((t) => t.locale === want.locale && (want.hasAge || !templateNeedsAge(t.body)));
  const group = relationGroup(want.relation);
  const tiers = [
    // user templates written for the precise relation (e.g. "mother") beat the group's
    usable.filter((t) => t.tone === want.tone && t.relation === want.relation && t.user_id && group !== want.relation),
    usable.filter((t) => t.tone === want.tone && t.relation === group && t.user_id),
    usable.filter((t) => t.tone === want.tone && (t.relation === want.relation || t.relation === group)),
    usable.filter((t) => t.tone === want.tone && t.relation === null),
    usable.filter((t) => t.tone === want.tone),
    usable.filter((t) => t.tone === 'friendly'),
  ];
  const tier = tiers.find((t) => t.length > 0);
  return tier ? tier[Math.floor(rand() * tier.length)] : null;
}

/** Ready-to-send WhatsApp link (wa.me needs digits only, international format). */
export function whatsappLink(phone: string, text: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `98${digits.slice(1)}`; // shortcut: local numbers assumed Iranian; store E.164 to avoid
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
