
-- Drop existing functions to allow return type changes
-- We drop both potential signatures to be safe
DROP FUNCTION IF EXISTS match_website_content(vector, float, int, text);
DROP FUNCTION IF EXISTS match_website_content(vector, double precision, int, text);

-- Recreate the function with:
-- 1. 'content' column (renamed from content_section)
-- 2. 'id' as UUID (matching the actual table schema)
CREATE OR REPLACE FUNCTION match_website_content(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  website_url_filter text
)
RETURNS TABLE (
  id uuid,           -- ✅ CHANGED from bigint to uuid
  website_url text,
  page_url text,
  content text,      -- ✅ Renamed from content_section
  similarity float,
  metadata jsonb
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT
    website_embeddings.id,
    website_embeddings.website_url,
    website_embeddings.page_url,
    website_embeddings.content, 
    1 - (website_embeddings.embedding <=> query_embedding) AS similarity,
    website_embeddings.metadata
  FROM website_embeddings
  WHERE 
    (website_url_filter IS NULL OR website_embeddings.website_url = website_url_filter)
    AND 1 - (website_embeddings.embedding <=> query_embedding) >= match_threshold
  ORDER BY website_embeddings.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON FUNCTION match_website_content TO authenticated;
GRANT EXECUTE ON FUNCTION match_website_content TO anon;
GRANT EXECUTE ON FUNCTION match_website_content TO service_role;
