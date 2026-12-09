-- Iranian market: Rubika bot linking, "forward" greetings, SMS credit bought through Zarinpal.

-- ---- channels ---------------------------------------------------------------
alter table public.reminder_rules drop constraint reminder_rules_channels_check;
alter table public.reminder_rules add constraint reminder_rules_channels_check
  check (cardinality(channels) > 0
         and channels <@ array['email', 'telegram', 'web_push', 'rubika']::public.channel_type[]);

-- rubika reaches only the user; forward is delivered to the user by the platform bots
alter table public.auto_messages drop constraint auto_messages_channel_check;
alter table public.auto_messages add constraint auto_messages_channel_check
  check (channel not in ('web_push', 'rubika'));

alter table public.channel_connections drop constraint channel_connections_channel_check;
alter table public.channel_connections add constraint channel_connections_channel_check
  check (channel not in ('whatsapp_link', 'web_push', 'rubika', 'forward'));

-- ---- profile: Rubika link + SMS credit (server-managed; the client column grant excludes them) ----
alter table public.profiles
  add column rubika_chat_id text unique check (char_length(rubika_chat_id) <= 100),
  add column sms_credit integer not null default 0 check (sms_credit >= 0);

create or replace function public.unlink_rubika()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set rubika_chat_id = null where id = auth.uid();
$$;

-- ---- SMS packages and payments ----------------------------------------------
create table public.sms_packages (
  id         text primary key check (id ~ '^[a-z0-9_]{1,30}$'),
  sms_count  integer not null check (sms_count > 0),
  price_rial integer not null check (price_rial >= 10000),
  sort       smallint not null default 0,
  is_active  boolean not null default true
);

create table public.payments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  package_id  text not null references public.sms_packages (id),
  sms_count   integer not null,
  amount_rial integer not null,
  authority   text not null unique check (char_length(authority) between 10 and 100),
  status      text not null default 'pending' check (status in ('pending', 'paid', 'failed')),
  ref_id      text,
  card_pan    text,
  created_at  timestamptz not null default now(),
  paid_at     timestamptz
);
create index payments_user_idx on public.payments (user_id, created_at desc);

alter table public.sms_packages enable row level security;
alter table public.payments enable row level security;
create policy "sms_packages: read active" on public.sms_packages for select to authenticated using (is_active);
create policy "payments: read own" on public.payments for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.sms_packages, public.payments from anon;
revoke insert, update, delete on public.sms_packages, public.payments from authenticated;

-- Records a started payment. Price and SMS count come from the package, never from the client,
-- so a cheap Zarinpal authority cannot be booked as a big package: verify checks the amount.
create or replace function public.start_payment(p_package text, p_authority text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.payments (user_id, package_id, sms_count, amount_rial, authority)
  select auth.uid(), p.id, p.sms_count, p.price_rial, p_authority
    from public.sms_packages p where p.id = p_package and p.is_active
  returning id into v_id;
  if v_id is null then
    raise exception 'unknown package' using errcode = 'P0002';
  end if;
  return v_id;
end $$;

-- Called by the server after Zarinpal verified the payment. Idempotent: credit is added once.
create or replace function public.complete_payment(p_authority text, p_ref_id text, p_card_pan text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_count integer;
begin
  update public.payments
     set status = 'paid', ref_id = p_ref_id, card_pan = p_card_pan, paid_at = now()
   where authority = p_authority and status = 'pending'
  returning user_id, sms_count into v_user, v_count;
  if v_user is null then
    return 0; -- unknown or already completed
  end if;
  update public.profiles set sms_credit = sms_credit + v_count where id = v_user;
  return v_count;
end $$;

create or replace function public.fail_payment(p_authority text)
returns void language sql security definer set search_path = '' as $$
  update public.payments set status = 'failed' where authority = p_authority and status = 'pending';
$$;

-- Dispatcher: take credit before sending through the platform SMS account; refund on failure.
create or replace function public.consume_sms_credit(p_user uuid, p_units integer)
returns boolean language sql security definer set search_path = '' as $$
  with u as (
    update public.profiles set sms_credit = sms_credit - p_units
     where id = p_user and p_units > 0 and sms_credit >= p_units
    returning 1)
  select exists (select 1 from u);
$$;

create or replace function public.refund_sms_credit(p_user uuid, p_units integer)
returns void language sql security definer set search_path = '' as $$
  update public.profiles set sms_credit = sms_credit + p_units where id = p_user and p_units > 0;
$$;

revoke execute on function public.unlink_rubika(), public.start_payment(text, text), public.complete_payment(text, text, text),
  public.fail_payment(text), public.consume_sms_credit(uuid, integer), public.refund_sms_credit(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.unlink_rubika(), public.start_payment(text, text) to authenticated;
grant execute on function public.complete_payment(text, text, text), public.fail_payment(text),
  public.consume_sms_credit(uuid, integer), public.refund_sms_credit(uuid, integer) to service_role;

-- Starter prices (Rial); change them in the table, no code change needed.
insert into public.sms_packages (id, sms_count, price_rial, sort) values
  ('sms_50', 50, 300000, 1),
  ('sms_200', 200, 1000000, 2),
  ('sms_1000', 1000, 4000000, 3)
on conflict (id) do nothing;
