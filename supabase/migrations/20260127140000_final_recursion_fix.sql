-- FINAL RECURSION FIX (V2)
-- 1. Helper Function to prevent Infinite Recursion (Security Definer allows bypassing RLS for this check)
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

-- 2. DYNAMICALLY Drop ALL existing policies (Nuclear Cleanup)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'organizations') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.organizations';
  END LOOP;
  
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'organization_members') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.organization_members';
  END LOOP;
  
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'invitations') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.invitations';
  END LOOP;
END $$;


-- 3. Re-create Policies using the HELPER FUNCTION (Prevents Recursion)

-- === ORGANIZATIONS ===
-- Allow View: If member of the org
create policy "Users can view own organizations" on public.organizations
  for select using (
    (select get_current_org_role(id)) is not null
  );

-- Allow Insert: Any authenticated user
create policy "Users can create organizations" on public.organizations
  for insert with check (auth.uid() is not null);

-- Allow Update: Only Owners/Admins
create policy "Owners/Admins can update organizations" on public.organizations
  for update using (
    (select get_current_org_role(id)) in ('owner', 'admin')
  );


-- === ORGANIZATION MEMBERS ===
-- Allow View: If member OR viewing self
create policy "Members can view team" on public.organization_members
  for select using (
    auth.uid() = user_id 
    or
    (select get_current_org_role(organization_id)) is not null
  );

-- Allow Insert (Case 1): Joining as OWNER (New Org)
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
create policy "Owners/Admins can manage invitations" on public.invitations
  for all using (
    (select get_current_org_role(organization_id)) in ('owner', 'admin')
  );
