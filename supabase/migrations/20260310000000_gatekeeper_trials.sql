-- Create gatekeeper_trials table to track trial usage
CREATE TABLE IF NOT EXISTS public.gatekeeper_trials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ip_address TEXT NOT NULL,
    fingerprint TEXT,
    trial_count INTEGER DEFAULT 0,
    last_trial_at TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    blocked_until TIMESTAMPTZ
);

-- Index for fast lookup by IP
CREATE INDEX IF NOT EXISTS idx_gatekeeper_trials_ip ON public.gatekeeper_trials(ip_address);
CREATE INDEX IF NOT EXISTS idx_gatekeeper_trials_fingerprint ON public.gatekeeper_trials(fingerprint);

-- Add unique constraint on IP address to allow UPSERT
ALTER TABLE public.gatekeeper_trials ADD CONSTRAINT unique_ip_address UNIQUE (ip_address);

-- Enable RLS (though mainly used by service role)
ALTER TABLE public.gatekeeper_trials ENABLE ROW LEVEL SECURITY;

-- Only service role can manage these
CREATE POLICY "Service role only" ON public.gatekeeper_trials
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);
