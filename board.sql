-- Christmas Lights Bingo — leaderboard backend (v3)
-- Complete script for a fresh project. Applied as migrations
-- leaderboard_v1, leaderboard_v1_security, leaderboard_v2,
-- leaderboard_v2_security, and leaderboard_v3 (locked rows frozen in report_card).
--
-- Private table (write-token hash, optional organizer-key hash), a public
-- view that never exposes those hashes, and RPCs:
--   register_cards / event_card_count / wipe_event / wipe_all / verify_admin
--     — require the generator password (bcrypt hash in board_admin)
--   report_card — requires only the card's write token; NEVER the password
--   reset_card  — organizer code or the generator password
-- The public anon key can read the board and call these functions, but
-- cannot read hashes or change another card.

create extension if not exists pgcrypto with schema extensions;

begin;

-- ---------------------------------------------------------------------------
-- Admin password (salted bcrypt). Plaintext is never stored.
-- ---------------------------------------------------------------------------
create table if not exists public.board_admin (
  id int primary key default 1 check (id = 1),
  pw_hash text not null,
  fail_count int not null default 0,
  fail_window_start timestamptz,
  last_fail_at timestamptz
);
alter table public.board_admin enable row level security;
revoke all on public.board_admin from anon, authenticated, public;
drop policy if exists board_admin_no_direct on public.board_admin;
create policy board_admin_no_direct
  on public.board_admin
  for all
  to anon, authenticated
  using (false)
  with check (false);

insert into public.board_admin (id, pw_hash)
values (1, '$2a$10$Uq82M/3LYs8lC9LPpZ1XvOlVAjpQE/VbFOA6Q2YkyaHtSFEAlMga6')
on conflict (id) do update set pw_hash = excluded.pw_hash, fail_count = 0, fail_window_start = null;

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table if not exists public.reports (
  event_key text not null check (char_length(event_key) = 8),
  card_id text not null,
  test boolean not null default false,
  event text not null check (char_length(event) between 1 and 120),
  team text not null check (char_length(team) between 1 and 40),
  goal text not null check (goal in ('line','two','three','corners','x','plus','frame','blackout')),
  needed smallint not null check (needed between 0 and 25),
  marked smallint not null check (marked between 0 and 25),
  locked boolean not null default false,
  lock_ms bigint,
  updated_ms bigint not null default 0,
  theme text not null default '' check (char_length(theme) <= 20),
  wt_hash text not null,
  org_key_hash text,
  registered_at timestamptz not null default now(),
  received_at timestamptz,
  write_window_start bigint,
  writes_in_window int not null default 0,
  primary key (event_key, card_id, test)
);

create index if not exists reports_event_key_test_idx on public.reports (event_key, test);
create index if not exists reports_event_test_idx on public.reports (event, test);

alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated, public;
grant select (
  card_id, test, event, event_key, team, goal, needed, marked,
  locked, lock_ms, updated_ms, theme, received_at
) on public.reports to anon, authenticated;

drop policy if exists reports_public_read on public.reports;
create policy reports_public_read
  on public.reports
  for select
  to anon, authenticated
  using (true);

drop view if exists public.board;
create view public.board
  with (security_invoker = true)
  as
  select card_id, test, event, event_key, team, goal, needed, marked,
         locked, lock_ms, updated_ms, theme, received_at
    from public.reports;
