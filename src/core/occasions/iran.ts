// Calendar occasions worth a greeting. Solar (Jalali) and Gregorian dates are exact;
// lunar ones use Intl's Umm al-Qura calendar, which can differ by a day from Iran's moon-sighting dates.
import { gregorianToJalali, type YMD } from '../calendar/jalali.ts';
import { addDays, diffDays } from '../calendar/gregorian.ts';
import type { Relation } from '../templates/render.ts';
import type { Occupation } from './people.ts';
import { ageAt } from '../birthday/next-occurrence.ts';
import type { BirthDate } from '../calendar/birth-date.ts';

export type OccasionKind = 'solar' | 'lunar' | 'gregorian';
export type Occasion = {
  key: string;
  kind: OccasionKind;
  month: number;
  day: number;
  emoji: string;
  fa: string;
  en: string;
  /** Short greeting to share; {sender} is not used so it can go to anyone. */
  greetingFa: string;
  greetingEn: string;
  /** Contacts this day is about (any entry matching is enough); they get a reminder like a birthday. */
  for?: Audience[];
  /** Only shown when one of the user's contacts matches `for` (job days nobody else cares about). */
  personal?: boolean;
};
export type Audience = { relation?: Relation; occupation?: Occupation; gender?: 'male' | 'female'; maxAge?: number };
export type AudienceContact = { relation: Relation; occupation?: string | null; gender?: string | null; age?: number | null };

export const fitsAudience = (oc: Occasion, c: AudienceContact): boolean =>
  !!oc.for?.some((a) =>
    (a.relation === undefined || a.relation === c.relation) && (a.occupation === undefined || a.occupation === c.occupation)
    && (a.gender === undefined || a.gender === c.gender) && (a.maxAge === undefined || (c.age != null && c.age <= a.maxAge))
    && (a.relation !== undefined || a.occupation !== undefined));

const o = (key: string, kind: OccasionKind, month: number, day: number, emoji: string, fa: string, en: string, greetingFa: string, greetingEn: string): Occasion =>
  ({ key, kind, month, day, emoji, fa, en, greetingFa, greetingEn });

