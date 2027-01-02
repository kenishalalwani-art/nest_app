-- 0011: suggested split prioritises urgent open needs.
-- ONLY the `suggested` column changes: the split is now filled in order of requirement urgency (critical > high > medium > low > none),
-- then score. Scores, eligibility, max_alloc and the ranking order are unchanged, and create_matches re-validates every cap itself,
-- so existing allocations and the donor's ability to adjust are unaffected. Rollback: re-apply the _rank definition from 0002.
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
      coalesce(sum(t.max_a) over (order by (case t.req_urgency when 'critical' then 4 when 'high' then 3 when 'medium' then 2 when 'low' then 1 else 0 end) desc, t.tot desc, t.id rows between unbounded preceding and 1 preceding), 0) as prev_max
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
