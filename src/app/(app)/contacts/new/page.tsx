import { ContactForm } from "@/components/contacts/contact-form";
import { PageHeader } from "@/components/layout/app-nav";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { getProfile } from "@/services/settings.service";
import { createContactAction } from "../../actions";

export const generateMetadata = pageTitle((t) => t.contacts.new);

export default async function NewContactPage() {
  const { supabase } = await requireUser();
  const { t } = await getDict();
  const profile = await getProfile(supabase);
  return (
    <>
      <PageHeader title={t.contacts.new} />
      <ContactForm defaultCalendar={profile.default_calendar} action={createContactAction} />
    </>
  );
}
