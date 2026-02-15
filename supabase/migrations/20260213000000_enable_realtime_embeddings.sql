-- Enable Realtime for website_embeddings table
-- This allows the frontend to subscribe to INSERT events
-- and update the "Scraped Pages" list in real-time.

begin;
  -- Check if publication exists (it should by default in Supabase)
  -- and add the table to it.
  alter publication supabase_realtime add table website_embeddings;
commit;
