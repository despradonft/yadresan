"use client";
import { Upload } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { useT } from "@/lib/i18n/client";

/** File input in the app's language: the browser's own "Choose File / No file chosen" is English-only. */
export function FilePick({ className, ...props }: Omit<ComponentProps<"input">, "type">) {
  const { t } = useT();
  const [name, setName] = useState("");
  return (
    <label className={`flex h-9 cursor-pointer items-center gap-2 rounded-lg border bg-background px-3 text-sm transition-colors hover:bg-muted focus-within:ring-2 focus-within:ring-primary/40 ${className ?? ""}`}>
      <Upload className="size-4 shrink-0 text-muted-foreground" />
      <span className={`truncate ${name ? "text-foreground" : "text-muted-foreground"}`}>{name || t.common.chooseFile}</span>
      <input {...props} type="file" className="sr-only" onChange={(e) => { setName(e.target.files?.[0]?.name ?? ""); props.onChange?.(e); }} />
    </label>
  );
}
