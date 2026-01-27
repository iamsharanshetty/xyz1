-- FIX RPC PERMISSIONS & CACHE
-- Sometimes explicit grants are needed for PostgREST to pick it up

-- 1. Grant Execute to API roles
GRANT EXECUTE ON FUNCTION public.create_new_organization(text) TO anon, authenticated, service_role;

-- 2. Force Cache Reload (again)
NOTIFY pgrst;
