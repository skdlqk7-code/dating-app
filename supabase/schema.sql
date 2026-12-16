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
create policy "Users create matches containing self" on public.matches for insert to authenticated with check (auth.uid() = user_a or auth.uid() = user_b);
create policy "Matched users read messages" on public.messages for select to authenticated using (
  exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()))
);
create policy "Matched users send own messages" on public.messages for insert to authenticated with check (
  sender_id = auth.uid() and exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()))
);
create policy "Matched users submit one rating each" on public.ratings for insert to authenticated with check (
  reviewer_id = auth.uid() and exists (select 1 from public.matches m where m.id = match_id and (m.user_a = auth.uid() or m.user_b = auth.uid()) and (m.user_a = reviewee_id or m.user_b = reviewee_id))
);
create policy "Users view own ratings" on public.ratings for select to authenticated using (reviewer_id = auth.uid() or reviewee_id = auth.uid());

-- Realtime listens to inserts on this table over Supabase's WebSocket channel.
alter publication supabase_realtime add table public.messages;

-- Profile images: create a public bucket named `profile-photos` in Storage.
-- Storage policies should limit uploads to the authenticated user's own folder.
