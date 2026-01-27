-- Fix RLS Infinite Recursion in organization_members

-- 1. Create a helper function to check membership safely (bypassing RLS)
create or replace function public.get_current_org_role(org_id uuid)
returns public.org_role
language sql
security definer
set search_path = public
stable
as $$
  select role
  from public.organization_members
  where organization_id = org_id
  and user_id = auth.uid()
  limit 1;
$$;

-- 2. Drop existing problematic policies
drop policy if exists "Members can view team" on public.organization_members;
drop policy if exists "Owners/Admins can manage members" on public.organization_members;
drop policy if exists "Owners/Admins can update organizations" on public.organizations;
drop policy if exists "Owners/Admins can view/create invitations" on public.invitations;

-- 3. Re-create policies using the safe function

-- Organization Members Policies
create policy "Members can view team" on public.organization_members
  for select using (
    auth.uid() = user_id -- Users can always see themselves
    or
    (select get_current_org_role(organization_id)) is not null -- OR if they are a member of the org
  );

create policy "Owners/Admins can manage members" on public.organization_members
  for all using (
    (select get_current_org_role(organization_id)) in ('owner', 'admin')
  );

-- Organization Policies
create policy "Owners/Admins can update organizations" on public.organizations
  for update using (
    (select get_current_org_role(id)) in ('owner', 'admin')
  );

-- Invitation Policies
create policy "Owners/Admins can view/create invitations" on public.invitations
  for all using (
    (select get_current_org_role(organization_id)) in ('owner', 'admin')
  );
