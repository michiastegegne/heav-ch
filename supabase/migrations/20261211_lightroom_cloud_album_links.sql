-- Keep the Lightroom Cloud share on its customer project. The existing project
-- RLS lets only workspace members edit it and active portal members read it.
alter table public.projects add column if not exists lightroom_album_url text;
alter table public.projects add constraint projects_lightroom_album_url_check
  check (lightroom_album_url is null or (
    length(lightroom_album_url) <= 2048 and
    (lightroom_album_url ~ '^https://lightroom\.adobe\.com/shares/[A-Za-z0-9_-]+'
      or lightroom_album_url ~ '^https://adobe\.ly/[A-Za-z0-9_-]+')
  ));
