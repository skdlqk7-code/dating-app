-- Apply in Supabase SQL Editor for existing projects; safe to run more than once.
-- Table grants enable API access; row-level security policies still restrict each user's rows.
grant select, insert, update on table public.profiles to authenticated;
grant select, insert, update on table public.swipes to authenticated;
grant select on table public.matches to authenticated;
grant select, insert on table public.messages to authenticated;
grant select, insert on table public.ratings to authenticated;
