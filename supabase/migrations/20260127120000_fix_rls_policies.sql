-- COMPREHENSIVE RLS FIX
-- Run this entire script in Supabase SQL Editor to fix all permission issues.

-- 1. Helper Function to prevent Infinite Recursion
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

-- 2. Drop ALL existing policies to ensure a clean slate
drop policy if exists "Users can view own organizations" on public.organizations;
drop policy if exists "Owners/Admins can update organizations" on public.organizations;
drop policy if exists "Users can create organizations" on public.organizations;

drop policy if exists "Members can view team" on public.organization_members;
drop policy if exists "Owners/Admins can manage members" on public.organization_members;
drop policy if exists "Join empty org as owner" on public.organization_members;

drop policy if exists "Owners/Admins can view/create invitations" on public.invitations;

-- 3. Re-create Policies

-- === ORGANIZATIONS ===
-- Allow View: If member of the org
create policy "Users can view own organizations" on public.organizations
  for select using (
    exists (
      select 1 from public.organization_members
      where organization_members.organization_id = organizations.id
      and organization_members.user_id = auth.uid()
    )
  );

-- Allow Insert: Any authenticated user can create an org
create policy "Users can create organizations" on public.organizations
  for insert with check (auth.uid() is not null);

-- Allow Update: Only Owners/Admins
create policy "Owners/Admins can update organizations" on public.organizations
  for update using (
    (select get_current_org_role(id)) in ('owner', 'admin')
  );


-- === ORGANIZATION MEMBERS ===
-- Allow View: Output of helper function is not null (means user is a member) OR user is viewing themselves
create policy "Members can view team" on public.organization_members
  for select using (
    auth.uid() = user_id 
    or
    (select get_current_org_role(organization_id)) is not null
  );

-- Allow Insert (Case 1): User joining as OWNER when creating a new org (Org has no members yet)
create policy "Join empty org as owner" on public.organization_members
  for insert with check (
    auth.uid() = user_id
    and role = 'owner'
    and not exists (
      select 1 from public.organization_members as om
      where om.organization_id = organization_members.organization_id
    )
  );

-- Allow Insert (Case 2) / Update / Delete: Owners and Admins managing the team
create policy "Owners/Admins can manage members" on public.organization_members
  for all using (
    (select get_current_org_role(organization_id)) in ('owner', 'admin')
  );


-- === INVITATIONS ===
-- Allow everything for Owners/Admins
create policy "Owners/Admins can manage invitations" on public.invitations
  for all using (
    (select get_current_org_role(organization_id)) in ('owner', 'admin')
  );
