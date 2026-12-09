-- The app no longer greets anyone on the user's behalf. Everything goes to the user: reminders, and
-- on the last day or two a suggested greeting + card they send themselves. Auto messages, approval
-- and the contact "purpose" go away; SMS becomes a reminder channel paid from the user's credit.

-- Greetings already planned would still be dispatched after the code ships.
delete from public.scheduled_jobs where source_type = 'birthday_message';
update public.scheduled_jobs set status = 'cancelled' where status in ('awaiting_approval', 'approved');

drop table public.auto_messages;  -- drops its triggers and policies with it
drop function public.check_auto_message_refs();
drop function public.decide_job_by_token(uuid, text, boolean);

drop trigger contacts_purge_jobs_on_purpose on public.contacts;
alter table public.contacts drop column purpose;

alter table public.reminder_rules drop constraint reminder_rules_channels_check;
alter table public.reminder_rules add constraint reminder_rules_channels_check
  check (cardinality(channels) > 0
         and channels <@ array['email', 'telegram', 'web_push', 'rubika', 'sms']::public.channel_type[]);

-- Suggested greetings are rendered from templates into reminder jobs now.
create or replace function public.purge_jobs_on_template_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.scheduled_jobs
   where user_id = old.user_id
     and source_type = 'reminder'
     and payload ? 'suggestion'
     and status = 'pending';
  return null;
end $$;
