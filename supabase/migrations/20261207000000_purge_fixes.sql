-- Unsent jobs carry text and times rendered at planning; drop them when what they were built from changes.

-- Profile: timezone moves run_at, locale/display_name change the rendered text.
create or replace function public.purge_jobs_on_profile_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scheduled_jobs
   where user_id = new.id
     and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  return null;
end $$;

create trigger profiles_purge_jobs after update of timezone, locale, display_name on public.profiles
  for each row when (old.timezone is distinct from new.timezone
                  or old.locale is distinct from new.locale
                  or old.display_name is distinct from new.display_name)
  execute function public.purge_jobs_on_profile_change();

-- A contact's first own reminder rule replaces the defaults for that contact: drop the jobs the
-- default rules already planned, or the contact gets both sets.
create or replace function public.purge_jobs_on_contact_rule_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scheduled_jobs
   where contact_id = new.contact_id
     and source_type = 'reminder'
     and status in ('pending', 'approved');
  return null;
end $$;

create trigger reminder_rules_purge_on_insert after insert on public.reminder_rules
  for each row when (new.contact_id is not null)
  execute function public.purge_jobs_on_contact_rule_insert();

-- Editing or deleting a template changes greetings already rendered from it.
create or replace function public.purge_jobs_on_template_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scheduled_jobs
   where user_id = old.user_id
     and source_type = 'birthday_message'
     and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));
  return null;
end $$;

create trigger message_templates_purge_jobs after update or delete on public.message_templates
  for each row when (old.user_id is not null)
  execute function public.purge_jobs_on_template_change();
