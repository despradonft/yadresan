-- Why the contact was added: only to remind the user ('remind'), or also to send the greeting
-- automatically ('greet'). Auto messages of 'remind' contacts are not planned.
alter table public.contacts add column purpose text not null default 'remind' check (purpose in ('remind', 'greet'));

update public.contacts c set purpose = 'greet'
 where exists (select 1 from public.auto_messages a where a.contact_id = c.id and a.enabled);

create trigger contacts_purge_jobs_on_purpose after update of purpose on public.contacts
  for each row when (old.purpose is distinct from new.purpose) execute function public.purge_unsent_jobs();