export const OCCASIONS: Occasion[] = [
  o('nowruz', 'solar', 1, 1, '🌱', 'عید نوروز', 'Nowruz', 'نوروزتان پیروز! سال نو مبارک، امیدوارم سالی پر از شادی و سلامتی داشته باشید 🌱', 'Happy Nowruz! Wishing you a joyful and healthy new year 🌱'),
  o('sizdah', 'solar', 1, 13, '🌳', 'روز طبیعت (سیزده‌بدر)', 'Nature Day (Sizdah Bedar)', 'روز طبیعت مبارک! سیزده‌تان به در و سالتان سبز 🌳', 'Happy Nature Day! 🌳'),
  o('saadi', 'solar', 2, 1, '📜', 'روز بزرگداشت سعدی', 'Saadi Day', 'روز بزرگداشت سعدی گرامی باد 📜', 'Celebrating Saadi Day 📜'),
  o('teacher', 'solar', 2, 12, '🍎', 'روز معلم', "Teachers' Day", 'روز معلم مبارک! ممنون بابت همه چیزهایی که یادمان دادید 🍎', "Happy Teachers' Day! Thank you for everything you taught us 🍎"),
  o('ferdowsi', 'solar', 2, 25, '📖', 'روز پاسداشت زبان فارسی (فردوسی)', 'Ferdowsi Day', 'روز پاسداشت زبان فارسی و بزرگداشت فردوسی گرامی باد 📖', 'Celebrating Ferdowsi and the Persian language 📖'),
  o('khayyam', 'solar', 2, 28, '🍷', 'روز بزرگداشت خیام', 'Khayyam Day', 'روز بزرگداشت خیام گرامی باد ✨', 'Celebrating Khayyam Day ✨'),
  o('journalist', 'solar', 5, 17, '📰', 'روز خبرنگار', "Journalists' Day", 'روز خبرنگار مبارک! قلمتان همیشه پررنگ 📰', "Happy Journalists' Day 📰"),
  o('doctor', 'solar', 6, 1, '🩺', 'روز پزشک', "Doctors' Day", 'روز پزشک مبارک! ممنون بابت همه زحماتتان 🩺', "Happy Doctors' Day! Thank you for your care 🩺"),
  o('pharmacist', 'solar', 6, 5, '💊', 'روز داروساز', "Pharmacists' Day", 'روز داروساز مبارک 💊', "Happy Pharmacists' Day 💊"),
  o('poetry', 'solar', 6, 27, '🖋️', 'روز شعر و ادب فارسی', 'Persian Poetry Day', 'روز شعر و ادب فارسی گرامی باد 🖋️', 'Happy Persian Poetry Day 🖋️'),
  o('firefighter', 'solar', 7, 7, '🚒', 'روز آتش‌نشانی', 'Firefighters\' Day', 'روز آتش‌نشان مبارک! ممنون بابت شجاعتتان 🚒', "Happy Firefighters' Day 🚒"),
  o('rumi', 'solar', 7, 8, '💫', 'روز بزرگداشت مولوی', 'Rumi Day', 'روز بزرگداشت مولانا گرامی باد 💫', 'Celebrating Rumi Day 💫'),
  o('hafez', 'solar', 7, 20, '🌹', 'روز بزرگداشت حافظ', 'Hafez Day', 'روز بزرگداشت حافظ گرامی باد؛ فالتان نیک 🌹', 'Celebrating Hafez Day 🌹'),
  o('book', 'solar', 8, 24, '📚', 'روز کتاب و کتابخوانی', 'Book Day', 'روز کتاب مبارک 📚', 'Happy Book Day 📚'),
  o('student', 'solar', 9, 16, '🎓', 'روز دانشجو', "Students' Day", 'روز دانشجو مبارک! 🎓', "Happy Students' Day 🎓"),
  o('yalda', 'solar', 9, 30, '🍉', 'شب یلدا', 'Yalda Night', 'یلدایتان مبارک! بلندترین شب سال پر از گرما و شادی 🍉', 'Happy Yalda Night! 🍉'),
  o('sepandarmazgan', 'solar', 11, 29, '💝', 'سپندارمذگان (روز عشق ایرانی)', 'Sepandarmazgan (Persian Love Day)', 'سپندارمذگان مبارک! روز عشق و قدردانی 💝', 'Happy Sepandarmazgan! 💝'),
  o('engineer', 'solar', 12, 5, '🛠️', 'روز مهندس', "Engineers' Day", 'روز مهندس مبارک! 🛠️', "Happy Engineers' Day 🛠️"),
  o('tree', 'solar', 12, 15, '🌲', 'روز درختکاری', 'Arbor Day', 'روز درختکاری مبارک؛ یک درخت بکاریم 🌲', 'Happy Arbor Day 🌲'),
  // Ancient Iranian festivals (jashn-ha). Each falls on the day whose name matches the month in the old
  // Zoroastrian calendar; mapped to the Jalali calendar the way the official calendar does it (Tirgan
  // 10 Tir, Mehregan 10 Mehr, Sepandarmazgan 29 Bahman). Some people keep the old-style dates
  // (Tirgan 13 Tir, Mehregan 16 Mehr); the greeting works either way.
  o('farvardingan', 'solar', 1, 19, '🕯️', 'جشن فروردینگان', 'Farvardingan', 'فروردینگان، جشن یادبود فروهر درگذشتگان، خجسته باد 🕯️ یادشان گرامی.', 'Happy Farvardingan, the festival remembering our loved ones 🕯️'),
  o('ordibeheshtgan', 'solar', 2, 2, '🌷', 'جشن اردیبهشتگان', 'Ordibeheshtgan', 'اردیبهشتگان، جشن راستی و پاکی، فرخنده باد 🌷', 'Happy Ordibeheshtgan, the festival of truth and purity 🌷'),
  o('khordadgan', 'solar', 3, 4, '💧', 'جشن خردادگان', 'Khordadgan', 'خردادگان، جشن رسایی و آب‌های پاک، خجسته باد 💧', 'Happy Khordadgan, the festival of wholeness and pure waters 💧'),
  o('tirgan', 'solar', 4, 10, '🏹', 'جشن تیرگان', 'Tirgan', 'تیرگان خجسته! به یاد تیر آرش کمانگیر، جشن آب و باران 🏹💧', 'Happy Tirgan! The festival of water, in memory of Arash the Archer 🏹'),
  o('amordadgan', 'solar', 5, 3, '🌿', 'جشن امردادگان', 'Amordadgan', 'امردادگان، جشن بی‌مرگی و سرسبزی، شاد باشید 🌿', 'Happy Amordadgan, the festival of immortality and green life 🌿'),
  o('shahrivargan', 'solar', 5, 30, '👑', 'جشن شهریورگان', 'Shahrivargan', 'شهریورگان، جشن نیرومندی و نیکی، فرخنده باد 👑', 'Happy Shahrivargan, the festival of strength and goodness 👑'),
  o('mehregan', 'solar', 7, 10, '☀️', 'جشن مهرگان', 'Mehregan', 'مهرگان خجسته! جشن مهر و دوستی و سپاس؛ دلتان پر از مهر 🌞', 'Happy Mehregan! The festival of kindness, friendship and gratitude ☀️'),
  o('abangan', 'solar', 8, 4, '🌊', 'جشن آبانگان', 'Abangan', 'آبانگان، جشن آب و ایزد آناهیتا، خجسته باد 🌊', 'Happy Abangan, the festival of water and Anahita 🌊'),
  o('azargan', 'solar', 9, 3, '🔥', 'جشن آذرگان', 'Azargan', 'آذرگان، جشن آتش و گرما، فرخنده باد؛ دلتان همیشه گرم 🔥', 'Happy Azargan, the festival of fire and warmth 🔥'),
  o('bahmangan', 'solar', 10, 26, '🕊️', 'جشن بهمنگان', 'Bahmangan', 'بهمنگان، جشن نیک‌اندیشی، خجسته باد 🕊️', 'Happy Bahmangan, the festival of good thought 🕊️'),
  o('sadeh', 'solar', 11, 10, '🔥', 'جشن سده', 'Sadeh', 'جشن سده خجسته! آتش سده روشنی‌بخش دل و خانه‌تان باشد 🔥', 'Happy Sadeh! May its fire bring light and warmth to your home 🔥'),
  o('mother', 'lunar', 6, 20, '💐', 'روز مادر و زن', "Mother's & Women's Day", 'روز مادر و روز زن مبارک! 💐', "Happy Mother's Day! 💐"),
  o('father', 'lunar', 7, 13, '👔', 'روز پدر و مرد', "Father's Day", 'روز پدر مبارک! 👔', "Happy Father's Day! 👔"),
  o('mabath', 'lunar', 7, 27, '✨', 'عید مبعث', 'Mab\'ath', 'عید مبعث مبارک ✨', 'Happy Mab\'ath ✨'),
  o('shaban15', 'lunar', 8, 15, '🕯️', 'نیمه شعبان', 'Mid-Sha\'ban', 'میلاد امام زمان و نیمه شعبان مبارک 🕯️', 'Happy Mid-Sha\'ban 🕯️'),
  o('fitr', 'lunar', 10, 1, '🌙', 'عید فطر', 'Eid al-Fitr', 'عید فطر مبارک! طاعاتتان قبول 🌙', 'Eid Mubarak! 🌙'),
  o('qurban', 'lunar', 12, 10, '🐑', 'عید قربان', 'Eid al-Adha', 'عید قربان مبارک 🌙', 'Eid al-Adha Mubarak 🌙'),
  o('ghadir', 'lunar', 12, 18, '🌿', 'عید غدیر', 'Eid al-Ghadir', 'عید غدیر مبارک 🌿', 'Happy Eid al-Ghadir 🌿'),
  o('mawlid', 'lunar', 3, 17, '🌸', 'میلاد پیامبر', 'Mawlid', 'میلاد پیامبر مبارک 🌸', 'Happy Mawlid 🌸'),
  o('newyear', 'gregorian', 1, 1, '🎆', 'سال نو میلادی', 'New Year', 'سال نو میلادی مبارک 🎆', 'Happy New Year! 🎆'),
  o('valentine', 'gregorian', 2, 14, '❤️', 'ولنتاین', "Valentine's Day", 'ولنتاین مبارک ❤️', "Happy Valentine's Day ❤️"),
  o('christmas', 'gregorian', 12, 25, '🎄', 'کریسمس', 'Christmas', 'کریسمس مبارک 🎄', 'Merry Christmas! 🎄'),
];

