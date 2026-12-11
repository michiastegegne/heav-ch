-- A customer's selection remains attached to the actual delivered file, even if its title changes.
alter table public.customer_files add column if not exists lightroom_uuid text;
create unique index if not exists customer_files_lightroom_uuid_project_unique
  on public.customer_files(project_id,lightroom_uuid) where lightroom_uuid is not null and deleted_at is null;

create table if not exists public.customer_file_selections (
  file_id uuid not null references public.customer_files(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (file_id,user_id)
);
create index if not exists customer_file_selections_workspace_idx on public.customer_file_selections(workspace_id,created_at desc);
alter table public.customer_file_selections enable row level security;
grant select,insert,delete on public.customer_file_selections to authenticated;

create or replace function public.can_select_customer_file(p_file_id uuid,p_workspace_id uuid,p_customer_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select exists(select 1 from public.customer_files f
    join public.customers c on c.id=f.customer_id
    left join public.projects p on p.id=f.project_id
    where f.id=p_file_id and f.workspace_id=p_workspace_id and f.customer_id=p_customer_id
      and f.deleted_at is null and c.deleted_at is null and (p.id is null or p.deleted_at is null)
      and f.published_at is not null and (f.expires_at is null or f.expires_at>now())
      and (f.kind in ('image','gallery') or f.mime_type like 'image/%')
      and exists(select 1 from public.customer_portal_memberships m
        where m.customer_id=f.customer_id and m.department_id=f.department_id
          and m.user_id=auth.uid() and m.status='active'));
$$;
revoke all on function public.can_select_customer_file(uuid,uuid,uuid) from public,anon;
grant execute on function public.can_select_customer_file(uuid,uuid,uuid) to authenticated;

create policy "customer selects own published images" on public.customer_file_selections
  for insert to authenticated with check (user_id=auth.uid() and public.can_select_customer_file(file_id,workspace_id,customer_id));
create policy "customer removes own selections" on public.customer_file_selections
  for delete to authenticated using (user_id=auth.uid());
create policy "customer reads own selections" on public.customer_file_selections
  for select to authenticated using (user_id=auth.uid() and public.can_select_customer_file(file_id,workspace_id,customer_id));
create policy "staff reads selections" on public.customer_file_selections
  for select to authenticated using (public.is_workspace_member(workspace_id,'member'));

-- Only an administrator can issue/revoke a project-scoped desktop sync token.
create table if not exists public.lightroom_sync_tokens (
  project_id uuid primary key references public.projects(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.lightroom_sync_tokens enable row level security;
grant select,insert,update,delete on public.lightroom_sync_tokens to authenticated;
create policy "admins manage Lightroom tokens" on public.lightroom_sync_tokens for all to authenticated
  using (public.is_workspace_member(workspace_id,'admin'))
  with check (public.is_workspace_member(workspace_id,'admin') and exists(
    select 1 from public.projects p where p.id=project_id and p.workspace_id=lightroom_sync_tokens.workspace_id
      and p.deleted_at is null));
