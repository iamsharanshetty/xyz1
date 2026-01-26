-- Fix Create Organization issues

-- 1. Ensure the function is owned by postgres (to bypass RLS via SECURITY DEFINER)
ALTER FUNCTION public.create_organization_v2(text) OWNER TO postgres;

-- 2. Update search_path to include 'auth' just in case
ALTER FUNCTION public.create_organization_v2(text) SET search_path = public, auth;

-- 3. Relax RLS on organizations for INSERT specifically
-- The existing policy "Users can create organizations" checks auth.uid() IS NOT NULL
-- We will drop and recreate it to be simpler/safer
DROP POLICY IF EXISTS "Users can create organizations" ON public.organizations;

CREATE POLICY "Users can create organizations"
ON public.organizations
FOR INSERT
TO authenticated
WITH CHECK (true);

-- 4. Ensure authenticated users have explicit permission
GRANT INSERT ON public.organizations TO authenticated;
