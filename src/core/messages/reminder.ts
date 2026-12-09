import { toPersianDigits, type Locale } from '../templates/render.ts';
import type { Occasion } from '../occasions/iran.ts';

/** Notification text sent to the USER about an upcoming birthday. */
export function reminderText(
  locale: Locale,
  p: { name: string; daysBefore: number; age: number | null; giftIdeas?: string | null; event?: { kind: 'anniversary' | 'first_meet' | 'memorial' | 'expiry' | 'custom'; title: string | null; personal?: boolean } | null; occasion?: Occasion | null },
): { title: string; body: string } {
  const fa = locale === 'fa';
  const n = (x: number) => (fa ? toPersianDigits(x) : String(x));
  const when = fa
    ? p.daysBefore === 0 ? 'امروز' : p.daysBefore === 1 ? 'فردا' : `${n(p.daysBefore)} روز دیگر`
    : p.daysBefore === 0 ? 'today' : p.daysBefore === 1 ? 'tomorrow' : `in ${p.daysBefore} days`;
  const oc = p.occasion;
  if (oc) {
    // e.g. "🍎 روز معلم — علی رضایی، امروز"; the body is a ready greeting to send them
    const title = fa ? `${oc.emoji} ${oc.fa} — ${p.name}، ${when}` : `${oc.emoji} ${oc.en} — ${p.name}, ${when}`;
    return { title, body: fa ? `پیشنهاد پیام: ${oc.greetingFa}` : `Suggested message: ${oc.greetingEn}` };
  }
  const ev = p.event;
  const years = p.age == null || p.age < 1 ? '' : fa ? ` (${n(p.age)} سال)` : ` (${p.age} years)`;
  if (ev?.personal) {
    // the user's own date: no contact name, the title says what it is
    const label = ev.title?.trim();
    switch (ev.kind) {
      case 'anniversary':
        return { title: fa ? `💍 ${label || 'سالگرد ازدواجت'} ${when}${years}` : `💍 ${label || 'Your wedding anniversary'} ${when}${years}`, body: fa ? 'یه سورپرایز کوچیک یادت نره 💐' : "Don't forget a little surprise 💐" };
      case 'first_meet':
        return { title: fa ? `💞 ${label || 'سالگرد آشنایی'} ${when}${years}` : `💞 ${label || 'The day you met'} ${when}${years}`, body: fa ? 'روز قشنگیه؛ یه پیام دل‌گرم‌کننده بفرست' : 'A lovely day to send a warm message' };
      case 'memorial':
        return { title: fa ? `🕯️ سالگرد درگذشت ${label} ${when}${years}` : `🕯️ ${label}: anniversary of passing ${when}${years}`, body: fa ? 'یادش گرامی.' : 'In loving memory.' };
      case 'expiry':
        return { title: fa ? `💳 انقضای ${label} ${when}` : `💳 ${label} expires ${when}`, body: fa ? 'برای تمدید اقدام کن.' : 'Time to renew it.' };
      default:
        return { title: `📌 ${label} ${when}`, body: fa ? 'یادت نره!' : "Don't forget!" };
    }
  }
  if (ev?.kind === 'anniversary') {
    const title = fa ? `💍 سالگرد ازدواج ${p.name} ${when}${years}` : `💍 ${p.name}'s anniversary is ${when}${years}`;
    return { title, body: fa ? 'یادت نره تبریک بگی!' : "Don't forget to congratulate them!" };
  }
  if (ev?.kind === 'first_meet') {
    const title = fa ? `💞 سالگرد آشنایی با ${p.name} ${when}${years}` : `💞 The day you met ${p.name} is ${when}${years}`;
    return { title, body: fa ? 'یه پیام قشنگ بفرست 💌' : 'Send them something sweet 💌' };
  }
  if (ev?.kind === 'memorial') {
    const title = fa ? `🕯️ سالگرد درگذشت ${p.name} ${when}${years}` : `🕯️ Anniversary of ${p.name}'s passing ${when}${years}`;
    return { title, body: fa ? 'یادش گرامی.' : 'In loving memory.' };
  }
  if (ev) {
    const label = ev.title ?? (fa ? 'مناسبت' : 'Occasion');
    return { title: fa ? `📌 ${label} — ${p.name} ${when}` : `📌 ${label} — ${p.name} ${when}`, body: fa ? 'یادت نره!' : "Don't forget!" };
  }
  const age = p.age == null ? '' : fa ? ` (${n(p.age)} سالگی)` : ` (turning ${p.age})`;
  const title = fa ? `🎂 تولد ${p.name} ${when}${age}` : `🎂 ${p.name}'s birthday is ${when}${age}`;
  const gift = p.giftIdeas?.trim();
  const body = gift
    ? (fa ? `ایده‌های کادو: ${gift}` : `Gift ideas: ${gift}`).slice(0, 300)
    : fa ? (p.daysBefore >= 3 ? 'وقت خرید کادو است 🎁' : 'یادت نره تبریک بگی!') : p.daysBefore >= 3 ? 'Time to get a gift 🎁' : "Don't forget to say happy birthday!";
  return { title, body };
}