-- Create Missing Context Logs Table
create table if not exists public.missing_context_logs (
  id uuid not null default gen_random_uuid (),
  agent_id uuid not null references public.agents (id) on delete cascade,
  query text not null,
  resolved boolean not null default false,
  created_at timestamp with time zone not null default now(),
  constraint missing_context_logs_pkey primary key (id)
);

-- Enable RLS
alter table public.missing_context_logs enable row level security;

-- Policies
create policy "Users can view their agent's missing context logs" on public.missing_context_logs
  for select using (
    exists (
      select 1 from public.agents a 
      where a.id = missing_context_logs.agent_id 
      and a.user_id = auth.uid()
    )
  );

create policy "Users can update their agent's missing context logs" on public.missing_context_logs
  for update using (
    exists (
      select 1 from public.agents a 
      where a.id = missing_context_logs.agent_id 
      and a.user_id = auth.uid()
    )
  );

create policy "Users can delete their agent's missing context logs" on public.missing_context_logs
  for delete using (
    exists (
      select 1 from public.agents a 
      where a.id = missing_context_logs.agent_id 
      and a.user_id = auth.uid()
    )
  );
