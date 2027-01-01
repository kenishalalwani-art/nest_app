-- 0008: applied live by a second Claude session (as its migration 0004). Kept so a from-scratch replay matches production.
-- It redefines admin_user_profile(uuid,int); this app now uses admin_user_history (0007) instead. Additive, read-only functions.
-- Admin user directory and per-user history. Additive: new read-only functions, no table changes.
-- All functions are administrator-only (same gate as the rest of the admin API) and never return handover codes.

create or replace function public.admin_list_users(p_role text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need_admin();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select p.id, p.full_name, p.role, p.created_at, u.email,
      o.id as org_id, o.name as org_name, o.organisation_type as org_type, o.subtype, o.city, o.verification as org_verification,
      v.id as volunteer_id, v.verification as volunteer_verification, v.available,
      case p.role
        when 'donor' then (select count(*) from public.donations d where d.donor_id = p.id)
        when 'ngo' then (select count(*) from public.matches m where m.organisation_id = o.id)
        when 'volunteer' then (select count(*) from public.deliveries dl where dl.volunteer_id = v.id)
        else 0 end as activity_count,
      case p.role
        when 'donor' then (select count(*) from public.donations d where d.donor_id = p.id and d.status = 'DELIVERED')
        when 'ngo' then (select count(*) from public.matches m where m.organisation_id = o.id and m.status = 'DELIVERED')
        when 'volunteer' then (select count(*) from public.deliveries dl where dl.volunteer_id = v.id and dl.status = 'DELIVERED')
        else 0 end as completed_count
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.organisations o on o.owner_id = p.id
    left join public.volunteers v on v.user_id = p.id
    where p_role is null or p.role = p_role) x), '[]'::jsonb);
end $$;

create or replace function public.admin_donations(p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare lim int := least(greatest(coalesce(p_limit, 200), 1), 500);
begin
  perform public._need_admin();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select d.id, d.food, d.category, d.quantity, d.unit, d.status, d.created_at, d.collection_deadline,
      d.donor_id, p.full_name as donor_name, o.name as donor_org,
      (select count(*) from public.matches m where m.donation_id = d.id) as allocations
    from public.donations d join public.profiles p on p.id = d.donor_id left join public.organisations o on o.id = d.organisation_id
    order by d.created_at desc limit lim) x), '[]'::jsonb);
end $$;

