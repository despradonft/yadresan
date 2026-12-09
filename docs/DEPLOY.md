# راهنمای دیپلوی (Supabase + Vercel)

ترتیب مراحل مهم است: اول دیتابیس، بعد Edge Functionها، بعد Vercel، و در آخر cron.

## ۰. پیش‌نیازها
- Node 22+، حساب Supabase و Vercel.
- (اختیاری) حساب Resend برای ایمیل پلتفرم.
- کلیدهای VAPID برای Web Push:

```powershell
npx web-push generate-vapid-keys
```

## ۱. پروژه Supabase و دیتابیس
1. در داشبورد Supabase یک پروژه بسازید و `project ref` را بردارید.
2. در ریشه پروژه:

```powershell
npx supabase init
```

   (به سوال‌های Deno/VS Code می‌توانید N بدهید.)


```powershell
npx supabase link --project-ref <ref>
```

```powershell
npx supabase db push --include-seed
```

   این دو migration (`init`، `scheduler`) و `seed.sql` (قالب‌های پیام و کارت سیستمی) را اعمال می‌کند.
   افزونه‌های `pg_cron` و `pg_net` اگر خطا دادند، از Database → Extensions فعالشان کنید و دوباره push کنید.

3. سکرت‌های Vault برای cron (در SQL Editor):

```sql
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<یک رشته تصادفی طولانی>', 'cron_secret');
```

   job `scheduler-tick` هر دقیقه اجرا می‌شود ولی تا `project_url` وجود نداشته باشد کاری نمی‌کند.

4. Auth → URL Configuration:
   - Site URL: `https://<your-app>.vercel.app`
   - Redirect URLs: `https://<your-app>.vercel.app/auth/callback` (و `http://localhost:3000/auth/callback` برای توسعه)
5. Auth → Email Templates → **Magic Link**: کد را هم در متن بگذارید، مثلاً `<p>کد ورود: <b>{{ .Token }}</b></p>` کنار لینک `{{ .ConfirmationURL }}`. لینک فقط در همان مرورگری باز می‌شود که درخواستش داده؛ در اپ اندروید (ایمیل در Chrome باز می‌شود) کاربر با همین کد وارد می‌شود. بدون این خط، ورود بدون رمز در اپ کار نمی‌کند.

## ۲. تصاویر کارت‌های سیستمی
پس‌زمینه‌ها در `supabase/seed-assets/` هستند. آپلود به باکت `card-templates/system/` را **قبل از** اجرای مایگریشن `20261210000200_cards_v2.sql` انجام دهید تا کارت‌های جدید بی‌تصویر نمانند. فونت `public/fonts/Vazirmatn-Black.ttf` هم باید روی سایت در دسترس باشد (Edge Function از `APP_URL/fonts` می‌خواندش):

```powershell
$env:SUPABASE_URL="https://<ref>.supabase.co"; $env:SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"; node scripts/card-assets.mjs --upload
```

## ۳. Edge Functions
فایل `supabase/functions/.env` (در git نیست) بسازید:

```
APP_URL=https://<your-app>.vercel.app
CRON_SECRET=<همان مقدار cron_secret در Vault>
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:you@example.com
BREVO_API_KEY=...            # reminder emails (free: 300 a day)
RESEND_API_KEY=...           # backup when Brevo refuses; also the login-email SMTP (free: 100 a day)
EMAIL_FROM=یادرسان <noreply@yadresan.ir>   # this address must be verified in both Brevo and Resend
PLATFORM_SMS_PROVIDER=kavenegar
PLATFORM_SMS_API_KEY=...
PLATFORM_SMS_SENDER=<شماره خط پنل>
```

`SUPABASE_URL` و `SUPABASE_SERVICE_ROLE_KEY` را Supabase خودش تزریق می‌کند.

```powershell
npx supabase secrets set --env-file supabase/functions/.env
```

```powershell
npm run functions:deploy
```

این دستور هسته (`src/core`) را در `supabase/functions/_shared/core` کپی می‌کند و هر دو تابع را با `--no-verify-jwt` دیپلوی می‌کند
(`scheduler-tick` با هدر `x-cron-secret` محافظت می‌شود).

