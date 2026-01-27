-- Update plan_tier check constraint to include new plans
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_plan_tier_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_plan_tier_check 
  CHECK (plan_tier in ('free', 'pro', 'starter', 'growth', 'scale', 'existing'));
