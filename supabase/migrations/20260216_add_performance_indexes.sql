-- Migration: Add Performance Indexes
-- Created: 2026-02-16
-- Purpose: Add indexes to improve query performance for dashboard pages

-- Indexes for conversations table (heavily queried for stats)
-- Note: agent_id is TEXT type in this schema
CREATE INDEX IF NOT EXISTS idx_conversations_agent_id ON conversations(agent_id);
CREATE INDEX IF NOT EXISTS idx_conversations_agent_created ON conversations(agent_id, created_at DESC);

-- Indexes for analytics_events table (queried for activity feed and stats)
-- Note: agent_id is TEXT type in this schema
CREATE INDEX IF NOT EXISTS idx_analytics_events_agent_id ON analytics_events(agent_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_agent_created ON analytics_events(agent_id, created_at DESC);

-- Indexes for organization_members table (queried on every page load)
CREATE INDEX IF NOT EXISTS idx_organization_members_user_id ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_organization_members_org_id ON organization_members(organization_id);
CREATE INDEX IF NOT EXISTS idx_organization_members_user_org ON organization_members(user_id, organization_id);

-- Indexes for agents table (frequently queried by organization)
CREATE INDEX IF NOT EXISTS idx_agents_org_id ON agents(organization_id);
CREATE INDEX IF NOT EXISTS idx_agents_org_created ON agents(organization_id, created_at DESC);

-- Index for website_embeddings (not used in these optimizations, but good to have)
-- Skipping agent_id index here as schema has no agent_id column

-- Comments for documentation
COMMENT ON INDEX idx_conversations_agent_id IS 'Speeds up conversation counts and stats queries';
COMMENT ON INDEX idx_analytics_events_agent_id IS 'Speeds up activity feed queries';
COMMENT ON INDEX idx_organization_members_user_id IS 'Speeds up user organization lookup';
COMMENT ON INDEX idx_agents_org_id IS 'Speeds up agent listing by organization';
