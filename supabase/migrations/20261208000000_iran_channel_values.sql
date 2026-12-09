-- New channels for the Iranian market. Kept in their own migration: Postgres cannot use an enum
-- value in the same transaction that adds it.
--   rubika:  the platform's Rubika bot, to the user (reminders, approvals, cards)
--   forward: on the birthday the platform bots send the USER the card + text, ready to forward
--            in any messenger; no phone number or chat id of the contact is needed
alter type public.channel_type add value if not exists 'rubika';
alter type public.channel_type add value if not exists 'forward';
