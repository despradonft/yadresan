// Wishes pinned as paper notes; shared by the reveal (with heart buttons) and the friends' page after the reveal.
import { stickerSrc } from "@/app/(app)/cards/sticker-packs";

export type Note = { id: string; author: string; message: string; sticker: string | null; photo: string | null; voice?: string | null; reply?: string | null };
const PAPERS = ["#fff6e8", "#ffe9ef", "#e8f4ff", "#ecfbe6", "#fff1cc", "#f1e9ff"];

/** The birthday person's answer under a note. */
export function ReplyBubble({ by, text }: { by: string; text: string }) {
  return (
    <p className="mt-3 rounded-xl bg-black/[.06] px-3 py-2 text-sm leading-6">
      <span className="font-bold text-[#b51e45]">↩ {by}: </span>{text}
    </p>
  );
}

/** below: what goes under each note (the reveal puts its reply editor there); by default the reply, if any, signed replyBy. */
export function WishNotes({ wishes, corner, below, replyBy }: { wishes: Note[]; corner?: (w: Note) => React.ReactNode; below?: (w: Note) => React.ReactNode; replyBy?: string }) {
  return (
    <div className="columns-1 gap-4 sm:columns-2 lg:columns-3">
      {wishes.map((w, k) => (
        <article key={w.id} id={`wish-${w.id}`} className="relative mb-5 break-inside-avoid rounded-2xl p-4 text-[#2a1a1f] shadow-[0_18px_40px_-18px_rgba(0,0,0,.8)] motion-safe:animate-[rise-in_.6s_both]"
          style={{ background: PAPERS[k % PAPERS.length], rotate: `${k % 2 ? 1.2 : -1.2}deg`, animationDelay: `${Math.min(k, 12) * 70}ms` }}>
          {w.photo && <img src={w.photo} alt="" className="mb-3 w-full rounded-lg object-cover" />}
          <div className="flex gap-3">
            {w.sticker && <img src={stickerSrc(w.sticker)} alt="" className="size-12 shrink-0" />}
            <p className="whitespace-pre-line leading-7">{w.message}</p>
          </div>
          {w.voice && <audio src={w.voice} controls preload="none" className="mt-3 h-10 w-full print:hidden" />}
          <p className="mt-3 font-[Lalezar] text-lg text-[#b51e45]">— {w.author}</p>
          {below ? below(w) : w.reply && replyBy && <ReplyBubble by={replyBy} text={w.reply} />}
          {corner?.(w)}
        </article>
      ))}
    </div>
  );
}
