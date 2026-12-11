-- Check archive state independently of staff-only customer and project policies.
create or replace function public.portal_has_unarchived_access(p_workspace uuid, p_customer uuid, p_project uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.customer_portal_memberships m
    join public.customers c on c.id = m.customer_id and c.workspace_id = m.workspace_id
    where m.user_id = public.current_app_user_id()
      and m.status = 'active'
      and m.workspace_id = p_workspace
      and m.customer_id = p_customer
      and c.deleted_at is null
      and (p_project is null or exists (
        select 1 from public.projects p
        where p.id = p_project and p.workspace_id = p_workspace
          and p.customer_id = p_customer and p.deleted_at is null
      ))
  );
$$;
revoke all on function public.portal_has_unarchived_access(uuid, uuid, uuid) from public;
grant execute on function public.portal_has_unarchived_access(uuid, uuid, uuid) to authenticated, anon;

alter policy "archive hides portal membership" on public.customer_portal_memberships using (
  public.is_workspace_member(workspace_id, 'member'::public.workspace_role)
  or public.portal_has_unarchived_access(workspace_id, customer_id, null)
);

alter policy "archive hides files from portal" on public.customer_files using (
  public.is_workspace_member(workspace_id, 'member'::public.workspace_role)
  or (deleted_at is null and public.portal_has_unarchived_access(workspace_id, customer_id, project_id))
);

alter policy "archive hides offers from portal" on public.offers using (
  public.is_workspace_member(workspace_id, 'member'::public.workspace_role)
  or (deleted_at is null and public.portal_has_unarchived_access(workspace_id, customer_id, project_id))
);

alter policy "archive hides invoices from portal" on public.invoices using (
  public.is_workspace_member(workspace_id, 'member'::public.workspace_role)
  or (deleted_at is null and public.portal_has_unarchived_access(workspace_id, customer_id, project_id))
);

alter policy "archive hides projects from portal" on public.projects using (
  public.is_workspace_member(workspace_id, 'member'::public.workspace_role)
  or (deleted_at is null and public.portal_has_unarchived_access(workspace_id, customer_id, id))
);
