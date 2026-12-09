import Image from "next/image";
import { AccentSync } from "@/components/profile/accent-sync";
import { IdentityForm } from "@/components/profile/identity-form";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { signedAvatarUrls } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";

export const generateMetadata = pageTitle((t) => t.profile.welcomeTitle);

/** First stop after the first phone sign-in: the account already exists, the user just personalizes it. */
export default async function WelcomePage() {
  const { supabase } = await requireUser();
  const { t } = await getDict();
  const profile = await getProfile(supabase);
  const avatar = profile.avatar_path ? (await signedAvatarUrls(supabase, [profile.avatar_path])).get(profile.avatar_path) ?? null : null;
  return (
    <main className="grid min-h-dvh place-items-center p-4" data-accent={profile.accent}>
      <AccentSync accent={profile.accent} />
      <div className="w-full max-w-md rounded-xl border bg-card p-6 sm:p-8">
        <div className="mb-6 grid gap-2 text-center">
          <Image src="/icons/icon.svg" alt="" width={56} height={56} className="mx-auto rounded-xl" />
          <h1 className="text-2xl font-bold">{t.profile.welcomeTitle}</h1>
          <p className="text-sm text-muted-foreground">{t.profile.welcomeLead}</p>
        </div>
        <IdentityForm profile={profile} avatarUrl={avatar} next="dashboard" />
      </div>
    </main>
  );
}
