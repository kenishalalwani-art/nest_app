-- 0009: schedule sweep_expired() every 5 minutes (already live, created by a second Claude session). Idempotent.
-- Requires the pg_cron extension. Rollback: select cron.unschedule(jobid) from cron.job where command like '%sweep_expired%';
create extension if not exists pg_cron;
do $$
begin
  if not exists (select 1 from cron.job where command like '%sweep_expired%') then
    perform cron.schedule('nest-sweep-expired', '*/5 * * * *', 'select public.sweep_expired()');
  end if;
end $$;
