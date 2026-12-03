-- Dec 2026 scaling changes: indexes for the unread counts and a log for rate limits. Safe to run again.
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