create or replace function public.admin_allocations(p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare lim int := least(greatest(coalesce(p_limit, 200), 1), 500);
begin
  perform public._need_admin();
  return coalesce((select jsonb_agg(x order by x.created_at desc) from (
    select m.id, m.status, m.allocated_quantity as quantity, m.own_transport, m.created_at, m.updated_at,
      d.id as donation_id, d.food, d.unit, d.donor_id, dp.full_name as donor_name,
      o.owner_id as ngo_user_id, o.name as ngo_name,
      v.user_id as volunteer_user_id, vp.full_name as volunteer_name,
      dl.status as delivery_status, dl.collected_at, dl.delivered_at
    from public.matches m
    join public.donations d on d.id = m.donation_id
    join public.profiles dp on dp.id = d.donor_id
    join public.organisations o on o.id = m.organisation_id
    left join public.deliveries dl on dl.match_id = m.id
    left join public.volunteers v on v.id = dl.volunteer_id
    left join public.profiles vp on vp.id = v.user_id
    order by m.created_at desc limit lim) x), '[]'::jsonb);
end $$;

create or replace function public.admin_user_profile(p_user uuid, p_limit int default 200)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  lim int := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_role text; v_org uuid; v_vol uuid; res jsonb;
begin
  perform public._need_admin();
  select role into v_role from public.profiles where id = p_user;
  if v_role is null then raise exception 'User not found.'; end if;
  select id into v_org from public.organisations where owner_id = p_user;
  select id into v_vol from public.volunteers where user_id = p_user;

  res := jsonb_build_object(
    'profile', (select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role, 'created_at', p.created_at,
                  'email', u.email, 'last_sign_in_at', u.last_sign_in_at)
                from public.profiles p join auth.users u on u.id = p.id where p.id = p_user),
    'organisation', (select to_jsonb(o) - 'owner_id' from public.organisations o where o.id = v_org),
    'volunteer', (select jsonb_build_object('id', v.id, 'verification', v.verification, 'available', v.available, 'phone', v.phone,
                    'latitude', v.latitude, 'longitude', v.longitude, 'created_at', v.created_at) from public.volunteers v where v.id = v_vol),
    'truncated_at', lim);

  if v_role = 'donor' then
    res := res || jsonb_build_object(
      'stats', (select jsonb_build_object(
          'total', count(*),
          'completed', count(*) filter (where status = 'DELIVERED'),
          'active', count(*) filter (where status in ('LISTED', 'MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')),
          'cancelled', count(*) filter (where status = 'CANCELLED'),
          'rejected', count(*) filter (where status = 'REJECTED'),
          'expired_or_failed', count(*) filter (where status in ('EXPIRED', 'EXPIRED / WINDOW MISSED', 'FAILED DELIVERY')),
          'portions_delivered', coalesce((select sum(m.allocated_quantity) from public.matches m join public.donations d2 on d2.id = m.donation_id
                                          where d2.donor_id = p_user and m.status = 'DELIVERED'), 0))
        from public.donations where donor_id = p_user),
      'donations', coalesce((select jsonb_agg(x order by x.created_at desc) from (
          select d.id, d.food, d.category, d.quantity, d.unit, d.status, d.created_at, d.collection_deadline,
            (select coalesce(jsonb_agg(jsonb_build_object('match_id', m.id, 'ngo_user_id', o.owner_id, 'ngo_name', o.name, 'quantity', m.allocated_quantity,
                'status', m.status, 'volunteer_user_id', v.user_id, 'volunteer_name', vp.full_name, 'own_transport', m.own_transport,
                'delivery_status', dl.status, 'delivered_at', dl.delivered_at) order by m.created_at), '[]'::jsonb)
             from public.matches m join public.organisations o on o.id = m.organisation_id
             left join public.deliveries dl on dl.match_id = m.id left join public.volunteers v on v.id = dl.volunteer_id
             left join public.profiles vp on vp.id = v.user_id where m.donation_id = d.id) as allocations
          from public.donations d where d.donor_id = p_user order by d.created_at desc limit lim) x), '[]'::jsonb));

  elsif v_role = 'ngo' then
    res := res || jsonb_build_object(
      'stats', jsonb_build_object(
        'requirements', (select count(*) from public.requirements where organisation_id = v_org),
        'open_requirement_portions', coalesce((select sum(quantity) from public.requirements where organisation_id = v_org), 0),
        'total', (select count(*) from public.matches where organisation_id = v_org),
        'completed', (select count(*) from public.matches where organisation_id = v_org and status = 'DELIVERED'),
        'pending', (select count(*) from public.matches where organisation_id = v_org and status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')),
        'rejected_or_cancelled', (select count(*) from public.matches where organisation_id = v_org and status in ('REJECTED', 'CANCELLED', 'EXPIRED', 'FAILED DELIVERY')),
        'portions_received', coalesce((select sum(allocated_quantity) from public.matches where organisation_id = v_org and status = 'DELIVERED'), 0)),
      'requirements', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'category', r.category, 'quantity', r.quantity, 'urgency', r.urgency,
            'created_at', r.created_at) order by r.created_at desc) from public.requirements r where r.organisation_id = v_org), '[]'::jsonb),
      'allocations', coalesce((select jsonb_agg(x order by x.created_at desc) from (
          select m.id, m.status, m.allocated_quantity as quantity, m.own_transport, m.created_at, m.updated_at,
            d.id as donation_id, d.food, d.category, d.unit, d.donor_id, dp.full_name as donor_name, dorg.name as donor_org,
            v.user_id as volunteer_user_id, vp.full_name as volunteer_name,
            dl.status as delivery_status, dl.collected_at, dl.delivered_at,
            (select min(e.created_at) from public.status_events e where e.match_id = m.id and e.new_status = 'ACCEPTED') as accepted_at
          from public.matches m join public.donations d on d.id = m.donation_id join public.profiles dp on dp.id = d.donor_id
          left join public.organisations dorg on dorg.id = d.organisation_id
          left join public.deliveries dl on dl.match_id = m.id left join public.volunteers v on v.id = dl.volunteer_id
          left join public.profiles vp on vp.id = v.user_id
          where m.organisation_id = v_org order by m.created_at desc limit lim) x), '[]'::jsonb));

  elsif v_role = 'volunteer' then
    res := res || jsonb_build_object(
      'stats', jsonb_build_object(
        'total', (select count(*) from public.deliveries where volunteer_id = v_vol),
        'completed', (select count(*) from public.deliveries where volunteer_id = v_vol and status = 'DELIVERED'),
        'active', (select count(*) from public.deliveries where volunteer_id = v_vol and status in ('PENDING', 'ASSIGNED', 'COLLECTED')),
        'failed_or_cancelled', (select count(*) from public.deliveries where volunteer_id = v_vol and status in ('FAILED', 'CANCELLED')),
        'portions_delivered', coalesce((select sum(m.allocated_quantity) from public.deliveries dl join public.matches m on m.id = dl.match_id
                                        where dl.volunteer_id = v_vol and dl.status = 'DELIVERED'), 0)),
      'deliveries', coalesce((select jsonb_agg(x order by x.created_at desc) from (
          select dl.id, dl.status, dl.created_at, dl.collected_at, dl.delivered_at, m.id as match_id, m.status as match_status, m.allocated_quantity as quantity,
            d.id as donation_id, d.food, d.unit, d.collection_deadline, d.donor_id, dp.full_name as donor_name, dorg.name as donor_org,
            o.owner_id as ngo_user_id, o.name as ngo_name
          from public.deliveries dl join public.matches m on m.id = dl.match_id join public.donations d on d.id = m.donation_id
          join public.profiles dp on dp.id = d.donor_id left join public.organisations dorg on dorg.id = d.organisation_id
          join public.organisations o on o.id = m.organisation_id
          where dl.volunteer_id = v_vol order by dl.created_at desc limit lim) x), '[]'::jsonb));
  end if;

  res := res || jsonb_build_object('events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'what', e.description, 'status', e.new_status,
        'by_self', e.actor_id = p_user) order by e.created_at desc)
      from (select * from public.status_events se
            where se.actor_id = p_user
               or se.donation_id in (select id from public.donations where donor_id = p_user)
               or se.match_id in (select id from public.matches where organisation_id = v_org)
               or se.match_id in (select match_id from public.deliveries where volunteer_id = v_vol)
            order by se.created_at desc limit 60) e), '[]'::jsonb));
  return res;
end $$;

-- Explicit grants: administrators only (the functions also re-check the role internally).
revoke all on function public.admin_list_users(text), public.admin_donations(int), public.admin_allocations(int), public.admin_user_profile(uuid, int) from public, anon;
grant execute on function public.admin_list_users(text), public.admin_donations(int), public.admin_allocations(int), public.admin_user_profile(uuid, int) to authenticated;
