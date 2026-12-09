"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useRef, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useT } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

export type ActionResult = { ok: boolean; error?: string; message?: string };

const Pending = createContext(false);

/**
 * Form bound to a Server Action: toasts the result and refreshes server data.
 * Submits through onSubmit, not <form action>: React resets an action form after every submit,
 * which would wipe what the user typed when the server rejects it.
 */
export function ActionForm({
  action, children, className, onDone, resetOnSuccess,
}: {
  action: (fd: FormData) => Promise<ActionResult | void>;
  children: React.ReactNode;
  className?: string;
  onDone?: (r: ActionResult) => void;
  resetOnSuccess?: boolean;
}) {
  const router = useRouter();
  const { t } = useT();
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        start(async () => {
          const r = (await action(fd)) ?? { ok: true };
          if (r.ok) toast.success(r.message ?? t.common.saved);
          else toast.error(r.error ?? t.common.error);
          onDone?.(r);
          router.refresh();
          if (r.ok && resetOnSuccess) ref.current?.reset();
        });
      }}
    >
      <Pending.Provider value={pending}>{children}</Pending.Provider>
    </form>
  );
}

export function SubmitButton({ children, className, variant }: { children: React.ReactNode; className?: string; variant?: "default" | "outline" | "destructive" | "secondary" | "ghost" }) {
  const { pending: formPending } = useFormStatus();
  const pending = useContext(Pending) || formPending;
  return (
    <Button type="submit" disabled={pending} className={className} variant={variant}>
      {pending ? "…" : children}
    </Button>
  );
}

/** Button that runs a Server Action after confirm(); used for deletes and status changes. */
export function ActionButton({
  action, children, confirmText, variant = "outline", size = "sm", className,
}: {
  action: () => Promise<ActionResult | void>;
  children: React.ReactNode;
  confirmText?: string;
  variant?: "default" | "outline" | "destructive" | "secondary" | "ghost";
  size?: "sm" | "default" | "xs" | "icon-sm";
  className?: string;
}) {
  const router = useRouter();
  const { t } = useT();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button" variant={variant} size={size} disabled={pending} className={className}
      onClick={() => {
        if (confirmText && !window.confirm(confirmText)) return;
        start(async () => {
          const r = (await action()) ?? { ok: true };
          if (r.ok) toast.success(r.message ?? t.common.saved);
          else toast.error(r.error ?? t.common.error);
          router.refresh();
        });
      }}
    >
      {children}
    </Button>
  );
}

export function Field({ label, htmlFor, hint, children, className }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

const control =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30";

/** Native select: works with FormData/Server Actions and mobile pickers. */
export function NativeSelect({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select className={cn(control, "appearance-auto", className)} {...props}>
      {children}
    </select>
  );
}

export function CheckboxField({ label, className, ...props }: React.ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("inline-flex cursor-pointer items-center gap-2 text-sm", className)}>
      <input type="checkbox" className="size-4 accent-primary" {...props} />
      {label}
    </label>
  );
}
