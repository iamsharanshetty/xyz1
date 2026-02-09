-- Create scraping_progress table for tracking real-time scraping progress
CREATE TABLE IF NOT EXISTS scraping_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id TEXT NOT NULL UNIQUE,
  website_url TEXT NOT NULL,
  agent_id UUID REFERENCES agents(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  
  -- Progress metrics
  total_pages INTEGER NOT NULL DEFAULT 0,
  pages_scraped INTEGER NOT NULL DEFAULT 0,
  pages_processed INTEGER NOT NULL DEFAULT 0,
  
  -- Status tracking
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'scraping', 'processing', 'completed', 'failed')),
  error_message TEXT,
  
  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- Create index for faster lookups
CREATE INDEX idx_scraping_progress_job_id ON scraping_progress(job_id);
CREATE INDEX idx_scraping_progress_user_id ON scraping_progress(user_id);
CREATE INDEX idx_scraping_progress_agent_id ON scraping_progress(agent_id);
CREATE INDEX idx_scraping_progress_status ON scraping_progress(status);

-- Enable Row Level Security
ALTER TABLE scraping_progress ENABLE ROW LEVEL SECURITY;

-- Policy: Users can view their own scraping progress
CREATE POLICY "Users can view own scraping progress"
  ON scraping_progress
  FOR SELECT
  USING (auth.uid() = user_id);

-- Policy: Users can insert their own scraping progress
CREATE POLICY "Users can insert own scraping progress"
  ON scraping_progress
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- Policy: Users can update their own scraping progress
CREATE POLICY "Users can update own scraping progress"
  ON scraping_progress
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Policy: Service role can do everything (for background jobs)
CREATE POLICY "Service role has full access"
  ON scraping_progress
  FOR ALL
  USING (auth.role() = 'service_role');

-- Function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_scraping_progress_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger to update updated_at on every update
CREATE TRIGGER scraping_progress_updated_at
  BEFORE UPDATE ON scraping_progress
  FOR EACH ROW
  EXECUTE FUNCTION update_scraping_progress_updated_at();

-- Enable realtime for live progress updates
ALTER PUBLICATION supabase_realtime ADD TABLE scraping_progress;
