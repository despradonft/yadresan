# ساختار پوشه‌ها

```
birthday/
├─ src/
│  ├─ app/                               # فقط UI و server action (Next.js App Router)
│  │  ├─ layout.tsx                      # lang/dir، تم، فونت Vazirmatn، Toaster
│  │  ├─ manifest.ts                     # PWA manifest
│  │  ├─ login/  auth/callback/          # ورود با ایمیل/رمز و magic link
│  │  ├─ licenses/                       # اعتبار آواتارها (CC BY 4.0)
│  │  ├─ offline/                        # صفحه آفلاین service worker
│  │  ├─ api/export/                     # پشتیبان JSON و CSV مخاطبان
│  │  └─ (app)/                          # صفحات نیازمند ورود
│  │     ├─ actions.ts                   # همه server actionها (اعتبارسنجی zod)
│  │     ├─ dashboard/  calendar/  jobs/  templates/  cards/
│  │     ├─ contacts/  (new/  [id]/  import/)
│  │     └─ settings/                    # تقویم، منطقه زمانی، یادآوری پیش‌فرض، کانال‌ها، اعلان
│  ├─ components/
│  │  ├─ ui/                             # shadcn (base-ui)
│  │  ├─ form.tsx  link-button.tsx
│  │  ├─ layout/  birthday/  contacts/  pwa/
│  ├─ core/                              # TypeScript خالص؛ مشترک با Edge Functions و Expo آینده
│  │  ├─ calendar/   (jalali, gregorian, birth-date)
│  │  ├─ birthday/   (next-occurrence)
│  │  ├─ time/       (zoned: منطقه زمانی IANA)
│  │  ├─ templates/  (render: {name} {age}، انتخاب قالب، لینک واتساپ)
│  │  ├─ scheduling/ (plan: ساخت job از قوانین)
│  │  ├─ cards/      (svg: ساخت کارت)
│  │  ├─ messages/   (متن یادآوری، شمارش پیامک)
│  │  └─ core.test.ts
│  ├─ services/                          # دسترسی داده؛ هر تابع SupabaseClient می‌گیرد
│  │  ├─ client.ts  contacts.service.ts  settings.service.ts  content.service.ts
│  ├─ types/domain.ts                    # تایپ ردیف‌ها و ثابت‌ها
│  ├─ lib/  (supabase/, i18n/, format.ts, import-parse.ts)
│  └─ proxy.ts                           # تازه‌سازی سشن و محافظت مسیرها (جایگزین middleware)
├─ public/  (sw.js, icons/, fonts/)
├─ supabase/
│  ├─ migrations/  (…_init.sql, …_scheduler.sql)
│  ├─ seed.sql  seed-assets/  tests/rls.test.sql
│  └─ functions/
│     ├─ scheduler-tick/                 # هر دقیقه: plan → رد jobهای دیرمانده → ارسال به خود کاربر
│     └─ _shared/
│        ├─ core/                        # کپی src/core (scripts/sync-core.mjs؛ در git نیست)
│        ├─ card.ts                      # SVG → PNG با resvg-wasm
│        └─ providers/                   # email-resend, sms (kavenegar, melipayamak), web-push
├─ scripts/  (sync-core, check-db (PGlite), card-assets, make-icons)
└─ docs/  (ARCHITECTURE.md, FOLDER_STRUCTURE.md, DEPLOY.md)
```