کارت PNG سمت سرور فونت را از `${APP_URL}/fonts/Vazirmatn-*.ttf` می‌خواند، پس `APP_URL` باید به نسخه دیپلوی‌شده Vercel اشاره کند.

## ۴. Vercel
1. ریپو را import کنید (Framework: Next.js).
2. Environment Variables:

| متغیر | مقدار |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `NEXT_PUBLIC_APP_URL` | `https://<your-app>.vercel.app` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | کلید عمومی VAPID (همان مقدار function secret) |
| `SUPABASE_SERVICE_ROLE_KEY` | service role key (فقط سرور؛ برای ثبت پرداخت) |
| `ZARINPAL_MERCHANT_ID` | مرچنت زرین‌پال |
| `ZARINPAL_SANDBOX` | `1` برای تست، خالی برای پرداخت واقعی |

3. Deploy. سپس اگر دامنه نهایی فرق کرد، `APP_URL` و Redirect URLهای Supabase را به‌روز کنید.

## ۵.۲ زرین‌پال و اعتبار پیامک
- درگاه زرین‌پال فقط برای سایت دارای **نماد اعتماد (اینماد)** و دامنه `.ir` فعال می‌شود؛ آدرس بازگشت `https://yadresan.ir/api/pay/callback` است.
- ابتدا با `ZARINPAL_SANDBOX=1` تست کنید، بعد مرچنت واقعی را بگذارید و متغیر را خالی کنید.
- قیمت بسته‌ها در جدول `sms_packages` (به ریال) است؛ با SQL Editor عوض کنید.
- پیامک‌های تبریکِ کاربرانی که پنل شخصی ندارند از پنل پلتفرم (`PLATFORM_SMS_*`) و از اعتبار خودشان کم می‌شود؛ اگر ارسال شکست بخورد اعتبار برمی‌گردد.

## ۵.۳ ورود با کد پیامکی
1. Dashboard → Authentication → Providers → **Phone** را روشن کنید (طول کد: ۶، اعتبار: ۵ دقیقه).
2. Authentication → Hooks → **Send SMS hook** → HTTPS با آدرس `https://<ref>.supabase.co/functions/v1/send-sms-hook`؛ Secret را بسازید و در `SEND_SMS_HOOK_SECRET` بگذارید.
3. در کاوه‌نگار یک قالب «تایید» با متن مثل `کد ورود یادرسان: %token` بسازید و نامش را در `OTP_SMS_TEMPLATE` بگذارید (بدون قالب، پیامک عادی از خط `PLATFORM_SMS_SENDER` می‌رود که ممکن است دیرتر برسد).
4. Rate limit پیامک را در Authentication → Rate Limits محدود نگه دارید؛ هزینه هر ورود با شماست.

```powershell
npx supabase secrets set SEND_SMS_HOOK_SECRET="v1,whsec_..." OTP_SMS_TEMPLATE="yadresan-otp"
```

کاربر جدید با اولین ورود ساخته می‌شود (پروفایل با شماره موبایل) و به صفحه `/welcome` می‌رود تا نام، عکس و رنگ برنامه را انتخاب کند.

## ۵.۴ دامنه `yadresan.ir`
دامنه‌ی برنامه `yadresan.ir` است (خریداری شده). در Vercel (Settings → Domains) اضافه‌اش کنید و رکوردهای DNSی را که Vercel می‌گوید در پنل nic.ir/نمایندگی بگذارید. بعد این‌ها را به `https://yadresan.ir` تغییر دهید:
- `NEXT_PUBLIC_APP_URL` در Vercel و `APP_URL` در secrets تابع‌ها؛
- Site URL و Redirect URL (`https://yadresan.ir/auth/callback`) در Supabase Auth؛
- فرستنده‌ی ایمیل: `noreply@yadresan.ir` (دامنه را در Resend تایید کنید).

## ۶. بررسی بعد از دیپلوی
- ثبت‌نام → در Table Editor یک ردیف در `profiles` و سه ردیف در `reminder_rules` ساخته شود.
- یک مخاطب با تولد فردا بسازید، سپس برنامه‌ریزی را دستی اجرا کنید:

