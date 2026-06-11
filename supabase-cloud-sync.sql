create table if not exists public.synced_records (
  user_id text not null,
  store text not null check (store in ('notes', 'categories', 'location_albums')),
  id text not null,
  data jsonb not null,
  updated_at bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, store, id)
);

create table if not exists public.deleted_records (
  user_id text not null,
  store text not null check (store in ('notes', 'categories', 'location_albums')),
  id text not null,
  deleted_at bigint not null,
  created_at timestamptz not null default now(),
  primary key (user_id, store, id)
);

create index if not exists synced_records_user_store_idx
  on public.synced_records (user_id, store);

create index if not exists deleted_records_user_store_idx
  on public.deleted_records (user_id, store);

alter table public.synced_records enable row level security;
alter table public.deleted_records enable row level security;

-- MVP single-user policy: the browser anon key can sync rows for any user_id.
-- Use a private Supabase project and an unguessable VITE_CLOUD_SYNC_USER_ID.
-- For real multi-user accounts, replace this with Supabase Auth policies.
create policy "anon can read synced records"
  on public.synced_records
  for select
  to anon
  using (true);

create policy "anon can write synced records"
  on public.synced_records
  for all
  to anon
  using (true)
  with check (true);

create policy "anon can read deleted records"
  on public.deleted_records
  for select
  to anon
  using (true);

create policy "anon can write deleted records"
  on public.deleted_records
  for all
  to anon
  using (true)
  with check (true);
