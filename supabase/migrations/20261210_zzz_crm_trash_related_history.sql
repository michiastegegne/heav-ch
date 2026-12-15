-- Purge related histories as well as the primary records.
create or replace function public.crm_purge_deleted(p_workspace_id uuid,p_kind text,p_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_table text; v_exists uuid;
begin
  if auth.role() <> 'service_role' and not public.is_workspace_member(p_workspace_id,'admin') then raise exception 'workspace admin access required' using errcode='42501'; end if;
  if p_kind not in ('customer','project','invoice','offer','file') then raise exception 'unsupported record'; end if;
  v_table := case p_kind when 'customer' then 'customers' when 'project' then 'projects' when 'invoice' then 'invoices' when 'offer' then 'offers' else 'customer_files' end;
  execute format('select id from public.%I where id=$1 and workspace_id=$2 and deleted_at is not null for update',v_table) into v_exists using p_id,p_workspace_id;
  if v_exists is null then raise exception 'record not in trash'; end if;
  perform set_config('hive.crm_trash_purge','approved',true);
  if p_kind='customer' then
    delete from public.email_delivery_logs where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.activity_events where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_portal_requests where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.invoice_documents where invoice_id in (select id from public.invoices where customer_id=p_id and workspace_id=p_workspace_id);
    delete from public.invoices where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.offers where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_files where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.projects where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_portal_memberships where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_portal_invites where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_reviews where customer_id=p_id and workspace_id=p_workspace_id;
    delete from public.customers where id=p_id and workspace_id=p_workspace_id;
  elsif p_kind='project' then
    delete from public.email_delivery_logs where workspace_id=p_workspace_id and (invoice_id in (select id from public.invoices where project_id=p_id) or offer_id in (select id from public.offers where project_id=p_id));
    delete from public.activity_events where project_id=p_id and workspace_id=p_workspace_id;
    delete from public.invoice_documents where invoice_id in (select id from public.invoices where project_id=p_id and workspace_id=p_workspace_id);
    delete from public.invoices where project_id=p_id and workspace_id=p_workspace_id;
    delete from public.offers where project_id=p_id and workspace_id=p_workspace_id;
    delete from public.customer_files where project_id=p_id and workspace_id=p_workspace_id;
    delete from public.projects where id=p_id and workspace_id=p_workspace_id;
  elsif p_kind='invoice' then
    delete from public.email_delivery_logs where invoice_id=p_id and workspace_id=p_workspace_id;
    delete from public.invoice_documents where invoice_id=p_id;
    delete from public.invoices where id=p_id and workspace_id=p_workspace_id;
  elsif p_kind='offer' then
    delete from public.email_delivery_logs where offer_id=p_id and workspace_id=p_workspace_id;
    delete from public.offers where id=p_id and workspace_id=p_workspace_id;
  else
    execute format('delete from public.%I where id=$1 and workspace_id=$2',v_table) using p_id,p_workspace_id;
  end if;
  perform set_config('hive.crm_trash_purge','',true);
end;
$$;
