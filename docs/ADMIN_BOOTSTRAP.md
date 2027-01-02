# Creating an administrator

Admin accounts can never be created through the website: signup only accepts donor, NGO or volunteer, and a database
trigger (`protect_profile_role`) stops anyone who is not already an admin from changing a role, including from the SQL editor
(the editor has no signed-in user, so the guard treats it as a non-admin).

To promote an account, the project owner does this deliberately in the Supabase SQL editor, in ONE run:

```sql
begin;
alter table public.profiles disable trigger protect_profile_role;
update public.profiles set role = 'admin' where id = '<USER-UUID>';   -- find it under Authentication > Users
alter table public.profiles enable trigger protect_profile_role;
commit;

-- verify the trigger is back on ('O' = enabled) and the role changed:
select tgname, tgenabled from pg_trigger where tgname = 'protect_profile_role';
select id, role from public.profiles where id = '<USER-UUID>';
```

Existing admins can also change roles through the guarded trigger path (it allows an admin), but the app has no screen for it by design.
The person must sign out and in again (or refresh) to see the admin navigation.
