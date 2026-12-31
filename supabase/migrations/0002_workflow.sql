-- N.E.S.T. 0002: workflow, matching engine and hardened permissions.
-- Applies on top of the initial schema (profiles, organisations, donations, requirements,
-- matches, volunteers, deliveries, status_events, notifications + signup trigger).
-- All state changes go through SECURITY DEFINER functions below; clients cannot write tables directly.

-- ---------------------------------------------------------------- schema adjustments
alter table public.organisations drop constraint if exists organisations_organisation_type_check;
alter table public.organisations add constraint organisations_organisation_type_check
  check (organisation_type in ('donor', 'ngo'));
alter table public.organisations add column if not exists subtype text;
alter table public.organisations add column if not exists phone text;
alter table public.organisations add column if not exists city text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'organisations_owner_key') then
    alter table public.organisations add constraint organisations_owner_key unique (owner_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'volunteers_user_key') then
    alter table public.volunteers add constraint volunteers_user_key unique (user_id);
  end if;
end $$;

alter table public.volunteers add column if not exists verification text not null default 'pending';
alter table public.volunteers add column if not exists phone text;
alter table public.volunteers drop constraint if exists volunteers_verification_check;
alter table public.volunteers add constraint volunteers_verification_check
  check (verification in ('pending', 'verified', 'rejected'));

alter table public.matches add column if not exists own_transport boolean not null default false;
alter table public.matches add column if not exists updated_at timestamptz not null default now();

alter table public.deliveries drop constraint if exists deliveries_status_check;
alter table public.deliveries add constraint deliveries_status_check
  check (status in ('PENDING', 'ASSIGNED', 'COLLECTED', 'DELIVERED', 'FAILED', 'CANCELLED'));

alter table public.donations drop constraint if exists donations_status_check;
alter table public.donations add constraint donations_status_check check (status in (
  'LISTED', 'MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED', 'DELIVERED', 'REJECTED',
  'CANCELLED', 'EXPIRED', 'FAILED DELIVERY', 'EXPIRED / WINDOW MISSED'));

-- Handover codes: readable only through functions (RLS on, no policies).
create table if not exists public.handover_codes (
  match_id uuid primary key references public.matches (id) on delete cascade,
  code text not null check (code ~ '^[0-9]{4}$'),
  attempts int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.handover_codes enable row level security;

create index if not exists matches_donation_idx on public.matches (donation_id);
create index if not exists matches_org_status_idx on public.matches (organisation_id, status);
create index if not exists donations_status_deadline_idx on public.donations (status, collection_deadline);
create index if not exists donations_donor_idx on public.donations (donor_id);
create index if not exists requirements_org_idx on public.requirements (organisation_id);
create index if not exists deliveries_volunteer_idx on public.deliveries (volunteer_id);
create index if not exists notifications_user_idx on public.notifications (user_id, is_read);
create index if not exists status_events_donation_idx on public.status_events (donation_id);

-- ---------------------------------------------------------------- helpers (internal)
create or replace function public._km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select 12742 * asin(sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)));
$$;

create or replace function public._uid() returns uuid language sql stable set search_path = '' as $$
  select (select auth.uid());
$$;

create or replace function public._need_user() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null then raise exception 'You must be signed in.'; end if;
  return u;
end $$;

create or replace function public._role() returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid());
$$;

create or replace function public._log(p_donation uuid, p_match uuid, p_prev text, p_new text, p_desc text)
returns void language sql security definer set search_path = '' as $$
  insert into public.status_events (actor_id, donation_id, match_id, previous_status, new_status, description)
  values ((select auth.uid()), p_donation, p_match, p_prev, p_new, p_desc);
$$;

create or replace function public._notify(p_user uuid, p_title text, p_msg text)
returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, title, message) values (p_user, p_title, p_msg);
$$;

