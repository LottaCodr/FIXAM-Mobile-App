-- ===========================================================================
-- FixAm — 0005 Realtime
--
-- jobs / messages / conversations / notifications stream to the app.
-- RLS is enforced by Realtime for postgres_changes, so a subscriber only
-- receives rows its policies allow.
-- ===========================================================================

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;

  foreach t in array array['jobs', 'messages', 'conversations', 'notifications'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Deletes should carry the old row so clients can reconcile their list.
alter table public.messages replica identity full;
alter table public.notifications replica identity full;

-- Make PostgREST pick up the new tables/policies immediately.
notify pgrst, 'reload schema';
