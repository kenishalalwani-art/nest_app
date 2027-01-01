-- 0006: admin_directory() also returns volunteers.id (vol_id) so verification actions can target a volunteer from the user table.
-- Rollback: re-create admin_directory() from 0004.
create or replace function public.admin_directory()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._need_admin();
  return jsonb_build_object(
    'users', coalesce((select jsonb_agg(x order by x.created_at desc) from (
        select p.id, p.full_name as name, p.role, u.email, u.created_at, o.id as org_id, v.id as vol_id, o.name as org_name, o.subtype,
               coalesce(o.verification, v.verification) as verification, o.address as address, coalesce(o.phone, v.phone) as phone,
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
