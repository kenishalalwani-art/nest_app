-- 0010: production-readiness hardening (additive; no data is deleted or rewritten)
--  1. Pending / rejected restaurants can no longer list or edit donations (admin approval is enforced server-side).
--  2. NGO requirement changes are now recorded in status_events, so admin profiles can show them.
--     History starts at deployment; nothing is back-filled.
--  3. Covering indexes for three unindexed foreign keys.

-- 1a. create_donation: require a verified donor organisation
create or replace function public.create_donation(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  u uuid := public._need_user(); o public.organisations%rowtype; v_id uuid;
  v_q int := (p ->> 'quantity')::int;
  v_prep timestamptz := (p ->> 'prepared_at')::timestamptz;
  v_dl timestamptz := (p ->> 'collection_deadline')::timestamptz;
  v_lat float := (p ->> 'latitude')::float;
  v_lng float := (p ->> 'longitude')::float;
begin
  perform public.sweep_expired();
  if public._role() <> 'donor' then raise exception 'Only donor accounts can list donations.'; end if;
  select * into o from public.organisations where owner_id = u;
  if not found then raise exception 'Create your organisation profile first.'; end if;
  if o.verification <> 'verified' then raise exception 'Your organisation must be approved by an admin before you can list donations.'; end if;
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
end $function$;

-- 1b. update_donation: same gate (owner check is unchanged)
create or replace function public.update_donation(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  u uuid := public._need_user(); d public.donations%rowtype; v_id uuid := (p ->> 'id')::uuid;
  v_q int := (p ->> 'quantity')::int; v_prep timestamptz := (p ->> 'prepared_at')::timestamptz; v_dl timestamptz := (p ->> 'collection_deadline')::timestamptz;
begin
  perform public.sweep_expired();
  select * into d from public.donations where id = v_id and donor_id = u for update;
  if not found then raise exception 'Donation not found.'; end if;
  if not exists (select 1 from public.organisations where owner_id = u and verification = 'verified') then
    raise exception 'Your organisation must be approved by an admin before you can edit donations.';
  end if;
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
end $function$;

-- 2a. post_requirement: record the posting
create or replace function public.post_requirement(p_category text, p_qty integer, p_urgency text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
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
  perform public._log(null, null, null, 'REQUIREMENT POSTED', format('Requirement posted: %s portions of %s (%s urgency)', p_qty, p_category, p_urgency));
  return v_id;
end $function$;

-- 2b. delete_requirement: record the removal (the row is still removed; the event keeps what it was)
create or replace function public.delete_requirement(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare r public.requirements%rowtype;
begin
  select r2.* into r from public.requirements r2 join public.organisations o on o.id = r2.organisation_id
   where r2.id = p_id and o.owner_id = public._need_user() for update of r2;
  if not found then return; end if;
  delete from public.requirements where id = r.id;
  perform public._log(null, null, null, 'REQUIREMENT REMOVED', format('Requirement removed: %s portions of %s (%s urgency)', r.quantity, r.category, r.urgency));
end $function$;

-- 3. Covering indexes for foreign keys
create index if not exists donations_organisation_idx on public.donations (organisation_id);
create index if not exists status_events_actor_idx on public.status_events (actor_id);
create index if not exists status_events_match_idx on public.status_events (match_id);
