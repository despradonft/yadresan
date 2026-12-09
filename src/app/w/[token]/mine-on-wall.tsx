"use client";
// After the reveal: finds this browser's own wishes on the wall, outlines them and says whether the honoree answered.
import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import { readMine, subscribe } from "./wish-form";

export function MineOnWall({ token, honoree, notes }: { token: string; honoree: string; notes: { id: string; reply: string | null; loved: boolean }[] }) {
  const { t } = useT();
  const raw = useSyncExternalStore(subscribe, () => localStorage.getItem(`wish-wall:${token}`) ?? "[]", () => "[]");
  const ids = new Set(readMine(raw).map((m) => m.id));
  const mine = notes.filter((n) => ids.has(n.id));
  if (!mine.length) return null;
  const name = (s: string) => s.replace("{name}", honoree);
  const replied = mine.some((n) => n.reply);
  const loved = mine.some((n) => n.loved);
  // ids are uuids from the server, safe inside a selector
  const css = mine.map((n) => `#wish-${n.id}`).join(",") + "{outline:3px solid #ce2854;outline-offset:4px}";
  return (
    <div className="mx-auto flex w-full max-w-lg flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-primary/40 bg-primary/10 px-4 py-3 text-sm">
      <style>{css}</style>
      <span className="font-bold">💌 {t.walls.mineOnWall}</span>
      {replied && <span className="text-white/85">↩ {name(t.walls.mineReplied)}</span>}
      {loved && <span className="text-white/85">❤️ {name(t.walls.mineLoved)}</span>}
      <button type="button" onClick={() => document.getElementById(`wish-${mine[0].id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
        className="ms-auto rounded-full bg-primary px-3 py-1 font-bold text-white hover:bg-primary/90">{t.walls.seeMine}</button>
    </div>
  );
}
