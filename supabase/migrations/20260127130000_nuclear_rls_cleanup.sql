-- NUCLEAR RLS CLEANUP & FIX
-- This script will DYNAMICALLY drop ALL policies on the relevant tables
-- to ensure no "hidden" or "renamed" policies are left behind.

DO $$
DECLARE
  r RECORD;
BEGIN
  -- 1. Drop all policies on 'organizations'
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'organizations') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.organizations';
  END LOOP;
  
  -- 2. Drop all policies on 'organization_members'
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'organization_members') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.organization_members';
  END LOOP;
  
  -- 3. Drop all policies on 'invitations'
  FOR r IN (SELECT policyname FROM pg_policies WHERE tablename = 'invitations') LOOP
    EXECUTE 'DROP POLICY IF EXISTS "' || r.policyname || '" ON public.invitations';
  END LOOP;
END $$;

-- 4. Re-Apply the Correct Policies

-- === ORGANIZATIONS ===
CREATE POLICY "Users can create organizations" ON public.organizations
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can view own organizations" ON public.organizations
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_members.organization_id = organizations.id
      AND organization_members.user_id = auth.uid()
    )
  );

CREATE POLICY "Owners/Admins can update organizations" ON public.organizations
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.organization_members
      WHERE organization_members.organization_id = organizations.id
      AND organization_members.user_id = auth.uid()
      AND organization_members.role IN ('owner', 'admin')
    )
  );

-- === ORGANIZATION MEMBERS ===
CREATE POLICY "Members can view team" ON public.organization_members
  FOR SELECT USING (
    EXISTS (
       SELECT 1 FROM public.organization_members AS om
       WHERE om.organization_id = organization_members.organization_id
       AND om.user_id = auth.uid()
    )
    OR auth.uid() = user_id
  );

CREATE POLICY "Join empty org as owner" ON public.organization_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND role = 'owner'
    AND NOT EXISTS (
      SELECT 1 FROM public.organization_members AS om
      WHERE om.organization_id = organization_members.organization_id
    )
  );

CREATE POLICY "Owners/Admins can manage members" ON public.organization_members
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members AS om
      WHERE om.organization_id = organization_members.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );

-- === INVITATIONS ===
CREATE POLICY "Owners/Admins can manage invitations" ON public.invitations
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM public.organization_members AS om
      WHERE om.organization_id = invitations.organization_id
      AND om.user_id = auth.uid()
      AND om.role IN ('owner', 'admin')
    )
  );
