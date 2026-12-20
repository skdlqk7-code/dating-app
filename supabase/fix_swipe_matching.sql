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
revoke all on function public.update_completed_match_ratings() from public, anon, authenticated;
