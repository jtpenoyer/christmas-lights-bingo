-- Christmas Lights Bingo — v3 bi-directional sync, primary-device lock-in & leaderboard preview
-- Additive migration for an existing v3 (locked-row freeze) database.
-- Safe to run once on an existing Supabase project; preserves existing rows.

begin;

-- ---------------------------------------------------------------------------
-- 1. Extend public.reports with full card state & primary-device coordination
-- ---------------------------------------------------------------------------
alter table public.reports
  add column if not exists free boolean not null default true,
  add column if not exists items jsonb,
  add column if not exists cell_marks jsonb not null default '[]'::jsonb,
  add column if not exists cell_ts jsonb not null default '[]'::jsonb,
  add column if not exists state_rev bigint not null default 0,
  add column if not exists primary_device_id text,
  add column if not exists trivia_device_id text,
  add column if not exists trivia_until_ms bigint;

-- Grant read access ONLY to safe public columns (NEVER items, wt_hash,
-- org_key_hash, primary_device_id, trivia_device_id, trivia_until_ms).
grant select (free, cell_marks) on public.reports to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Server-side privacy helper & updated public.board view
--    Exposes cell_marks & free always; exposes items ONLY when locked = true.
-- ---------------------------------------------------------------------------
create or replace function public._locked_card_items(p_ek text, p_id text, p_test boolean)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case when locked then items else null end
    from public.reports
   where event_key = p_ek and card_id = p_id and test = p_test;
$$;
revoke all on function public._locked_card_items(text, text, boolean) from public;
grant execute on function public._locked_card_items(text, text, boolean) to anon, authenticated;

drop view if exists public.board;
create view public.board
  with (security_invoker = true)
  as
  select card_id, test, event, event_key, team, goal, needed, marked,
         locked, lock_ms, updated_ms, theme, received_at,
         free, cell_marks,
         case when locked then public._locked_card_items(event_key, card_id, test) else null end as items
    from public.reports;
grant select on public.board to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Internal helpers for 25-cell state, progress computation & JSON shaping
-- ---------------------------------------------------------------------------
create or replace function public._default_cell_marks(p_free boolean)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_agg(case when p_free and i = 12 then true else false end order by i)
    from generate_series(0, 24) as i;
$$;
revoke all on function public._default_cell_marks(boolean) from public, anon, authenticated;

create or replace function public._default_cell_ts(p_ts bigint default 0)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_agg(coalesce(p_ts, 0) order by i)
    from generate_series(0, 24) as i;
$$;
revoke all on function public._default_cell_ts(bigint) from public, anon, authenticated;

create or replace function public._compute_progress(
  p_goal text,
  p_marks jsonb,
  out out_marked smallint,
  out out_needed smallint
)
language plpgsql
immutable
set search_path = public
as $$
declare
  v_mask int := 0;
  v_unmarked int;
  v_lines int[] := array[
    31, 992, 31744, 1015808, 32505856,            -- 5 rows
    1082401, 2164802, 4329604, 8659208, 17318416, -- 5 cols
    17043521, 1118480                             -- 2 diags
  ];
  v_shape int;
  v_best int := 25;
  v_cur int;
  i int;
  j int;
  k int;
