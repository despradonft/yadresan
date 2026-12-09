import { redirect } from "next/navigation";
import { AppNav, MobileHeader } from "@/components/layout/app-nav";
import { PhoneReminders } from "@/components/pwa/phone-reminders";
import { ServiceWorkerRegister } from "@/components/pwa/sw-register";
import { AccentSync } from "@/components/profile/accent-sync";
import { createClient, requireUser } from "@/lib/supabase/server";
import { signedAvatarUrls } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";
import { phoneAlarmsOffAction } from "./actions";

async function logout() {
  "use server";
  await phoneAlarmsOffAction(); // a signed-out phone shows nothing (the login page clears its alarms): email again
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireUser();
  const profile = await getProfile(supabase);
  const avatar = profile.avatar_path ? (await signedAvatarUrls(supabase, [profile.avatar_path])).get(profile.avatar_path) ?? null : null;
  return (
    <div className="flex min-h-dvh" data-accent={profile.accent}>
      <AccentSync accent={profile.accent} />
      <AppNav logout={logout} me={{ name: profile.display_name, avatar }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader logout={logout} />
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 pb-24 md:p-8">{children}</main>
      </div>
      <ServiceWorkerRegister />
      <PhoneReminders />
    </div>
  );
}
