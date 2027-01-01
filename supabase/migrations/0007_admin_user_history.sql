-- 0007: the other Claude account's 0004 (migration 0008 below) replaced public.admin_user_profile(uuid,int) on the live database.
-- The redesigned UI reads this richer shape, so it lives under its own name and both functions coexist.
-- Rollback: drop function public.admin_user_history(uuid, int);
-- Admin: one user's profile, summary statistics and full history. Reads real rows only.
create or replace function public.admin_user_history(p_user uuid, p_limit int default 300)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  prof jsonb; v_role text; v_org public.organisations%rowtype; v_vol public.volunteers%rowtype; v_rows jsonb; v_stats jsonb; v_reqs jsonb;
  v_total int; v_lim int := least(greatest(coalesce(p_limit, 300), 1), 1000);
begin
  perform public._need_admin();
  select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role, 'email', u.email, 'created_at', u.created_at,
                            'last_sign_in_at', u.last_sign_in_at, 'email_confirmed', u.email_confirmed_at is not null),
         p.role into prof, v_role
    from public.profiles p join auth.users u on u.id = p.id where p.id = p_user;
  if prof is null then raise exception 'User not found.'; end if;
  select * into v_org from public.organisations where owner_id = p_user;
  select * into v_vol from public.volunteers where user_id = p_user;

  if v_role = 'donor' then
    select count(distinct donation_id) into v_total from public._history_rows() where donor_id = p_user;
    select coalesce(jsonb_agg(x), '[]') into v_rows from (
      select * from public._history_rows() where donor_id = p_user order by donation_created desc, match_created limit v_lim) x;
    select jsonb_build_object(
      'total', count(*), 'completed', count(*) filter (where status = 'DELIVERED'),
      'active', count(*) filter (where status in ('LISTED', 'MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')),
      'cancelled', count(*) filter (where status = 'CANCELLED'),
      'rejected_or_expired', count(*) filter (where status in ('REJECTED', 'EXPIRED / WINDOW MISSED', 'FAILED DELIVERY')),
      'portions_delivered', coalesce((select sum(m.allocated_quantity) from public.matches m join public.donations dd on dd.id = m.donation_id
                                       where dd.donor_id = p_user and m.status = 'DELIVERED'), 0))
      into v_stats from public.donations where donor_id = p_user;

  elsif v_role = 'ngo' then
    select count(*) into v_total from public._history_rows() where ngo_user_id = p_user and match_id is not null;
    select coalesce(jsonb_agg(x), '[]') into v_rows from (
      select * from public._history_rows() where ngo_user_id = p_user and match_id is not null order by match_created desc limit v_lim) x;
    select jsonb_build_object(
      'allocations_total', count(*), 'completed', count(*) filter (where m.status = 'DELIVERED'),
      'pending', count(*) filter (where m.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')),
      'rejected_or_cancelled', count(*) filter (where m.status in ('REJECTED', 'CANCELLED', 'EXPIRED', 'FAILED DELIVERY')),
      'portions_received', coalesce(sum(m.allocated_quantity) filter (where m.status = 'DELIVERED'), 0),
      'requirements_on_record', (select count(*) from public.requirements q where q.organisation_id = v_org.id))
      into v_stats from public.matches m where m.organisation_id = v_org.id;
    select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'category', q.category, 'quantity', q.quantity, 'urgency', q.urgency, 'created_at', q.created_at)
                              order by q.created_at desc), '[]') into v_reqs from public.requirements q where q.organisation_id = v_org.id;

  elsif v_role = 'volunteer' then
    select count(*) into v_total from public._history_rows() where vol_user_id = p_user;
    select coalesce(jsonb_agg(x), '[]') into v_rows from (
      select * from public._history_rows() where vol_user_id = p_user order by coalesce(delivered_at, collected_at, match_created) desc limit v_lim) x;
    select jsonb_build_object(
      'assigned', count(*), 'completed', count(*) filter (where dl.status = 'DELIVERED'),
      'active', count(*) filter (where dl.status in ('ASSIGNED', 'COLLECTED')),
      'failed_or_cancelled', count(*) filter (where dl.status in ('FAILED', 'CANCELLED')))
      into v_stats from public.deliveries dl where dl.volunteer_id = v_vol.id;
  else
    v_rows := '[]'; v_stats := '{}'; v_total := 0;
  end if;

  return jsonb_build_object('profile', prof,
    'organisation', case when v_org.id is null then null else to_jsonb(v_org) - 'owner_id' end,
    'volunteer', case when v_vol.id is null then null else to_jsonb(v_vol) - 'user_id' end,
    'stats', coalesce(v_stats, '{}'), 'rows', v_rows, 'row_total', v_total, 'requirements', coalesce(v_reqs, '[]'));
end $$;

revoke all on function public.admin_user_history(uuid, int) from public, anon, authenticated;
grant execute on function public.admin_user_history(uuid, int) to authenticated;
