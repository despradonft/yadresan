-- Wish walls: the user opens a page for someone's birthday (or another occasion, or for themselves) and shares a link to a group; friends leave a wish
-- (name, text, a sticker, a photo) without an account; at reveal_at the birthday person opens a second link.
-- Friends never touch these tables directly: the public pages write through the service role after checking the
-- share token, so there are no anon policies at all.

create table public.wish_walls (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  contact_id       uuid references public.contacts (id) on delete set null,
  honoree          text not null check (char_length(btrim(honoree)) between 1 and 60),
  -- what friends are writing for: a birthday, or any other moment worth a wall of messages
  occasion         text not null default 'birthday'
                   check (occasion in ('birthday', 'wedding', 'graduation', 'farewell', 'baby', 'get_well', 'congrats', 'other')),
  for_me           boolean not null default false, -- the user's own wall: friends write to them, they open it themselves
  age              integer check (age between 1 and 150),
  card_template_id uuid references public.card_templates (id) on delete set null,
  tune             text check (tune in ('hb-piano', 'hb-box', 'party')),
  reveal_at        timestamptz not null,
  -- two unrelated random tokens: friends get the share one, only the birthday person gets the reveal one
  share_token      text not null unique check (char_length(share_token) between 20 and 64),
  reveal_token     text not null unique check (char_length(reveal_token) between 20 and 64),
  require_approval boolean not null default false,
  is_open          boolean not null default true,
  -- the birthday person's one reply to everyone, shown on the friends' page after the reveal
  thanks           text check (char_length(thanks) <= 300),
  notified_at      timestamptz, -- last push to the owner about new wishes (at most one per 15 minutes)
  opened_sent      boolean not null default false, -- the owner was told the wall opened (scheduler-tick)
  seen_at          timestamptz, -- the honoree first tapped the gift open after the reveal (the owner gets one push)
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index wish_walls_user_idx on public.wish_walls (user_id, reveal_at desc);

create trigger wish_walls_updated_at before update on public.wish_walls
  for each row execute function public.set_updated_at();

create table public.wish_entries (
  id         uuid primary key default gen_random_uuid(),
  wall_id    uuid not null references public.wish_walls (id) on delete cascade,
  author     text not null check (char_length(btrim(author)) between 1 and 40),
  message    text not null check (char_length(btrim(message)) between 1 and 500),
  sticker    text check (sticker ~ '^[a-z0-9-]{1,60}$'),         -- a key of the 3D sticker packs
  photo_path text check (char_length(photo_path) <= 200),         -- 'wishes' bucket: <wall_id>/<uuid>.jpg
  voice_path text check (char_length(voice_path) <= 200),         -- 'wishes' bucket: <wall_id>/<uuid>.webm|m4a|ogg, at most 30 seconds
  approved   boolean not null default true,
  loved      boolean not null default false,                    -- the birthday person hearted it
  reply      text check (char_length(reply) <= 200),             -- the birthday person's answer to this one wish
  key_hash   text check (char_length(key_hash) = 64),            -- sha256 of the key only the writer's browser holds (take back before the reveal)
  created_at timestamptz not null default now()
);

create index wish_entries_wall_idx on public.wish_entries (wall_id, created_at);

alter table public.wish_walls   enable row level security;
alter table public.wish_entries enable row level security;

create policy wish_walls_own on public.wish_walls for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- The owner reads, approves and removes the wishes on their walls; inserts come only from the service role.
create policy wish_entries_owner_select on public.wish_entries for select to authenticated
  using (exists (select 1 from public.wish_walls w where w.id = wall_id and w.user_id = (select auth.uid())));
create policy wish_entries_owner_update on public.wish_entries for update to authenticated
  using (exists (select 1 from public.wish_walls w where w.id = wall_id and w.user_id = (select auth.uid())))
  with check (exists (select 1 from public.wish_walls w where w.id = wall_id and w.user_id = (select auth.uid())));
create policy wish_entries_owner_delete on public.wish_entries for delete to authenticated
  using (exists (select 1 from public.wish_walls w where w.id = wall_id and w.user_id = (select auth.uid())));

revoke all on public.wish_walls, public.wish_entries from anon;
revoke insert on public.wish_entries from authenticated;
-- the owner may only approve or hide; a friend's words, name and sticker are theirs
revoke update on public.wish_entries from authenticated;
grant update (approved) on public.wish_entries to authenticated;
-- tokens and the birthday person's reply are not the owner's to change
revoke update on public.wish_walls from authenticated;
grant update (reveal_at, require_approval, is_open, card_template_id, tune) on public.wish_walls to authenticated;

-- Photos friends attach; private, served to the owner and the birthday person through signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('wishes', 'wishes', false, 1048576, array['image/jpeg', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg'])
on conflict (id) do nothing;
