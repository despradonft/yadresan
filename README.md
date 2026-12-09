# Birthday — یادآوری تولد با متن و کارت تبریک پیشنهادی

Next.js (App Router) + Supabase. تقویم شمسی/میلادی، یادآوری برای کاربر (اعلان روی گوشی و مرورگر، ایمیل) همراه با متن و کارت تبریک پیشنهادی که کاربر خودش می‌فرستد، کارت‌پستال‌ساز.

## وضعیت
- [x] فاز ۱ — معماری و اسکیمای دیتابیس → [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/FOLDER_STRUCTURE.md](docs/FOLDER_STRUCTURE.md)
- [x] فاز ۲ — منطق هسته (`src/core`) و زمان‌بند (`supabase/functions/scheduler-tick`)
- [x] فاز ۳ — رابط کاربری، RTL/فارسی/انگلیسی، تم تاریک، PWA
- [x] فاز ۴ — کانال‌های ارسال، Web Push، کارت‌ساز → دیپلوی: [docs/DEPLOY.md](docs/DEPLOY.md)

## اجرای محلی
```powershell
npm install
copy .env.example .env.local   # مقادیر Supabase را پر کنید
npm run dev
```

### حالت دمو (بدون Supabase)
برای دیدن ظاهر برنامه بدون Docker/Supabase، با داده نمونه در حافظه:

```powershell
$env:DEMO_MODE="1"; npm run dev
```

فقط در `next dev` فعال می‌شود؛ در build تولیدی خاموش است. تغییرات با ری‌استارت سرور پاک می‌شوند.

## تست و بررسی
| دستور | کار |
|---|---|
| `npm run test:core` | تست‌های تقویم، سال کبیسه، منطقه زمانی، برنامه‌ریزی، کارت |
| `npm run test:db` | اجرای migrationها و بررسی RLS روی PGlite (بدون Docker) |
| `npm run typecheck` / `npm run lint` / `npm run build` | |
| `npx supabase test db` | تست‌های pgTAP (نیازمند Docker و `supabase start`) |

## دیتابیس محلی با Supabase CLI
پیش‌نیاز: Docker Desktop در حال اجرا.

```powershell
npx supabase init
npx supabase start
npx supabase db reset
npx supabase test db
```

بعد از هر تغییر در `src/core`، پیش از اجرا/دیپلوی Edge Functionها `npm run sync:core` را بزنید (`functions:deploy` خودش این کار را می‌کند).
