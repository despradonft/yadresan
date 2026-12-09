import { gregorianToJalali, localDate, nextBirthday, toneFor } from "@/core/index.ts";
import { PageHeader } from "@/components/layout/app-nav";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { listContacts, toBirthDate } from "@/services/contacts.service";
import { cardBackgroundUrl, listCardTemplates } from "@/services/content.service";
import { getProfile } from "@/services/settings.service";
import { CardStudio } from "./card-studio";

export const generateMetadata = pageTitle((t) => t.nav.cards);

export default async function CardsPage({ searchParams }: { searchParams: Promise<{ contact?: string }> }) {
  const { contact } = await searchParams;
  const { supabase } = await requireUser();
  const { t } = await getDict();
  const [profile, templates, contacts] = await Promise.all([getProfile(supabase), listCardTemplates(supabase), listContacts(supabase)]);
  const today = localDate(new Date(), profile.timezone);

  return (
    <>
      <PageHeader title={t.cards.title} />
      <CardStudio
        templates={templates.map((x) => ({ ...x, background_url: cardBackgroundUrl(supabase, x.background_path) }))}
        initialPersonId={contact}
        sender={profile.display_name}
        people={contacts.map((c) => {
          const next = nextBirthday(toBirthDate(c), today);
          return { id: c.id, name: c.nickname || c.full_name, age: next.age, month: gregorianToJalali(next.date).m, relation: c.relation, tone: toneFor(c.relation, c.preferred_tone) };
        })}
      />
    </>
  );
}
