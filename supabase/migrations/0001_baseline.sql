-- 0001 BASELINE: the schema that existed BEFORE migration tracking began.
-- Reconstructed from the live catalog (tables, columns, constraints, indexes, policies, grants, the signup trigger).
-- Every statement is guarded (IF NOT EXISTS / existence checks) so that on the live database this file changes nothing,
-- and on a fresh database it creates what 0002+ expect to find.
-- Columns and objects added later by 0002+ are intentionally NOT repeated here.
-- Caveat: the status CHECK constraints below are the current ones; 0002 drops and re-creates them, so the end state is identical.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role text not null default 'volunteer' constraint profiles_role_check check (role in ('donor', 'ngo', 'volunteer', 'admin')),
  created_at timestamptz not null default now()
);

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name text not null,
  organisation_type text not null constraint organisations_organisation_type_check check (organisation_type in ('donor', 'ngo')),
  address text,
  latitude double precision,
  longitude double precision,
  verification text not null default 'pending' constraint organisations_verification_check check (verification in ('pending', 'verified', 'rejected')),
  categories text[] not null default '{}',
  capacity integer not null default 0 constraint organisations_capacity_check check (capacity >= 0),
  vegetarian_only boolean not null default false,
  has_cold_storage boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.donations (
  id uuid primary key default gen_random_uuid(),
  donor_id uuid not null references public.profiles (id),
  organisation_id uuid references public.organisations (id),
  food text not null,
  category text not null,
  diet text not null constraint donations_diet_check check (diet in ('Vegetarian', 'Non-vegetarian')),
  quantity integer not null constraint donations_quantity_check check (quantity > 0),
  unit text not null,
  prepared_at timestamptz not null,
  storage text not null constraint donations_storage_check check (storage in ('ambient', 'refrigerated')),
  handling text,
  address text not null,
  latitude double precision,
  longitude double precision,
  collection_deadline timestamptz not null,
  description text,
  status text not null default 'LISTED' constraint donations_status_check check (status in ('LISTED', 'MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'FAILED DELIVERY')),
  created_at timestamptz not null default now(),
  constraint donations_check check (collection_deadline > prepared_at)
);

create table if not exists public.requirements (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations (id),
  category text not null,
  quantity integer not null constraint requirements_quantity_check check (quantity >= 0),
  urgency text not null default 'medium' constraint requirements_urgency_check check (urgency in ('critical', 'high', 'medium', 'low')),
  created_at timestamptz not null default now()
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donations (id),
  organisation_id uuid not null references public.organisations (id),
  allocated_quantity integer not null constraint matches_allocated_quantity_check check (allocated_quantity > 0),
  score numeric(5, 2),
  urgency_score numeric(5, 2),
  distance_score numeric(5, 2),
  quantity_score numeric(5, 2),
  category_score numeric(5, 2),
  capacity_score numeric(5, 2),
  explanation text,
  status text not null default 'MATCHED' constraint matches_status_check check (status in ('MATCHED', 'ACCEPTED', 'PICKUP ASSIGNED', 'COLLECTED', 'DELIVERED', 'REJECTED', 'CANCELLED', 'EXPIRED', 'FAILED DELIVERY')),
  created_at timestamptz not null default now(),
  unique (donation_id, organisation_id)
);

create table if not exists public.volunteers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  latitude double precision,
  longitude double precision,
  available boolean not null default true,
  created_at timestamptz not null default now(),
  constraint volunteers_user_id_key unique (user_id)
);

create table if not exists public.deliveries (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null unique references public.matches (id),
  volunteer_id uuid references public.volunteers (id),
  handover_code_hash text,
  status text not null default 'PENDING' constraint deliveries_status_check check (status in ('PENDING', 'ASSIGNED', 'COLLECTED', 'DELIVERED', 'FAILED', 'CANCELLED')),
  collected_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.status_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id),
  donation_id uuid references public.donations (id),
  match_id uuid references public.matches (id),
  previous_status text,
  new_status text not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  title text not null,
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists organisations_owner_idx on public.organisations (owner_id);
create index if not exists donations_donor_idx on public.donations (donor_id);
create index if not exists donations_deadline_idx on public.donations (collection_deadline);
create index if not exists donations_status_deadline_idx on public.donations (status, collection_deadline);
create index if not exists requirements_org_idx on public.requirements (organisation_id);
create index if not exists matches_donation_idx on public.matches (donation_id);
create index if not exists matches_org_idx on public.matches (organisation_id);
create index if not exists matches_org_status_idx on public.matches (organisation_id, status);
create index if not exists deliveries_volunteer_idx on public.deliveries (volunteer_id);
create index if not exists status_events_donation_idx on public.status_events (donation_id);
create index if not exists notifications_user_idx on public.notifications (user_id);

alter table public.profiles enable row level security;
alter table public.organisations enable row level security;
alter table public.donations enable row level security;
alter table public.requirements enable row level security;
alter table public.matches enable row level security;
alter table public.volunteers enable row level security;
alter table public.deliveries enable row level security;
alter table public.status_events enable row level security;
alter table public.notifications enable row level security;

-- Auth integration: admin check, role-change guard, signup trigger (identical to the live definitions)
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

create or replace function public.prevent_role_change() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
declare requested_role text;
begin
  requested_role := coalesce(
    new.raw_user_meta_data ->> 'role',
    'volunteer'
  );
  if requested_role not in ('donor', 'ngo', 'volunteer') then requested_role := 'volunteer'; end if;
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    requested_role
  );
  return new;
