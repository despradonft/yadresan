-- The Telegram and Rubika bots are gone: reminders reach the user as a notification (browser push, or local
-- alarms in the phone app) and by email. Rules drop those channels, unsent bot jobs go, the linking functions
-- go, and the stored chat ids are cleared (personal data no longer needed). The columns stay for old rows.

update public.reminder_rules
   set channels = coalesce(nullif(array_remove(array_remove(channels, 'telegram'), 'rubika'), '{}'), '{web_push}')
 where channels && array['telegram', 'rubika']::public.channel_type[];

delete from public.scheduled_jobs
 where channel in ('telegram', 'rubika')
   and (status in ('pending', 'awaiting_approval', 'approved') or (status = 'skipped' and run_at > now()));

alter table public.reminder_rules drop constraint reminder_rules_channels_check;
alter table public.reminder_rules add constraint reminder_rules_channels_check
  check (cardinality(channels) > 0 and channels <@ array['email', 'web_push', 'sms']::public.channel_type[]);

drop function public.create_telegram_link_code();
drop function public.unlink_telegram();
drop function public.unlink_rubika();

update public.profiles set telegram_chat_id = null, telegram_link_code = null, rubika_chat_id = null
 where telegram_chat_id is not null or telegram_link_code is not null or rubika_chat_id is not null;
