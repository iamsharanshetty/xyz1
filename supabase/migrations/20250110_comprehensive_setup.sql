-- ==========================================
-- 1. EXTENSIONS
-- ==========================================
create extension if not exists vector;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  company text,
  website text,
  domain_occupation text,
  project_idea text,
  referral_source text,
  onboarding_completed boolean default false,
  onboarding_answers jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Add extra columns
alter table public.profiles add column if not exists stripe_customer_id text;
alter table public.profiles add column if not exists stripe_subscription_id text;
alter table public.profiles add column if not exists website text;

-- Profiles RLS
alter table public.profiles enable row level security;
drop policy if exists "Users can view their own profile" on profiles;
create policy "Users can view their own profile" on profiles for select using (auth.uid() = id);
drop policy if exists "Users can update their own profile" on profiles;
create policy "Users can update their own profile" on profiles for update using (auth.uid() = id);
drop policy if exists "Users can insert their own profile" on profiles;
create policy "Users can insert their own profile" on profiles for insert with check (auth.uid() = id);

-- ==========================================
-- 3. AGENTS TABLE
-- ==========================================
create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  website_url text not null,
  role text not null check (role in ('sales', 'support', 'training', 'custom')),
  system_prompt text,
  status text default 'active',
  settings jsonb default '{}'::jsonb,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.agents add column if not exists website_url text not null default '';
alter table public.agents add column if not exists settings jsonb default '{}'::jsonb;
alter table public.agents add column if not exists metadata jsonb default '{}'::jsonb;

create index if not exists idx_agents_user_id on agents(user_id);
create index if not exists idx_agents_website_url on agents(website_url);

-- Agents RLS
alter table public.agents enable row level security;
drop policy if exists "Users can view their own agents" on agents;
create policy "Users can view their own agents" on agents for select using (user_id = auth.uid());
drop policy if exists "Users can create their own agents" on agents;
create policy "Users can create their own agents" on agents for insert with check (user_id = auth.uid());
drop policy if exists "Users can update their own agents" on agents;
create policy "Users can update their own agents" on agents for update using (user_id = auth.uid());
drop policy if exists "Users can delete their own agents" on agents;
create policy "Users can delete their own agents" on agents for delete using (user_id = auth.uid());

-- ==========================================
-- 4. CONVERSATIONS TABLE
-- ==========================================
create table if not exists public.conversations (
  id text primary key,
  agent_id text not null, 
  user_message text not null,
  assistant_response text not null,
  created_at timestamptz default now(),
  metadata jsonb default '{}'::jsonb,
  feedback_rating integer check (feedback_rating in (1, -1)),
  feedback_comment text,
  feedback_submitted_at timestamptz
);

create index if not exists idx_conversations_agent_id on conversations(agent_id);
create index if not exists idx_conversations_feedback on conversations(agent_id, feedback_rating);

-- Conversations RLS
alter table public.conversations enable row level security;
drop policy if exists "Users can view their own conversations" on conversations;
create policy "Users can view their own conversations" on conversations for select using (
  agent_id::uuid in (select id from agents where user_id = auth.uid())
);
drop policy if exists "System can insert conversations" on conversations;
create policy "System can insert conversations" on conversations for insert with check (true);
drop policy if exists "Users can update feedback" on conversations;
create policy "Users can update feedback" on conversations for update using (
  agent_id::uuid in (select id from agents where user_id = auth.uid())
);

-- ==========================================
-- 5. LEADS TABLE
-- ==========================================
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  agent_id text not null,
  conversation_id text,
  name text,
  email text,
  phone text,
  company text,
  interest text,
  status text default 'new',
  metadata jsonb default '{}'::jsonb,
  captured_at timestamptz default now(),
  sent_to_webhook boolean default false,
  webhook_sent_at timestamptz,
  email_sent boolean default false,
  email_sent_at timestamptz,
  crm_synced boolean default false,
  crm_sync_id text,
  crm_synced_at timestamptz
);

create index if not exists idx_leads_agent_id on leads(agent_id);
create index if not exists idx_leads_email on leads(email);

