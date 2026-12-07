-- TEDUH schema (Supabase Postgres). No image, health-answer, IC or bank columns by design.
create extension if not exists pgcrypto;

create table users (
  id uuid primary key default gen_random_uuid(),
  token_hash text unique not null,              -- sha256 of 32-byte device token
  created_at timestamptz default now(),
  language text not null default 'ms' check (language in ('ms','en','zh','ta')),
  experience_band text not null default 'mid' check (experience_band in ('new','mid','veteran')),
  grid text,                                    -- e.g. '3.11_101.62' (~1 km)
  shift_start time default '10:00', shift_end time default '21:00',
  rest_min int default 30 check (rest_min in (15,20,30)),
  voice text default 'voice_1'
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  endpoint text unique not null, keys jsonb not null,
  created_at timestamptz default now()
);

create table shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  started_at timestamptz not null, ended_at timestamptz,
  last_level text, last_alert_at timestamptz,
  exposure_pct numeric default 100,
  planned_rest_start time, planned_rest_end time
);

create table events (
  id bigserial primary key,
  user_id uuid references users(id) on delete cascade,
  shift_id uuid references shifts(id) on delete cascade,
  at timestamptz default now(),
  type text not null check (type in ('app_open','alert','rest','water','voice_turn',
         'scan','unwell_opened','level_change','plan_shown','plan_followed')),
  level text, hi_c numeric, payload jsonb        -- payload never holds health answers or images
);

-- Hourly earnings aggregates only (screenshots are never stored)
create table earnings_hourly (
  user_id uuid references users(id) on delete cascade,
  day date not null, hour int not null check (hour between 0 and 23),
  orders int not null, rm numeric not null,
  primary key (user_id, day, hour)
);

create table weather_cache (grid text primary key, fetched_at timestamptz not null, data jsonb not null);

create table spots (
  id uuid primary key default gen_random_uuid(),
  name text not null, lat numeric not null, lon numeric not null,
  type text not null check (type in ('petrol','convenience','surau','food','other')),
  tier text not null default 'verified' check (tier in ('verified','osm')),
  verified_at date, notes text,
  has_shade boolean, has_seating boolean, has_water boolean, has_ac boolean
);

create table ilmu_logs (
  id bigserial primary key, at timestamptz default now(),
  feature text, model text, lang text, latency_ms int,
  fallback boolean, guard_reason text, tokens_in int, tokens_out int, audio_sec numeric
);

create index on events(user_id, at);
create index on events(type, at);
create index on ilmu_logs(at);

-- Lock down all tables from public/anon access; server routes use service-role only.
alter table users enable row level security;
alter table push_subscriptions enable row level security;
alter table shifts enable row level security;
alter table events enable row level security;
alter table earnings_hourly enable row level security;
alter table weather_cache enable row level security;
alter table spots enable row level security;
alter table ilmu_logs enable row level security;

grant usage on schema public to service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
-- Retention: /api/cron/check deletes events older than 30 days on every run; "Padam data saya" cascades from users.
