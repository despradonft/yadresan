import { PageHeader } from "@/components/layout/app-nav";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { getProfile } from "@/services/settings.service";
import { ImportClient } from "./import-client";

export const generateMetadata = pageTitle((t) => t.contacts.import);

export default async function ImportPage() {
  const { supabase } = await requireUser();
  const { t } = await getDict();
  const profile = await getProfile(supabase);
  return (
    <>
      <PageHeader title={t.importPage.title} />
      <ImportClient defaultCalendar={profile.default_calendar} />
    </>
  );
}
