"use client";
import { CalendarPlus } from "lucide-react";
import { buildMomentIcs } from "@/core/index.ts";
import { useT } from "@/lib/i18n/client";

/** Saves the opening moment to the phone's calendar (an .ics file), with an alarm that links back to this page. */
export function AddToCalendar({ at, summary, uid }: { at: string; summary: string; uid: string }) {
  const { t } = useT();
  function save() {
    const ics = buildMomentIcs({ uid: `${uid}@yadresan`, at: new Date(at), summary, url: location.href.split(/[?#]/)[0] });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), download: "wish-wall.ics" });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  }
  return (
    <button type="button" onClick={save} className="mx-auto flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 hover:bg-white/10">
      <CalendarPlus className="size-4" /> {t.walls.addCal}
    </button>
  );
}
