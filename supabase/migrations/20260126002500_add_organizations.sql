-- Create Organizations table
create table if not exists public.organizations (
  id uuid not null default gen_random_uuid (),
  name text not null,
  slug text unique,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint organizations_pkey primary key (id)
);

-- Create Organization Members table
create type public.org_role as enum ('owner', 'admin', 'member', 'viewer');

create table if not exists public.organization_members (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.org_role not null default 'member',
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint organization_members_pkey primary key (id),
  constraint unique_org_user unique (organization_id, user_id)
);

-- Create Invitations table
create table if not exists public.invitations (
  id uuid not null default gen_random_uuid (),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null,
  role public.org_role not null default 'member',
  token text not null unique,
  invited_by uuid not null references public.profiles (id),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'expired')),
  created_at timestamp with time zone not null default now(),
  expires_at timestamp with time zone not null default (now() + interval '7 days'),
  constraint invitations_pkey primary key (id)
);

-- Enable RLS
alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.invitations enable row level security;

-- Policies for Organizations
-- 1. Users can view organizations they belong to
create policy "Users can view own organizations" on public.organizations
  for select using (
    exists (
      select 1 from public.organization_members
      where organization_members.organization_id = organizations.id
      and organization_members.user_id = auth.uid()
    )
  );

-- 2. Only Owners/Admins can update organization details
create policy "Owners/Admins can update organizations" on public.organizations
  for update using (
    exists (
      select 1 from public.organization_members
      where organization_members.organization_id = organizations.id
      and organization_members.user_id = auth.uid()
      and organization_members.role in ('owner', 'admin')
    )
  );

-- Policies for Organization Members
-- 1. Members can view other members in their org
create policy "Members can view team" on public.organization_members
  for select using (
    exists (
      select 1 from public.organization_members as om
      where om.organization_id = organization_members.organization_id
      and om.user_id = auth.uid()
    )
  );

-- 2. Owners/Admins can manage members (insert/update/delete)
-- NOTE: We might need finer grained control (e.g. admins can't remove owners) via function later.
create policy "Owners/Admins can manage members" on public.organization_members
  for all using (
    exists (
      select 1 from public.organization_members as om
      where om.organization_id = organization_members.organization_id
      and om.user_id = auth.uid()
      and om.role in ('owner', 'admin')
    )
  );

-- Policies for Invitations
-- 1. Owners/Admins can view and create invitations
create policy "Owners/Admins can view/create invitations" on public.invitations
  for all using (
    exists (
      select 1 from public.organization_members as om
      where om.organization_id = invitations.organization_id
      and om.user_id = auth.uid()
      and om.role in ('owner', 'admin')
    )
  );

-- Helper function to create personal org on new user signup (Optional, but good practice)
-- OR: we can create it lazily. Let's create a function we can call manually or via trigger.

create or replace function public.create_personal_org()
returns trigger as $$
declare
  org_id uuid;
begin
  -- Create a personal organization named after the user
  insert into public.organizations (name)
  values (coalesce(new.raw_user_meta_data->>'full_name', 'My Workspace'))
  returning id into org_id;

  -- Add the user as Owner
  insert into public.organization_members (organization_id, user_id, role)
  values (org_id, new.id, 'owner');

  return new;
end;
$$ language plpgsql security definer;

-- Trigger to create personal org automatically for NEW users
create trigger on_auth_user_created_org
  after insert on auth.users
  for each row execute procedure public.create_personal_org();
