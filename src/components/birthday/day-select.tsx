"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition, type ComponentProps, type MouseEvent, type TouchEvent } from "react";

/**
 * Calendar page interactions, on top of server-rendered links (which still work without JS):
 * - a[data-day]: instant day selection; the server renders every day's panel ([data-panel]) and this swaps them.
 * - a[data-month]: month/calendar switch inside a transition, so the grid fades at once instead of freezing;
 *   links marked data-prefetch (previous/next month) are prefetched so they open almost instantly.
 * - a horizontal swipe over [data-swipe] opens the previous/next month (a[data-nav]), like a phone calendar.
 */
export function DaySelect(props: ComponentProps<"div">) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const go = (nav: "prev" | "next") => {
    const a = ref.current?.querySelector<HTMLAnchorElement>(`a[data-nav="${nav}"]`);
    if (a) startTransition(() => router.push(a.getAttribute("href")!, { scroll: false }));
  };
  const onTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    touch.current = (e.target as HTMLElement).closest("[data-swipe]") && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  };
  const onTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // a scroll, not a swipe
    // The page follows the finger: in RTL the next month sits to the left, so dragging right reveals it.
    const rtl = document.documentElement.dir === "rtl";
    go((dx > 0) === rtl ? "next" : "prev");
  };

  useEffect(() => {
    ref.current?.querySelectorAll<HTMLAnchorElement>("a[data-prefetch]").forEach((a) => router.prefetch(a.getAttribute("href")!));
  });

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const target = e.target as HTMLElement;
    const month = target.closest<HTMLAnchorElement>("a[data-month]");
    if (month) {
      e.preventDefault();
      startTransition(() => router.push(month.getAttribute("href")!, { scroll: false }));
      return;
    }
    const link = target.closest<HTMLAnchorElement>("a[data-day]");
    if (!link) return;
    e.preventDefault();
    const iso = link.dataset.day!;
    const root = e.currentTarget;
    root.querySelectorAll<HTMLElement>("[data-day]").forEach((el) => { el.dataset.selected = String(el.dataset.day === iso); });
    root.querySelectorAll<HTMLElement>("[data-panel]").forEach((el) => { el.hidden = el.dataset.panel !== iso; });
    history.replaceState(history.state, "", link.href.replace(/#.*$/, ""));
    // Bring the panel into view when it sits below the grid (phones, narrow screens).
    const anchor = document.getElementById("day");
    const panel = root.querySelector<HTMLElement>(`[data-panel="${iso}"]`);
    if (anchor && panel && panel.getBoundingClientRect().top > window.innerHeight * 0.6) anchor.scrollIntoView({ behavior: "smooth" });
  };

  return <div {...props} ref={ref} data-pending={pending || undefined} aria-busy={pending} onClick={onClick} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} />;
}
