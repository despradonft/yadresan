import { readFile } from "node:fs/promises";
import path from "node:path";
import { isDemo } from "@/lib/supabase/demo";

/** Demo mode only: serves the system card backgrounds (and their .thumb.webp previews) from supabase/seed-assets. */
export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!isDemo || !/^[a-z0-9-]+(\.thumb\.webp|\.png)$/.test(name)) return new Response("not found", { status: 404 });
  const file = await readFile(path.join(process.cwd(), "supabase", "seed-assets", name)).catch(() => null);
  return file ? new Response(file, { headers: { "Content-Type": name.endsWith(".webp") ? "image/webp" : "image/png" } }) : new Response("not found", { status: 404 });
}
