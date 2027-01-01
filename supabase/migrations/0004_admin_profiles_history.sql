-- 0004: admin user profiles + history, donation editing, NGO "available donations".
-- Additive only: new functions, no table changes, no data touched.
-- Rollback: drop function public.admin_directory(), public.admin_user_profile(uuid), public.update_donation(jsonb), public.ngo_available_donations();

-- One flattened row per donation x allocation (donations with no allocation appear once). Internal helper.
create or replace function public._history_rows()
returns table (
  donation_id uuid, food text, category text, unit text, donation_qty int, donation_created timestamptz, collection_deadline timestamptz,
  donation_status text, donor_id uuid, donor_name text, donor_org text,
  match_id uuid, allocated_quantity int, match_status text, match_created timestamptz, accepted_at timestamptz,
  ngo_user_id uuid, ngo_name text, delivery_status text, collected_at timestamptz, delivered_at timestamptz,
  vol_user_id uuid, vol_name text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.food, d.category, d.unit, d.quantity, d.created_at, d.collection_deadline, d.status, d.donor_id, dp.full_name, dorg.name,
         m.id, m.allocated_quantity, m.status, m.created_at,
         (select min(e.created_at) from public.status_events e where e.match_id = m.id and e.new_status = 'ACCEPTED'),
         no.owner_id, no.name, dl.status, dl.collected_at, dl.delivered_at, vv.user_id, vp.full_name
  from public.donations d
  join public.organisations dorg on dorg.id = d.organisation_id
  join public.profiles dp on dp.id = d.donor_id
  left join public.matches m on m.donation_id = d.id
  left join public.organisations no on no.id = m.organisation_id
  left join public.deliveries dl on dl.match_id = m.id
  left join public.volunteers vv on vv.id = dl.volunteer_id
  left join public.profiles vp on vp.id = vv.user_id;
$$;

-- Admin: every user plus recent donations / allocations, each carrying the user ids needed to open profiles.
create or replace function public.admin_directory()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need_admin();
  return jsonb_build_object(
    'users', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select p.id, p.full_name as name, p.role, u.email, u.created_at, o.id as org_id, o.name as org_name, o.subtype,
               coalesce(o.verification, v.verification) as verification, coalesce(o.address, null) as address, coalesce(o.phone, v.phone) as phone,
               v.available
        from public.profiles p join auth.users u on u.id = p.id
        left join public.organisations o on o.owner_id = p.id
        left join public.volunteers v on v.user_id = p.id) x), '[]'),
    'donations', coalesce((select jsonb_agg(x order by x.donation_created desc) from (
        select * from (select distinct on (donation_id) donation_id, food, category, unit, donation_qty, donation_created, collection_deadline,
               donation_status, donor_id, donor_name, donor_org from public._history_rows() order by donation_id) y
        order by donation_created desc limit 500) x), '[]'),
    'allocations', coalesce((select jsonb_agg(x order by x.match_created desc) from (
        select * from public._history_rows() where match_id is not null order by match_created desc limit 500) x), '[]'));
end $$;

-- Admin: one user's profile, summary statistics and full history. Reads real rows only.
create or replace function public.admin_user_profile(p_user uuid, p_limit int default 300)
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

-- Donor edits a donation that has not been offered to anyone yet.
create or replace function public.update_donation(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._need_user(); d public.donations%rowtype; v_id uuid := (p ->> 'id')::uuid;
  v_q int := (p ->> 'quantity')::int; v_prep timestamptz := (p ->> 'prepared_at')::timestamptz; v_dl timestamptz := (p ->> 'collection_deadline')::timestamptz;
begin
  perform public.sweep_expired();
  select * into d from public.donations where id = v_id and donor_id = u for update;
  if not found then raise exception 'Donation not found.'; end if;
  if d.status not in ('LISTED', 'EXPIRED / WINDOW MISSED') or exists (select 1 from public.matches where donation_id = v_id and status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')) then
    raise exception 'Only donations without active offers can be edited.';
  end if;
  if btrim(coalesce(p ->> 'food', '')) = '' then raise exception 'Food name is required.'; end if;
  if v_q is null or v_q < 1 then raise exception 'Quantity must be a positive whole number.'; end if;
  if (p ->> 'category') not in ('Cooked meals', 'Bakery', 'Packaged food', 'Produce', 'Dairy') then raise exception 'Invalid food category.'; end if;
  if (p ->> 'diet') not in ('Vegetarian', 'Non-vegetarian') then raise exception 'Choose vegetarian or non-vegetarian.'; end if;
  if (p ->> 'storage') not in ('ambient', 'refrigerated') then raise exception 'Invalid storage type.'; end if;
  if v_dl is null or v_prep is null then raise exception 'Preparation time and collection deadline are required.'; end if;
  if v_dl <= now() then raise exception 'Collection deadline must be in the future.'; end if;
  if v_dl <= v_prep then raise exception 'Collection deadline must be after the preparation time.'; end if;
  update public.donations set food = btrim(p ->> 'food'), category = p ->> 'category', diet = p ->> 'diet', quantity = v_q,
      unit = coalesce(nullif(p ->> 'unit', ''), unit), prepared_at = v_prep, storage = p ->> 'storage', handling = nullif(btrim(p ->> 'handling'), ''),
      collection_deadline = v_dl, description = nullif(btrim(p ->> 'description'), ''), status = 'LISTED'
   where id = v_id;
  perform public._log(v_id, null, d.status, 'LISTED', 'Donation details edited by donor');
end $$;

-- NGO: listed donations this organisation is currently eligible for (address withheld until it accepts an offer).
create or replace function public.ngo_available_donations()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := public._need_user(); o public.organisations%rowtype; res jsonb;
begin
  select * into o from public.organisations where owner_id = u and organisation_type = 'ngo';
  if not found or o.verification <> 'verified' then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(x order by x.collection_deadline), '[]') into res from (
    select d.id, d.food, d.category, d.diet, d.quantity, d.unit, d.collection_deadline, d.storage, org.name as donor_name,
           r.km, r.mins, r.total as score, r.max_alloc
    from public.donations d join public.organisations org on org.id = d.organisation_id
    cross join lateral (select * from public._rank(d.id) x where x.org_id = o.id and x.eligible) r
    where d.status = 'LISTED' and d.collection_deadline > now()) x;
  return res;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.admin_directory()', 'public.admin_user_profile(uuid,int)', 'public.update_donation(jsonb)', 'public.ngo_available_donations()'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  revoke all on function public._history_rows() from public, anon, authenticated;
end $$;
