-- Enable Realtime for organizations table
-- This allows the header (TeamSwitcher) to reflect logo and name changes immediately
begin;
  alter publication supabase_realtime add table organizations;
commit;