// Days about a relation or an occupation. Dates from the official calendar (bahesab.ir 1404–1406):
// solar ones stay on the same Jalali day every year, lunar ones move.
const p = (key: string, kind: OccasionKind, month: number, day: number, emoji: string, fa: string, en: string, greetingFa: string, greetingEn: string, who: Audience[]): Occasion =>
  ({ ...o(key, kind, month, day, emoji, fa, en, greetingFa, greetingEn), for: who, personal: true });
const job = (occupation: Occupation): Audience[] => [{ occupation }];
OCCASIONS.push(
  p('army', 'solar', 1, 29, '🎖️', 'روز ارتش', 'Army Day', 'روز ارتش مبارک! ممنون بابت خدمتتان 🎖️', 'Happy Army Day! Thank you for your service 🎖️', job('army')),
  p('lab', 'solar', 1, 30, '🔬', 'روز آزمایشگاهیان', 'Lab Workers\' Day', 'روز آزمایشگاهیان مبارک 🔬', 'Happy Lab Workers\' Day 🔬', job('lab_worker')),
  p('architecture', 'solar', 2, 3, '📐', 'روز معماری', 'Architecture Day', 'روز معماری مبارک! دستتان همیشه پرطرح 📐', 'Happy Architecture Day 📐', job('architect')),
  p('psychologist', 'solar', 2, 9, '🧠', 'روز روانشناس و مشاور', "Psychologists' Day", 'روز روانشناس و مشاور مبارک! ممنون که گوش شنوایید 🧠', "Happy Psychologists' Day 🧠", job('psychologist')),
  p('worker', 'solar', 2, 11, '🛠️', 'روز کارگر', "Workers' Day", 'روز کارگر مبارک! خسته نباشید 🛠️', "Happy Workers' Day 🛠️", job('worker')),
  p('midwife', 'solar', 2, 15, '👶', 'روز ماما', "Midwives' Day", 'روز ماما مبارک! ممنون بابت همه لبخندهایی که به دنیا آوردید 👶', "Happy Midwives' Day 👶", job('midwife')),
  p('pr', 'solar', 2, 27, '📣', 'روز ارتباطات و روابط عمومی', 'Public Relations Day', 'روز روابط عمومی مبارک 📣', 'Happy Public Relations Day 📣', job('public_relations')),
  p('realtor', 'solar', 3, 8, '🏠', 'روز مشاور املاک', "Realtors' Day", 'روز مشاور املاک مبارک 🏠', "Happy Realtors' Day 🏠", job('realtor')),
  p('farmer', 'solar', 3, 27, '🌾', 'روز جهاد کشاورزی', "Farmers' Day", 'روز کشاورز مبارک! دستتان پربرکت 🌾', "Happy Farmers' Day 🌾", job('farmer')),
  p('optician', 'solar', 4, 6, '👓', 'روز عینک‌سازی و بینایی‌سنجی', "Opticians' Day", 'روز بینایی‌سنجی و عینک‌سازی مبارک 👓', "Happy Opticians' Day 👓", job('optician')),
  p('tailor', 'solar', 4, 12, '🧵', 'روز خیاط', "Tailors' Day", 'روز خیاط مبارک! دستتان هنرمند 🧵', "Happy Tailors' Day 🧵", job('tailor')),
  p('pilot', 'solar', 4, 30, '✈️', 'روز خلبان', "Pilots' Day", 'روز خلبان مبارک! پروازتان همیشه امن ✈️', "Happy Pilots' Day ✈️", job('pilot')),
  p('employee', 'solar', 6, 4, '💼', 'روز کارمند', "Employees' Day", 'روز کارمند مبارک! خسته نباشید 💼', "Happy Employees' Day 💼", job('employee')),
  p('health_worker', 'solar', 6, 12, '🩹', 'روز بهورز', "Health Workers' Day", 'روز بهورز مبارک! ممنون بابت زحماتتان 🩹', "Happy Health Workers' Day 🩹", job('health_worker')),
  p('cinema', 'solar', 6, 21, '🎬', 'روز سینما', 'Cinema Day', 'روز سینما مبارک 🎬', 'Happy Cinema Day 🎬', job('filmmaker')),
  p('police', 'solar', 7, 13, '👮', 'روز نیروی انتظامی', 'Police Day', 'روز نیروی انتظامی مبارک! ممنون بابت امنیتی که می‌سازید 👮', 'Happy Police Day 👮', job('police')),
  p('veterinarian', 'solar', 7, 14, '🐾', 'روز دامپزشکی', "Veterinarians' Day", 'روز دامپزشک مبارک! 🐾', "Happy Veterinarians' Day 🐾", job('veterinarian')),
  p('child', 'solar', 7, 16, '🧸', 'روز جهانی کودک', "Children's Day", 'روز کودک مبارک! 🧸', "Happy Children's Day! 🧸", [{ relation: 'son', maxAge: 12 }, { relation: 'daughter', maxAge: 12 }]),
  p('sport', 'solar', 7, 26, '🏅', 'روز تربیت بدنی و ورزش', 'Sports Day', 'روز ورزش مبارک! همیشه قهرمان 🏅', 'Happy Sports Day 🏅', job('athlete')),
  p('statistics', 'solar', 8, 1, '📊', 'روز آمار و برنامه‌ریزی', 'Statistics Day', 'روز آمار و برنامه‌ریزی مبارک 📊', 'Happy Statistics Day 📊', job('statistician')),
  p('ranger', 'solar', 8, 8, '🌲', 'روز محیط‌بان', "Rangers' Day", 'روز محیط‌بان مبارک! ممنون بابت پاسداری از طبیعت 🌲', "Happy Rangers' Day 🌲", job('ranger')),
  p('insurance', 'solar', 9, 13, '🛡️', 'روز بیمه', 'Insurance Day', 'روز بیمه مبارک 🛡️', 'Happy Insurance Day 🛡️', job('insurance')),
  p('accountant', 'solar', 9, 15, '🧮', 'روز حسابدار', "Accountants' Day", 'روز حسابدار مبارک! حساب‌هاتون همیشه تراز 🧮', "Happy Accountants' Day 🧮", job('accountant')),
  p('driver', 'solar', 9, 26, '🚗', 'روز حمل‌ونقل و رانندگان', "Drivers' Day", 'روز راننده مبارک! سفرهاتون بی‌خطر 🚗', "Happy Drivers' Day 🚗", job('driver')),
  p('hairdresser', 'solar', 10, 1, '💇', 'روز آرایشگر', "Hairdressers' Day", 'روز آرایشگر مبارک! دستتان پرهنر 💇', "Happy Hairdressers' Day 💇", job('hairdresser')),
  p('confectioner', 'solar', 10, 20, '🧁', 'روز قناد', "Confectioners' Day", 'روز قناد مبارک! زندگی‌تان شیرین 🧁', "Happy Confectioners' Day 🧁", job('confectioner')),
  p('editor', 'solar', 11, 11, '✍️', 'روز ویراستار', "Editors' Day", 'روز ویراستار مبارک ✍️', "Happy Editors' Day ✍️", job('editor')),
  p('sales', 'solar', 12, 10, '📈', 'روز بازاریاب و مدیر فروش', "Salespeople's Day", 'روز بازاریاب مبارک! فروشتان پررونق 📈', "Happy Salespeople's Day 📈", job('salesperson')),
  p('nutrition', 'solar', 12, 16, '🥗', 'روز کارشناس تغذیه', "Nutritionists' Day", 'روز کارشناس تغذیه مبارک 🥗', "Happy Nutritionists' Day 🥗", job('nutritionist')),
  p('nurse', 'lunar', 5, 5, '🩺', 'روز پرستار', "Nurses' Day", 'روز پرستار مبارک! ممنون بابت همه مهربانی‌هایتان 🩺', "Happy Nurses' Day! Thank you for your care 🩺", job('nurse')),
  p('son', 'lunar', 7, 10, '👦', 'روز پسر', "Sons' Day", 'روز پسر مبارک! 👦', "Happy Sons' Day! 👦", [{ relation: 'son' }]),
  p('daughter', 'lunar', 11, 1, '👧', 'روز دختر', "Daughters' Day", 'روز دختر مبارک! 🌸', "Happy Daughters' Day! 🌸", [{ relation: 'daughter' }]),
  p('marriage', 'lunar', 12, 1, '💍', 'روز ازدواج', 'Marriage Day', 'روز ازدواج مبارک! 💍', 'Happy Marriage Day! 💍', [{ relation: 'spouse' }]),
  p('friendship', 'gregorian', 7, 30, '🤝', 'روز جهانی دوستی', 'International Friendship Day', 'روز دوستی مبارک! خوشحالم که دوستمی 🤝', 'Happy Friendship Day! 🤝', [{ relation: 'close_friend' }, { relation: 'friend' }]),
);

