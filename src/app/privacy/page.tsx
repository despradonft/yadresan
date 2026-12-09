import Image from "next/image";
import Link from "next/link";

export const metadata = { title: "حریم خصوصی و شرایط استفاده" };

// Public: the app stores (Cafe Bazaar) and the login page link here. Keep it true to what the code does.
const UPDATED = "۱۷ آذر ۱۴۰۵";
const CONTACT = "support@yadresan.ir";

const PRIVACY: { title: string; items: string[] }[] = [
  {
    title: "چه اطلاعاتی نگه می‌داریم",
    items: [
      "اطلاعات حساب: ایمیل، نامی که وارد می‌کنید و تنظیمات شما (زبان، تقویم، منطقه زمانی، رنگ برنامه).",
      "اطلاعاتی که خودتان درباره دیگران وارد می‌کنید: نام، تاریخ تولد و مناسبت‌ها، نسبت، شغل، شماره یا ایمیل، یادداشت و عکس مخاطب.",
      "متن‌ها و کارت‌هایی که می‌سازید و یادآورهایی که تنظیم می‌کنید.",
      "دیوار تبریک: پیام، عکس و صدایی که دوستانتان با لینک شما می‌گذارند.",
      "برای اعلان مرورگر، نشانی اشتراک اعلان همان مرورگر. در اپ اندروید، یادآوری‌ها روی خود گوشی زمان‌بندی می‌شوند.",
    ],
  },
  {
    title: "چه استفاده‌ای می‌کنیم",
    items: [
      "فقط برای کار خود برنامه: یادآوری به‌موقع به خود شما، ساخت متن و کارت تبریک و نمایش دیوار تبریک.",
      "به مخاطبان شما هیچ پیامی نمی‌فرستیم؛ هر پیام تبریکی را خودتان می‌فرستید.",
      "اطلاعات شما را نمی‌فروشیم، برای تبلیغات استفاده نمی‌کنیم و به کسی نمی‌دهیم، مگر جایی که قانون الزام کند.",
      "ابزار ردیابی و آمار تبلیغاتی نداریم. کوکی‌ها فقط برای ورود به حساب و زبان برنامه‌اند.",
    ],
  },
  {
    title: "کجا و چطور نگه داشته می‌شود",
    items: [
      "داده‌ها در پایگاه‌داده ابری Supabase نگه داشته می‌شوند و هر حساب فقط به داده‌های خودش دسترسی دارد.",
      "ایمیل‌های یادآوری از سرویس ارسال ایمیل Resend فرستاده می‌شوند.",
      "عکس‌ها و فایل‌ها خصوصی‌اند و فقط با لینک موقت باز می‌شوند. دیوار تبریک را فقط کسی می‌بیند که لینکش را دارد.",
    ],
  },
  {
    title: "اختیار داده‌ها با شماست",
    items: [
      "هر وقت بخواهید از «تنظیمات ← پشتیبان‌گیری» خروجی کامل بگیرید.",
      "از «تنظیمات ← حذف حساب» حساب و همه داده‌ها و فایل‌هایتان برای همیشه پاک می‌شود.",
    ],
  },
];

const TERMS = [
  "استفاده از یادرسان رایگان است و برنامه همان‌طور که هست ارائه می‌شود.",
  "اطلاعات دیگران را فقط وقتی وارد کنید که می‌دانید راضی‌اند؛ مسئولیت محتوایی که وارد یا منتشر می‌کنید با خودتان است.",
  "رسیدن یادآوری به اینترنت، تنظیمات گوشی (مثل اجازه اعلان و صرفه‌جویی باتری) و سرویس ایمیل بستگی دارد؛ تلاش ما ارسال به‌موقع است ولی تضمین قطعی نمی‌دهیم.",
  "از دیوار تبریک و کارت‌ها برای محتوای توهین‌آمیز، غیرقانونی یا آزار دیگران استفاده نکنید؛ در این صورت ممکن است محتوا یا حساب حذف شود.",
  "این متن ممکن است به‌روز شود؛ تغییرات مهم را داخل برنامه اطلاع می‌دهیم.",
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto grid max-w-2xl gap-8 px-5 py-10" dir="rtl" lang="fa">
      <header className="grid gap-3">
        <Link href="/" className="w-fit"><Image src="/icons/icon.svg" alt="یادرسان" width={44} height={44} className="rounded-xl" /></Link>
        <h1 className="text-2xl font-black">حریم خصوصی و شرایط استفاده</h1>
        <p className="text-sm text-muted-foreground">آخرین به‌روزرسانی: {UPDATED}</p>
      </header>

      {PRIVACY.map((s) => (
        <section key={s.title} className="grid gap-2">
          <h2 className="text-lg font-bold">{s.title}</h2>
          <ul className="grid list-disc gap-1.5 ps-5 text-sm leading-7 text-foreground/85">
            {s.items.map((i) => <li key={i}>{i}</li>)}
          </ul>
        </section>
      ))}

      <section id="terms" className="grid gap-2 border-t pt-8">
        <h2 className="text-lg font-bold">شرایط استفاده</h2>
        <ul className="grid list-disc gap-1.5 ps-5 text-sm leading-7 text-foreground/85">
          {TERMS.map((i) => <li key={i}>{i}</li>)}
        </ul>
      </section>

      <section className="grid gap-2 rounded-xl bg-muted p-4 text-sm">
        <h2 className="font-bold">تماس با ما</h2>
        <p>
          سؤال یا درخواستی درباره داده‌هایتان دارید؟ به{" "}
          <a href={`mailto:${CONTACT}`} className="font-medium text-primary hover:underline" dir="ltr">{CONTACT}</a> ایمیل بزنید.
        </p>
      </section>

      <Link href="/" className="text-sm text-primary">← بازگشت به یادرسان</Link>
    </main>
  );
}
