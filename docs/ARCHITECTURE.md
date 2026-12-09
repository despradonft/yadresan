# معماری سیستم — یادآوری تولد با متن و کارت تبریک پیشنهادی

> برنامه هیچ پیامی از طرف کاربر برای کسی نمی‌فرستد. همه پیام‌ها به خود کاربر می‌رسد: یادآوری، و در یکی دو روز آخر یک متن تبریک پیشنهادی + کارت که خودش می‌فرستد.

> وضعیت: هر چهار فاز پیاده‌سازی شده‌اند. دیپلوی: [DEPLOY.md](DEPLOY.md).

## ۱. نمای کلی

```
┌──────────────────────────┐        ┌──────────────────────────────────────────────┐
│  Next.js (App Router)    │        │                 Supabase                     │
│  وب + PWA                │        │                                              │
│  ┌────────────────────┐  │  RLS   │  Postgres ── RLS روی همه جداول               │
│  │ app/ + components/ │──┼───────▶│    │                                         │
│  │      (فقط UI)      │  │        │    ├─ pg_cron (هر دقیقه)                     │
│  └─────────┬──────────┘  │        │    │     │ pg_net (HTTP)                      │
│  ┌─────────▼──────────┐  │        │    │     ▼                                    │
│  │ services/ (داده)   │  │        │  Edge Functions                               │
│  │ core/ (منطق خالص)  │◀─┼── اشتراک ─▶ scheduler-tick (planner + dispatcher)       │
│  │ types/             │  │  کد     │    _shared/card.ts (SVG → PNG با resvg)      │
│  └────────────────────┘  │        │                                              │
└──────────────────────────┘        │    _shared/providers/* (email, web-push, sms) │
            ▲                       │  Storage: avatars / cards / card-templates   │
  Expo (آینده) ─ همان services/core │  Vault: سکرت‌های cron (کاربر کلیدی نمی‌دهد)   │
                                    └──────────────────────────────────────────────┘
```

## ۲. لایه‌ها

| لایه | مسیر | قانون |
|---|---|---|
| **Core** | `src/core/` | TypeScript خالص؛ هیچ import از React/Next/Supabase ندارد. تبدیل جلالی↔میلادی، محاسبه تولد بعدی، سن، شمارش معکوس، رندر متغیرهای متن (`{name}`)، محاسبه `run_at`. همین کد در Edge Function (Deno) و Expo استفاده می‌شود. |
| **Services** | `src/services/` | دسترسی به داده. هر تابع `SupabaseClient` را به‌عنوان آرگومان می‌گیرد، پس با کلاینت مرورگر، سرور، یا Expo کار می‌کند. هیچ وابستگی به `next/*` ندارد. |
| **Types** | `src/types/` | `database.types.ts` (خروجی `supabase gen types`) + تایپ‌های دامنه. |
| **UI** | `src/app/`, `src/components/` | فقط نمایش و فرم. منطق را از core/services صدا می‌زند. |
| **Server jobs** | `supabase/functions/` | زمان‌بندی، ارسال، تولید کارت. |

**آماده‌سازی برای Expo:** وقتی اپ موبایل اضافه شد، `core/ services/ types/` به `packages/` منتقل می‌شوند (فقط جابه‌جایی پوشه، چون وابستگی به Next ندارند).

**اشتراک core با Deno:** `src/core` بدون وابستگی خارجی و با importهای نسبی نوشته می‌شود. در فاز ۲ بررسی می‌شود که bundler فعلی Supabase CLI فایل‌های بیرون از `supabase/functions` را می‌پذیرد یا نه؛ اگر نه، یک اسکریپت `sync:core` آن را به `supabase/functions/_shared/core` کپی می‌کند (منبع واحد همچنان `src/core` است).

## ۳. تصمیم‌های کلیدی داده

### ۳.۱ ذخیره تاریخ تولد در تقویم اصلی
تاریخ تولد به‌صورت `birth_calendar + birth_month + birth_day (+ birth_year اختیاری)` ذخیره می‌شود، **نه** یک `date` میلادی. دلیل: تولد ۱۵ اسفند هر سال در یک روز میلادی متفاوت می‌افتد؛ تبدیل باید هر سال جداگانه انجام شود.

- سال اختیاری است (خیلی‌ها سن را نمی‌دانند یا نمی‌خواهند ثبت کنند). اگر نباشد، `{age}` در متن خالی می‌ماند و قالب بدون سن انتخاب می‌شود.
- **۲۹ فوریه** در سال غیرکبیسه ← ۲۸ فوریه.
- **۳۰ اسفند** در سال غیرکبیسه جلالی ← ۲۹ اسفند.
- اعتبارسنجی ماه/روز در دیتابیس (`is_valid_birth_date`) انجام می‌شود؛ قاعده ۳۳ ساله کبیسه جلالی در core (فاز ۲).

### ۳.۲ صف خروجی واحد (`scheduled_jobs`)
هر یادآور برای کاربر یک «job» است:

```
pg_cron (*/5) ──▶ scheduler-tick
                   ├─ Planner: برای ۴۸ ساعت آینده، از روی contacts + reminder_rules + contact_events
                   │           jobها را می‌سازد (upsert؛ کلید یکتا = source_type+source_id+channel+occurrence_date)
                   └─ Dispatcher: jobهای سررسید را با FOR UPDATE SKIP LOCKED برمی‌دارد،
                                  provider مناسب را صدا می‌زند، وضعیت را ثبت می‌کند، در خطا با backoff دوباره تلاش می‌کند
```

چرخه وضعیت:

```
pending ─▶ processing ─▶ sent
                     └─▶ failed (بعد از max_attempts)
pending ─(کاربر)─▶ cancelled        pending دیرمانده (قطعی سرور) ─▶ skipped
```