begin
  if p_marks is not null and jsonb_typeof(p_marks) = 'array' then
    for i in 0..24 loop
      if coalesce((p_marks->>i)::boolean, false) then
        v_mask := v_mask | (1 << i);
      end if;
    end loop;
  end if;

  out_marked := bit_count(v_mask::bit(25))::smallint;
  v_unmarked := 33554431 & (~v_mask);

  if p_goal = 'line' then
    for i in 1..12 loop
      v_cur := bit_count((v_lines[i] & v_unmarked)::bit(25))::int;
      if v_cur < v_best then v_best := v_cur; end if;
    end loop;
  elsif p_goal = 'two' then
    for i in 1..11 loop
      for j in (i+1)..12 loop
        v_cur := bit_count(((v_lines[i] | v_lines[j]) & v_unmarked)::bit(25))::int;
        if v_cur < v_best then v_best := v_cur; end if;
      end loop;
    end loop;
  elsif p_goal = 'three' then
    for i in 1..10 loop
      for j in (i+1)..11 loop
        for k in (j+1)..12 loop
          v_cur := bit_count(((v_lines[i] | v_lines[j] | v_lines[k]) & v_unmarked)::bit(25))::int;
          if v_cur < v_best then v_best := v_cur; end if;
        end loop;
      end loop;
    end loop;
  elsif p_goal = 'corners' then
    v_shape := (1<<0)|(1<<4)|(1<<20)|(1<<24);
    v_best := bit_count((v_shape & v_unmarked)::bit(25))::int;
  elsif p_goal = 'x' then
    v_shape := (1<<0)|(1<<6)|(1<<12)|(1<<18)|(1<<24)|(1<<4)|(1<<8)|(1<<16)|(1<<20);
    v_best := bit_count((v_shape & v_unmarked)::bit(25))::int;
  elsif p_goal = 'plus' then
    v_shape := (1<<10)|(1<<11)|(1<<12)|(1<<13)|(1<<14)|(1<<2)|(1<<7)|(1<<17)|(1<<22);
    v_best := bit_count((v_shape & v_unmarked)::bit(25))::int;
  elsif p_goal = 'frame' then
    v_shape := (1<<0)|(1<<1)|(1<<2)|(1<<3)|(1<<4)|(1<<5)|(1<<9)|(1<<10)|(1<<14)|(1<<15)|(1<<19)|(1<<20)|(1<<21)|(1<<22)|(1<<23)|(1<<24);
    v_best := bit_count((v_shape & v_unmarked)::bit(25))::int;
  elsif p_goal = 'blackout' then
    v_best := bit_count(v_unmarked::bit(25))::int;
  else
    for i in 1..12 loop
      v_cur := bit_count((v_lines[i] & v_unmarked)::bit(25))::int;
      if v_cur < v_best then v_best := v_cur; end if;
    end loop;
  end if;

  out_needed := greatest(0, least(25, v_best))::smallint;
end;
$$;
revoke all on function public._compute_progress(text, jsonb) from public, anon, authenticated;

create or replace function public._card_state_json(r public.reports, p_now_ms bigint)
returns jsonb
language sql
immutable
set search_path = public
as $$
  select jsonb_build_object(
    'card_id', r.card_id,
    'event', r.event,
    'test', r.test,
    'state_rev', r.state_rev,
    'cell_marks', case when jsonb_typeof(r.cell_marks) = 'array' and jsonb_array_length(r.cell_marks) = 25
                       then r.cell_marks else public._default_cell_marks(r.free) end,
    'cell_ts', case when jsonb_typeof(r.cell_ts) = 'array' and jsonb_array_length(r.cell_ts) = 25
                    then r.cell_ts else public._default_cell_ts(0) end,
    'items', r.items,
    'free', r.free,
    'marked', r.marked,
    'needed', r.needed,
    'locked', r.locked,
    'lock_ms', r.lock_ms,
    'primary_device_id', r.primary_device_id,
    'trivia_device_id', case when r.trivia_until_ms is not null and r.trivia_until_ms > p_now_ms
                             then r.trivia_device_id else null end,
    'trivia_until_ms', case when r.trivia_until_ms is not null and r.trivia_until_ms > p_now_ms
                            then r.trivia_until_ms else null end,
    'server_now_ms', p_now_ms
  );
