-- Christmas Lights Bingo — leaderboard backend
-- Applied to the Supabase project as migrations (leaderboard_v1 and
-- leaderboard_v1_security). This file is the complete script for a
-- fresh project: paste it into the SQL Editor and run it once, or
-- apply it as a single migration.
--
-- It creates a private table (with the write key), a public view that
-- never exposes that key, and a function cards use to report progress.
-- The public "anon" key can read the board and call the function, but
-- cannot read or change another card's write key.

begin;

create table if not exists public.reports (
  card_id text not null,
  test boolean not null default false,
  event text not null check (char_length(event) between 1 and 120), -- EVENT_MAX in board.js
  event_key text not null check (char_length(event_key) = 8),
  team text not null check (char_length(team) between 1 and 40), -- TEAM_MAX in board.js
  goal text not null check (goal in ('line','two','three','corners','x','plus','frame','blackout')),
  needed smallint not null check (needed between 0 and 25),
  marked smallint not null check (marked between 0 and 25),
  locked boolean not null default false,
  lock_ms bigint,
  updated_ms bigint not null,
  theme text not null default '' check (char_length(theme) <= 20), -- THEME_MAX in board.js
  wk text not null check (wk ~ '^[0-9a-f]{16}$'),
  primary key (card_id, test)
);

create index if not exists reports_event_key_test_idx on public.reports (event_key, test);
create index if not exists reports_event_test_idx on public.reports (event, test);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated, public;
-- Public may read every column except the write key. Combined with a
-- security_invoker view, this keeps wk off the Data API even if someone
-- queries public.reports directly.
grant select (
  card_id, test, event, event_key, team, goal, needed, marked,
  locked, lock_ms, updated_ms, theme
) on public.reports to anon, authenticated;

drop policy if exists reports_public_read on public.reports;
create policy reports_public_read
  on public.reports
  for select
  to anon, authenticated
  using (true);
-- No insert/update/delete policies: writes go only through report_card.

-- Public board: same rows, no write key, no card items, no trivia.
-- security_invoker so the view uses the caller's RLS and privileges
-- (anon cannot select wk).
drop view if exists public.board;
create view public.board
  with (security_invoker = true)
  as
  select card_id, test, event, event_key, team, goal, needed, marked,
         locked, lock_ms, updated_ms, theme
    from public.reports;

grant select on public.board to anon, authenticated;

create or replace function public.event_key_from(p_event text)
returns text
language sql
immutable
set search_path = public
as $$
  -- Stored index helper only. The web app filters the board by the exact
  -- event string, so this does not have to match the JavaScript hash.
  select substr(md5(trim(p_event)), 1, 8);
$$;

revoke all on function public.event_key_from(text) from public;

create or replace function public.report_card(payload jsonb, wk text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id text;
  v_test boolean;
  v_event text;
  v_goal text;
  v_needed int;
  v_marked int;
  v_locked boolean;
  v_lock_ms bigint;
  v_updated bigint;
  v_theme text;
  v_team text;
  existing_wk text;
begin
  if wk is null or wk !~ '^[0-9a-f]{16}$' then
    raise exception 'bad write key' using errcode = '42501';
  end if;
  if payload is null or octet_length(payload::text) > 2000 then
    raise exception 'bad payload' using errcode = '22023';
  end if;
  if payload ? 'items' or payload ? 'marks' or payload ? 'question'
     or payload ? 'q' or payload ? 'trivia' then
    raise exception 'forbidden field' using errcode = '22023';
  end if;

  v_id := payload->>'id';
  v_test := coalesce((payload->>'test')::boolean, false);
  v_event := left(trim(payload->>'event'), 120);
  v_team := left(trim(payload->>'team'), 40);
  v_goal := payload->>'goal';
  v_needed := (payload->>'needed')::int;
  v_marked := (payload->>'marked')::int;
  v_locked := coalesce((payload->>'locked')::boolean, false);
  v_lock_ms := nullif(payload->>'lockMs','')::bigint;
  v_updated := coalesce(nullif(payload->>'updatedMs','')::bigint, (extract(epoch from now())*1000)::bigint);
  v_theme := substr(coalesce(payload->>'theme',''), 1, 20);

  if v_id is null or v_id !~ '^[A-Za-z0-9]{1,16}$' then
    raise exception 'bad card id' using errcode = '22023';
  end if;
  if v_team is null or char_length(v_team) < 1 or char_length(v_team) > 40 then
    raise exception 'bad team' using errcode = '22023';
  end if;
  if v_event is null or char_length(v_event) < 1 or char_length(v_event) > 120 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  if v_goal not in ('line','two','three','corners','x','plus','frame','blackout') then
    raise exception 'bad goal' using errcode = '22023';
  end if;
  if v_needed is null or v_needed < 0 or v_needed > 25 then
    raise exception 'bad needed' using errcode = '22023';
  end if;
  if v_marked is null or v_marked < 0 or v_marked > 25 then
    raise exception 'bad marked' using errcode = '22023';
  end if;
  if v_locked and v_lock_ms is not null and v_lock_ms <= 0 then
    raise exception 'bad lock time' using errcode = '22023';
  end if;
  if not v_locked then
    v_lock_ms := null;
  end if;

  select r.wk into existing_wk from public.reports r
   where r.card_id = v_id and r.test = v_test;
  if existing_wk is not null and existing_wk is distinct from wk then
    raise exception 'not your card' using errcode = '42501';
  end if;

  insert into public.reports as r (
    card_id, test, event, event_key, team, goal, needed, marked,
    locked, lock_ms, updated_ms, theme, wk
  ) values (
    v_id, v_test, v_event, public.event_key_from(v_event), v_team, v_goal,
    v_needed, v_marked, v_locked, v_lock_ms, v_updated, v_theme, wk
  )
  on conflict (card_id, test) do update set
    event = excluded.event,
    event_key = excluded.event_key,
    team = excluded.team,
    goal = excluded.goal,
    needed = excluded.needed,
    marked = excluded.marked,
    locked = excluded.locked,
    lock_ms = excluded.lock_ms,
    updated_ms = excluded.updated_ms,
    theme = excluded.theme
  where r.wk = excluded.wk;
end;
$$;

-- report_card is intentionally SECURITY DEFINER and executable by the
-- public anon key: that is the app's write API. The function checks the
-- per-card write key and never returns wk. Advisors that flag this are
-- expected and should be left in place.
revoke all on function public.report_card(jsonb, text) from public;
grant execute on function public.report_card(jsonb, text) to anon, authenticated;

commit;

-- Optional: so a TV can stay in sync without polling, add the public view
-- to Supabase Realtime in the Dashboard (Database → Replication) if you
-- want. The web app already polls every 2.5s and works without this.
