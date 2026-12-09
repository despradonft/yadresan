// Run: npm run test:core   (node --experimental-strip-types --test)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addDays, birthdayInNativeYear, buildCardSvg, buildIcs, buildMomentIcs, nextOn, weekdayFromSaturday, gregorianToJalali, isJalaliLeap, isValidBirthDate, jalaliToGregorian,
  nextBirthday, normalizePersian, occasionsAhead, pickTemplate, planJobs, renderTemplate, toISODate, whatsappLink, zonedTimeToUtc, localDate,
  type TemplateRow, GREETINGS, pickCard, toneFor, normalizeIranMobile, formatIranMobile, OCCASIONS, reminderText, relationGroup,
} from './index.ts';

test('known Jalali <-> Gregorian pairs', () => {
  const pairs: [[number, number, number], [number, number, number]][] = [
    [[1403, 1, 1], [2024, 3, 20]],
    [[1404, 1, 1], [2025, 3, 21]],
    [[1403, 12, 30], [2025, 3, 20]],
    [[1357, 11, 22], [1979, 2, 11]],
    [[1399, 10, 11], [2020, 12, 31]],
    [[1379, 10, 12], [2001, 1, 1]],
  ];
  for (const [[jy, jm, jd], [gy, gm, gd]] of pairs) {
    assert.deepEqual(jalaliToGregorian({ y: jy, m: jm, d: jd }), { y: gy, m: gm, d: gd });
    assert.deepEqual(gregorianToJalali({ y: gy, m: gm, d: gd }), { y: jy, m: jm, d: jd });
  }
});

test('Jalali leap years', () => {
  assert.deepEqual([1395, 1399, 1403, 1408].map(isJalaliLeap), [true, true, true, true]);
  assert.deepEqual([1400, 1401, 1402, 1404].map(isJalaliLeap), [false, false, false, false]);
});

test('round-trip matches ICU Persian calendar for 1950–2100', () => {
  const icu = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
  let g = { y: 1950, m: 1, d: 1 };
  while (g.y <= 2100) {
    const j = gregorianToJalali(g);
    assert.deepEqual(jalaliToGregorian(j), g);
    const p = Object.fromEntries(icu.formatToParts(new Date(Date.UTC(g.y, g.m - 1, g.d))).map((x) => [x.type, x.value]));
    const icuY = Number(String(p.year ?? p.relatedYear).replace(/\D/g, ''));
    assert.deepEqual([j.y, j.m, j.d], [icuY, Number(p.month), Number(p.day)], `mismatch at ${toISODate(g)}`);
    g = addDays(g, 1);
  }
});

test('birth date validation', () => {
  assert.equal(isValidBirthDate({ calendar: 'jalali', year: null, month: 12, day: 30 }), true);
  assert.equal(isValidBirthDate({ calendar: 'jalali', year: 1402, month: 12, day: 30 }), false);
  assert.equal(isValidBirthDate({ calendar: 'jalali', year: 1403, month: 12, day: 30 }), true);
  assert.equal(isValidBirthDate({ calendar: 'jalali', year: null, month: 7, day: 31 }), false);
  assert.equal(isValidBirthDate({ calendar: 'gregorian', year: 2001, month: 2, day: 29 }), false);
  assert.equal(isValidBirthDate({ calendar: 'gregorian', year: 2000, month: 2, day: 29 }), true);
  assert.equal(isValidBirthDate({ calendar: 'gregorian', year: 2030, month: 1, day: 1 }, { y: 2026, m: 1, d: 1 }), false);
});

test('leap-day birthdays fall back in non-leap years', () => {
  assert.deepEqual(birthdayInNativeYear({ calendar: 'gregorian', year: 2000, month: 2, day: 29 }, 2027), { y: 2027, m: 2, d: 28 });
  // 1404 is not leap: Esfand 30 -> Esfand 29 = 2026-03-20
  assert.deepEqual(birthdayInNativeYear({ calendar: 'jalali', year: 1399, month: 12, day: 30 }, 1404), { y: 2026, m: 3, d: 20 });
});

test('nextBirthday: today, later this year, next year, age', () => {
  const b = { calendar: 'jalali' as const, year: 1370, month: 9, day: 14 }; // Azar 14
  const today = jalaliToGregorian({ y: 1405, m: 9, d: 14 });
  const n0 = nextBirthday(b, today);
  assert.equal(n0.daysUntil, 0);
  assert.equal(n0.age, 35);
  const n1 = nextBirthday(b, addDays(today, 1));
  assert.equal(n1.nativeYear, 1406);
  assert.equal(n1.age, 36);
  const g = nextBirthday({ calendar: 'gregorian', year: null, month: 12, day: 25 }, { y: 2026, m: 12, d: 5 });
  assert.deepEqual([g.daysUntil, g.age], [20, null]);
});

