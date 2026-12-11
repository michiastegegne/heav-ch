-- A bearer link opens a read-only customer portal without an email identity.
-- Tokens are stored as hashes; possession of the link grants access until
-- expiration or revocation. The table is only accessed via the Edge Function.
create table if not exists public.customer_portal_shares (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  department_id uuid not null references public.customer_departments(id) on delete cascade,
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  enabled boolean not null default true,
  expires_at timestamptz not null default (now() + interval '90 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, department_id)
);
create index if not exists customer_portal_shares_expiry_idx on public.customer_portal_shares(expires_at) where enabled;
alter table public.customer_portal_shares enable row level security;
revoke all on public.customer_portal_shares from public, anon, authenticated;
