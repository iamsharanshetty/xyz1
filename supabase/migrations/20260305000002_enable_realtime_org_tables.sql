-- Enable real-time for organization_members
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' 
        AND schemaname = 'public' 
        AND tablename = 'organization_members'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE organization_members;
    END IF;
END $$;

-- Enable real-time for invitations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' 
        AND schemaname = 'public' 
        AND tablename = 'invitations'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE invitations;
    END IF;
END $$;
