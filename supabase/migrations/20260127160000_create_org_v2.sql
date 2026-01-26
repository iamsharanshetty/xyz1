-- RPC V2: New Name to Force Cache Recognition
-- Also includes explicit GRANTS and NOTIFY

CREATE OR REPLACE FUNCTION public.create_organization_v2(org_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_org_id uuid;
BEGIN
  -- 0. Ensure Profile Exists (to satisfy FK constraints)
  INSERT INTO public.profiles (id, email)
  VALUES (auth.uid(), (select email from auth.users where id = auth.uid()))
  ON CONFLICT (id) DO NOTHING;

  -- 1. Create the Organization
  INSERT INTO public.organizations (name)
  VALUES (org_name)
  RETURNING id INTO new_org_id;

  -- 2. Add the Current User as Owner
  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (new_org_id, auth.uid(), 'owner');

  RETURN new_org_id;
END;
$$;

-- Grant permissions immediately
GRANT EXECUTE ON FUNCTION public.create_organization_v2(text) TO anon, authenticated, service_role;

-- Force refresh
NOTIFY pgrst;
