-- Keep an attributable identity for both account and bearer-link acceptance.
alter table public.offers add column accepted_share_id uuid references public.customer_portal_shares(id) on delete restrict;
alter table public.offers drop constraint offers_check1;
alter table public.offers add constraint offers_acceptance_identity_check check (
  (status = 'accepted' and accepted_at is not null and num_nonnulls(accepted_by, accepted_share_id) = 1)
  or (status <> 'accepted' and accepted_at is null and accepted_by is null and accepted_share_id is null)
);
create or replace function public.accept_shared_customer_offer(p_share_id uuid, p_token_hash text, p_offer_id uuid)
returns timestamptz language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_share public.customer_portal_shares%rowtype;
  v_offer public.offers%rowtype;
  v_accepted_at timestamptz := now();
begin
  select portal_share.* into v_share from public.customer_portal_shares portal_share
  join public.workspaces workspace on workspace.id = portal_share.workspace_id and workspace.status = 'active'
  join public.customers customer on customer.id = portal_share.customer_id and customer.workspace_id = portal_share.workspace_id and customer.deleted_at is null
  join public.customer_departments department on department.id = portal_share.department_id and department.customer_id = portal_share.customer_id and department.workspace_id = portal_share.workspace_id and department.active
  where portal_share.id = p_share_id and portal_share.token_hash = p_token_hash and portal_share.enabled and portal_share.expires_at > now()
  for share of portal_share;
  if not found then return null; end if;

  select offer.* into v_offer from public.offers offer
  where offer.id = p_offer_id and offer.workspace_id = v_share.workspace_id
    and offer.customer_id = v_share.customer_id and offer.department_id = v_share.department_id
    and offer.deleted_at is null
    and (offer.project_id is null or exists (
      select 1 from public.projects project where project.id = offer.project_id
        and project.workspace_id = v_share.workspace_id and project.customer_id = v_share.customer_id
        and project.department_id = v_share.department_id and project.deleted_at is null
    ))
  for update;
  if not found then return null; end if;
  if v_offer.status = 'accepted' then return v_offer.accepted_at; end if;
  if v_offer.status <> 'sent' or v_offer.valid_until < (now() at time zone 'Europe/Zurich')::date then return null; end if;

  update public.offers set status = 'accepted', accepted_at = v_accepted_at, accepted_by = null, accepted_share_id = v_share.id
  where id = v_offer.id;
  insert into public.offer_events(workspace_id, owner_id, offer_id, kind, details)
  values (v_offer.workspace_id, v_offer.owner_id, v_offer.id, 'accepted',
    jsonb_build_object('accepted_at', v_accepted_at, 'source', 'portal_link', 'share_id', v_share.id));
  return v_accepted_at;
end;
$$;
revoke all on function public.accept_shared_customer_offer(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.accept_shared_customer_offer(uuid, text, uuid) to service_role;
