-- Add settings columns to organizations table
ALTER TABLE public.organizations 
ADD COLUMN IF NOT EXISTS settings jsonb DEFAULT '{}'::jsonb,
ADD COLUMN IF NOT EXISTS website_url text,
ADD COLUMN IF NOT EXISTS logo_url text;

-- Update RLS to allow Admins to UPDATE these columns
-- (Existing policy "Owners/Admins can update organizations" should cover this if it uses `FOR UPDATE USING (...)`)
-- Let's verify the policy in `final_rls_fix.sql`.
-- It says: create policy "Owners/Admins can update organizations" ... for update using ((select get_current_org_role(id)) in ('owner', 'admin'));
-- This covers ALL columns, so we are good.

-- VIEW policy "Users can view own organizations" also covers selecting these new columns.