test('time zones', () => {
  assert.equal(zonedTimeToUtc({ y: 2026, m: 12, d: 5 }, '00:00', 'Asia/Tehran').toISOString(), '2026-12-04T20:30:00.000Z');
  assert.equal(zonedTimeToUtc({ y: 2026, m: 7, d: 1 }, '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  assert.equal(zonedTimeToUtc({ y: 2026, m: 1, d: 1 }, '09:00', 'America/New_York').toISOString(), '2026-01-01T14:00:00.000Z');
  // DST gap: 02:30 does not exist on 2026-03-08 in New York -> 03:30 EDT
  assert.equal(zonedTimeToUtc({ y: 2026, m: 3, d: 8 }, '02:30', 'America/New_York').toISOString(), '2026-03-08T07:30:00.000Z');
  assert.deepEqual(localDate(new Date('2026-12-04T21:00:00Z'), 'Asia/Tehran'), { y: 2026, m: 12, d: 5 });
});

test('template rendering and picking', () => {
  assert.equal(renderTemplate('{nickname} جان، {age} سالگیت مبارک', { name: 'سارا', age: 30 }), 'سارا جان، ۳۰ سالگیت مبارک');
  assert.equal(renderTemplate('Hi {name}, {age}', { name: 'Sam', age: null }, 'en'), 'Hi Sam,');
  const t = (id: string, tone: TemplateRow['tone'], relation: TemplateRow['relation'], body: string, user_id: string | null = null): TemplateRow =>
    ({ id, locale: 'fa', tone, relation, body, user_id });
  const all = [t('a', 'funny', null, 'x {age}'), t('b', 'funny', null, 'x'), t('c', 'funny', 'family', 'y'), t('d', 'friendly', null, 'z')];
  assert.equal(pickTemplate(all, { locale: 'fa', tone: 'funny', relation: 'family', hasAge: true }, () => 0)?.id, 'c');
  assert.equal(pickTemplate(all, { locale: 'fa', tone: 'funny', relation: 'friend', hasAge: false }, () => 0)?.id, 'b');
  assert.equal(pickTemplate(all, { locale: 'fa', tone: 'romantic', relation: 'partner', hasAge: false }, () => 0)?.id, 'd');
  assert.equal(whatsappLink('09121234567', 'سلام'), 'https://wa.me/989121234567?text=%D8%B3%D9%84%D8%A7%D9%85');
});

test('planJobs: reminders, overrides, events', () => {
  const tz = 'Asia/Tehran';
  const contact = { id: 'c1', birth: { calendar: 'gregorian' as const, year: 1990, month: 12, day: 7 }, is_archived: false };
  const rules = [
    { id: 'r7', contact_id: null, offset_days: 7, remind_time: '09:00', channels: ['web_push' as const], enabled: true },
    { id: 'r1', contact_id: null, offset_days: 1, remind_time: '09:00', channels: ['web_push' as const, 'email' as const], enabled: true },
  ];
  const now = new Date('2026-12-05T20:00:00Z'); // 23:30 Tehran on Dec 5
  const jobs = planJobs({ now, timezone: tz, contacts: [contact], rules });

  const r1 = jobs.filter((j) => j.source_id === 'r1');
  assert.equal(r1.length, 2); // Dec 6 09:00 Tehran, two channels
  assert.equal(r1[0].run_at.toISOString(), '2026-12-06T05:30:00.000Z');
  assert.equal(jobs.some((j) => j.source_id === 'r7'), false); // Nov 30, already past

  assert.equal(r1[0].occurrence_date, '2026-12-07');
  assert.equal(r1[0].age, 36);
  assert.equal(jobs.every((j) => j.source_type === 'reminder'), true); // the app never greets on the user's behalf

  // a contact-specific rule replaces defaults
  const own = [...rules, { id: 'rc', contact_id: 'c1', offset_days: 2, remind_time: '10:00', channels: ['email' as const], enabled: true }];
  const jobs2 = planJobs({ now: new Date('2026-12-04T12:00:00Z'), timezone: tz, contacts: [contact], rules: own });
  assert.deepEqual([...new Set(jobs2.map((j) => j.source_id))], ['rc']);

  assert.equal(planJobs({ now, timezone: tz, contacts: [{ ...contact, is_archived: true }], rules }).length, 0);

  // events on the birthday date: separate reminder jobs
  const events = [
    { id: 'e1', contact_id: 'c1', date: { calendar: 'gregorian' as const, year: 2016, month: 12, day: 7 } },
    { id: 'e2', contact_id: 'c1', date: { calendar: 'gregorian' as const, year: null, month: 12, day: 7 } },
  ];
  const withEv = planJobs({ now, timezone: tz, contacts: [contact], rules, events });
  const e1 = withEv.filter((j) => j.event_id === 'e1');
  assert.equal(e1.length, 2);
  assert.equal(e1[0].age, 10);
  assert.equal(withEv.find((j) => j.event_id === 'e2')!.age, null);
  assert.equal(withEv.filter((j) => j.event_id && j.source_type !== 'reminder').length, 0);
  assert.equal(withEv.filter((j) => j.event_id === null).length, jobs.length);
});

test('reminderText: events do not say birthday', async () => {
  const { reminderText } = await import('./index.ts');
  assert.equal(reminderText('fa', { name: 'نگار', daysBefore: 1, age: 5, event: { kind: 'anniversary', title: null } }).title, '💍 سالگرد ازدواج نگار فردا (۵ سال)');
  assert.equal(reminderText('fa', { name: 'علی', daysBefore: 0, age: null, event: { kind: 'custom', title: 'روز آشنایی' } }).title, '📌 روز آشنایی — علی امروز');
});

test('card svg escapes text and wraps', async () => {
  const { buildCardSvg, reminderText } = await import('./index.ts');
  const svg = buildCardSvg({
    width: 1080, height: 1080, rtl: true, backgroundHref: null,
    layout: { text: [{ bind: 'name', x: 540, y: 500, size: 80, color: '#fff' }, { bind: 'message', x: 540, y: 700, size: 40, color: 'red;evil', maxWidth: 400 }] },
    data: { name: '<سارا>', message: 'تولدت مبارک باشه عزیزم امیدوارم سال خوبی داشته باشی', age: '' },
  });
  assert.ok(svg.includes('&lt;سارا&gt;'));
  assert.ok(!svg.includes('red;evil'));
  assert.ok((svg.match(/<text /g) ?? []).length > 2);
  // lines: a long name shrinks onto one line instead of wrapping into the message below it.
  const fit = buildCardSvg({
    width: 1080, height: 1350, rtl: true, backgroundHref: null,
    layout: { text: [{ bind: 'name', x: 540, y: 500, size: 120, color: '#000', maxWidth: 860, lines: 1 }] },
    data: { name: 'محمدحسین رضایی‌نژاد', message: '', age: '' },
  });
  assert.equal((fit.match(/<text /g) ?? []).length, 1);
  assert.ok(Number(fit.match(/font-size="(\d+)"/)![1]) < 120);
  // badge: a circle behind the age only when the age is known
  const badged = (age: string) => buildCardSvg({ width: 1080, height: 1350, rtl: true, backgroundHref: null, layout: { text: [{ bind: 'age', x: 900, y: 700, size: 80, color: '#fff', badge: '#c00' }] }, data: { name: '', message: '', age } });
  assert.ok(badged('۳۳').includes('<circle'));
  assert.ok(!badged('').includes('<circle'));
  assert.equal(reminderText('fa', { name: 'سارا', daysBefore: 7, age: 30 }).title, '🎂 تولد سارا ۷ روز دیگر (۳۰ سالگی)');
});

test('normalizePersian: Arabic letters and spacing', () => {
  assert.equal(normalizePersian('  علي   كريمي '), 'علی کریمی');
  assert.equal(normalizePersian('موسى'), 'موسی');
});

test('occasionsAhead: solar, lunar, gregorian and Chaharshanbe Suri', () => {
  const all = occasionsAhead({ y: 2024, m: 12, d: 1 }, 120);
  const on = (key: string) => all.filter((x) => x.occasion.key === key).map((x) => toISODate(x.date));
  assert.deepEqual(on('yalda'), ['2024-12-20']);       // 30 Azar 1403
  assert.deepEqual(on('christmas'), ['2024-12-25']);
  assert.deepEqual(on('mother'), ['2024-12-21']);      // Iran: 1 Dey 1403
  assert.deepEqual(on('father'), ['2025-01-13']);      // Iran: 24 Dey 1403
  assert.deepEqual(on('engineer'), ['2025-02-23']);    // 5 Esfand 1403
  assert.equal(all[0].daysUntil >= 0, true);
  const suri = occasionsAhead({ y: 2025, m: 3, d: 1 }, 30).find((x) => x.occasion.key === 'chaharshanbe');
  assert.equal(suri && toISODate(suri.date), '2025-03-18'); // Tuesday 28 Esfand 1403
  assert.deepEqual(on('nowruz'), ['2025-03-21']);      // 1 Farvardin 1404
});

test('smsParts: Persian uses 70/67, Latin 160/153', async () => {
  const { smsParts } = await import('./index.ts');
  assert.equal(smsParts(''), 0);
  assert.equal(smsParts('a'.repeat(160)), 1);
  assert.equal(smsParts('a'.repeat(161)), 2);
  assert.equal(smsParts('س'.repeat(70)), 1);
  assert.equal(smsParts('س'.repeat(71)), 2);
  assert.equal(smsParts('Hi 🎂'), 1);
});

test('greeting library: valid placeholders, formal for colleagues', () => {
  for (const g of GREETINGS) assert.deepEqual(g.body.match(/\{\w+\}/g)?.filter((p) => !['{name}', '{nickname}', '{age}', '{sender}'].includes(p)) ?? [], [], g.body);
  assert.equal(toneFor('colleague', null), 'formal');
  assert.equal(toneFor('colleague', 'funny'), 'funny');
  assert.equal(toneFor('friend', null), 'friendly');
  assert.ok(GREETINGS.filter((g) => g.locale === 'fa' && g.relation === 'colleague').every((g) => g.tone === 'formal'));
});

test('pickCard: tone match, stable per key, fallback', () => {
  const cards = [{ id: 'a', user_id: null, tone: 'friendly' }, { id: 'b', user_id: null, tone: 'formal' }, { id: 'c', user_id: null, tone: 'formal' }, { id: 'u', user_id: 'x', tone: 'formal' }];
  assert.ok(['b', 'c'].includes(pickCard(cards, 'formal', 'Ali')!.id));
  assert.equal(pickCard(cards, 'formal', 'Ali'), pickCard(cards, 'formal', 'Ali'));
  assert.equal(pickCard(cards, 'romantic', 'x')!.id, 'a');
  assert.equal(pickCard([], 'formal', 'x'), null);
  const withMonths = [...cards, { id: 'm1', user_id: null, tone: 'friendly', month: 1 }, { id: 'm9', user_id: null, tone: 'friendly', month: 9 }];
  assert.equal(pickCard(withMonths, 'friendly', 'x', 9)!.id, 'm9', 'friendly birthday in Azar gets the Azar card');
  assert.ok(['b', 'c'].includes(pickCard(withMonths, 'formal', 'Ali', 9)!.id), 'formal keeps formal cards');
  assert.ok(!pickCard(withMonths, 'friendly', 'x', null)!.id.startsWith('m'), 'month cards only for their month');
});

test('normalizeIranMobile', () => {
  for (const v of ['09121234567', '9121234567', '+989121234567', '00989121234567', '989121234567', '۰۹۱۲ ۱۲۳ ۴۵۶۷', '0912-123-4567']) assert.equal(normalizeIranMobile(v), '+989121234567', v);
  for (const v of ['02112345678', '0912123456', '091212345678', '+14155550123', 'abc', '']) assert.equal(normalizeIranMobile(v), null, v);
  assert.equal(formatIranMobile('+989121234567'), '0912 123 4567');
});

test('ancient Iranian festivals on their Jalali dates', () => {
  // 1403 Jalali: Mehregan 10 Mehr = 2024-10-01, Sadeh 10 Bahman = 2025-01-29, Tirgan 10 Tir = 2024-06-30
  const year = occasionsAhead({ y: 2024, m: 3, d: 20 }, 366);
  const at = (k: string) => year.find((x) => x.occasion.key === k)?.date;
  assert.deepEqual(at('mehregan'), { y: 2024, m: 10, d: 1 });
  assert.deepEqual(at('sadeh'), { y: 2025, m: 1, d: 29 });
  assert.deepEqual(at('tirgan'), { y: 2024, m: 6, d: 30 });
  assert.equal(new Set(year.map((x) => x.occasion.key)).size >= 11, true);
});

test('relation and occupation days: reminders for the right contacts only', () => {
  const tz = 'Asia/Tehran';
  const rules = [{ id: 'r', contact_id: null, offset_days: 0, remind_time: '09:00', channels: ['web_push' as const], enabled: true }];
  const birth = { calendar: 'jalali' as const, year: 1370, month: 6, day: 1 };
  // 12 Ordibehesht 1405 (teachers' day) = 2026-05-02
  const now = new Date('2026-05-01T12:00:00Z');
  const teacher = { id: 't', birth, is_archived: false, relation: 'colleague' as const, occupation: 'teacher' };
  const other = { id: 'o', birth, is_archived: false, relation: 'colleague' as const, occupation: 'doctor' };
  const jobs = planJobs({ now, timezone: tz, contacts: [teacher, other], rules });
  const tj = jobs.filter((j) => j.occasion_key === 'teacher');
  assert.equal(tj.length, 1);
  assert.equal(tj[0].contact_id, 't');
  assert.equal(tj[0].occurrence_date, '2026-05-02');

  // Women's day (20 Jumada II 1448 ≈ 2026-11-30/12-01) reaches mothers and wives, not husbands.
  const nov = new Date('2026-11-27T12:00:00Z');
  const wife = { id: 'w', birth, is_archived: false, relation: 'spouse' as const, gender: 'female' };
  const husband = { id: 'h', birth, is_archived: false, relation: 'spouse' as const, gender: 'male' };
  const wj = planJobs({ now: nov, timezone: tz, contacts: [wife, husband], rules, horizonHours: 24 * 6 }).filter((j) => j.occasion_key === 'mother');
  assert.deepEqual([...new Set(wj.map((j) => j.contact_id))], ['w']);

  const t = reminderText('fa', { name: 'علی', daysBefore: 0, age: null, occasion: OCCASIONS.find((o) => o.key === 'teacher') });
  assert.match(t.title, /روز معلم — علی، امروز/);
});

test('precise relations fall back to their group for tone and templates', () => {
  assert.equal(relationGroup('mother'), 'family');
  assert.equal(relationGroup('spouse'), 'partner');
  assert.equal(toneFor('spouse', null), 'romantic');
  const rows = [{ id: '1', locale: 'fa' as const, tone: 'friendly' as const, relation: 'family' as const, body: 'خانواده', user_id: null }];
  assert.equal(pickTemplate(rows, { locale: 'fa', tone: 'friendly', relation: 'father', hasAge: false })?.id, '1');
});

test('ics: all-day event, escaped text, lines folded at 75 bytes without splitting a letter', () => {
  const long = 'تولد ' + 'خیلی‌خیلی '.repeat(12) + 'علی, رضا; تست';
  const ics = buildIcs('تولدها', [{ uid: 'a-1404@x', date: { y: 2026, m: 12, d: 31 }, summary: long }], new Date('2026-01-01T00:00:00Z'));
  assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n/);
  for (const l of ics.split('\r\n')) assert.ok(new TextEncoder().encode(l).length <= 75, l);
  assert.ok(!ics.includes('�'));
  const unfolded = ics.replace(/\r\n /g, '');
  assert.ok(unfolded.includes('SUMMARY:' + long.replace(',', '\\,').replace(';', '\\;')));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('card svg: shadow filter, scrim and stickers only when asked, stickers drawn last', () => {
  const base = { width: 1080, height: 1350, backgroundHref: null, rtl: true };
  const plain = buildCardSvg({ ...base, layout: { text: [{ bind: 'name', x: 540, y: 500, size: 90, color: '#fff' }] }, data: { name: 'سارا', message: '', age: '' } });
  assert.ok(!plain.includes('filter') && !plain.includes('id="sc"') && !plain.includes('<image'));
  const svg = buildCardSvg({
    ...base,
    layout: { scrim: true, text: [{ bind: 'name', x: 540, y: 500, size: 90, color: '#fff', shadow: true }] },
    data: { name: 'سارا', message: '', age: '', stickers: [{ href: '/stickers/crown.svg', x: 100, y: 120, size: 200, rot: 15 }] },
  });
  assert.match(svg, /<text filter="url\(#ts\)"/);
  assert.match(svg, /id="sc"/);
  assert.match(svg, /<image href="\/stickers\/crown.svg" x="-100" y="-100" width="200" height="200" transform="translate\(100 120\) rotate\(15\)"\/><\/svg>$/);
});

test('card svg: background filter only for known names', () => {
  const base = { width: 100, height: 100, backgroundHref: '/bg.png', rtl: true, data: { name: '', message: '', age: '' } };
  assert.match(buildCardSvg({ ...base, layout: { bgFilter: 'mono' } }), /<filter id="bf"[^>]*><feColorMatrix type="saturate" values="0"\/><\/filter><\/defs><image href="\/bg.png"[^>]* filter="url\(#bf\)"\/>/);
  assert.ok(!buildCardSvg({ ...base, layout: { bgFilter: 'x' as never } }).includes('filter'));
});

test("card svg: backgroundHref '' draws no background (text layer over an <img>)", () => {
  const svg = buildCardSvg({ width: 100, height: 100, backgroundHref: '', rtl: true, layout: {}, data: { name: '', message: '', age: '' } });
  assert.ok(!svg.includes('<image') && !svg.includes('<rect'));
});

test('card text wraps into even lines, not a lone last word', async () => {
  const { wrapText } = await import('./cards/svg.ts');
  const text = 'تولدت مبارک؛ بهترین‌ها را برایت آرزو می‌کنم';
  const greedyLast = 'آرزو می‌کنم'; // plain greedy wrap at this width leaves only this on line two
  const lines = wrapText(text, 38, 700);
  assert.equal(lines.length, 2);
  assert.notEqual(lines[1], greedyLast);
  assert.ok(Math.abs(lines[0].length - lines[1].length) <= 12, lines.join(' | '));
  assert.equal(lines.join(' '), text);
  assert.deepEqual(wrapText('کوتاه', 38, 700), ['کوتاه']);
});

test('card svg: die-cut sticker outline only on stickers that ask for it', () => {
  const base = { width: 1080, height: 1350, layout: {}, backgroundHref: '', rtl: true };
  const k = { href: '/s.png', x: 100, y: 100, size: 200 };
  const plain = buildCardSvg({ ...base, data: { name: '', message: '', age: '', stickers: [k] } });
  assert.ok(!plain.includes('id="dc"'));
  const cut = buildCardSvg({ ...base, data: { name: '', message: '', age: '', stickers: [k, { ...k, outline: true }] } });
  assert.equal(cut.match(/filter="url\(#dc\)"/g)?.length, 1);
  assert.ok(cut.includes('<filter id="dc"'));
});

test('card svg: lettering sticker draws each line with edge, extrusion and face, escaped', () => {
  const svg = buildCardSvg({ width: 1080, height: 1350, layout: {}, backgroundHref: '', rtl: true,
    data: { name: '', message: '', age: '', stickers: [{ href: '', text: 'تولدت\nمبارک <3', palette: 'gold', x: 540, y: 300, size: 600, outline: true }] } });
  assert.ok(svg.includes('id="lg-pop-gold"'));
  assert.equal(svg.match(/>تولدت</g)?.length, 4); // shadow, white edge, extrusion, face
  assert.ok(svg.includes('مبارک &lt;3'));
  assert.ok(!svg.includes('<image')); // no image for a text sticker
  const bare = buildCardSvg({ width: 1080, height: 1350, layout: {}, backgroundHref: '', rtl: true,
    data: { name: '', message: '', age: '', stickers: [{ href: '', text: 'هی', x: 1, y: 1, size: 200, outline: false }] } });
  assert.equal(bare.match(/>هی</g)?.length, 2);
});

test('card svg: lettering looks (foil, neon, ribbon); unknown look falls back to pop', () => {
  const one = (look: string, text = 'تولدت\nمبارک') => buildCardSvg({ width: 1080, height: 1350, layout: {}, backgroundHref: '', rtl: true,
    data: { name: '', message: '', age: '', stickers: [{ href: '', text, palette: 'gold', look: look as 'pop', x: 540, y: 300, size: 600 }] } });
  assert.ok(one('foil').includes('id="lg-foil-gold"'));
  const neon = one('neon');
  assert.ok(neon.includes('<filter id="lg-neon-gold"') && neon.includes('<rect'));
  const ribbon = one('ribbon');
  assert.ok(ribbon.includes('>تولدت مبارک<')); // a ribbon is one line
  assert.ok(!ribbon.includes('>تولدت<'));
  assert.ok(one('sparkly').includes('id="lg-pop-gold"'));
});

test('wall opening ics: timed UTC start, alarm at start, escaped summary', () => {
  const ics = buildMomentIcs({ uid: 'w1@x', at: new Date('2026-12-08T17:00:00Z'), summary: 'دیوار سارا, باز شد; ببین', url: 'https://x.ir/w/abc' }, new Date('2026-12-07T00:00:00Z'));
  assert.match(ics, /\r\nDTSTART:20261208T170000Z\r\n/);
  assert.match(ics, /TRIGGER:PT0M/);
  assert.ok(ics.includes(String.raw`SUMMARY:دیوار سارا\, باز شد\; ببین`));
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});

test('invite date: next Jalali m/d from today, clamped, with its weekday', () => {
  const today = { y: 2026, m: 12, d: 8 }; // 17 Azar 1405
  assert.deepEqual(nextOn('jalali', today, 9, 20), { y: 1405, m: 9, d: 20 });
  assert.deepEqual(nextOn('jalali', today, 9, 17), { y: 1405, m: 9, d: 17 }); // today counts
  assert.deepEqual(nextOn('jalali', today, 9, 16), { y: 1406, m: 9, d: 16 }); // passed: next year
  assert.deepEqual(nextOn('jalali', today, 12, 30).d, 29); // 1405 is not a leap year: Esfand ends on 29
  assert.deepEqual(nextOn('gregorian', today, 2, 30), { y: 2027, m: 2, d: 28 });
  assert.equal(weekdayFromSaturday('jalali', { y: 1405, m: 9, d: 17 }), 3); // Tuesday 8 Dec 2026
  assert.equal(weekdayFromSaturday('gregorian', { y: 2026, m: 12, d: 12 }), 0); // a Saturday
});

test('wrapText keeps typed line breaks and drops empty lines', async () => {
  const { wrapText } = await import('./cards/svg.ts');
  assert.deepEqual(wrapText('جمعه ۲۷ آذر\n\nکافه باغ', 38, 700), ['جمعه ۲۷ آذر', 'کافه باغ']);
  assert.deepEqual(wrapText('a\nb', 38), ['a', 'b']);
});

test('planJobs: personal dates use default rules, one-off dates happen once', () => {
  const tz = 'Asia/Tehran';
  const rules = [{ id: 'r1', contact_id: null, offset_days: 1, remind_time: '09:00', channels: ['web_push' as const], enabled: true }];
  const now = new Date('2026-12-05T20:00:00Z'); // Dec 5 Tehran: reminders for Dec 7 are due Dec 6
  const yearly = { id: 'p1', contact_id: null, date: { calendar: 'gregorian' as const, year: 2020, month: 12, day: 7 } };
  const jobs = planJobs({ now, timezone: tz, contacts: [], rules, events: [yearly] });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].contact_id, null);
  assert.equal(jobs[0].age, 6);
  // 16 Azar 1405 = Dec 7 2026, a one-off expiry: planned now, but not for the same day next year
  const expiry = { id: 'p2', contact_id: null, once: true, date: { calendar: 'jalali' as const, year: 1405, month: 9, day: 16 } };
  assert.equal(planJobs({ now, timezone: tz, contacts: [], rules, events: [expiry] }).length, 1);
  const nextYear = new Date('2027-12-05T20:00:00Z');
  assert.equal(planJobs({ now: nextYear, timezone: tz, contacts: [], rules, events: [expiry] }).length, 0);
  assert.equal(planJobs({ now: nextYear, timezone: tz, contacts: [], rules, events: [yearly] }).length, 1);
});

test('planJobs: a one-off date also warns 30 days ahead, keyed on the event', () => {
  const tz = 'Asia/Tehran';
  const rules = [
    { id: 'r1', contact_id: null, offset_days: 0, remind_time: '09:00', channels: ['web_push' as const], enabled: true },
    { id: 'r2', contact_id: null, offset_days: 1, remind_time: '20:00', channels: ['telegram' as const], enabled: true },
  ];
  const expiry = { id: 'e1', contact_id: null, once: true, date: { calendar: 'gregorian' as const, year: 2027, month: 1, day: 31 } };
  // Jan 1 2027 Tehran: the 30-day warning is due today at 09:00, on both channels
  const jobs = planJobs({ now: new Date('2027-01-01T05:00:00Z'), timezone: tz, contacts: [], rules, events: [expiry], horizonHours: 24 });
  assert.deepEqual(jobs.map((j) => [j.source_id, j.channel, j.days_before, j.occurrence_date]).sort(), [
    ['e1', 'telegram', 30, '2027-01-31'], ['e1', 'web_push', 30, '2027-01-31'],
  ]);
  // a yearly date gets no early warning
  const yearly = { ...expiry, once: false };
  assert.equal(planJobs({ now: new Date('2027-01-01T05:00:00Z'), timezone: tz, contacts: [], rules, events: [yearly], horizonHours: 24 }).length, 0);
});

test('reminderText: personal dates and memorials', async () => {
  const { reminderText } = await import('./index.ts');
  const memorial = reminderText('fa', { name: '', daysBefore: 1, age: 3, event: { kind: 'memorial', title: 'پدربزرگ', personal: true } });
  assert.equal(memorial.title, '🕯️ سالگرد درگذشت پدربزرگ فردا (۳ سال)');
  assert.ok(!/تبریک|🎂|🎉/.test(memorial.title + memorial.body));
  const contactMemorial = reminderText('fa', { name: 'علی', daysBefore: 0, age: null, event: { kind: 'memorial', title: null } });
  assert.ok(!/تبریک/.test(contactMemorial.title + contactMemorial.body));
  assert.equal(reminderText('fa', { name: '', daysBefore: 7, age: null, event: { kind: 'expiry', title: 'کارت ملت', personal: true } }).title, '💳 انقضای کارت ملت ۷ روز دیگر');
});

test('phoneJobs: notification-channel jobs only, earliest first, stable unique ids, capped', async () => {
  const { phoneJobs, noticeId } = await import('./scheduling/phone.ts');
  const tz = 'Asia/Tehran';
  const rules = [
    { id: 'r1', contact_id: null, offset_days: 0, remind_time: '09:00', channels: ['web_push' as const, 'email' as const], enabled: true },
    { id: 'r2', contact_id: null, offset_days: 7, remind_time: '09:00', channels: ['web_push' as const], enabled: true },
  ];
  const contacts = Array.from({ length: 40 }, (_, i) => ({
    id: `c${i}`, is_archived: false, birth: { calendar: 'gregorian' as const, year: 1990, month: (i % 12) + 1, day: (i % 27) + 1 },
  }));
  const input = { now: new Date('2027-01-01T00:00:00Z'), timezone: tz, contacts, rules, horizonHours: 366 * 24, graceMinutes: 0 };
  const all = planJobs(input);
  const picked = phoneJobs(all, 30);
  assert.equal(picked.length, 30);
  assert.ok(picked.every((j) => j.channel === 'web_push'));
  assert.ok(picked.every((j, i) => i === 0 || picked[i - 1].run_at <= j.run_at));
  // ids: unique across the whole plan, positive Java ints, and the same on the next run
  const ids = phoneJobs(all, 1000).map((j) => j.notice_id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every((id) => id > 0 && id <= 0x7fffffff));
  assert.deepEqual(phoneJobs(planJobs(input), 30).map((j) => j.notice_id), picked.map((j) => j.notice_id));
  assert.notEqual(noticeId({ ...picked[0], days_before: 1 }), picked[0].notice_id);
});

test('planJobs: a one-year horizon (Android phone alarms) covers every birthday once per rule', () => {
  const tz = 'Asia/Tehran';
  const rules = [
    { id: 'r60', contact_id: null, offset_days: 60, remind_time: '09:00', channels: ['web_push' as const], enabled: true },
    { id: 'r0', contact_id: null, offset_days: 0, remind_time: '08:00', channels: ['web_push' as const], enabled: true },
  ];
  const now = new Date('2026-12-08T10:00:00Z');
  const g = (id: string, month: number, day: number) => ({ id, birth: { calendar: 'gregorian' as const, year: null, month, day }, is_archived: false });
  const contacts = [
    g('yesterday', 12, 7), // just passed: next one is ~364 days out
    g('far', 10, 15), // ~311 days out
    g('newyear', 1, 2), // across the year boundary, its 60-day reminder already past
    { id: 'jalali', birth: { calendar: 'jalali' as const, year: null, month: 9, day: 16 }, is_archived: false }, // 1405-09-16 = yesterday
  ];
  const jobs = planJobs({ now, timezone: tz, contacts, rules, horizonHours: 366 * 24, graceMinutes: 0 });
  const of = (c: string, r: string) => jobs.filter((j) => j.contact_id === c && j.source_id === r).map((j) => j.occurrence_date);
  assert.deepEqual(of('yesterday', 'r0'), ['2027-12-07']);
  assert.deepEqual(of('yesterday', 'r60'), ['2027-12-07']);
  assert.deepEqual(of('far', 'r0'), ['2027-10-15']);
  assert.deepEqual(of('far', 'r60'), ['2027-10-15']);
  assert.deepEqual(of('newyear', 'r0'), ['2027-01-02']);
  assert.deepEqual(of('newyear', 'r60'), ['2028-01-02']); // 2027's was due Nov 3, 2026; 2028's is due Nov 3, 2027
  assert.equal(of('jalali', 'r0').length, 1); // next Azar 16, ~a year out
  assert.equal(jobs.every((j) => j.run_at.getTime() >= now.getTime() && j.run_at.getTime() <= now.getTime() + 366 * 864e5), true);
});
