-- Keep customer-scoped paths while allowing the private Vercel Blob store for
-- deliveries above Supabase Storage's per-object limit.
alter table public.customer_files
  drop constraint if exists customer_files_storage_scope_check;

alter table public.customer_files
  add constraint customer_files_storage_scope_check
  check (
    storage_bucket in ('customer-deliveries', 'vercel-blob')
    and storage_path like 'customers/' || customer_id::text || '/%'
    and position('..' in storage_path) = 0
  );
