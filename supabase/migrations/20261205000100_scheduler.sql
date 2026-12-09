-- =============================================================================
-- Phase 2: scheduler support — job claiming, approval by token, Telegram linking, cron
-- =============================================================================

-- Atomically claims due jobs for the dispatcher. Jobs stuck in 'processing'
-- (worker crashed) are reclaimed after 10 minutes.
create or replace function public.claim_due_jobs(p_limit integer default 50)
returns setof public.scheduled_jobs language sql security definer set search_path = '' as $$
  update public.scheduled_jobs j
     set status = 'processing', locked_at = now(), attempts = j.attempts + 1
   where j.id in (
     select s.id from public.scheduled_jobs s
      where (s.status in ('pending', 'approved') and coalesce(s.next_attempt_at, s.run_at) <= now())
         or (s.status = 'processing' and s.locked_at < now() - interval '10 minutes')
      order by s.run_at
      limit greatest(1, least(p_limit, 500))
      for update skip locked)
  returning j.*;
$$;

-- Approves or rejects a job from a one-click link (email / push / Telegram button).
-- Callable without a session: the random token is the credential; only its hash is stored.
create or replace function public.decide_job_by_token(p_job_id uuid, p_token text, p_approve boolean)
returns public.job_status language plpgsql security definer set search_path = '' as $$
declare
  v_status public.job_status;
begin
  if p_token is null or char_length(p_token) < 20 or char_length(p_token) > 200 then
    raise exception 'invalid token' using errcode = '22023';
  end if;

  update public.scheduled_jobs
     set status      = case when p_approve then 'approved'::public.job_status else 'cancelled'::public.job_status end,
         approved_at = case when p_approve then now() else approved_at end
   where id = p_job_id
     and status = 'awaiting_approval'
     and approval_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
     and coalesce(approval_expires_at, run_at) > now()
  returning status into v_status;

  if v_status is null then
    raise exception 'job not found, already decided or expired' using errcode = 'P0002';
  end if;
  return v_status;
end $$;

-- Starts linking the user's Telegram account to the platform bot: t.me/<bot>?start=<code>
create or replace function public.create_telegram_link_code()
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_code text := encode(extensions.gen_random_bytes(12), 'hex');
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  update public.profiles set telegram_link_code = v_code where id = auth.uid();
  return v_code;
end $$;

create or replace function public.unlink_telegram()
returns void language sql security definer set search_path = '' as $$
  update public.profiles set telegram_chat_id = null, telegram_link_code = null where id = auth.uid();
$$;

revoke execute on function public.claim_due_jobs(integer), public.decide_job_by_token(uuid, text, boolean),
  public.create_telegram_link_code(), public.unlink_telegram()
  from public, anon, authenticated;
grant execute on function public.claim_due_jobs(integer) to service_role;
grant execute on function public.decide_job_by_token(uuid, text, boolean) to anon, authenticated, service_role;
grant execute on function public.create_telegram_link_code(), public.unlink_telegram() to authenticated;

-- -----------------------------------------------------------------------------
-- Cron: call the scheduler-tick Edge Function every minute.
-- Requires two Vault secrets (set once per environment, see docs/DEPLOY.md):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<random>', 'cron_secret');   -- same value as the CRON_SECRET function secret
-- Without them the job runs but posts nowhere (url is null) — harmless locally.
-- -----------------------------------------------------------------------------
select cron.schedule(
  'scheduler-tick',
  '* * * * *',
  $cron$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/scheduler-tick',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 55000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'project_url');
  $cron$
);
