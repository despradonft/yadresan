// System greeting library: the single source for the DB migration (scripts/greetings-sql.mjs) and demo mode.
// Tone guide: friendly = warm and a little playful; formal = respectful, for colleagues and acquaintances.
import { relationGroup, type Locale, type Relation, type Tone } from './render.ts';

export type Greeting = { locale: Locale; tone: Tone; relation: Relation | null; title: string; body: string };

const g = (locale: Locale, tone: Tone, relation: Relation | null, title: string, body: string): Greeting => ({ locale, tone, relation, title, body });

/** Tone used when the contact has no preferred tone. */
export const DEFAULT_TONE: Partial<Record<Relation, Tone>> = { partner: 'romantic', colleague: 'formal', acquaintance: 'formal' };
export const toneFor = (relation: Relation, preferred: Tone | null | undefined): Tone => preferred ?? DEFAULT_TONE[relationGroup(relation)] ?? 'friendly';

/** Already in migration 20261209000000_greetings; never edit these rows, add to GREETINGS_ADDED instead. */
export const GREETINGS_FIRST: Greeting[] = [
  // ---------- فارسی · صمیمی ----------
  g('fa', 'friendly', null, 'شاد و پرانرژی', '{name} عزیز، تولدت مبارک! 🎉 امیدوارم امسال همون سالی باشه که همه آرزوهات یکی‌یکی تیک می‌خورن.'),
  g('fa', 'friendly', null, 'گرم و ساده', 'تولدت مبارک {nickname} 🎂 دنیا با بودنت یه کم قشنگ‌تره؛ امیدوارم سال تازه‌ات پر از لبخند و خبرای خوب باشه.'),
  g('fa', 'friendly', null, 'شمع و آرزو', '{nickname} جان، شمع‌ها رو که فوت کردی، بزرگ‌ترین آرزوت رو بکن ✨ امسال سال توئه. تولدت مبارک!'),
  g('fa', 'friendly', null, 'سال نو زندگی', 'سال نو زندگیت مبارک {name}! 🌟 برات سلامتی، آرامش و کلی لحظه‌ی خوب آرزو می‌کنم.'),
  g('fa', 'friendly', null, 'با سن', '{name} عزیز، {age} سالگیت مبارک! 🎈 هر سال که می‌گذره باحال‌تر می‌شی، این یکی رو هم بترکون.'),
  g('fa', 'friendly', null, 'کوتاه', 'تولدت مبارک {nickname}! 🥳 کلی شادی و خوشی برات آرزو دارم.'),
  g('fa', 'friendly', 'close_friend', 'رفیق جون', '{nickname} جان! تولدت مبارک رفیق 🎂 خوشحالم که تو زندگیمی. یه کیک درست‌وحسابی بهم بدهکاری!'),
  g('fa', 'friendly', 'close_friend', 'خاطره‌ها', 'تولدت مبارک {nickname} 🎉 به افتخار همه خنده‌ها و دیوونه‌بازی‌هامون؛ امیدوارم کلی خاطره‌ی جدید با هم بسازیم.'),
  g('fa', 'friendly', 'close_friend', 'رفیق قدیمی', 'رفیق خوبم، {age} سالگیت مبارک! 🥂 هرچی بزرگ‌تر می‌شیم، قدر رفاقتمون رو بیشتر می‌دونم.'),
  g('fa', 'friendly', 'close_friend', 'بی‌تکلف', '{nickname}، تولدت مبارک! 😎 امسال فقط بخند و خوش بگذرون، بقیه‌ش با من.'),
  g('fa', 'friendly', 'friend', 'دوستانه', '{name} عزیز، تولدت مبارک 🌼 امیدوارم سالی پر از موفقیت و آدمای خوب داشته باشی.'),
  g('fa', 'friendly', 'friend', 'آرزوهای خوب', 'تولدت مبارک {nickname}! 🎁 آرزو می‌کنم امسال هرچی دلت می‌خواد بی‌دردسر برسه دستت.'),
  g('fa', 'friendly', 'friend', 'انرژی مثبت', '{name} جان، تولدت مبارک! ☀️ همیشه همین‌قدر پرانرژی و خوش‌خنده بمون.'),
  g('fa', 'friendly', 'family', 'خانواده', '{name} عزیزم، تولدت مبارک ❤️ همیشه سالم و شاد باشی و سایه‌ات بالای سرمون.'),
  g('fa', 'friendly', 'family', 'قلب خانه', 'تولدت مبارک {nickname} جان 💐 خونه با تو گرمه؛ خدا رو شکر که داریمت.'),
  g('fa', 'friendly', 'family', 'با افتخار', '{name} عزیز، {age} سالگیت مبارک! 🎂 به داشتنت افتخار می‌کنیم و برات بهترین‌ها رو آرزو داریم.'),
  g('fa', 'friendly', 'family', 'دعای خیر', 'عزیز دلم {nickname}، تولدت مبارک 🌷 الهی همیشه تنت سالم باشه و دلت خوش.'),
  // ---------- فارسی · رسمی ----------
  g('fa', 'formal', null, 'رسمی کوتاه', '{name} گرامی، زادروزتان خجسته باد. سالی سرشار از سلامتی و موفقیت برایتان آرزومندم.'),
  g('fa', 'formal', null, 'رسمی گرم', '{name} عزیز، فرارسیدن سالروز تولدتان را صمیمانه تبریک می‌گویم 🌹 امیدوارم سال پیش رو برایتان پربار و شیرین باشد.'),
  g('fa', 'formal', null, 'با احترام', 'با سلام و احترام، زادروز شما را به {name} گرامی تبریک عرض می‌کنم و بهترین‌ها را برایتان خواستارم.'),
  g('fa', 'formal', null, 'ادبی', '{name} گرامی، روز میلادتان مبارک. باشد که هر روزتان به روشنی امروز و هر سالتان بهتر از پیش باشد. 🌿'),
  g('fa', 'formal', 'colleague', 'همکار گرامی', '{name} گرامی، تولدتان مبارک 🎉 همکاری با شما همیشه مایه دلگرمی است؛ سالی پر از موفقیت برایتان آرزو می‌کنم.'),
  g('fa', 'formal', 'colleague', 'از طرف تیم', '{name} عزیز، زادروزتان را از طرف خودم و همه همکاران تبریک می‌گویم. برایتان سلامتی و پیشرفت روزافزون آرزومندیم. 🌟'),
  g('fa', 'formal', 'colleague', 'قدردانی', '{name} گرامی، سالروز تولدتان خجسته باد. از همراهی و تلاش‌هایتان سپاسگزارم و سالی درخشان برایتان آرزو دارم.'),
  g('fa', 'formal', 'colleague', 'صمیمی‌تر', '{name} جان، تولدت مبارک! 🎂 کار کردن کنار تو همیشه لذت‌بخشه؛ امیدوارم سال خیلی خوبی پیش رو داشته باشی.'),
  g('fa', 'formal', 'colleague', 'کوتاه اداری', 'زادروزتان مبارک {name} گرامی. با آرزوی سلامتی و موفقیت.'),
  g('fa', 'formal', 'acquaintance', 'آشنا', '{name} گرامی، تولدتان مبارک. سالی سرشار از شادی و آرامش برایتان آرزومندم. 🌸'),
  g('fa', 'formal', 'acquaintance', 'محترمانه', 'سالروز تولدتان را به شما {name} عزیز تبریک می‌گویم؛ همیشه سلامت و موفق باشید.'),
  // ---------- فارسی · شوخ ----------
  g('fa', 'funny', null, 'سن رسمی', '{name}، تبریک! رسماً {age} ساله شدی 😄 نگران نباش، هنوز از کیک تولدت جوون‌تری!'),
  g('fa', 'funny', null, 'شمع‌ها', 'تولدت مبارک {nickname}! 🔥 فقط مراقب باش موقع فوت کردن شمع‌ها آتش‌نشانی رو خبر نکنن.'),
  g('fa', 'funny', null, 'نسخه جدید', '{nickname} نسخه‌ی {age}.۰ با موفقیت نصب شد ✅ باگ‌ها برطرف شد، جذابیت ارتقا یافت. تولدت مبارک!'),
  g('fa', 'funny', null, 'رژیم', 'تولدت مبارک {name} 🍰 امروز رژیم ممنوعه؛ دستور مستقیم از طرف من!'),
  g('fa', 'funny', null, 'یک سال باحال‌تر', 'یه سال پیرتر، ولی ده سال باحال‌تر 😎 تولدت مبارک {nickname}!'),
  // ---------- فارسی · عاشقانه ----------
  g('fa', 'romantic', 'partner', 'عشق من', 'عشق من، تولدت مبارک 💖 هر روز با تو یه جشنه، امروز از همیشه بیشتر.'),
  g('fa', 'romantic', 'partner', 'بهترین اتفاق', '{nickname} جانم، تو بهترین اتفاق زندگی منی ❤️ تولدت مبارک، تا همیشه کنارتم.'),
  g('fa', 'romantic', 'partner', 'شاعرانه', 'تولدت مبارک نازنینم 🌹 «تو مپندار که من بی تو سری خواهم برد»؛ همه‌ی سال‌هام مال تو.'),
  g('fa', 'romantic', 'partner', 'با سن', '{age} سالگیت مبارک عزیزترینم 💞 خوشحالم که این سال رو هم کنار هم جشن می‌گیریم.'),
  // ---------- English · friendly ----------
  g('en', 'friendly', null, 'Bright', 'Happy birthday, {name}! 🎉 May this be the year every wish on your list gets a big tick.'),
  g('en', 'friendly', null, 'Warm', 'Happy birthday {nickname} 🎂 The world is a little better with you in it. Have a wonderful year!'),
  g('en', 'friendly', null, 'Make a wish', 'Blow out the candles and make it a big one ✨ Happy birthday, {nickname}!'),
  g('en', 'friendly', null, 'Short', 'Happy birthday {nickname}! 🥳 Wishing you lots of joy today and always.'),
  g('en', 'friendly', 'close_friend', 'Bestie', 'Happy birthday {nickname}! 🎂 Lucky to have you. You still owe me cake.'),
  g('en', 'friendly', 'close_friend', 'Memories', 'Happy birthday {nickname} 🎉 Here is to all our laughs, and to plenty more to come.'),
  g('en', 'friendly', 'family', 'Family', 'Happy birthday {name} ❤️ So grateful to have you. Stay healthy and happy always.'),
  g('en', 'friendly', 'family', 'Proud', 'Happy birthday, {name}! 🎂 {age} looks great on you. We are so proud of you.'),
  // ---------- English · formal ----------
  g('en', 'formal', null, 'Formal', 'Dear {name}, warmest wishes on your birthday and for a healthy, successful year ahead.'),
  g('en', 'formal', null, 'Kind regards', 'Dear {name}, wishing you a very happy birthday and a year full of good health and success. 🌿'),
  g('en', 'formal', 'colleague', 'Colleague', 'Happy birthday, {name}! 🎉 It is a pleasure working with you. Wishing you a great year ahead.'),
  g('en', 'formal', 'colleague', 'From the team', 'Dear {name}, on behalf of the whole team, happy birthday! Wishing you health and continued success. 🌟'),
  g('en', 'formal', 'colleague', 'Short', 'Happy birthday, {name}. Best wishes for the year ahead.'),
  // ---------- English · funny ----------
  g('en', 'funny', null, 'Funny', '{age} already, {name}? 😄 Happy birthday! Relax, you are still younger than you will be next year.'),
  g('en', 'funny', null, 'Version', '{nickname} v{age}.0 installed successfully ✅ Bugs fixed, charm upgraded. Happy birthday!'),
  g('en', 'funny', null, 'Cake rules', 'Happy birthday {name} 🍰 No diets today. Doctor\'s orders (I am the doctor).'),
  // ---------- English · romantic ----------
  g('en', 'romantic', 'partner', 'Romantic', 'Happy birthday, my love 💖 Every day with you is a celebration, today most of all.'),
  g('en', 'romantic', 'partner', 'Best thing', 'You are the best thing that ever happened to me ❤️ Happy birthday, {nickname}.'),
  g('en', 'romantic', 'partner', 'Always', 'Happy birthday, my favourite person 💞 Here is to another year side by side.'),
];

