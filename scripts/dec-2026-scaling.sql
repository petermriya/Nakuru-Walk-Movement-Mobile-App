-- Dec 2026 scaling changes: photos move to Vercel Blob, counts get indexes, and rate limits get a log. Safe to run again.
-- Every change here only adds: old code keeps working while it runs.
alter table photos alter column bytes drop not null;
alter table photos add column if not exists blob_path text;

create table if not exists blob_trash (
  path text primary key,
  created_at timestamptz not null default now()
);

create table if not exists blob_usage (
  day date primary key,
  uploads integer not null default 0
);

-- When a photo row goes (directly, or because its post, item or account was deleted),
-- remember its Blob file so the hourly job can delete it.
create or replace function photos_blob_trash() returns trigger language plpgsql as $$
begin
  if old.blob_path is not null then
    insert into blob_trash (path) values (old.blob_path) on conflict do nothing;
  end if;
  return old;
end $$;

drop trigger if exists photos_blob_trash on photos;
create trigger photos_blob_trash after delete on photos for each row execute function photos_blob_trash();

-- Indexes that keep the unread counts cheap as the feed grows.
create index if not exists posts_user_idx on posts (user_id);
create index if not exists replies_user_idx on replies (user_id);
create index if not exists replies_parent_idx on replies (parent_id);

-- Recent tries at rate-limited actions (lib/rate-limit.ts). The hourly job keeps two days.
create table if not exists rate_events (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user"(id) on delete cascade,
  kind text not null,
  at timestamptz not null default now()
);
create index if not exists rate_events_user_idx on rate_events (user_id, kind, at);
