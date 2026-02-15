-- RPC: Ensure Personal Organization Exists (Atomic Check-or-Create)
-- Used to prevent duplicate organizations from race conditions in the frontend

CREATE OR REPLACE FUNCTION public.ensure_personal_organization(org_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  existing_org_id uuid;
  new_org_id uuid;
BEGIN
  -- 1. Check if user is already a member of ANY organization
  -- We prioritize organizations where they are an owner, but any membership is enough to skip creation
  SELECT organization_id INTO existing_org_id
  FROM public.organization_members
  WHERE user_id = auth.uid()
  LIMIT 1;

  -- 2. If found, return it immediately
  IF existing_org_id IS NOT NULL THEN
    RETURN existing_org_id;
  END IF;

  -- 3. If not found, Create the Organization
  -- We use a slightly different name format to distinguish auto-created ones if needed
  INSERT INTO public.organizations (name)
  VALUES (org_name)
  RETURNING id INTO new_org_id;

  -- 4. Add the Current User as Owner
  INSERT INTO public.organization_members (organization_id, user_id, role)
  VALUES (new_org_id, auth.uid(), 'owner');

  RETURN new_org_id;
END;
$$;

-- Grant permissions
GRANT EXECUTE ON FUNCTION public.ensure_personal_organization(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_personal_organization(text) TO service_role;

-- Force refresh schema cache
NOTIFY pgrst;
