-- Fix Agents RLS and Consolidate Ownership

-- 1. Drop existing strict policy
DROP POLICY IF EXISTS "Agents CRUD" ON agents;
DROP POLICY IF EXISTS "Enable read access for users based on organization" ON agents;
DROP POLICY IF EXISTS "Enable insert access for users based on organization" ON agents;
DROP POLICY IF EXISTS "Enable update access for users based on organization" ON agents;
DROP POLICY IF EXISTS "Enable delete access for users based on organization" ON agents;

-- 2. Create new Organization-Aware Policy
-- Allows access if the user is a member of the agent's organization
CREATE POLICY "Enable access for organization members"
ON agents
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM organization_members om
    WHERE om.organization_id = agents.organization_id
    AND om.user_id = auth.uid()
  )
);

-- 3. Consolidate specific user's agents to their main organization
-- User ID: 5cf20228-21c5-48c9-a16f-5fe7b37b0668
-- Target Org ID: 3bcbe3ef-a1d4-40ad-acc4-33c8f95fd152 (My Workspace)

UPDATE agents
SET organization_id = '3bcbe3ef-a1d4-40ad-acc4-33c8f95fd152'
WHERE user_id = '5cf20228-21c5-48c9-a16f-5fe7b37b0668'
AND organization_id != '3bcbe3ef-a1d4-40ad-acc4-33c8f95fd152';