```powershell
curl.exe -X POST "https://<ref>.supabase.co/functions/v1/scheduler-tick?plan=1" -H "x-cron-secret: <CRON_SECRET>"
```

  در صفحه «صف ارسال» (`/jobs`) باید jobها ظاهر شوند.
- اجرای cron: `select * from cron.job_run_details order by start_time desc limit 5;`
- لاگ توابع: Dashboard → Edge Functions → Logs.

## حساب‌های ارسال برنامه
کاربران هیچ کلید یا API وارد نمی‌کنند. همه پیام‌ها از حساب‌های خود برنامه می‌روند (Function secrets):
- ایمیل: `BREVO_API_KEY` (اول)، `RESEND_API_KEY` (پشتیبان)، `EMAIL_FROM` (پاسخ‌ها به ایمیل خود کاربر می‌رود)
- پیامک (یادآور به شماره خود کاربر): `PLATFORM_SMS_PROVIDER` (kavenegar/melipayamak)، `PLATFORM_SMS_API_KEY`، `PLATFORM_SMS_SENDER` — هزینه از اعتبار کاربر کم می‌شود؛ هر حساب تازه ۱۰ پیامک رایگان دارد

برنامه برای مخاطبان کاربر پیامی نمی‌فرستد؛ همه پیام‌ها به خود کاربر می‌رسد.

اگر حساب یک کانال تنظیم نشده باشد، پیام آن کانال با خطای «is not set up on the server» ناموفق می‌شود.

## اپ اندروید برای کافه‌بازار (Capacitor)
اپ یک پوسته نیتیو دور سایت زنده است (`capacitor.config.ts`)؛ هر تغییر سایت بدون آپدیت APK به کاربران می‌رسد. پوشه `android/` ساخته شده است.

پیش‌نیاز: Android Studio (همراه JDK 21 و Android SDK).

```powershell
$env:CAP_SERVER_URL="https://yadresan.ir"; npm run android:sync
```

```powershell
npm run android:open
```

در Android Studio: Build → Generate Signed App Bundle / APK → APK، با یک keystore که **نگهش می‌دارید** (آپدیت‌های بعدی باید با همان امضا باشد). قبل از اولین آپلود `appId` را در `capacitor.config.ts` به شناسه خودتان عوض کنید؛ بعداً قابل تغییر نیست.

اعلان روی گوشی: WebView اندروید Web Push ندارد، برای همین اپ یادآوری‌ها را با اعلان محلی خود گوشی (`@capacitor/local-notifications`) زمان‌بندی می‌کند؛ کاربر در تنظیمات «اعلان روی همین گوشی» را روشن می‌کند. ایمیل هم مثل قبل از سرور می‌رود. اگر اینترنت قطع باشد صفحه `mobile-shell/index.html` نشان داده می‌شود که یادآوری‌های پیش روی ذخیره‌شده روی گوشی را فهرست می‌کند و با وصل شدن اینترنت خودش به سایت برمی‌گردد.
اپ تا یک سال جلوتر (حداکثر ۴۰۰ اعلان) را روی خود گوشی زمان‌بندی می‌کند، پس اگر کاربر ماه‌ها اپ را باز نکند هم اعلان‌ها می‌رسند. هر ~۱۲ ساعت هم از پس‌زمینه به `/api/phone/heartbeat` خبر می‌دهد که هنوز نصب است (`mobile-shell/runners/heartbeat.js`، داخل APK؛ تغییرش APK تازه می‌خواهد). اگر این خبر ۳۶ ساعت نرسد (حذف اپ، توقف اجباری، پاک کردن داده)، یا کاربر از حساب خارج شود یا اجازه اعلان را بردارد، سرور همان یادآورها را با ایمیل می‌فرستد. بعد از هر تغییر در `capacitor.config.ts` یا `mobile-shell/` دستور `npx cap sync android` را بزنید.

در فرم انتشار کافه‌بازار، نشانی سیاست حریم خصوصی را `https://yadresan.ir/privacy` بدهید. حذف حساب داخل خود اپ است (تنظیمات ← حذف حساب). قبل از انتشار، صندوق `support@yadresan.ir` را بسازید؛ این نشانی در صفحه حریم خصوصی آمده (`src/app/privacy/page.tsx`).