$$;
revoke all on function public._card_state_json(public.reports, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. Update register_cards to accept optional free & items per card
-- ---------------------------------------------------------------------------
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
  v_free boolean;
  v_items jsonb;
  v_marks jsonb;
  v_ts jsonb;
  n int := 0;
begin
  if not public._admin_ok(p_pw) then
    raise exception 'bad password' using errcode = '42501';
  end if;
  if p_payload is null or octet_length(p_payload::text) > 200000 then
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
    v_free := coalesce((rec->>'free')::boolean, true);
    v_items := null;
    if rec ? 'items' and jsonb_typeof(rec->'items') = 'array'
       and jsonb_array_length(rec->'items') in (24, 25) then
      v_items := rec->'items';
    end if;
    v_marks := public._default_cell_marks(v_free);
    v_ts := public._default_cell_ts(0);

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
      locked, lock_ms, updated_ms, theme, wt_hash, org_key_hash, registered_at,
      free, items, cell_marks, cell_ts, state_rev, primary_device_id,
      trivia_device_id, trivia_until_ms
    ) values (
      v_ek, v_id, false, v_event, v_team, v_goal, v_needed, v_marked,
      false, null, 0, v_theme, public.sha256_hex(v_wt), v_org, now(),
      v_free, v_items, v_marks, v_ts, 0, null, null, null
    );
    insert into public.reports (
      event_key, card_id, test, event, team, goal, needed, marked,
      locked, lock_ms, updated_ms, theme, wt_hash, org_key_hash, registered_at,
      free, items, cell_marks, cell_ts, state_rev, primary_device_id,
      trivia_device_id, trivia_until_ms
    ) values (
      v_ek, v_id, true, v_event, v_team, v_goal, v_needed, v_marked,
      false, null, 0, v_theme, public.sha256_hex(v_wtt), v_org, now(),
      v_free, v_items, v_marks, v_ts, 0, null, null, null
    );
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke all on function public.register_cards(jsonb, text) from public;
grant execute on function public.register_cards(jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Update reset_card to also reset synced cell state and trivia lock
-- ---------------------------------------------------------------------------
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
  v_now_ms bigint;
  v_marks jsonb;
  v_marked smallint;
  v_needed smallint;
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
      perform pg_sleep(0.25);
      raise exception 'bad organizer code' using errcode = '42501';
    end if;
  end if;
  v_now_ms := (extract(epoch from now())*1000)::bigint;
  v_marks := public._default_cell_marks(existing.free);
  select out_marked, out_needed into v_marked, v_needed
    from public._compute_progress(existing.goal, v_marks);
  update public.reports
     set locked = false,
         lock_ms = null,
         cell_marks = v_marks,
         cell_ts = public._default_cell_ts(v_now_ms),
         marked = v_marked,
         needed = v_needed,
         trivia_device_id = null,
         trivia_until_ms = null,
         state_rev = existing.state_rev + 1,
         received_at = now()
   where event_key = v_ek and card_id = v_id and test = v_test;
end;
$$;
revoke all on function public.reset_card(jsonb, text, text) from public;
grant execute on function public.reset_card(jsonb, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Bi-directional sync RPCs (gated by &wt= write token only)
-- ---------------------------------------------------------------------------
create or replace function public.sync_card(payload jsonb, wt text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_id text;
  v_test boolean;
  v_event text;
  v_ek text;
  v_team text;
  v_goal text;
  v_theme text;
  v_locked boolean;
  v_lock_ms bigint;
  v_updated bigint;
  v_device text;
  v_primary text;
  v_trivia_dev text;
  v_trivia_until bigint;
  v_items jsonb;
  v_inc_marks jsonb;
  v_inc_ts jsonb;
  v_cur_marks jsonb;
  v_cur_ts jsonb;
  v_merged_marks jsonb := '[]'::jsonb;
  v_merged_ts jsonb := '[]'::jsonb;
  v_cm boolean;
  v_ct bigint;
  v_im boolean;
  v_it bigint;
  v_marked smallint;
  v_needed smallint;
  v_now_ms bigint;
  v_hash text;
  existing public.reports%ROWTYPE;
  updated_row public.reports%ROWTYPE;
  i int;
begin
  if wt is null or wt !~ '^[0-9a-f]{32}$' then
    raise exception 'bad write token' using errcode = '42501';
  end if;
  if payload is null or octet_length(payload::text) > 12000 then
    raise exception 'bad payload' using errcode = '22023';
  end if;

  v_id := payload->>'id';
  v_test := coalesce((payload->>'test')::boolean, false);
  v_event := left(trim(payload->>'event'), 120);
  v_team := left(trim(payload->>'team'), 40);
  v_goal := payload->>'goal';
  v_locked := coalesce((payload->>'locked')::boolean, false);
  v_lock_ms := public._sec_ms(nullif(payload->>'lockMs','')::bigint);
  v_now_ms := (extract(epoch from now())*1000)::bigint;
  v_updated := public._sec_ms(coalesce(nullif(payload->>'updatedMs','')::bigint, v_now_ms));
  v_theme := substr(coalesce(payload->>'theme',''), 1, 20);
  v_device := nullif(trim(payload->>'deviceId'), '');

  if v_id is null or v_id !~ '^[A-Za-z0-9]{1,16}$' then
    raise exception 'bad card id' using errcode = '22023';
  end if;
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  if v_team is not null and (char_length(v_team) < 1 or char_length(v_team) > 40) then
    raise exception 'bad team' using errcode = '22023';
  end if;
  if v_goal is not null and v_goal not in ('line','two','three','corners','x','plus','frame','blackout') then
    raise exception 'bad goal' using errcode = '22023';
  end if;
  if v_device is not null and v_device !~ '^[A-Za-z0-9_-]{4,64}$' then
    raise exception 'bad device id' using errcode = '22023';
  end if;

  v_ek := public.event_key_from(v_event);
  select * into existing from public.reports
   where event_key = v_ek and card_id = v_id and test = v_test
   for update;
  if not found then
    raise exception 'not registered' using errcode = '42501';
  end if;

  v_hash := public.sha256_hex(wt);
  if existing.wt_hash is distinct from v_hash then
    raise exception 'not your card' using errcode = '42501';
  end if;

  -- Rate limit: max 16 writes per 10 seconds per card (supports multi-device play + trivia/lock).
  if existing.write_window_start is not null
     and v_now_ms - existing.write_window_start < 10000 then
    if existing.writes_in_window >= 16 then
      raise exception 'rate limited' using errcode = 'PT429';
    end if;
  end if;

  -- Frozen locked row: return authoritative server state so secondary / offline
  -- devices immediately receive locked=true, lock_ms, final marks & items.
  if existing.locked then
    update public.reports set
      received_at = now(),
      write_window_start = case
        when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
        then v_now_ms else existing.write_window_start end,
      writes_in_window = case
        when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
        then 1 else existing.writes_in_window + 1 end
    where event_key = v_ek and card_id = v_id and test = v_test;
    return public._card_state_json(existing, v_now_ms);
  end if;

  -- Claim primary_device_id automatically if unassigned.
  v_primary := existing.primary_device_id;
  if v_primary is null and v_device is not null then
    v_primary := v_device;
  end if;

  -- Only primary_device_id may lock in, coordinate trivia, or swap items.
  if v_locked and (v_device is null or v_device is distinct from v_primary) then
    raise exception 'not primary device' using errcode = '42501';
  end if;
  if (payload ? 'triviaActive' and (payload->>'triviaActive')::boolean = true)
     and (v_device is null or v_device is distinct from v_primary) then
    raise exception 'not primary device' using errcode = '42501';
  end if;

  v_items := existing.items;
  if payload ? 'items' and jsonb_typeof(payload->'items') = 'array'
     and jsonb_array_length(payload->'items') in (24, 25) then
    if existing.items is null then
      v_items := payload->'items';
    elsif payload->'items' is distinct from existing.items then
      if v_device is null or v_device is distinct from v_primary then
        raise exception 'not primary device' using errcode = '42501';
      end if;
      v_items := payload->'items';
    end if;
  end if;

  -- Lock time validation.
  if v_locked then
    if v_lock_ms is null or v_lock_ms <= 0 then
      raise exception 'bad lock time' using errcode = '22023';
    end if;
    if v_lock_ms < 1577836800000 or v_lock_ms > v_now_ms + 3600000 then
      raise exception 'bad lock time' using errcode = '22023';
    end if;
    if existing.registered_at is not null
       and v_lock_ms < (extract(epoch from existing.registered_at)*1000)::bigint - 300000 then
      raise exception 'bad lock time' using errcode = '22023';
    end if;
  else
    v_lock_ms := null;
  end if;

  -- Per-cell Last-Write-Wins merge.
  v_cur_marks := case when jsonb_typeof(existing.cell_marks) = 'array' and jsonb_array_length(existing.cell_marks) = 25
                      then existing.cell_marks else public._default_cell_marks(existing.free) end;
  v_cur_ts := case when jsonb_typeof(existing.cell_ts) = 'array' and jsonb_array_length(existing.cell_ts) = 25
                   then existing.cell_ts else public._default_cell_ts(0) end;
  v_inc_marks := case when payload ? 'cellMarks' and jsonb_typeof(payload->'cellMarks') = 'array' and jsonb_array_length(payload->'cellMarks') = 25
                      then payload->'cellMarks' else null end;
  v_inc_ts := case when payload ? 'cellTs' and jsonb_typeof(payload->'cellTs') = 'array' and jsonb_array_length(payload->'cellTs') = 25
                   then payload->'cellTs' else null end;

  for i in 0..24 loop
    v_cm := coalesce((v_cur_marks->>i)::boolean, false);
    v_ct := coalesce((v_cur_ts->>i)::bigint, 0);
    if v_inc_marks is not null and v_inc_ts is not null then
      v_im := coalesce((v_inc_marks->>i)::boolean, false);
      v_it := greatest(0, coalesce((v_inc_ts->>i)::bigint, 0));
      if existing.free and i = 12 then
        v_cm := true;
        v_ct := greatest(v_ct, v_it);
      elsif v_it > v_ct or (v_it = v_ct and v_im and not v_cm) then
        v_cm := v_im;
        v_ct := v_it;
      end if;
    elsif existing.free and i = 12 then
      v_cm := true;
    end if;
    v_merged_marks := v_merged_marks || to_jsonb(v_cm);
    v_merged_ts := v_merged_ts || to_jsonb(v_ct);
  end loop;

  -- Recompute authoritative marked/needed from merged grid so leaderboard never drifts.
  select out_marked, out_needed into v_marked, v_needed
    from public._compute_progress(existing.goal, v_merged_marks);

  -- Trivia coordination window.
  v_trivia_dev := existing.trivia_device_id;
  v_trivia_until := existing.trivia_until_ms;
  if v_trivia_until is not null and v_trivia_until <= v_now_ms then
    v_trivia_dev := null;
    v_trivia_until := null;
  end if;
  if v_locked then
    v_trivia_dev := null;
    v_trivia_until := null;
  elsif payload ? 'triviaActive' and v_device = v_primary then
    if coalesce((payload->>'triviaActive')::boolean, false) then
      v_trivia_dev := v_device;
      v_trivia_until := coalesce(
        least(v_now_ms + 20000, greatest(v_now_ms, nullif(payload->>'triviaUntilMs','')::bigint)),
        v_now_ms + 16000
      );
    else
      v_trivia_dev := null;
      v_trivia_until := null;
    end if;
  end if;

  update public.reports set
    team = coalesce(v_team, existing.team),
    theme = case when v_theme <> '' then v_theme else existing.theme end,
    cell_marks = v_merged_marks,
    cell_ts = v_merged_ts,
    items = v_items,
    marked = v_marked,
    needed = v_needed,
    locked = v_locked,
    lock_ms = v_lock_ms,
    updated_ms = greatest(coalesce(existing.updated_ms, 0), coalesce(v_updated, v_now_ms)),
    state_rev = existing.state_rev + 1,
    primary_device_id = v_primary,
    trivia_device_id = v_trivia_dev,
    trivia_until_ms = v_trivia_until,
    received_at = now(),
    write_window_start = case
      when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
      then v_now_ms else existing.write_window_start end,
    writes_in_window = case
      when existing.write_window_start is null or v_now_ms - existing.write_window_start >= 10000
      then 1 else existing.writes_in_window + 1 end
  where event_key = v_ek and card_id = v_id and test = v_test
  returning * into updated_row;

  return public._card_state_json(updated_row, v_now_ms);
end;
$$;
revoke all on function public.sync_card(jsonb, text) from public;
grant execute on function public.sync_card(jsonb, text) to anon, authenticated;

-- Lightweight read-only pull (does not consume write rate limit).
-- Claims primary_device_id if currently unassigned and p_device_id is given.
create or replace function public.read_card_state(
  p_event text,
  p_card_id text,
  p_test boolean,
  wt text,
  p_device_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_event text;
  v_ek text;
  v_device text;
  v_now_ms bigint;
  existing public.reports%ROWTYPE;
begin
  if wt is null or wt !~ '^[0-9a-f]{32}$' then
    raise exception 'bad write token' using errcode = '42501';
  end if;
  if p_card_id is null or p_card_id !~ '^[A-Za-z0-9]{1,16}$' then
    raise exception 'bad card id' using errcode = '22023';
  end if;
  v_event := left(trim(p_event), 120);
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  v_device := nullif(trim(p_device_id), '');
  if v_device is not null and v_device !~ '^[A-Za-z0-9_-]{4,64}$' then
    raise exception 'bad device id' using errcode = '22023';
  end if;

  v_ek := public.event_key_from(v_event);
  v_now_ms := (extract(epoch from now())*1000)::bigint;

  select * into existing from public.reports
   where event_key = v_ek and card_id = p_card_id and test = coalesce(p_test, false);
  if not found then
    raise exception 'not registered' using errcode = '42501';
  end if;
  if existing.wt_hash is distinct from public.sha256_hex(wt) then
    raise exception 'not your card' using errcode = '42501';
  end if;

  if existing.primary_device_id is null and v_device is not null and not existing.locked then
    update public.reports
       set primary_device_id = v_device,
           state_rev = state_rev + 1
     where event_key = v_ek and card_id = p_card_id and test = coalesce(p_test, false)
       and primary_device_id is null
     returning * into existing;
    if not found then
      select * into existing from public.reports
       where event_key = v_ek and card_id = p_card_id and test = coalesce(p_test, false);
    end if;
  end if;

  return public._card_state_json(existing, v_now_ms);
end;
$$;
revoke all on function public.read_card_state(text, text, boolean, text, text) from public;
grant execute on function public.read_card_state(text, text, boolean, text, text) to anon, authenticated;

-- Explicit primary-device handover ("Take over Lock In").
create or replace function public.claim_primary(
  p_event text,
  p_card_id text,
  p_test boolean,
  p_device_id text,
  wt text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_event text;
  v_ek text;
  v_device text;
  v_now_ms bigint;
  existing public.reports%ROWTYPE;
  updated_row public.reports%ROWTYPE;
begin
  if wt is null or wt !~ '^[0-9a-f]{32}$' then
    raise exception 'bad write token' using errcode = '42501';
  end if;
  if p_card_id is null or p_card_id !~ '^[A-Za-z0-9]{1,16}$' then
    raise exception 'bad card id' using errcode = '22023';
  end if;
  v_event := left(trim(p_event), 120);
  if v_event is null or char_length(v_event) < 1 then
    raise exception 'bad event' using errcode = '22023';
  end if;
  v_device := nullif(trim(p_device_id), '');
  if v_device is null or v_device !~ '^[A-Za-z0-9_-]{4,64}$' then
    raise exception 'bad device id' using errcode = '22023';
  end if;

  v_ek := public.event_key_from(v_event);
  v_now_ms := (extract(epoch from now())*1000)::bigint;

  select * into existing from public.reports
   where event_key = v_ek and card_id = p_card_id and test = coalesce(p_test, false)
   for update;
  if not found then
    raise exception 'not registered' using errcode = '42501';
  end if;
  if existing.wt_hash is distinct from public.sha256_hex(wt) then
    raise exception 'not your card' using errcode = '42501';
  end if;
  if existing.locked then
    raise exception 'card is locked' using errcode = 'PT409';
  end if;
  if existing.trivia_until_ms is not null
     and existing.trivia_until_ms > v_now_ms
     and existing.trivia_device_id is distinct from v_device then
    raise exception 'trivia in progress' using errcode = 'PT409';
  end if;

  update public.reports
     set primary_device_id = v_device,
         trivia_device_id = case when trivia_until_ms is not null and trivia_until_ms > v_now_ms then trivia_device_id else null end,
         trivia_until_ms = case when trivia_until_ms is not null and trivia_until_ms > v_now_ms then trivia_until_ms else null end,
         state_rev = existing.state_rev + 1,
         received_at = now()
   where event_key = v_ek and card_id = p_card_id and test = coalesce(p_test, false)
   returning * into updated_row;

  return public._card_state_json(updated_row, v_now_ms);
end;
$$;
revoke all on function public.claim_primary(text, text, boolean, text, text) from public;
grant execute on function public.claim_primary(text, text, boolean, text, text) to anon, authenticated;

commit;
