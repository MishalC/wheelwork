-- One row per saved pot. A pot never changes once it is on the shelf, so devices
-- only need to add missing ones. A removed pot keeps its row without the data,
-- which tells the player's other devices to remove it too.
create table public.pots (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (id ~ '^wheelwork\.piece\.v1\.[0-9]{1,17}(-[0-9]{1,3})?$'),
  data text check (octet_length(data) <= 3000000),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id),
  check ((data is null) = (deleted_at is not null))
);

alter table public.pots enable row level security;
revoke all on public.pots from anon, authenticated;
grant select, insert, update on public.pots to authenticated;

create policy "Players see their own pots" on public.pots
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Players add their own pots" on public.pots
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Players change their own pots" on public.pots
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Keep one account from using up the whole project.
create schema if not exists private;
create function private.limit_shelf() returns trigger
language plpgsql set search_path = '' as $$
declare
  kept bigint;
  rows_used bigint;
  bytes_used bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select count(*) filter (where p.data is not null), count(*), coalesce(sum(octet_length(p.data)), 0)
    into kept, rows_used, bytes_used
    from public.pots p where p.user_id = new.user_id and p.id <> new.id;
  if kept >= 500 or rows_used >= 5000 or bytes_used + octet_length(new.data) > 20000000 then
    raise exception 'shelf_full' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_shelf before insert or update of data on public.pots
  for each row when (new.data is not null) execute function private.limit_shelf();

-- Deletes the signed-in player and, through the foreign key, every pot they saved.
create function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_account() from public, anon, authenticated;
grant execute on function public.delete_account() to authenticated;

-- A daily check-in calls this so the free project is not paused.
create function public.ping() returns integer
language sql stable set search_path = '' as $$ select 1 $$;
revoke all on function public.ping() from public, anon, authenticated;
grant execute on function public.ping() to anon;
