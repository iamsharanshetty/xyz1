-- Enable RLS on analytics_events (safe to run if already enabled)
ALTER TABLE analytics_events ENABLE ROW LEVEL SECURITY;

-- Drop existing policy if it exists to avoid conflicts (safe approach)
DROP POLICY IF EXISTS "Users can view events for their agents" ON analytics_events;

-- Create policy to allow users to view events for agents in their organizations
-- Fix: Cast analytics_events.agent_id to UUID to match agents.id
CREATE POLICY "Users can view events for their agents"
ON analytics_events
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM agents
    JOIN organization_members ON agents.organization_id = organization_members.organization_id
    WHERE agents.id = analytics_events.agent_id::uuid
    AND organization_members.user_id = auth.uid()
  )
);