-- Donation status is derived from its matches (same rules as the original prototype).
create or replace function public._refresh_donation(p_donation uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  cur text; total int; live int; delivered int; failed int; v_flow text; v_new text;
  flow text[] := array['MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED'];
begin
  select status into cur from public.donations where id = p_donation;
  if cur = 'CANCELLED' then return cur; end if;
  select count(*), count(*) filter (where status <> 'REJECTED'),
         count(*) filter (where status = 'DELIVERED'),
         count(*) filter (where status = 'FAILED DELIVERY')
    into total, live, delivered, failed
    from public.matches where donation_id = p_donation;
  select m.status into v_flow from public.matches m
    where m.donation_id = p_donation and m.status = any (flow)
    order by array_position(flow, m.status) limit 1;
  if total = 0 then v_new := 'LISTED';
  elsif live = 0 then v_new := 'REJECTED';
  elsif delivered = live then v_new := 'DELIVERED';
  elsif v_flow is not null then v_new := v_flow;
  elsif delivered > 0 then v_new := 'DELIVERED';
  elsif failed > 0 then v_new := 'FAILED DELIVERY';
  else v_new := 'EXPIRED / WINDOW MISSED';
  end if;
  update public.donations set status = v_new where id = p_donation and status <> v_new;
  return v_new;
end $$;

-- ---------------------------------------------------------------- matching engine
-- Deterministic port of rankRecipients() from src/lib/matching.ts. AI never touches this.
-- Weights (design choices, not validated): urgency 30, distance 25, quantity 20, category 15, capacity 10.
-- Travel: 25 km/h + 15 min handling.
create or replace function public._rank(p_donation uuid)
returns table (
  org_id uuid, org_name text, eligible boolean, reasons text[],
  total numeric, s_urg numeric, s_dist numeric, s_qty numeric, s_comp numeric, s_cap numeric,
  km numeric, mins int, max_alloc int, free_cap int, need int, req_urgency text,
  suggested int, explanation text)
language plpgsql security definer set search_path = '' as $$
declare
  d public.donations%rowtype;
  v_left numeric;
begin
  select * into d from public.donations where id = p_donation;
  if not found then raise exception 'Donation not found.'; end if;
  v_left := extract(epoch from (d.collection_deadline - now())) / 60.0;

  return query
  with base as (
    select o.id, o.name, o.categories, o.vegetarian_only, o.has_cold_storage,
      (o.capacity - coalesce((select sum(m.allocated_quantity) from public.matches m
         where m.organisation_id = o.id and m.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')), 0))::int as free_cap,
      case when o.latitude is null or o.longitude is null or d.latitude is null or d.longitude is null then null
           else public._km(d.latitude, d.longitude, o.latitude, o.longitude) end as km
    from public.organisations o
    where o.organisation_type = 'ngo' and o.verification = 'verified'
  ),
  calc as (
    select b.*,
      case when b.km is null then null else round((b.km / 25.0 * 60.0)::numeric)::int + 15 end as mins,
      rq.remaining as req_remaining, rq.urgency as req_urgency
    from base b
    left join lateral (
      select x.remaining, x.urgency from (
        select r.urgency, r.created_at,
          r.quantity - coalesce((select sum(m.allocated_quantity) from public.matches m
            join public.donations dd on dd.id = m.donation_id
            where m.organisation_id = b.id and dd.category = d.category
              and m.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')), 0) as remaining
        from public.requirements r
        where r.organisation_id = b.id and r.category = d.category and r.quantity > 0
      ) x where x.remaining > 0 order by x.created_at limit 1
    ) rq on true
  ),
  checked as (
    select c.*,
      array_remove(array[
        case when not (d.category = any (c.categories)) then 'Does not accept ' || d.category end,
        case when d.diet = 'Non-vegetarian' and c.vegetarian_only then 'Vegetarian-only kitchen' end,
        case when d.storage = 'refrigerated' and not c.has_cold_storage then 'No cold storage for this food' end,
        case when c.free_cap <= 0 then 'No available capacity' end,
        case when c.km is null then 'Organisation location missing'
             when c.mins > v_left then 'Cannot be collected in time (~' || c.mins || ' min needed, ' || greatest(0, round(v_left))::int || ' left)' end
      ], null) as reasons,
      coalesce(c.req_remaining, c.free_cap)::int as need_q
    from calc c
  ),
  scored as (
    select k.*,
      least(d.quantity, k.need_q, k.free_cap)::int as max_a,
      case k.req_urgency when 'critical' then 100 when 'high' then 75 when 'medium' then 50 when 'low' then 25 else 20 end::numeric as su,
      greatest(0, 100 - k.km * 7)::numeric as sd,
      case when k.need_q > 0 then 100.0 * least(d.quantity, k.need_q) / greatest(d.quantity, k.need_q) else 0 end::numeric as sq,
      (case when k.req_urgency is not null then 100 else 60 end)::numeric as sc,
      (100.0 * least(1::numeric, k.free_cap::numeric / d.quantity))::numeric as sp
    from checked k
  ),
  totals as (
    select s.*, round((0.30 * s.su + 0.25 * s.sd + 0.20 * s.sq + 0.15 * s.sc + 0.10 * s.sp)::numeric, 1) as tot
    from scored s where cardinality(s.reasons) = 0
  ),
  ranked as (
    select t.*,
      row_number() over (order by t.tot desc, t.id) as rk,
      coalesce(sum(t.max_a) over (order by t.tot desc, t.id rows between unbounded preceding and 1 preceding), 0) as prev_max
    from totals t
  )
  select r.id, r.name, true, r.reasons, r.tot, r.su, r.sd, r.sq, r.sc, r.sp,
    round(r.km::numeric, 1), r.mins, r.max_a, r.free_cap, r.need_q, r.req_urgency,
    least(r.max_a, d.quantity - least(d.quantity, r.prev_max))::int,
    format('Ranked #%s (%s/100). %s About %s km away, ~%s min including handling. Can take up to %s of %s portions; %s portions of capacity free.',
      r.rk, r.tot,
      case when r.req_urgency is not null then 'Open need: ' || r.need_q || ' portions, urgency ' || r.req_urgency || '.'
           else 'No open requirement posted; scored as low urgency.' end,
      round(r.km::numeric, 1), r.mins, r.max_a, d.quantity, r.free_cap)
  from ranked r
  union all
  select k.id, k.name, false, k.reasons, null::numeric, null::numeric, null::numeric, null::numeric, null::numeric, null::numeric,
    round(k.km::numeric, 1), k.mins, 0, k.free_cap, k.need_q, k.req_urgency, 0, null::text
  from checked k where cardinality(k.reasons) > 0
  order by 3 desc, 5 desc nulls last, 2;
end $$;

-- ---------------------------------------------------------------- profile / organisation / volunteer setup
create or replace function public.save_organisation(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._need_user(); r text := public._role(); v_id uuid;
  v_name text := btrim(coalesce(p ->> 'name', ''));
  v_cats text[] := coalesce(array(select jsonb_array_elements_text(coalesce(p -> 'categories', '[]'::jsonb))), '{}');
  v_cap int := coalesce(nullif(p ->> 'capacity', '')::int, 0);
begin
  if r not in ('donor', 'ngo') then raise exception 'Only donor and NGO accounts have an organisation.'; end if;
  if v_name = '' then raise exception 'Organisation name is required.'; end if;
  if coalesce(btrim(p ->> 'address'), '') = '' then raise exception 'Address is required.'; end if;
  if (p ->> 'latitude') is null or (p ->> 'longitude') is null then raise exception 'Please set the location on the map (search the address or use your current location).'; end if;
  if (p ->> 'latitude')::float not between -90 and 90 or (p ->> 'longitude')::float not between -180 and 180 then raise exception 'Invalid coordinates.'; end if;
  if r = 'ngo' then
    if cardinality(v_cats) = 0 then raise exception 'Choose at least one food category you accept.'; end if;
    if v_cap < 1 then raise exception 'Capacity must be at least 1 portion.'; end if;
  else
    v_cats := '{}'; v_cap := 0;
  end if;
  insert into public.organisations (owner_id, name, organisation_type, subtype, address, city, phone, latitude, longitude,
      categories, capacity, vegetarian_only, has_cold_storage)
  values (u, v_name, r, nullif(btrim(p ->> 'subtype'), ''), btrim(p ->> 'address'), nullif(btrim(p ->> 'city'), ''),
      nullif(btrim(p ->> 'phone'), ''), (p ->> 'latitude')::float, (p ->> 'longitude')::float, v_cats, v_cap,
      coalesce((p ->> 'vegetarian_only')::boolean, false), coalesce((p ->> 'has_cold_storage')::boolean, false))
  on conflict (owner_id) do update set
      name = excluded.name, subtype = excluded.subtype, address = excluded.address, city = excluded.city, phone = excluded.phone,
      latitude = excluded.latitude, longitude = excluded.longitude, categories = excluded.categories,
      capacity = excluded.capacity, vegetarian_only = excluded.vegetarian_only, has_cold_storage = excluded.has_cold_storage
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.save_volunteer(p_lat double precision, p_lng double precision, p_phone text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); v_id uuid;
begin
  if public._role() <> 'volunteer' then raise exception 'Only volunteer accounts have a volunteer profile.'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'Please set your location (search an address or use your current location).';
  end if;
  insert into public.volunteers (user_id, latitude, longitude, phone) values (u, p_lat, p_lng, nullif(btrim(p_phone), ''))
  on conflict (user_id) do update set latitude = excluded.latitude, longitude = excluded.longitude, phone = excluded.phone
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.set_availability(p_available boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.volunteers set available = p_available where user_id = public._need_user();
  if not found then raise exception 'Complete your volunteer profile first.'; end if;
end $$;

create or replace function public.update_my_name(p_name text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if btrim(coalesce(p_name, '')) = '' then raise exception 'Name cannot be empty.'; end if;
  update public.profiles set full_name = btrim(p_name) where id = public._need_user();
end $$;

-- ---------------------------------------------------------------- requirements
create or replace function public.post_requirement(p_category text, p_qty int, p_urgency text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); o public.organisations%rowtype; v_id uuid;
begin
  select * into o from public.organisations where owner_id = u and organisation_type = 'ngo';
  if not found then raise exception 'Create your organisation first.'; end if;
  if o.verification <> 'verified' then raise exception 'Your organisation must be verified by an admin before posting requirements.'; end if;
  if p_qty is null or p_qty < 1 then raise exception 'Enter a positive whole number of portions.'; end if;
  if p_urgency not in ('critical', 'high', 'medium', 'low') then raise exception 'Invalid urgency.'; end if;
  if not (p_category = any (o.categories)) then raise exception 'Add this category to your accepted categories first.'; end if;
  insert into public.requirements (organisation_id, category, quantity, urgency) values (o.id, p_category, p_qty, p_urgency)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.delete_requirement(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.requirements r using public.organisations o
   where r.id = p_id and o.id = r.organisation_id and o.owner_id = public._need_user();
end $$;

-- ---------------------------------------------------------------- donations
create or replace function public.create_donation(p jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._need_user(); o public.organisations%rowtype; v_id uuid;
  v_q int := (p ->> 'quantity')::int;
  v_prep timestamptz := (p ->> 'prepared_at')::timestamptz;
  v_dl timestamptz := (p ->> 'collection_deadline')::timestamptz;
  v_lat float := coalesce((p ->> 'latitude')::float, null);
  v_lng float := coalesce((p ->> 'longitude')::float, null);
begin
  perform public.sweep_expired();
  if public._role() <> 'donor' then raise exception 'Only donor accounts can list donations.'; end if;
  select * into o from public.organisations where owner_id = u;
  if not found then raise exception 'Create your organisation profile first.'; end if;
  if coalesce((p ->> 'confirmed')::boolean, false) is not true then
    raise exception 'Please confirm the details are accurate. N.E.S.T. does not certify food safety.';
  end if;
  if btrim(coalesce(p ->> 'food', '')) = '' then raise exception 'Food name is required.'; end if;
  if v_q is null or v_q < 1 then raise exception 'Quantity must be a positive whole number.'; end if;
  if (p ->> 'category') not in ('Cooked meals', 'Bakery', 'Packaged food', 'Produce', 'Dairy') then raise exception 'Invalid food category.'; end if;
  if (p ->> 'diet') not in ('Vegetarian', 'Non-vegetarian') then raise exception 'Choose vegetarian or non-vegetarian.'; end if;
  if (p ->> 'storage') not in ('ambient', 'refrigerated') then raise exception 'Invalid storage type.'; end if;
  if v_prep is null or v_dl is null then raise exception 'Preparation time and collection deadline are required.'; end if;
  if v_dl <= now() then raise exception 'Collection deadline must be in the future.'; end if;
  if v_dl <= v_prep then raise exception 'Collection deadline must be after the preparation time.'; end if;
  if v_lat is null or v_lng is null then v_lat := o.latitude; v_lng := o.longitude; end if;
  insert into public.donations (donor_id, organisation_id, food, category, diet, quantity, unit, prepared_at, storage, handling,
      address, latitude, longitude, collection_deadline, description)
  values (u, o.id, btrim(p ->> 'food'), p ->> 'category', p ->> 'diet', v_q, coalesce(nullif(p ->> 'unit', ''), 'portions'), v_prep,
      p ->> 'storage', nullif(btrim(p ->> 'handling'), ''), coalesce(nullif(btrim(p ->> 'address'), ''), o.address), v_lat, v_lng, v_dl,
      nullif(btrim(p ->> 'description'), ''))
  returning id into v_id;
  perform public._log(v_id, null, null, 'LISTED', 'Donation listed');
  return v_id;
end $$;

create or replace function public.rank_recipients(p_donation uuid)
returns table (
  org_id uuid, org_name text, eligible boolean, reasons text[],
  total numeric, s_urg numeric, s_dist numeric, s_qty numeric, s_comp numeric, s_cap numeric,
  km numeric, mins int, max_alloc int, free_cap int, need int, req_urgency text, suggested int, explanation text)
language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user();
begin
  perform public.sweep_expired();
  if not exists (select 1 from public.donations where id = p_donation and (donor_id = u or public._role() = 'admin')) then
    raise exception 'Donation not found.';
  end if;
  return query select * from public._rank(p_donation);
end $$;

-- Donor approves a (possibly edited) split. Every cap is recomputed here, never trusted from the client.
create or replace function public.create_matches(p_donation uuid, p_alloc jsonb)
returns int language plpgsql security definer set search_path = '' as $$
declare
  u uuid := public._need_user(); d public.donations%rowtype; r record; v_qty int; v_sum int := 0; v_n int := 0;
  v_key text; v_match uuid; v_owner uuid;
begin
  perform pg_advisory_xact_lock(hashtext('nest_allocation'));
  perform public.sweep_expired();
  select * into d from public.donations where id = p_donation and donor_id = u for update;
  if not found then raise exception 'Donation not found.'; end if;
  if d.status = 'CANCELLED' then raise exception 'This donation was cancelled.'; end if;
  if d.collection_deadline <= now() then raise exception 'The collection window has passed.'; end if;
  if exists (select 1 from public.matches where donation_id = p_donation and status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')) then
    raise exception 'This donation already has an active allocation.';
  end if;
  if p_alloc is null or jsonb_typeof(p_alloc) <> 'object' then raise exception 'Allocation must be an object of organisation id to quantity.'; end if;
  -- every requested organisation must be currently eligible
  for v_key in select jsonb_object_keys(p_alloc) loop
    if not exists (select 1 from public._rank(p_donation) x where x.eligible and x.org_id::text = v_key) then
      raise exception 'An organisation in your allocation is not eligible for this donation.';
    end if;
  end loop;
  for r in select * from public._rank(p_donation) x where x.eligible order by x.total desc loop
    v_qty := coalesce((p_alloc ->> r.org_id::text)::numeric, 0)::int;
    if (p_alloc ->> r.org_id::text) is not null and (p_alloc ->> r.org_id::text)::numeric <> v_qty then
      raise exception '% : allocation must be a whole number.', r.org_name;
    end if;
    if v_qty < 0 or v_qty > r.max_alloc then
      raise exception '%: allocation must be between 0 and %.', r.org_name, r.max_alloc;
    end if;
    v_sum := v_sum + v_qty;
  end loop;
  if v_sum > d.quantity then raise exception 'Total allocation exceeds the % portions available.', d.quantity; end if;
  if v_sum = 0 then raise exception 'Allocate a quantity to at least one recipient.'; end if;
  for r in select * from public._rank(p_donation) x where x.eligible order by x.total desc loop
    v_qty := coalesce((p_alloc ->> r.org_id::text)::numeric, 0)::int;
    continue when v_qty = 0;
    insert into public.matches (donation_id, organisation_id, allocated_quantity, score, urgency_score, distance_score, quantity_score,
        category_score, capacity_score, explanation, status)
    values (p_donation, r.org_id, v_qty, r.total, r.s_urg, r.s_dist, r.s_qty, r.s_comp, r.s_cap, r.explanation, 'MATCHED')
    returning id into v_match;
    perform public._log(p_donation, v_match, null, 'MATCHED', format('Allocated %s to %s (score %s)', v_qty, r.org_name, r.total));
    select owner_id into v_owner from public.organisations where id = r.org_id;
    perform public._notify(v_owner, 'New donation offer', format('%s portions of %s are offered to you. Collect by %s.', v_qty, d.food, to_char(d.collection_deadline at time zone 'Asia/Kolkata', 'DD Mon HH24:MI')));
    v_n := v_n + 1;
  end loop;
  perform public._refresh_donation(p_donation);
  return v_n;
end $$;

create or replace function public.cancel_donation(p_donation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); d public.donations%rowtype; m record;
begin
  select * into d from public.donations where id = p_donation and donor_id = u for update;
  if not found then raise exception 'Donation not found.'; end if;
  if d.status in ('CANCELLED', 'DELIVERED') then raise exception 'This donation can no longer be cancelled.'; end if;
  if exists (select 1 from public.matches where donation_id = p_donation and status = 'COLLECTED') then
    raise exception 'Food is already collected; report a failed delivery instead of cancelling.';
  end if;
  for m in select mm.id, mm.status, o.owner_id from public.matches mm join public.organisations o on o.id = mm.organisation_id
           where mm.donation_id = p_donation and mm.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED') loop
    update public.matches set status = 'CANCELLED', updated_at = now() where id = m.id;
    update public.deliveries set status = 'CANCELLED' where match_id = m.id;
    perform public._log(p_donation, m.id, m.status, 'CANCELLED', 'Donation cancelled by donor');
    perform public._notify(m.owner_id, 'Donation cancelled', format('The donor cancelled %s.', d.food));
  end loop;
  update public.donations set status = 'CANCELLED' where id = p_donation;
  perform public._log(p_donation, null, d.status, 'CANCELLED', 'Donation cancelled');
end $$;

-- ---------------------------------------------------------------- recipient actions
create or replace function public.respond_offer(p_match uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); m public.matches%rowtype; d public.donations%rowtype; o public.organisations%rowtype; v_code text;
begin
  perform public.sweep_expired();
  select mm.* into m from public.matches mm join public.organisations oo on oo.id = mm.organisation_id
   where mm.id = p_match and oo.owner_id = u for update of mm;
  if not found then raise exception 'Offer not found.'; end if;
  if m.status <> 'MATCHED' then raise exception 'This offer is already % and cannot be changed.', lower(m.status); end if;
  select * into d from public.donations where id = m.donation_id;
  select * into o from public.organisations where id = m.organisation_id;
  if p_accept then
    v_code := (1000 + (('x' || left(replace(gen_random_uuid()::text, '-', ''), 7))::bit(28)::int % 9000))::text;
    update public.matches set status = 'ACCEPTED', updated_at = now() where id = p_match;
    insert into public.deliveries (match_id, status) values (p_match, 'PENDING') on conflict (match_id) do nothing;
    insert into public.handover_codes (match_id, code) values (p_match, v_code) on conflict (match_id) do nothing;
    perform public._log(m.donation_id, p_match, 'MATCHED', 'ACCEPTED', o.name || ' accepted the offer');
    perform public._notify(d.donor_id, 'Offer accepted', format('%s accepted %s portions of %s.', o.name, m.allocated_quantity, d.food));
  else
    update public.matches set status = 'REJECTED', updated_at = now() where id = p_match;
    perform public._log(m.donation_id, p_match, 'MATCHED', 'REJECTED', o.name || ' rejected the offer');
    perform public._notify(d.donor_id, 'Offer rejected', format('%s declined %s portions of %s. You can re-allocate.', o.name, m.allocated_quantity, d.food));
  end if;
  perform public._refresh_donation(m.donation_id);
end $$;

create or replace function public.use_own_transport(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); m public.matches%rowtype; o public.organisations%rowtype;
begin
  select mm.* into m from public.matches mm join public.organisations oo on oo.id = mm.organisation_id
   where mm.id = p_match and oo.owner_id = u for update of mm;
  if not found then raise exception 'Offer not found.'; end if;
  if m.status <> 'ACCEPTED' then raise exception 'Own transport can only be chosen for an accepted offer waiting for pickup.'; end if;
  select * into o from public.organisations where id = m.organisation_id;
  update public.matches set status = 'PICKUP ASSIGNED', own_transport = true, updated_at = now() where id = p_match;
  update public.deliveries set status = 'ASSIGNED' where match_id = p_match;
  perform public._log(m.donation_id, p_match, 'ACCEPTED', 'PICKUP ASSIGNED', o.name || ' arranged its own transport');
  perform public._refresh_donation(m.donation_id);
end $$;

-- ---------------------------------------------------------------- volunteer / courier actions
create or replace function public.take_task(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := public._need_user(); v public.volunteers%rowtype; m public.matches%rowtype; n int;
begin
  perform public.sweep_expired();
  select * into v from public.volunteers where user_id = u;
  if not found then raise exception 'Complete your volunteer profile first.'; end if;
  if v.verification <> 'verified' then raise exception 'An admin must verify your volunteer profile before you can accept tasks.'; end if;
  if not v.available then raise exception 'You must be available to accept tasks.'; end if;
  update public.matches set status = 'PICKUP ASSIGNED', updated_at = now()
   where id = p_match and status = 'ACCEPTED' and own_transport = false returning * into m;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'This task is no longer available.'; end if;
  update public.deliveries set volunteer_id = v.id, status = 'ASSIGNED' where match_id = p_match;
  perform public._log(m.donation_id, p_match, 'ACCEPTED', 'PICKUP ASSIGNED', 'Volunteer accepted the pickup task');
  perform public._notify((select donor_id from public.donations where id = m.donation_id), 'Volunteer assigned', 'A volunteer will collect your donation.');
  perform public._notify((select owner_id from public.organisations where id = m.organisation_id), 'Volunteer assigned', 'A volunteer will bring your donation. Keep the handover code ready.');
  perform public._refresh_donation(m.donation_id);
end $$;

create or replace function public._is_courier(p_match uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.matches m
    left join public.deliveries dl on dl.match_id = m.id
    left join public.volunteers v on v.id = dl.volunteer_id
    left join public.organisations o on o.id = m.organisation_id
    where m.id = p_match
      and ((v.user_id = (select auth.uid())) or (m.own_transport and o.owner_id = (select auth.uid()))));
$$;

create or replace function public.confirm_collection(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype;
begin
  perform public._need_user();
  if not public._is_courier(p_match) then raise exception 'Task not found.'; end if;
  update public.matches set status = 'COLLECTED', updated_at = now() where id = p_match and status = 'PICKUP ASSIGNED' returning * into m;
  if not found then raise exception 'Collection can only be confirmed for a task that is assigned for pickup.'; end if;
  update public.deliveries set status = 'COLLECTED', collected_at = now() where match_id = p_match;
  perform public._log(m.donation_id, p_match, 'PICKUP ASSIGNED', 'COLLECTED', 'Pickup confirmed');
  perform public._refresh_donation(m.donation_id);
end $$;

-- Returns 'ok', 'wrong_code' or 'locked'. Wrong attempts are counted (this function does not raise on a wrong code,
-- so the counter is committed). After 5 wrong attempts the task is locked for an admin to resolve.
create or replace function public.confirm_delivery(p_match uuid, p_code text)
returns text language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype; h public.handover_codes%rowtype; d public.donations%rowtype;
begin
  perform public._need_user();
  if not public._is_courier(p_match) then raise exception 'Task not found.'; end if;
  select * into m from public.matches where id = p_match for update;
  if m.status <> 'COLLECTED' then raise exception 'Delivery can only be confirmed after collection.'; end if;
  select * into h from public.handover_codes where match_id = p_match for update;
  if not found then raise exception 'No handover code exists for this task.'; end if;
  if h.attempts >= 5 then return 'locked'; end if;
  if btrim(coalesce(p_code, '')) <> h.code then
    update public.handover_codes set attempts = attempts + 1 where match_id = p_match;
    return case when h.attempts + 1 >= 5 then 'locked' else 'wrong_code' end;
  end if;
  select * into d from public.donations where id = m.donation_id;
  update public.matches set status = 'DELIVERED', updated_at = now() where id = p_match;
  update public.deliveries set status = 'DELIVERED', delivered_at = now() where match_id = p_match;
  update public.requirements set quantity = greatest(0, quantity - m.allocated_quantity)
   where id = (select r.id from public.requirements r where r.organisation_id = m.organisation_id and r.category = d.category and r.quantity > 0 order by r.created_at limit 1);
  perform public._log(m.donation_id, p_match, 'COLLECTED', 'DELIVERED', 'Delivery confirmed with handover code');
  perform public._notify(d.donor_id, 'Delivered', format('%s portions of %s were delivered.', m.allocated_quantity, d.food));
  perform public._notify((select owner_id from public.organisations where id = m.organisation_id), 'Delivery completed', format('%s portions of %s were delivered.', m.allocated_quantity, d.food));
  perform public._refresh_donation(m.donation_id);
  return 'ok';
end $$;

create or replace function public.report_failed_delivery(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype; d public.donations%rowtype;
begin
  perform public._need_user();
  if not public._is_courier(p_match) then raise exception 'Task not found.'; end if;
  update public.matches set status = 'FAILED DELIVERY', updated_at = now() where id = p_match and status = 'COLLECTED' returning * into m;
  if not found then raise exception 'Only collected food can be reported as a failed delivery.'; end if;
  update public.deliveries set status = 'FAILED' where match_id = p_match;
  select * into d from public.donations where id = m.donation_id;
  perform public._log(m.donation_id, p_match, 'COLLECTED', 'FAILED DELIVERY', 'Delivery failed / reported');
  perform public._notify(d.donor_id, 'Delivery failed', format('Delivery of %s did not complete. An admin has been informed.', d.food));
  perform public._refresh_donation(m.donation_id);
end $$;

-- ---------------------------------------------------------------- expiry (safe and idempotent; also schedulable)
create or replace function public.sweep_expired()
returns int language plpgsql security definer set search_path = '' as $$
declare m record; n int := 0;
begin
  for m in select mm.id, mm.donation_id, mm.status, d.donor_id, d.food from public.matches mm
           join public.donations d on d.id = mm.donation_id
           where mm.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED') and d.collection_deadline < now() for update of mm skip locked loop
    update public.matches set status = 'EXPIRED', updated_at = now() where id = m.id;
    update public.deliveries set status = 'FAILED' where match_id = m.id and status in ('PENDING', 'ASSIGNED');
    insert into public.status_events (actor_id, donation_id, match_id, previous_status, new_status, description)
      values (null, m.donation_id, m.id, m.status, 'EXPIRED', 'Collection window missed');
    perform public._notify(m.donor_id, 'Collection window missed', format('The collection window for %s has passed.', m.food));
    perform public._refresh_donation(m.donation_id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------- admin
create or replace function public._need_admin() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if public._need_user() is null or public._role() <> 'admin' then raise exception 'Administrator access required.'; end if;
end $$;

create or replace function public.set_org_verification(p_org uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.organisations%rowtype;
begin
  perform public._need_admin();
  if p_status not in ('pending', 'verified', 'rejected') then raise exception 'Invalid status.'; end if;
  update public.organisations set verification = p_status where id = p_org returning * into o;
  if not found then raise exception 'Organisation not found.'; end if;
  perform public._log(null, null, null, 'ORG ' || upper(p_status), o.name || ': verification set to ' || p_status);
  perform public._notify(o.owner_id, 'Verification update', format('Your organisation %s is now %s.', o.name, p_status));
end $$;

create or replace function public.set_volunteer_verification(p_volunteer uuid, p_status text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.volunteers%rowtype;
begin
  perform public._need_admin();
  if p_status not in ('pending', 'verified', 'rejected') then raise exception 'Invalid status.'; end if;
  update public.volunteers set verification = p_status where id = p_volunteer returning * into v;
  if not found then raise exception 'Volunteer not found.'; end if;
  perform public._log(null, null, null, 'VOLUNTEER ' || upper(p_status), 'Volunteer verification set to ' || p_status);
  perform public._notify(v.user_id, 'Verification update', format('Your volunteer profile is now %s.', p_status));
end $$;

-- Admin resolves a locked/failed delivery: mark the allocation as failed so capacity is released.
create or replace function public.admin_fail_match(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare m public.matches%rowtype;
begin
  perform public._need_admin();
  update public.matches set status = 'FAILED DELIVERY', updated_at = now()
   where id = p_match and status in ('ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED') returning * into m;
  if not found then raise exception 'This allocation cannot be marked as failed.'; end if;
  update public.deliveries set status = 'FAILED' where match_id = p_match;
  perform public._log(m.donation_id, p_match, null, 'FAILED DELIVERY', 'Marked as failed by an administrator');
  perform public._refresh_donation(m.donation_id);
end $$;

-- ---------------------------------------------------------------- notifications
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path = '' as $$
  update public.notifications set is_read = true where user_id = (select auth.uid()) and not is_read;
$$;

-- ---------------------------------------------------------------- workspace read model (one call per role)
create or replace function public.get_workspace()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := public._need_user(); r text := public._role(); prof jsonb; res jsonb; v_org public.organisations%rowtype; v_vol public.volunteers%rowtype;
  v_notes jsonb;
begin
  select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'role', p.role, 'email', (select email from auth.users where id = p.id))
    into prof from public.profiles p where p.id = u;
  if prof is null then raise exception 'Profile not found.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'title', n.title, 'message', n.message, 'is_read', n.is_read, 'created_at', n.created_at) order by n.created_at desc), '[]')
    into v_notes from (select * from public.notifications where user_id = u order by created_at desc limit 20) n;
  res := jsonb_build_object('profile', prof, 'notifications', v_notes);

  if r = 'donor' then
    select * into v_org from public.organisations where owner_id = u;
    res := res || jsonb_build_object('organisation', case when v_org.id is null then null else to_jsonb(v_org) - 'owner_id' end,
      'donations', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select d.id, d.food, d.category, d.diet, d.quantity, d.unit, d.prepared_at, d.storage, d.handling, d.address, d.latitude, d.longitude,
          d.collection_deadline, d.description, d.status, d.created_at,
          coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'organisation_id', m.organisation_id, 'org_name', o.name,
              'quantity', m.allocated_quantity, 'status', m.status, 'score', m.score, 'explanation', m.explanation,
              'own_transport', m.own_transport, 'volunteer_name', pv.full_name) order by m.created_at)
            from public.matches m join public.organisations o on o.id = m.organisation_id
            left join public.deliveries dl on dl.match_id = m.id left join public.volunteers vv on vv.id = dl.volunteer_id
            left join public.profiles pv on pv.id = vv.user_id where m.donation_id = d.id), '[]') as matches,
          coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'actor', coalesce(pa.full_name, 'System'), 'what', e.description) order by e.created_at)
            from public.status_events e left join public.profiles pa on pa.id = e.actor_id where e.donation_id = d.id), '[]') as events
        from public.donations d where d.donor_id = u) x), '[]'));

  elsif r = 'ngo' then
    select * into v_org from public.organisations where owner_id = u;
    res := res || jsonb_build_object('organisation', case when v_org.id is null then null else to_jsonb(v_org) - 'owner_id' end);
    if v_org.id is not null then
      res := res || jsonb_build_object(
        'free_capacity', v_org.capacity - coalesce((select sum(m.allocated_quantity) from public.matches m
            where m.organisation_id = v_org.id and m.status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')), 0),
        'requirements', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'category', q.category, 'quantity', q.quantity, 'urgency', q.urgency) order by q.created_at)
            from public.requirements q where q.organisation_id = v_org.id and q.quantity > 0), '[]'),
        'offers', coalesce((select jsonb_agg(x order by x.created_at desc) from (
          select m.id, m.allocated_quantity as quantity, m.status, m.score, m.explanation, m.own_transport, m.created_at,
            d.food, d.category, d.diet, d.unit, d.collection_deadline, d.address as pickup_address, d.latitude as pickup_lat, d.longitude as pickup_lng,
            (select o2.name from public.organisations o2 where o2.id = d.organisation_id) as donor_name,
            case when m.status in ('ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED') then hc.code end as handover_code,
            pv.full_name as volunteer_name
          from public.matches m join public.donations d on d.id = m.donation_id
          left join public.handover_codes hc on hc.match_id = m.id
          left join public.deliveries dl on dl.match_id = m.id left join public.volunteers vv on vv.id = dl.volunteer_id
          left join public.profiles pv on pv.id = vv.user_id
          where m.organisation_id = v_org.id) x), '[]'));
    end if;

  elsif r = 'volunteer' then
    select * into v_vol from public.volunteers where user_id = u;
    res := res || jsonb_build_object('volunteer', case when v_vol.id is null then null else to_jsonb(v_vol) - 'user_id' end);
    if v_vol.id is not null then
      res := res || jsonb_build_object(
        'open_tasks', case when v_vol.verification = 'verified' and v_vol.available then coalesce((select jsonb_agg(x order by x.collection_deadline) from (
            select m.id, m.allocated_quantity as quantity, d.food, d.unit, d.collection_deadline, d.address as pickup_address,
              d.latitude as pickup_lat, d.longitude as pickup_lng, o.name as dropoff_name, o.address as dropoff_address,
              o.latitude as dropoff_lat, o.longitude as dropoff_lng
            from public.matches m join public.donations d on d.id = m.donation_id join public.organisations o on o.id = m.organisation_id
            join public.deliveries dl on dl.match_id = m.id
            where m.status = 'ACCEPTED' and not m.own_transport and dl.volunteer_id is null and d.collection_deadline > now()) x), '[]') else '[]'::jsonb end,
        'my_tasks', coalesce((select jsonb_agg(x order by x.created_at desc) from (
            select m.id, m.allocated_quantity as quantity, m.status, m.created_at, d.food, d.unit, d.collection_deadline, d.address as pickup_address,
              d.latitude as pickup_lat, d.longitude as pickup_lng, o.name as dropoff_name, o.address as dropoff_address,
              o.latitude as dropoff_lat, o.longitude as dropoff_lng
            from public.matches m join public.donations d on d.id = m.donation_id join public.organisations o on o.id = m.organisation_id
            join public.deliveries dl on dl.match_id = m.id where dl.volunteer_id = v_vol.id) x), '[]'));
    end if;

  elsif r = 'admin' then
    res := res || jsonb_build_object(
      'stats', (select jsonb_build_object(
          'total_donations', (select count(*) from public.donations),
          'portions_delivered', coalesce((select sum(allocated_quantity) from public.matches where status = 'DELIVERED'), 0),
          'active_donations', (select count(*) from public.donations where status in ('LISTED', 'MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED')),
          'pending_matches', (select count(*) from public.matches where status = 'MATCHED'),
          'successful_deliveries', (select count(*) from public.matches where status = 'DELIVERED'),
          'failed_or_missed', (select count(*) from public.matches where status in ('FAILED DELIVERY', 'EXPIRED')),
          'organisations', (select count(*) from public.organisations),
          'verified_orgs', (select count(*) from public.organisations where verification = 'verified'),
          'active_volunteers', (select count(*) from public.volunteers where available and verification = 'verified'),
          'unmet_requirement', coalesce((select sum(quantity) from public.requirements), 0),
          'users', (select count(*) from public.profiles))),
      'by_status', coalesce((select jsonb_object_agg(s, c) from (select status as s, count(*) as c from public.donations group by status) t), '{}'),
      'demand_by_category', coalesce((select jsonb_object_agg(c, q) from (select category as c, sum(quantity) as q from public.requirements where quantity > 0 group by category) t), '{}'),
      'weekday_counts', (select jsonb_agg(coalesce(w.c, 0) order by g.i) from generate_series(1, 7) g(i)
          left join (select extract(isodow from created_at at time zone 'Asia/Kolkata')::int as dow, count(*) as c from public.donations group by 1) w on w.dow = g.i),
      'organisations', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'type', o.organisation_type, 'subtype', o.subtype, 'address', o.address,
            'verification', o.verification, 'capacity', o.capacity, 'categories', o.categories, 'owner_name', p.full_name,
            'owner_email', (select email from auth.users where id = o.owner_id), 'created_at', o.created_at) order by (o.verification = 'pending') desc, o.created_at desc)
          from public.organisations o join public.profiles p on p.id = o.owner_id), '[]'),
      'volunteers', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', p.full_name, 'email', (select email from auth.users where id = v.user_id),
            'phone', v.phone, 'verification', v.verification, 'available', v.available, 'created_at', v.created_at) order by (v.verification = 'pending') desc, v.created_at desc)
          from public.volunteers v join public.profiles p on p.id = v.user_id), '[]'),
      'attention', coalesce((select jsonb_agg(x order by x.created_at desc) from (
          select m.id, m.status, m.allocated_quantity as quantity, d.food, o.name as org_name, m.updated_at as created_at,
            (select attempts from public.handover_codes hc where hc.match_id = m.id) as wrong_code_attempts
          from public.matches m join public.donations d on d.id = m.donation_id join public.organisations o on o.id = m.organisation_id
          where m.status in ('FAILED DELIVERY', 'EXPIRED') or exists (select 1 from public.handover_codes hc where hc.match_id = m.id and hc.attempts >= 5 and m.status = 'COLLECTED')) x), '[]'),
      'events', coalesce((select jsonb_agg(jsonb_build_object('at', e.created_at, 'actor', coalesce(pa.full_name, 'System'), 'what', e.description) order by e.created_at desc)
          from (select * from public.status_events order by created_at desc limit 40) e left join public.profiles pa on pa.id = e.actor_id), '[]'));
  end if;
  return res;
end $$;

-- ---------------------------------------------------------------- permissions
-- No anonymous access; clients may only read (RLS) and call the functions above.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from authenticated;
grant update (full_name) on public.profiles to authenticated;   -- role can never be changed from the client
grant select on public.profiles, public.organisations, public.donations, public.requirements, public.matches,
  public.volunteers, public.deliveries, public.status_events, public.notifications to authenticated;
revoke all on public.handover_codes from authenticated, anon;

-- Functions: nothing executable by default; sign-in required for the public API; internals not callable from the client.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname in ('save_organisation', 'save_volunteer', 'set_availability', 'update_my_name', 'post_requirement', 'delete_requirement',
        'create_donation', 'rank_recipients', 'create_matches', 'cancel_donation', 'respond_offer', 'use_own_transport', 'take_task',
        'confirm_collection', 'confirm_delivery', 'report_failed_delivery', 'sweep_expired', 'set_org_verification',
        'set_volunteer_verification', 'admin_fail_match', 'mark_notifications_read', 'get_workspace') then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;
-- is_admin() is used inside existing RLS policies, so authenticated must keep EXECUTE on it.
grant execute on function public.is_admin() to authenticated;
