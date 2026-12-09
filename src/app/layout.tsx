import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { LocaleProvider } from "@/lib/i18n/client";
import { getDict } from "@/lib/i18n/server";
import "./globals.css";

const vazirmatn = localFont({
  src: "./fonts/Vazirmatn-Variable.woff2",
  variable: "--font-sans",
  weight: "100 900",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getDict();
  return {
    title: { default: t.appName, template: `%s · ${t.appName}` },
    description: t.tagline,
    metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
    openGraph: { title: t.appName, description: t.tagline, locale: locale === "fa" ? "fa_IR" : "en_US", type: "website", images: [{ url: "/brand/og.png", width: 1200, height: 630, alt: t.appName }] },
    twitter: { card: "summary_large_image" },
    appleWebApp: { capable: true, title: t.appName, statusBarStyle: "default" },
    icons: { icon: "/icons/icon.svg", apple: "/icons/apple-touch-icon.png" },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfaf8" },
    { media: "(prefers-color-scheme: dark)", color: "#100e0d" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getDict();
  return (
    <html lang={locale} dir={locale === "fa" ? "rtl" : "ltr"} className={`${vazirmatn.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="min-h-full">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <LocaleProvider locale={locale}>
            {children}
            <Toaster position={locale === "fa" ? "top-left" : "top-right"} richColors />
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
