-- 0005: aggregate, non-personal counts for the public landing page (callable without signing in).
-- Rollback: drop function public.public_impact();
create or replace function public.public_impact()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'portions_delivered', coalesce((select sum(allocated_quantity) from public.matches where status = 'DELIVERED'), 0),
    'deliveries_completed', (select count(*) from public.matches where status = 'DELIVERED'),
    'donations_listed', (select count(*) from public.donations),
    'verified_organisations', (select count(*) from public.organisations where verification = 'verified'),
    'verified_volunteers', (select count(*) from public.volunteers where verification = 'verified'));
$$;
revoke all on function public.public_impact() from public, anon, authenticated;
grant execute on function public.public_impact() to anon, authenticated;
