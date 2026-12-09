-- Users no longer bring their own provider keys: every greeting goes out through the app's own
-- email, SMS, Telegram and WhatsApp accounts (server env). The per-user connections and their
-- Vault secrets go away. New accounts start with 10 free SMS; after that they buy credit.

-- Vault secrets first: the delete trigger would do it row by row, this is one statement.
delete from vault.secrets where id in (select secret_id from public.channel_connections where secret_id is not null);
drop table public.channel_connections;  -- drops its triggers and policies with it
drop function public.set_channel_secret(uuid, text);
drop function public.get_channel_secret(uuid);
drop function public.delete_channel_secret();

alter table public.profiles alter column sms_credit set default 10;
