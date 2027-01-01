create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  username text,
  display_name text not null default '',
  role text not null default 'member' check (role in ('member', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.profiles alter column email drop not null;
alter table public.profiles add column if not exists username text;
create unique index if not exists profiles_username_lower_unique
on public.profiles (lower(username))
where username is not null;

create table if not exists public.tracks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  mood text not null default '',
  style text not null,
  bpm integer not null check (bpm between 1 and 300),
  musical_key text not null default '',
  audio_path text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.track_stats (
  track_id uuid primary key references public.tracks(id) on delete cascade,
  play_count bigint not null default 0 check (play_count >= 0)
);

create table if not exists public.site_stats (
  id smallint primary key default 1 check (id = 1),
  page_views bigint not null default 0 check (page_views >= 0)
);

insert into public.site_stats (id, page_views)
values (1, 0)
on conflict (id) do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  customer_email text not null,
  track_id uuid references public.tracks(id) on delete set null,
  track_title text not null,
  license_type text not null check (license_type in ('mp3_lease', 'trackout_lease', 'exclusive')),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'delivered', 'cancelled')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, username, display_name)
  values (
    new.id,
    case when new.raw_user_meta_data ->> 'username' is null then new.email else null end,
    lower(new.raw_user_meta_data ->> 'username'),
    coalesce(new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'username', '')
  )
  on conflict (id) do update
  set email = excluded.email,
      username = coalesce(public.profiles.username, excluded.username);
  return new;
end;
$$;

drop trigger if exists susboy_profile_on_signup on auth.users;
create trigger susboy_profile_on_signup
after insert on auth.users
for each row execute function public.create_profile_for_new_user();

create or replace function public.set_order_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists susboy_order_updated_at on public.orders;
create trigger susboy_order_updated_at
before update on public.orders
for each row execute function public.set_order_updated_at();

create or replace function public.record_page_view()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.site_stats (id, page_views)
  values (1, 1)
  on conflict (id) do update
  set page_views = public.site_stats.page_views + 1;
end;
$$;

create or replace function public.record_track_play(target_track_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.tracks where id = target_track_id) then
    raise exception 'Track does not exist';
  end if;

  insert into public.track_stats (track_id, play_count)
  values (target_track_id, 1)
  on conflict (track_id) do update
  set play_count = public.track_stats.play_count + 1;
end;
$$;

alter table public.profiles enable row level security;
alter table public.tracks enable row level security;
alter table public.track_stats enable row level security;
alter table public.site_stats enable row level security;
alter table public.orders enable row level security;

drop policy if exists "Members and admins can view profiles" on public.profiles;
create policy "Members and admins can view profiles"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "Anyone can view tracks" on public.tracks;
create policy "Anyone can view tracks"
on public.tracks for select to anon, authenticated
using (true);

drop policy if exists "Admins can add tracks" on public.tracks;
create policy "Admins can add tracks"
on public.tracks for insert to authenticated
with check (public.is_admin());

drop policy if exists "Admins can edit tracks" on public.tracks;
create policy "Admins can edit tracks"
on public.tracks for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can delete tracks" on public.tracks;
create policy "Admins can delete tracks"
on public.tracks for delete to authenticated
using (public.is_admin());

drop policy if exists "Admins can view track stats" on public.track_stats;
create policy "Admins can view track stats"
on public.track_stats for select to authenticated
using (public.is_admin());

drop policy if exists "Admins can view site stats" on public.site_stats;
create policy "Admins can view site stats"
on public.site_stats for select to authenticated
using (public.is_admin());

drop policy if exists "Users can view own orders and admins can view all" on public.orders;
create policy "Users can view own orders and admins can view all"
on public.orders for select to authenticated
using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists "Admins can add orders" on public.orders;
create policy "Admins can add orders"
on public.orders for insert to authenticated
with check (public.is_admin());

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
on public.orders for update to authenticated
using (public.is_admin())
with check (public.is_admin());

drop policy if exists "Admins can delete orders" on public.orders;
create policy "Admins can delete orders"
on public.orders for delete to authenticated
using (public.is_admin());

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.record_page_view() from public;
grant execute on function public.record_page_view() to anon, authenticated;
revoke all on function public.record_track_play(uuid) from public;
grant execute on function public.record_track_play(uuid) to anon, authenticated;

grant select on public.tracks to anon, authenticated;
grant select on public.profiles, public.track_stats, public.site_stats, public.orders to authenticated;
grant insert, update, delete on public.tracks, public.orders to authenticated;

insert into storage.buckets (id, name, public)
values ('beats', 'beats', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can stream beat files" on storage.objects;
create policy "Public can stream beat files"
on storage.objects for select to anon, authenticated
using (bucket_id = 'beats');

drop policy if exists "Admins can upload beat files" on storage.objects;
create policy "Admins can upload beat files"
on storage.objects for insert to authenticated
with check (bucket_id = 'beats' and public.is_admin());

drop policy if exists "Admins can update beat files" on storage.objects;
create policy "Admins can update beat files"
on storage.objects for update to authenticated
using (bucket_id = 'beats' and public.is_admin())
with check (bucket_id = 'beats' and public.is_admin());

drop policy if exists "Admins can delete beat files" on storage.objects;
create policy "Admins can delete beat files"
on storage.objects for delete to authenticated
using (bucket_id = 'beats' and public.is_admin());
