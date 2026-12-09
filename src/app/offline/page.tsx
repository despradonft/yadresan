import { WifiOff } from "lucide-react";
import { AppName } from "@/components/app-name";
import { getDict } from "@/lib/i18n/server";

export default async function OfflinePage() {
  const { t } = await getDict();
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div className="grid justify-items-center gap-3">
        {/* plain img: this page is cached for offline use, so no image optimizer round-trip */}
        <img src="/icons/icon.svg" alt="" className="size-16 rounded-2xl" />
        <p className="text-xl font-black"><AppName parts={t.brand} /></p>
        <p className="flex items-center gap-2 text-muted-foreground"><WifiOff className="size-5" /> {t.offline}</p>
      </div>
    </main>
  );
}
