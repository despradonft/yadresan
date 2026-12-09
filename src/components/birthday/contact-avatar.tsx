import { avatarSvg, type AvatarGender } from "@/lib/avatar";
import { cn } from "@/lib/utils";

/** Photo when there is one, otherwise a cartoon face that hints at gender and age. */
export function ContactAvatar({ name, url, className, gender, age, seed }: {
  name: string; url?: string | null; className?: string; gender?: AvatarGender | null; age?: number | null; seed?: string;
}) {
  // A data URI keeps each SVG's internal ids (masks) from colliding with other avatars on the page.
  const src = url ?? `data:image/svg+xml;utf8,${encodeURIComponent(avatarSvg({ gender: gender ?? "unspecified", age, seed: seed ?? name }))}`;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- signed URL or inline SVG, not worth image optimization
    <img src={src} alt={url ? "" : name} className={cn("size-10 shrink-0 rounded-full bg-muted object-cover", className)} />
  );
}
