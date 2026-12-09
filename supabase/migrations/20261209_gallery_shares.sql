-- Separate, password-protected guest galleries. No guest access to invoices or portal memberships.
create table if not exists public.gallery_shares (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  department_id uuid not null,
  owner_id uuid not null,
  password_salt text not null,
  password_hash text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.gallery_share_attempts (
  share_id uuid not null references public.gallery_shares(id) on delete cascade,
  client_key text not null,
  window_start timestamptz not null default now(),
  attempts integer not null default 0,
  primary key (share_id, client_key)
);
create index if not exists gallery_shares_customer_idx on public.gallery_shares(customer_id);
alter table public.gallery_shares enable row level security;
alter table public.gallery_share_attempts enable row level security;
-- Access is only through the Edge Function's service role after membership/password verification.
revoke all on public.gallery_shares from anon, authenticated;
revoke all on public.gallery_share_attempts from anon, authenticated;
