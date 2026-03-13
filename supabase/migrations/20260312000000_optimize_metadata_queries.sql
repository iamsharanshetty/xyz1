-- Migration: Optimization for Tasks 8.2 and 8.3
-- Adds GIN indexes for the frequently queried jsonb metadata fields to speed up media extraction

CREATE INDEX IF NOT EXISTS website_embeddings_metadata_buttons_idx 
ON website_embeddings USING GIN ((metadata->'buttons'));

CREATE INDEX IF NOT EXISTS website_embeddings_metadata_images_idx 
ON website_embeddings USING GIN ((metadata->'images'));