end;
$$;

do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'protect_profile_role' and tgrelid = 'public.profiles'::regclass) then
    create trigger protect_profile_role before update on public.profiles for each row execute function public.prevent_role_change();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass) then
    create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
  end if;
end $$;

-- Read policies that 0002/0003 do not recreate (created only if missing, so live policies are never touched)
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users read own profile or admins read all') then
    create policy "Users read own profile or admins read all" on public.profiles for select to authenticated
      using (id = (select auth.uid()) or (select public.is_admin()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'Users update own profile') then
    create policy "Users update own profile" on public.profiles for update to authenticated
      using (id = (select auth.uid()) or (select public.is_admin()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'organisations' and policyname = 'Read verified organisations or own organisation') then
    create policy "Read verified organisations or own organisation" on public.organisations for select to authenticated
      using (verification = 'verified' or owner_id = (select auth.uid()) or (select public.is_admin()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'requirements' and policyname = 'NGOs read own requirements') then
    create policy "NGOs read own requirements" on public.requirements for select to authenticated
      using ((select public.is_admin()) or exists (select 1 from public.organisations o where o.id = requirements.organisation_id and o.owner_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'volunteers' and policyname = 'Volunteers read own record or admin') then
    create policy "Volunteers read own record or admin" on public.volunteers for select to authenticated
      using (user_id = (select auth.uid()) or (select public.is_admin()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'notifications' and policyname = 'Users read own notifications') then
    create policy "Users read own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'deliveries' and policyname = 'Delivery participants read delivery') then
    create policy "Delivery participants read delivery" on public.deliveries for select to authenticated
      using ((select public.is_admin())
        or exists (select 1 from public.volunteers v where v.id = deliveries.volunteer_id and v.user_id = (select auth.uid()))
        or exists (select 1 from public.matches m join public.organisations o on o.id = m.organisation_id where m.id = deliveries.match_id and o.owner_id = (select auth.uid()))
        or exists (select 1 from public.matches m join public.donations d on d.id = m.donation_id where m.id = deliveries.match_id and d.donor_id = (select auth.uid())));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'status_events' and policyname = 'Participants read relevant status events') then
    create policy "Participants read relevant status events" on public.status_events for select to authenticated
      using ((select public.is_admin()) or actor_id = (select auth.uid())
        or exists (select 1 from public.donations d where d.id = status_events.donation_id and d.donor_id = (select auth.uid()))
        or exists (select 1 from public.matches m join public.organisations o on o.id = m.organisation_id where m.id = status_events.match_id and o.owner_id = (select auth.uid())));
  end if;
end $$;

-- Grants: signed-in users may read (RLS-filtered); they may change only their own display name; anon has nothing.
grant select on public.profiles, public.organisations, public.donations, public.requirements, public.matches,
  public.volunteers, public.deliveries, public.status_events, public.notifications to authenticated;
grant update (full_name) on public.profiles to authenticated;
