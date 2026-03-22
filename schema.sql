-- ============================================
-- BINGO GAME — Supabase Schema
-- Run this in your Supabase SQL editor
-- ============================================

create table if not exists rooms (
  id            text primary key,
  host_id       text not null,
  status        text not null default 'waiting', -- waiting | setup | playing | done
  called_numbers integer[] not null default '{}',
  current_player_index integer not null default 0,
  winner_id     text,
  created_at    timestamptz not null default now()
);

create table if not exists players (
  id         text primary key,
  room_id    text not null references rooms(id) on delete cascade,
  name       text not null,
  bingo_count integer not null default 0,
  ready      boolean not null default false,
  grid       jsonb,   -- [[1,2,3,...],[...],...] 5x5
  marked     jsonb,   -- [[false,...],[...],...]  5x5
  created_at timestamptz not null default now()
);

-- ============================================
-- Row-Level Security (open for game use)
-- ============================================
alter table rooms   enable row level security;
alter table players enable row level security;

create policy "allow all on rooms"   on rooms   for all using (true) with check (true);
create policy "allow all on players" on players for all using (true) with check (true);

-- ============================================
-- Enable Realtime
-- ============================================
alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table players;
