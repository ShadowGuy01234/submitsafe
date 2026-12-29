create table if not exists submissions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null, submission_key uuid not null,
  fingerprint text not null, receipt_id uuid unique not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique(owner_id, submission_key)
);
-- The public demo deliberately retains no submitted field values.
create table if not exists experiments (
  id uuid primary key, owner_id uuid not null, scenario text not null,
  config jsonb not null, outcome jsonb, created_at timestamptz not null default now()
);
create table if not exists reference_submissions (
  id uuid primary key default gen_random_uuid(), run_id uuid references experiments on delete cascade
);
create table if not exists diagnostic_events (
  id bigserial primary key, run_id uuid references experiments on delete cascade,
  label text not null, elapsed_ms integer not null, source text not null
);
create index if not exists event_run on diagnostic_events(run_id,id);
create index if not exists owner_history on experiments(owner_id,created_at);