-- Leads RLS
alter table public.leads enable row level security;
drop policy if exists "Users can view their own leads" on leads;
create policy "Users can view their own leads" on leads for select using (
  agent_id::uuid in (select id from agents where user_id = auth.uid())
);
drop policy if exists "System can insert leads" on leads;
create policy "System can insert leads" on leads for insert with check (true);
drop policy if exists "Users can update their leads" on leads;
create policy "Users can update their leads" on leads for update using (
  agent_id::uuid in (select id from agents where user_id = auth.uid())
);

-- ==========================================
-- 6. ANALYTICS EVENTS TABLE
-- ==========================================
create table if not exists public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  session_id text,
  user_id text,
  agent_id text,
  website_url text,
  metadata jsonb,
  created_at timestamptz default now()
);

create index if not exists idx_analytics_events_event_type on analytics_events(event_type);

alter table public.analytics_events enable row level security;
drop policy if exists "Service role full access" on analytics_events;
create policy "Service role full access" on analytics_events for all using (auth.role() = 'service_role');
drop policy if exists "Public insert analytics" on analytics_events;
create policy "Public insert analytics" on analytics_events for insert with check (true);

-- ==========================================
-- 7. WEBSITE EMBEDDINGS TABLE
-- ==========================================
create table if not exists public.website_embeddings (
  id bigserial primary key,
  website_url text not null,
  page_url text not null,
  content_section text not null,
  embedding vector(1536) not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create index if not exists website_embeddings_website_url_idx on website_embeddings(website_url);
create index if not exists website_embeddings_embedding_idx on website_embeddings using ivfflat (embedding vector_cosine_ops) with (lists = 100);

alter table public.website_embeddings enable row level security;
drop policy if exists "Allow public read of embeddings" on website_embeddings;
create policy "Allow public read of embeddings" on website_embeddings for select using (true);

-- ==========================================
-- 8. FUNCTIONS FOR CODE COMPATIBILITY
-- ==========================================

-- 8a. match_website_content
create or replace function match_website_content(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  website_url_filter text
)
returns table (
  id bigint,
  website_url text,
  page_url text,
  content_section text,
  similarity float,
  metadata jsonb
)
language plpgsql
as $$
begin
  return query
  select
    website_embeddings.id,
    website_embeddings.website_url,
    website_embeddings.page_url,
    website_embeddings.content_section,
    1 - (website_embeddings.embedding <=> query_embedding) as similarity,
    website_embeddings.metadata
  from website_embeddings
  where 
    (website_url_filter is null or website_embeddings.website_url = website_url_filter)
    and 1 - (website_embeddings.embedding <=> query_embedding) >= match_threshold
  order by website_embeddings.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- 8b. get_conversations_by_day
create or replace function get_conversations_by_day(
  p_agent_id text,
  p_start_date timestamptz
)
returns table (
  date text,
  count bigint
)
language plpgsql
as $$
begin
  return query
  select
    to_char(created_at, 'YYYY-MM-DD') as date,
    count(*) as count
  from conversations
  where agent_id = p_agent_id
  and created_at >= p_start_date
  group by to_char(created_at, 'YYYY-MM-DD')
  order by date;
end;
$$;

-- 8c. get_agent_stats
create or replace function get_agent_stats(p_agent_id text)
returns table (
  total_conversations bigint,
  total_leads bigint,
  leads_today bigint,
  conversations_today bigint,
  avg_response_length numeric
)
language plpgsql
as $$
begin
  return query
  select
    (select count(*) from conversations where agent_id = p_agent_id) as total_conversations,
    (select count(*) from leads where agent_id = p_agent_id) as total_leads,
    (select count(*) from leads where agent_id = p_agent_id and captured_at >= current_date) as leads_today,
    (select count(*) from conversations where agent_id = p_agent_id and created_at >= current_date) as conversations_today,
    (select avg(length(assistant_response)) from conversations where agent_id = p_agent_id) as avg_response_length;
end;
$$;

-- 9. TRIGGERS
create or replace function update_updated_at_column()
returns trigger as $$
begin
    new.updated_at = now();
    return new;
end;
$$ language plpgsql;

drop trigger if exists update_profiles_updated_at on public.profiles;
create trigger update_profiles_updated_at before update on public.profiles for each row execute function update_updated_at_column();
drop trigger if exists update_agents_updated_at on public.agents;
create trigger update_agents_updated_at before update on public.agents for each row execute function update_updated_at_column();

create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
