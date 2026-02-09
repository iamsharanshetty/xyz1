-- 1. Add organization_id column (nullable first for backfill)
ALTER TABLE public.agents 
ADD COLUMN IF NOT EXISTS organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE;

-- 2. Create index
CREATE INDEX IF NOT EXISTS idx_agents_organization_id ON public.agents(organization_id);

-- 3. Backfill Data
-- Strategy: Assign agents to the FIRST organization found for the owner.
-- Ideally, we'd aim for their personal org, but any valid org membership is better than null.
DO $$
DECLARE
    r RECORD;
    target_org_id uuid;
BEGIN
    FOR r IN SELECT id, user_id FROM public.agents WHERE organization_id IS NULL LOOP
        -- Attempt to find an org where this user is a member
        SELECT organization_id INTO target_org_id 
        FROM public.organization_members 
        WHERE user_id = r.user_id 
        LIMIT 1;

        -- If found, update. If not found (orphan user?), we leave it null (will be deleted or manual fix needed)
        -- We won't enforce NOT NULL immediately to prevent breaking orphans, but mostly everyone should have an org by now.
        IF target_org_id IS NOT NULL THEN
            UPDATE public.agents SET organization_id = target_org_id WHERE id = r.id;
        END IF;
    END LOOP;
END $$;

-- 4. Enable RLS (already enabled, but let's be sure)
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;

-- 5. Drop Old Policies (User Centric)
DROP POLICY IF EXISTS "Users can view their own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can create their own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can update their own agents" ON public.agents;
DROP POLICY IF EXISTS "Users can delete their own agents" ON public.agents;

-- 6. Create New Policies (Org Centric)

-- VIEW: Allow if user is a MEMBER of the organization
CREATE POLICY "Org Members can view agents" ON public.agents
FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = agents.organization_id
    AND user_id = auth.uid()
  )
);

-- INSERT: Allow if user is ADMIN/OWNER of the organization
CREATE POLICY "Org Admins can create agents" ON public.agents
FOR INSERT WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = agents.organization_id
    AND user_id = auth.uid()
    AND role IN ('owner', 'admin')
  )
);

-- UPDATE: Allow if user is ADMIN/OWNER
CREATE POLICY "Org Admins can update agents" ON public.agents
FOR UPDATE USING (
  EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = agents.organization_id
    AND user_id = auth.uid()
    AND role IN ('owner', 'admin')
  )
);

-- DELETE: Allow if user is ADMIN/OWNER
CREATE POLICY "Org Admins can delete agents" ON public.agents
FOR DELETE USING (
  EXISTS (
    SELECT 1 FROM public.organization_members
    WHERE organization_id = agents.organization_id
    AND user_id = auth.uid()
    AND role IN ('owner', 'admin')
  )
);
