alter table public.customer_files add column if not exists preview_blob_path text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='customer_files_preview_blob_path_scope') then
    alter table public.customer_files add constraint customer_files_preview_blob_path_scope
      check (preview_blob_path is null or preview_blob_path like 'previews/' || customer_id::text || '/' || id::text || '/%');
  end if;
end $$;