- **Idempotent:** کلید یکتا تضمین می‌کند حتی اگر cron دو بار اجرا شود، پیام تکراری ساخته نشود.
- **تغییر تنظیمات:** با ویرایش قانون یادآور، قالب متن یا تاریخ تولد، jobهای ارسال‌نشده‌ی مربوط حذف می‌شوند و planner در تیک بعد (حداکثر ۵ دقیقه) دوباره می‌سازد. jobی که کاربر لغو کرده، حفظ می‌شود.

### ۳.۳ منطقه زمانی
`profiles.timezone` (IANA، پیش‌فرض `Asia/Tehran`). همه زمان‌های قانون‌ها `time` محلی هستند و `run_at` به‌صورت `timestamptz` در core محاسبه می‌شود. «راس ساعت ۰۰:۰۰» یعنی نیمه‌شب به وقت کاربر.

## ۴. الگوی Provider برای کانال‌ها

```ts
// supabase/functions/_shared/providers/types.ts  (فاز ۴)
interface MessageProvider {
  channel: ChannelType;                      // 'email' | 'web_push' | 'sms' (sms خاموش)
  send(job: OutboundMessage, ctx: ProviderContext): Promise<SendResult>;
}
type SendResult = { ok: true; providerMessageId?: string } | { ok: false; error: string; retryable: boolean };
```

| کانال | پیاده‌سازی |
|---|---|
| email | Resend (HTTP API، سازگار با Deno) |
| sms | کاوه‌نگار / ملی‌پیامک از حساب برنامه (`PLATFORM_SMS_PROVIDER`)، پرداخت از اعتبار کاربر (۱۰ پیامک اول رایگان) |
| web_push | استاندارد Web Push با کلیدهای VAPID (فقط برای خود کاربر) |

افزودن کانال جدید = یک فایل provider + یک case در `sendToUser` + یک مقدار enum.

**متن و کارت پیشنهادی:** برای یادآور تولدِ یک روز قبل و روز تولد، planner یک متن تبریک متناسب با لحن و نسبت مخاطب (از بانک متن) در payload می‌گذارد. ایمیل کارت تصویری را هم می‌فرستد؛ اعلان (مرورگر یا اعلان محلی اپ) و پیامک لینک `/cards?contact=` را می‌دهند تا کاربر کارت را دانلود کند.

## ۵. امنیت

- **RLS روی همه جداول.** هر کاربر فقط ردیف‌های `user_id = auth.uid()` را می‌بیند. قالب‌های سیستمی (`user_id IS NULL`) برای همه خواندنی‌اند.
- **کلید خارجی ترکیبی** `(contact_id, user_id)`: بررسی FK از RLS عبور می‌کند، پس بدون این، کاربر می‌توانست به مخاطب کاربر دیگر ارجاع دهد.
- **مجوز سطح ستون:** کلاینت نمی‌تواند `phone` یا `sms_credit` پروفایل را تغییر دهد یا job بسازد؛ فقط می‌تواند یادآور ارسال‌نشده را لغو کند.
- **بدون کلید کاربر:** همه کانال‌ها (ایمیل، اعلان، پیامک) از حساب‌های خود برنامه ارسال می‌شوند؛ کاربر هیچ کلید یا توکنی وارد نمی‌کند.
- **Storage:** مسیر هر فایل با `{uid}/` شروع می‌شود و policyها روی آن کار می‌کنند. باکت `cards` فقط توسط سرور نوشته می‌شود.

## ۶. تولید کارت تبریک
`src/core/cards/svg.ts` از `card_templates.layout` (موقعیت، اندازه، رنگ، فونت Vazirmatn) و پس‌زمینه یک SVG می‌سازد. مرورگر همین SVG را پیش‌نمایش می‌دهد و با canvas به PNG تبدیل می‌کند (دانلود). سمت سرور `_shared/card.ts` همان SVG را با resvg-wasm به PNG تبدیل می‌کند و همراه پیام می‌فرستد. Satori کنار گذاشته شد چون حروف فارسی را متصل نمی‌کند. هر خط متن یک `<text>` جداست، چون resvg متن RTL شکسته‌شده در `<tspan>` را به‌هم می‌ریزد.

## ۷. چندزبانه و RTL
- دیکشنری ساده (`src/lib/i18n/dict.ts`)، زبان در cookie (`fa` پیش‌فرض، `en`)، `lang`/`dir` روی `<html>`. بدون مسیر `[locale]`.
- فونت Vazirmatn (self-hosted با `next/font/local`)، Tailwind با کلاس‌های منطقی (`ms-*`, `pe-*`) برای RTL/LTR.
- حالت تاریک/روشن با `next-themes` و ذخیره در `profiles.theme`.
- تقویم ماهانه اختصاصی (`components/birthday/month-calendar.tsx`) که با `core/calendar` ماه شمسی یا میلادی را می‌چیند.

## ۸. فازها
| فاز | محتوا |
|---|---|
| ۱ ✅ | معماری، ساختار پوشه، اسکیمای SQL + RLS + تست |
| ۲ | core: تبدیل تقویم، تولد بعدی، محاسبه run_at؛ Edge Function `scheduler-tick` + زمان‌بندی pg_cron |
| ۳ | UI: داشبورد، مخاطبین، import CSV/Excel، کارت‌پستال‌ساز، تنظیمات، PWA |
| ۴ | providerها، Web Push، راهنمای دیپلوی Vercel |

## ۹. عمداً ساخته نشده
- جدول لاگ جداگانه برای ارسال (اطلاعات تلاش‌ها روی خود job است).
- جدول batch برای import (CSV در مرورگر parse و یکجا insert می‌شود).
- چند کاربره/تیمی.
