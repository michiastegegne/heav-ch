-- CRM trash: linked financial records no longer block archiving a customer or project.
begin;

alter table public.customers add column if not exists deleted_at timestamptz;
alter table public.projects add column if not exists deleted_at timestamptz;
alter table public.invoices add column if not exists deleted_at timestamptz;
alter table public.offers add column if not exists deleted_at timestamptz;
alter table public.customer_files add column if not exists deleted_at timestamptz;

create index if not exists customers_trash_idx on public.customers(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists projects_trash_idx on public.projects(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists invoices_trash_idx on public.invoices(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists offers_trash_idx on public.offers(workspace_id, deleted_at) where deleted_at is not null;
create index if not exists customer_files_trash_idx on public.customer_files(workspace_id, deleted_at) where deleted_at is not null;

create or replace function public.crm_set_deleted(p_workspace_id uuid, p_kind text, p_id uuid, p_restore boolean default false)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_customer uuid; v_project uuid; v_table text; v_exists integer;
begin
  if p_kind not in ('customer','project','invoice','offer','file') then raise exception 'unsupported record'; end if;
  if not public.is_workspace_member(p_workspace_id, case when p_kind in ('invoice','offer') then 'accountant'::public.workspace_role else 'admin'::public.workspace_role end) then
    raise exception 'workspace access required' using errcode='42501';
  end if;
  v_table := case p_kind when 'customer' then 'customers' when 'project' then 'projects' when 'invoice' then 'invoices' when 'offer' then 'offers' else 'customer_files' end;
  if p_kind <> 'customer' then
    execute format('select customer_id from public.%I where id=$1 and workspace_id=$2 for update', v_table) into v_customer using p_id,p_workspace_id;
    if v_customer is null then raise exception 'record not found'; end if;
    if p_restore and not exists(select 1 from public.customers where id=v_customer and deleted_at is null) then raise exception 'restore the customer first'; end if;
  end if;
  if p_restore and p_kind in ('invoice','offer','file') then
    execute format('select project_id from public.%I where id=$1',v_table) into v_project using p_id;
    if v_project is not null and not exists(select 1 from public.projects where id=v_project and deleted_at is null) then raise exception 'restore the project first'; end if;
  end if;
  execute format('update public.%I set deleted_at = $1 where id=$2 and workspace_id=$3 and (($4 and deleted_at is not null) or (not $4 and deleted_at is null))', v_table)
    using case when p_restore then null::timestamptz else now() end,p_id,p_workspace_id,p_restore;
  get diagnostics v_exists = row_count;
  if v_exists = 0 then
    -- Idempotent repeated archive/restore is fine, but never silently accept an unknown ID.
    execute format('select 1 from public.%I where id=$1 and workspace_id=$2',v_table) into v_exists using p_id,p_workspace_id;
    if v_exists is null then raise exception 'record not found'; end if;
  end if;
end;
$$;
revoke all on function public.crm_set_deleted(uuid,text,uuid,boolean) from public,anon;
grant execute on function public.crm_set_deleted(uuid,text,uuid,boolean) to authenticated;

-- Portal users cannot see archived records, or records under an archived parent.
create policy "archive hides customers from portal" on public.customers as restrictive for select to authenticated
using (deleted_at is null or public.is_workspace_member(workspace_id,'member'));
create policy "archive hides projects from portal" on public.projects as restrictive for select to authenticated
using (public.is_workspace_member(workspace_id,'member') or (deleted_at is null and exists(select 1 from public.customers c where c.id=customer_id and c.deleted_at is null)));
create policy "archive hides invoices from portal" on public.invoices as restrictive for select to authenticated
using (public.is_workspace_member(workspace_id,'member') or (deleted_at is null and exists(select 1 from public.customers c where c.id=customer_id and c.deleted_at is null) and (project_id is null or exists(select 1 from public.projects p where p.id=project_id and p.deleted_at is null))));
create policy "archive hides offers from portal" on public.offers as restrictive for select to authenticated
using (public.is_workspace_member(workspace_id,'member') or (deleted_at is null and exists(select 1 from public.customers c where c.id=customer_id and c.deleted_at is null) and (project_id is null or exists(select 1 from public.projects p where p.id=project_id and p.deleted_at is null))));
create policy "archive hides files from portal" on public.customer_files as restrictive for select to authenticated
using (public.is_workspace_member(workspace_id,'member') or (deleted_at is null and exists(select 1 from public.customers c where c.id=customer_id and c.deleted_at is null) and (project_id is null or exists(select 1 from public.projects p where p.id=project_id and p.deleted_at is null))));
create policy "archive hides portal membership" on public.customer_portal_memberships as restrictive for select to authenticated
using (public.is_workspace_member(workspace_id,'member') or exists(select 1 from public.customers c where c.id=customer_id and c.deleted_at is null));

create or replace function public.is_active_customer_member(p_customer_id uuid,p_department_id uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select exists(select 1 from public.customer_portal_memberships m
    join public.customers c on c.id=m.customer_id and c.deleted_at is null
    where m.customer_id=p_customer_id and m.department_id=p_department_id
      and m.user_id=public.current_app_user_id() and m.status='active');
$$;

-- Hard deletion is only available for already archived roots. Children are removed in FK order.
create or replace function public.crm_purge_deleted(p_workspace_id uuid,p_kind text,p_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_table text; v_exists uuid;
begin
  if auth.role() <> 'service_role' and not public.is_workspace_member(p_workspace_id,'admin') then raise exception 'workspace admin access required' using errcode='42501'; end if;
  if p_kind not in ('customer','project','invoice','offer','file') then raise exception 'unsupported record'; end if;
  v_table := case p_kind when 'customer' then 'customers' when 'project' then 'projects' when 'invoice' then 'invoices' when 'offer' then 'offers' else 'customer_files' end;
  execute format('select id from public.%I where id=$1 and workspace_id=$2 and deleted_at is not null for update',v_table) into v_exists using p_id,p_workspace_id;
  if v_exists is null then raise exception 'record not in trash'; end if;
  if p_kind='customer' then
    delete from public.invoice_documents where invoice_id in (select id from public.invoices where customer_id=p_id);
    delete from public.invoices where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.offers where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_files where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.projects where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_portal_memberships where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_portal_invites where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_reviews where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customers where id=p_id and workspace_id=p_workspace_id;
  elsif p_kind='project' then
    -- Financial records keep their customer and are detached from the deleted project.
    update public.invoices set project_id=null where project_id=p_id and workspace_id=p_workspace_id;
    update public.offers set project_id=null where project_id=p_id and workspace_id=p_workspace_id;
    update public.customer_files set project_id=null where project_id=p_id and workspace_id=p_workspace_id;
    delete from public.projects where id=p_id and workspace_id=p_workspace_id;
  elsif p_kind='invoice' then
    delete from public.invoice_documents where invoice_id=p_id;
    delete from public.invoices where id=p_id and workspace_id=p_workspace_id;
  else
    execute format('delete from public.%I where id=$1 and workspace_id=$2',v_table) using p_id,p_workspace_id;
  end if;
end;
$$;
revoke all on function public.crm_purge_deleted(uuid,text,uuid) from public,anon;
grant execute on function public.crm_purge_deleted(uuid,text,uuid) to authenticated;
grant execute on function public.crm_purge_deleted(uuid,text,uuid) to service_role;

-- Only the cleanup function's service role can read the hash of the scheduled cleanup key.
create table public.crm_trash_cron_key (id integer primary key check(id=1), key_hash text not null);
alter table public.crm_trash_cron_key enable row level security;
revoke all on public.crm_trash_cron_key from public,anon,authenticated;
grant select on public.crm_trash_cron_key to service_role;

commit;