grant select on public.board to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.event_key_from(p_event text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select substr(md5(trim(p_event)), 1, 8);
$$;
revoke all on function public.event_key_from(text) from public;

create or replace function public.sha256_hex(p text)
returns text
language sql
immutable
set search_path = public, extensions
as $$
  select encode(digest(p, 'sha256'), 'hex');
$$;
revoke all on function public.sha256_hex(text) from public;

-- Password check with brute-force friction. Not granted to anon.
create or replace function public._admin_ok(p_pw text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  h text;
  fails int;
  win timestamptz;
  ok boolean := false;
begin
  perform pg_sleep(0.25);
  select pw_hash, fail_count, fail_window_start into h, fails, win
    from public.board_admin where id = 1;
  if not found then
    return false;
  end if;
  if win is not null and win < now() - interval '10 minutes' then
    fails := 0;
  end if;
  if fails >= 8 then
    perform pg_sleep(2);
  elsif fails >= 3 then
    perform pg_sleep(0.75);
  end if;
  ok := (p_pw is not null and h is not null and crypt(p_pw, h) = h);
  if ok then
    update public.board_admin
       set fail_count = 0, fail_window_start = null
     where id = 1;
    return true;
  end if;
  update public.board_admin
     set fail_count = coalesce(fails, 0) + 1,
         fail_window_start = coalesce(win, now()),
         last_fail_at = now()
   where id = 1;
  return false;
end;
$$;
revoke all on function public._admin_ok(text) from public, anon, authenticated;

create or replace function public._sec_ms(p bigint)
returns bigint
language sql
immutable
set search_path = public
as $$
  select case when p is null then null else (p / 1000) * 1000 end;
$$;
revoke all on function public._sec_ms(bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Password-gated RPCs
-- ---------------------------------------------------------------------------
create or replace function public.verify_admin(p_pw text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  return true;
end;
$$;
revoke all on function public.verify_admin(text) from public;
grant execute on function public.verify_admin(text) to anon, authenticated;

create or replace function public.event_card_count(p_event text, p_pw text)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_event text;
  n int;
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  v_event := left(trim(p_event), 120);
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  select count(distinct card_id) into n
    from public.reports
   where event_key = public.event_key_from(v_event)
     and event = v_event;
  return coalesce(n, 0);
end;
$$;
revoke all on function public.event_card_count(text, text) from public;
grant execute on function public.event_card_count(text, text) to anon, authenticated;

create or replace function public.register_cards(p_payload jsonb, p_pw text)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_event text;
  v_ek text;
  v_org text;
  rec jsonb;
  v_id text;
  v_team text;
  v_goal text;
  v_theme text;
  v_needed int;
  v_marked int;
  v_wt text;
  v_wtt text;
  n int := 0;
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  if p_payload is null or octet_length(p_payload::text) > 20000 then
    raise exception 'bad payload' using errcode = '22023';
  end if;
  v_event := left(trim(p_payload->>'event'), 120);
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  v_ek := public.event_key_from(v_event);
  v_org := nullif(trim(p_payload->>'orgKeyHash'), '');
  if v_org is not null and v_org !~ '^[0-9a-f]{64}$' then
    raise exception 'bad organizer hash' using errcode = '22023';
  end if;

  -- Regenerating wipes every previous card (live and test) for this event.
  delete from public.reports where event_key = v_ek and event = v_event;

  for rec in select * from jsonb_array_elements(coalesce(p_payload->'cards', '[]'::jsonb))
  loop
    v_id := rec->>'id';
    v_team := left(trim(rec->>'team'), 40);
    v_goal := rec->>'goal';
    v_theme := substr(coalesce(rec->>'theme',''), 1, 20);
    v_needed := coalesce((rec->>'needed')::int, 25);
    v_marked := coalesce((rec->>'marked')::int, 0);
    v_wt := lower(trim(rec->>'wt'));
    v_wtt := lower(trim(rec->>'wtTest'));
    if v_id is null or v_id !~ '^[A-Za-z0-9]{1,16}$' then
      raise exception 'bad card id' using errcode = '22023';
    end if;
    if v_team is null or char_length(v_team) < 1 then
      raise exception 'bad team' using errcode = '22023';
    end if;
    if v_goal not in ('line','two','three','corners','x','plus','frame','blackout') then
      raise exception 'bad goal' using errcode = '22023';
    end if;
    if v_needed is null or v_needed < 0 or v_needed > 25
       or v_marked is null or v_marked < 0 or v_marked > 25 then
      raise exception 'bad needed' using errcode = '22023';
    end if;
    if v_wt is null or v_wt !~ '^[0-9a-f]{32}$'
       or v_wtt is null or v_wtt !~ '^[0-9a-f]{32}$'
       or v_wt = v_wtt then
      raise exception 'bad write token' using errcode = '22023';
    end if;

    insert into public.reports (
      event_key, card_id, test, event, team, goal, needed, marked,
      locked, lock_ms, updated_ms, theme, wt_hash, org_key_hash, registered_at
    ) values (
      v_ek, v_id, false, v_event, v_team, v_goal, v_needed, v_marked,
      false, null, 0, v_theme, public.sha256_hex(v_wt), v_org, now()
    );
    insert into public.reports (
      event_key, card_id, test, event, team, goal, needed, marked,
      locked, lock_ms, updated_ms, theme, wt_hash, org_key_hash, registered_at
    ) values (
      v_ek, v_id, true, v_event, v_team, v_goal, v_needed, v_marked,
      false, null, 0, v_theme, public.sha256_hex(v_wtt), v_org, now()
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.register_cards(jsonb, text) from public;
grant execute on function public.register_cards(jsonb, text) to anon, authenticated;

create or replace function public.wipe_event(p_event text, p_pw text)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_event text;
  n int;
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  v_event := left(trim(p_event), 120);
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  delete from public.reports
   where event_key = public.event_key_from(v_event) and event = v_event;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.wipe_event(text, text) from public;
grant execute on function public.wipe_event(text, text) to anon, authenticated;

create or replace function public.wipe_all(p_pw text)
returns integer
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare n int;
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  delete from public.reports where true;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.wipe_all(text) from public;
grant execute on function public.wipe_all(text) to anon, authenticated;

-- Organizer reset: unlock a locked card. Requires the organizer key
-- (sha256 stored at registration) or the generator password.
create or replace function public.reset_card(p_payload jsonb, p_org_key text default null, p_pw text default null)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id text;
  v_test boolean;
  v_event text;
  v_ek text;
  existing public.reports%ROWTYPE;
  admin_ok boolean := false;
begin
  v_id := p_payload->>'id';
  v_test := coalesce((p_payload->>'test')::boolean, false);
  v_event := left(trim(p_payload->>'event'), 120);
  if v_id is null or v_id !~ '^[A-Za-z0-9]{1,16}$' then
    raise exception 'bad card id' using errcode = '22023';
  end if;
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  v_ek := public.event_key_from(v_event);
  select * into existing from public.reports
   where event_key = v_ek and card_id = v_id and test = v_test;
  if not found then
    raise exception 'not registered' using errcode = '42501';
  end if;
  if p_pw is not null and p_pw <> '' then
    admin_ok := public._admin_ok(p_pw);
  end if;
  if not admin_ok then
    if existing.org_key_hash is null
       or p_org_key is null
       or public.sha256_hex(p_org_key) is distinct from existing.org_key_hash then
      -- small delay so this is not a faster path than verify_admin
      perform pg_sleep(0.25);
      raise exception 'bad organizer code' using errcode = '42501';
    end if;
  end if;
  update public.reports
     set locked = false,
         lock_ms = null,
         received_at = now()
   where event_key = v_ek and card_id = v_id and test = v_test;
end;
$$;
revoke all on function public.reset_card(jsonb, text, text) from public;
grant execute on function public.reset_card(jsonb, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- report_card: write token only — NEVER requires the generator password.
-- ---------------------------------------------------------------------------
create or replace function public.report_card(payload jsonb, wt text)
returns void
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id text;
  v_test boolean;
  v_event text;
  v_ek text;
  v_goal text;
  v_needed int;
  v_marked int;
  v_locked boolean;
  v_lock_ms bigint;
  v_updated bigint;
  v_theme text;
  v_team text;
  v_now_ms bigint;
  existing public.reports%ROWTYPE;
  v_hash text;
begin
  if wt is null or wt !~ '^[0-9a-f]{32}$' then
    raise exception 'bad write token' using errcode = '42501';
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
  v_lock_ms := public._sec_ms(nullif(payload->>'lockMs','')::bigint);
  v_updated := public._sec_ms(coalesce(nullif(payload->>'updatedMs','')::bigint, (extract(epoch from now())*1000)::bigint));
  v_theme := substr(coalesce(payload->>'theme',''), 1, 20);
  v_now_ms := (extract(epoch from now())*1000)::bigint;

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

  if v_locked then
    if v_lock_ms is null or v_lock_ms <= 0 then
      raise exception 'bad lock time' using errcode = '22023';
    end if;
    -- Nonsense window: not before 2020-01-01, not more than 1 hour in the future,
    -- and not unreasonably before registration (checked after we load the row).
    if v_lock_ms < 1577836800000 or v_lock_ms > v_now_ms + 3600000 then
      raise exception 'bad lock time' using errcode = '22023';
    end if;
  else
    v_lock_ms := null;
  end if;

  v_ek := public.event_key_from(v_event);
  select * into existing from public.reports
   where event_key = v_ek and card_id = v_id and test = v_test;
  if not found then
    raise exception 'not registered' using errcode = '42501';
  end if;

  v_hash := public.sha256_hex(wt);
  if existing.wt_hash is distinct from v_hash then
    raise exception 'not your card' using errcode = '42501';
  end if;

  -- Rate limit: max 8 writes per 10 seconds per card.
  if existing.write_window_start is not null
     and v_now_ms - existing.write_window_start < 10000 then
    if existing.writes_in_window >= 8 then
      raise exception 'rate limited' using errcode = 'PT429';
    end if;
  end if;

  -- Once a card is locked its board row is frozen: team, goal, needed, marked,
  -- locked and lock_ms never change again through report_card (only the
  -- organizer reset can unlock). An identical re-send of the locked state
  -- (a retry, or a theme change after lock) is an idempotent no-op so the
  -- client's queue drains. Any attempted change is rejected with HTTP 409
  -- (SQLSTATE PT409); the client drops 4xx validation errors from its retry
  -- queue, so nothing loops.
  if existing.locked then
    if not v_locked then
      raise exception 'card is locked: already locked' using errcode = 'PT409';
    end if;
    if existing.lock_ms is distinct from v_lock_ms then
      raise exception 'card is locked: lock time is fixed' using errcode = 'PT409';
    end if;
    if existing.team is distinct from v_team
       or existing.goal is distinct from v_goal
       or existing.needed is distinct from v_needed
       or existing.marked is distinct from v_marked then
      raise exception 'card is locked: score and team are frozen' using errcode = 'PT409';
    end if;
    update public.reports set
      received_at = now(),
      write_window_start = case
        when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
        then v_now_ms else existing.write_window_start end,
      writes_in_window = case
        when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
        then 1 else existing.writes_in_window + 1 end
    where event_key = v_ek and card_id = v_id and test = v_test;
    return;
  end if;

  if v_locked and existing.registered_at is not null
     and v_lock_ms < (extract(epoch from existing.registered_at)*1000)::bigint - 300000 then
    raise exception 'bad lock time' using errcode = '22023';
  end if;

  if v_updated is null or v_updated < coalesce(existing.updated_ms, 0) then
    raise exception 'updated_ms not monotonic' using errcode = '22023';
  end if;

  update public.reports set
    team = v_team,
    goal = v_goal,
    needed = v_needed,
    marked = v_marked,
    locked = v_locked,
    lock_ms = v_lock_ms,
    updated_ms = v_updated,
    theme = v_theme,
    received_at = now(),
    write_window_start = case
      when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
      then v_now_ms else existing.write_window_start end,
    writes_in_window = case
      when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
      then 1 else existing.writes_in_window + 1 end
  where event_key = v_ek and card_id = v_id and test = v_test;
end;
$$;
revoke all on function public.report_card(jsonb, text) from public;
grant execute on function public.report_card(jsonb, text) to anon, authenticated;

-- Drop the previous two-argument signature if this is a fresh run of the
-- full script after v1 (same name, same args except wk vs wt — both text).
-- The v2 migration handles dropping the old function explicitly.

commit;
