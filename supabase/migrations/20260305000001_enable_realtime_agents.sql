-- Enable real-time for the agents table
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' 
        AND schemaname = 'public' 
        AND tablename = 'agents'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE agents;
    END IF;
END $$;