/** Second set (migration 20261216000000_greetings_more): texts for each family member, short ones that fit one SMS, more variety. */
export const GREETINGS_ADDED: Greeting[] = [
  // ---------- فارسی · مادر و پدر ----------
  g('fa', 'friendly', 'mother', 'مادر جان', 'مامان عزیزم، تولدت مبارک 🌷 هرچی دارم از دعای خیر و مهربونی توئه. الهی سایه‌ات همیشه بالای سرم باشه.'),
  g('fa', 'friendly', 'mother', 'بهترین مامان دنیا', 'تولدت مبارک بهترین مامان دنیا ❤️ ممنون برای همه شب‌بیداری‌ها و دلگرمی‌هات. خیلی دوستت دارم.'),
  g('fa', 'friendly', 'mother', 'گل خونه', 'مامان جونم، تولدت مبارک 💐 خونه بدون تو خونه نیست؛ همیشه سالم و خندون باشی.'),
  g('fa', 'friendly', 'father', 'پدر جان', 'بابای عزیزم، تولدت مبارک 🎂 تکیه‌گاه همیشگی منی؛ الهی همیشه سلامت و سربلند باشی.'),
  g('fa', 'friendly', 'father', 'قهرمان من', 'تولدت مبارک بابا جون 💙 هنوزم قهرمان منی. ممنون که همیشه پشتم بودی.'),
  g('fa', 'formal', 'father', 'پدر گرامی', 'پدر عزیز و گرامی‌ام، زادروزتان مبارک. برایتان عمری طولانی همراه با سلامتی و آرامش آرزومندم. 🌿'),
  g('fa', 'formal', 'mother', 'مادر گرامی', 'مادر مهربانم، زادروزتان خجسته باد. سپاسگزار همه‌ی محبت‌هایتان هستم و برایتان سلامتی و شادی آرزو دارم. 🌹'),
  // ---------- فارسی · همسر ----------
  g('fa', 'romantic', 'spouse', 'همسر جان', 'همسر عزیزم، تولدت مبارک 💍 زندگی کنار تو قشنگ‌ترین تصمیم عمرم بود. تا همیشه دست در دست هم.'),
  g('fa', 'romantic', 'spouse', 'همراه همیشگی', 'تولدت مبارک همراه همیشگی من ❤️ ممنون که خونه‌مون رو گرم نگه می‌داری؛ امسال هم با هم می‌سازیمش.'),
  g('fa', 'romantic', 'spouse', 'با سن', '{age} سالگیت مبارک عزیز دلم 💞 هر سالی که کنارت می‌گذره، بیشتر دوستت دارم.'),
  // ---------- فارسی · فرزند ----------
  g('fa', 'friendly', 'daughter', 'دختر نازم', 'دختر قشنگم، تولدت مبارک 🎀 تو شیرین‌ترین اتفاق زندگی مایی؛ همیشه بخند و به آرزوهات برس.'),
  g('fa', 'friendly', 'daughter', 'با سن', '{nickname} جانم، {age} سالگیت مبارک! 🎂 بزرگ شدنت رو با افتخار تماشا می‌کنیم.'),
  g('fa', 'friendly', 'son', 'پسر گلم', 'پسر عزیزم، تولدت مبارک 🎈 به داشتنت افتخار می‌کنم؛ امیدوارم امسال پر از تجربه‌های خوب و موفقیت باشه.'),
  g('fa', 'friendly', 'son', 'با سن', '{nickname} جان، {age} سالگیت مبارک پسرم! 💙 همیشه سالم و شاد باشی.'),
  // ---------- فارسی · خواهر و برادر ----------
  g('fa', 'friendly', 'sibling', 'هم‌خون', 'تولدت مبارک {nickname} 🎉 خواهر و برادر یعنی رفیقی که از بچگی باهاته؛ خوشحالم که تو رو دارم.'),
  g('fa', 'friendly', 'sibling', 'دعوای بچگی', '{nickname} جان، تولدت مبارک! 😄 همه‌ی دعواهای بچگی بخشیده شد، فقط امروز کیک رو تقسیم کن.'),
  g('fa', 'funny', 'sibling', 'بزرگ‌تر شدی', 'تولدت مبارک {nickname}! 🎂 هنوز باورم نمی‌شه {age} ساله شدی؛ ولی برای من همون بچه‌ای هستی که کنترل تلویزیون رو قایم می‌کرد.'),
  // ---------- فارسی · صمیمی، بیشتر ----------
  g('fa', 'friendly', null, 'ساده و صمیمی', '{name} جان، تولدت مبارک 🌸 امیدوارم امسال مهربون‌تر از همیشه باهات رفتار کنه.'),
  g('fa', 'friendly', null, 'سفر تازه', 'تولدت مبارک {nickname} ✨ یه سال تازه، یه صفحه‌ی سفید؛ امیدوارم پر از قصه‌های قشنگ بشه.'),
  g('fa', 'friendly', null, 'قدردانی', '{name} عزیز، تولدت مبارک 🎁 ممنون که هستی و آدم‌های اطرافت رو خوشحال می‌کنی.'),
  g('fa', 'friendly', 'friend', 'دیر نشده', 'تولدت مبارک {nickname}! 🎉 کاش امروز کنارت بودم؛ جشنش طلبت، یه قهوه مهمون من.'),
  g('fa', 'friendly', 'close_friend', 'خانواده‌ی انتخابی', '{nickname} جان، تو همون خانواده‌ای هستی که خودم انتخاب کردم 💛 تولدت مبارک رفیق.'),
  // ---------- فارسی · کوتاه برای پیامک ----------
  g('fa', 'friendly', null, 'پیامکی ۱', 'تولدت مبارک {nickname}! 🎂 سالی پر از شادی برات آرزو می‌کنم.'),
  g('fa', 'friendly', null, 'پیامکی ۲', '{name} جان، سال نو زندگیت مبارک! 🌟'),
  g('fa', 'formal', null, 'پیامکی رسمی', '{name} گرامی، زادروزتان خجسته باد. 🌹'),
  // ---------- فارسی · رسمی، بیشتر ----------
  g('fa', 'formal', null, 'آرزوی سلامتی', '{name} گرامی، فرارسیدن زادروزتان را تبریک می‌گویم. سالی سرشار از تندرستی، آرامش و کامیابی برایتان آرزومندم.'),
  g('fa', 'formal', 'colleague', 'مدیر یا استاد', 'جناب {name}، زادروزتان را صمیمانه تبریک عرض می‌کنم. از راهنمایی‌هایتان سپاسگزارم و برایتان سلامتی و موفقیت آرزو دارم.'),
  g('fa', 'formal', 'acquaintance', 'همسایه یا آشنا', '{name} عزیز، تولدتان مبارک باشد. امیدوارم سالی خوش و پربرکت پیش رو داشته باشید. 🌼'),
  // ---------- فارسی · شوخ، بیشتر ----------
  g('fa', 'funny', null, 'شمع کم آوردیم', 'تولدت مبارک {nickname}! 🕯️ شمع کم آوردیم، یه عدد {age} گذاشتیم روی کیک و قال قضیه رو کندیم.'),
  g('fa', 'funny', null, 'بیمه‌ی خنده', '{name}، تولدت مبارک! 😂 امسال رو بیمه‌ی خنده کردم؛ هر روز که نخندی، خسارتش با من.'),
  g('fa', 'funny', 'close_friend', 'کادو', 'تولدت مبارک {nickname} 🎁 کادوت دوستی با منه؛ گرون‌ترش پیدا نمی‌شه 😎'),
  // ---------- English · more ----------
  g('en', 'friendly', 'mother', 'Mum', 'Happy birthday, Mum 🌷 Thank you for everything you do. Love you more than words can say.'),
  g('en', 'friendly', 'father', 'Dad', 'Happy birthday, Dad 💙 Still my hero. Wishing you health and a wonderful year.'),
  g('en', 'friendly', 'sibling', 'Sibling', 'Happy birthday {nickname}! 🎉 Partner in crime since day one. Have the best year.'),
  g('en', 'romantic', 'spouse', 'Spouse', 'Happy birthday to my partner for life and best friend 💍 Every year with you is my favourite one.'),
  g('en', 'friendly', null, 'SMS short', 'Happy birthday {nickname}! 🎂 Have a great day.'),
];

export const GREETINGS: Greeting[] = [...GREETINGS_FIRST, ...GREETINGS_ADDED];

/** Card headline by locale and tone. */
export function cardTitle(locale: Locale, tone: Tone): string {
  if (locale === 'fa') return tone === 'formal' ? 'زادروزتان خجسته باد' : tone === 'romantic' ? 'تولدت مبارک عشقم' : 'تولدت مبارک';
  return tone === 'formal' ? 'Happy Birthday' : tone === 'romantic' ? 'Happy Birthday, Love' : 'Happy Birthday!';
}