// Existing general days that are also about particular contacts. Women's day is the mother's day and
// men's day is the father's day in Iran, so spouses match by gender.
const TAGS: Record<string, Audience[]> = {
  teacher: job('teacher'), doctor: job('doctor'), pharmacist: job('pharmacist'), journalist: job('journalist'),
  firefighter: job('firefighter'), student: job('university_student'), engineer: job('engineer'), book: job('librarian'),
  mother: [{ relation: 'mother' }, { relation: 'spouse', gender: 'female' }],
  father: [{ relation: 'father' }, { relation: 'spouse', gender: 'male' }],
  sepandarmazgan: [{ relation: 'spouse' }, { relation: 'partner' }],
  valentine: [{ relation: 'spouse' }, { relation: 'partner' }],
};
for (const oc of OCCASIONS) if (TAGS[oc.key]) oc.for = TAGS[oc.key];

/** Contacts a relation/occupation day is about, on that day. */
export function contactsFor<C extends { relation: Relation; occupation?: string | null; gender?: string | null; birth: BirthDate }>(oc: Occasion, contacts: C[], day: YMD): C[] {
  return oc.for ? contacts.filter((c) => fitsAudience(oc, { ...c, age: ageAt(c.birth, day) })) : [];
}

const CHAHARSHANBE: Occasion = o('chaharshanbe', 'solar', 12, 0, '🔥', 'چهارشنبه‌سوری', 'Chaharshanbe Suri', 'چهارشنبه‌سوری مبارک! زردی من از تو، سرخی تو از من 🔥', 'Happy Chaharshanbe Suri! 🔥');

const lunarFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
function lunarMD(g: YMD): [number, number] {
  const parts = lunarFmt.formatToParts(new Date(Date.UTC(g.y, g.m - 1, g.d, 12)));
  return [Number(parts.find((p) => p.type === 'month')?.value), Number(parts.find((p) => p.type === 'day')?.value)];
}

export type DatedOccasion = { date: YMD; daysUntil: number; occasion: Occasion };

/** Occasions from `from` (inclusive) for `days` days, in date order. */
export function occasionsAhead(from: YMD, days: number): DatedOccasion[] {
  const out: DatedOccasion[] = [];
  for (let i = 0; i < days; i++) {
    const g = addDays(from, i);
    const j = gregorianToJalali(g);
    const [lm, ld] = lunarMD(g);
    for (const oc of OCCASIONS) {
      const hit = oc.kind === 'solar' ? oc.month === j.m && oc.day === j.d
        : oc.kind === 'lunar' ? oc.month === lm && oc.day === ld
        : oc.month === g.m && oc.day === g.d;
      if (hit) out.push({ date: g, daysUntil: diffDays(from, g), occasion: oc });
    }
    // Chaharshanbe Suri: the evening before the last Wednesday of the Jalali year (a Tuesday in Esfand).
    const weekday = new Date(Date.UTC(g.y, g.m - 1, g.d)).getUTCDay();
    if (j.m === 12 && weekday === 2 && gregorianToJalali(addDays(g, 7)).m === 1) {
      out.push({ date: g, daysUntil: diffDays(from, g), occasion: CHAHARSHANBE });
    }
  }
  return out;
}
