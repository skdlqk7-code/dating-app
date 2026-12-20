-- Run this file in Supabase SQL Editor. Profiles and all user-generated data are protected by RLS.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  age integer not null check (age >= 19),
  city text not null default '',
  job text not null,
  bio text not null,
  photos text[] not null default '{}',
  interests text[] not null default '{}',
  rating numeric(2,1) not null default 0 check (rating between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profile_min_two_photos check (cardinality(photos) >= 2)
);

create table if not exists public.swipes (
  id uuid primary key default gen_random_uuid(),
  swiper_id uuid not null references public.profiles(id) on delete cascade,
  target_id uuid not null references public.profiles(id) on delete cascade,
  liked boolean not null,
  created_at timestamptz not null default now(),
  unique(swiper_id, target_id),
  check(swiper_id <> target_id)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  check(user_a < user_b),
  unique(user_a, user_b)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  reviewee_id uuid not null references public.profiles(id) on delete cascade,
  stars integer not null check(stars between 1 and 5),
  comment text check(char_length(comment) <= 500),
  created_at timestamptz not null default now(),
  unique(match_id, reviewer_id),
  check(reviewer_id <> reviewee_id)
);

alter table public.profiles enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.ratings enable row level security;

create policy "Profiles are visible to signed-in members" on public.profiles for select to authenticated using (true);
create policy "Users create own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
create policy "Users update own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Users manage own swipes" on public.swipes for all to authenticated using (auth.uid() = swiper_id) with check (auth.uid() = swiper_id);
create policy "Matched users can view matches" on public.matches for select to authenticated using (auth.uid() = user_a or auth.uid() = user_b);
-- Match creation is restricted to this function so clients cannot forge a match.
create or replace function public.create_match(other_user uuid)
returns public.matches
language plpgsql
security definer
set search_path = public
as $$
declare created public.matches;
begin
  if other_user = auth.uid() then raise exception 'Cannot match yourself'; end if;
  if not exists (select 1 from public.swipes where swiper_id = auth.uid() and target_id = other_user and liked)
     or not exists (select 1 from public.swipes where swiper_id = other_user and target_id = auth.uid() and liked) then
    raise exception 'A mutual like is required';
  end if;
  insert into public.matches(user_a, user_b)
  values (least(auth.uid(), other_user), greatest(auth.uid(), other_user))
  on conflict (user_a, user_b) do update set user_a = excluded.user_a
  returning * into created;
  return created;
end;
$$;
revoke all on function public.create_match(uuid) from public;
grant execute on function public.create_match(uuid) to authenticated;

create or replace function public.create_match_if_mutual(other_user uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare current_user_id uuid := auth.uid();
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if other_user is null or other_user = current_user_id then raise exception 'Invalid match target'; end if;
  if not exists (select 1 from public.swipes where swiper_id = current_user_id and target_id = other_user and liked)
     or not exists (select 1 from public.swipes where swiper_id = other_user and target_id = current_user_id and liked) then
    return false;
  end if;
  insert into public.matches(user_a, user_b)
  values (least(current_user_id, other_user), greatest(current_user_id, other_user))
  on conflict (user_a, user_b) do nothing;
  return true;
end;
$$;
revoke all on function public.create_match_if_mutual(uuid) from public, anon, authenticated;
grant execute on function public.create_match_if_mutual(uuid) to authenticated;

create policy "Matched users read messages" on public.messages for select to authenticated using (
  exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()))
);
create policy "Matched users send own messages" on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()))
);
create policy "Matched users submit one rating each" on public.ratings for insert to authenticated with check (
  reviewer_id = auth.uid() and exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()) and (m.user_a = reviewee_id or m.user_b = reviewee_id))
);
create policy "Reviewers can view ratings they submitted" on public.ratings for select to authenticated using (reviewer_id = auth.uid());

create or replace function public.update_completed_match_ratings()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.ratings where match_id = new.match_id) = 2 then
    update public.profiles p set rating = coalesce((
      select avg(r.stars)::numeric(2,1) from public.ratings r
      where r.reviewee_id = p.id and (select count(*) from public.ratings pair where pair.match_id = r.match_id) = 2
    ), 0), updated_at = now()
    where p.id in (select user_a from public.matches where id = new.match_id union select user_b from public.matches where id = new.match_id);
  end if;
  return new;
end;
$$;
revoke all on function public.update_completed_match_ratings() from public, anon, authenticated;
create trigger ratings_update_summary after insert on public.ratings
for each row execute function public.update_completed_match_ratings();

-- Realtime listens to inserts on this table over Supabase's WebSocket channel.
alter publication supabase_realtime add table public.messages;

-- Profile images: the public bucket is also created if it does not exist yet.
insert into storage.buckets(id, name, public) values ('profile-photos', 'profile-photos', true)
on conflict (id) do nothing;
create policy "public read profile photos" on storage.objects for select to public
using (bucket_id = 'profile-photos');
create policy "authenticated upload profile photos" on storage.objects for insert to authenticated
with check (bucket_id = 'profile-photos');
create policy "owner read profile photos" on storage.objects for select to authenticated
using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner update profile photos" on storage.objects for update to authenticated
using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "owner delete profile photos" on storage.objects for delete to authenticated
using (bucket_id = 'profile-photos' and (storage.foldername(name))[1] = auth.uid()::text);
