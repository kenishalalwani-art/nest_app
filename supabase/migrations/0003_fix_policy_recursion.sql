-- The original SELECT policies on donations and matches referenced each other, causing
-- "infinite recursion detected in policy". Break the cycle with SECURITY DEFINER helpers.
create or replace function public._is_donor_of(p_donation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.donations d where d.id = p_donation and d.donor_id = (select auth.uid()));
$$;
create or replace function public._ngo_has_donation(p_donation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.matches m join public.organisations o on o.id = m.organisation_id
                 where m.donation_id = p_donation and o.owner_id = (select auth.uid()));
$$;
grant execute on function public._is_donor_of(uuid), public._ngo_has_donation(uuid) to authenticated;

drop policy if exists "Donors and relevant NGOs read donations" on public.donations;
create policy "Donors and relevant NGOs read donations" on public.donations for select to authenticated
  using (donor_id = (select auth.uid()) or (select public.is_admin()) or public._ngo_has_donation(id));

drop policy if exists "Participants read their matches" on public.matches;
create policy "Participants read their matches" on public.matches for select to authenticated
  using ((select public.is_admin()) or public._is_donor_of(donation_id)
         or exists (select 1 from public.organisations o where o.id = matches.organisation_id and o.owner_id = (select auth.uid())));

-- Direct writes are no longer possible (all writes go through functions), so drop the now-dead write policies.
drop policy if exists "Donors create own donations" on public.donations;
drop policy if exists "Donors update own donations" on public.donations;
drop policy if exists "Create own organisation" on public.organisations;
drop policy if exists "Owners update own organisation or admin" on public.organisations;
drop policy if exists "NGOs manage own requirements" on public.requirements;
drop policy if exists "Volunteers create own record" on public.volunteers;
drop policy if exists "Volunteers update own record" on public.volunteers;
drop policy if exists "Users mark own notifications read" on public.notifications;
