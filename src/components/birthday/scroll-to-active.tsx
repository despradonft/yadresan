"use client";
import { useEffect, useRef, type ComponentProps } from "react";

/** Horizontal strip that scrolls its [data-active] child into view on load (month strip on phones). */
export function ScrollToActive(props: ComponentProps<"nav">) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.querySelector("[data-active]")?.scrollIntoView({ inline: "center", block: "nearest" });
  }, []);
  return <nav ref={ref} {...props} />;
}
