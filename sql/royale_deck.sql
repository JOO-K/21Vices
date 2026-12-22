-- 21 VICES ROYALE: THE DECK ON THE SERVER (src/royale.js). Run once in the Supabase SQL editor of the 21Vices project.
-- Until this is run, Royale still plays: the table falls back to a deck worked out in the browsers (which a player who
-- reads the code could predict). With it, nobody's browser knows a card before it is drawn:
--   rk_round  PRIVATE. Each round's shuffled deck, the dealer's hole card, the seats. The page can never read it.
--   rk_log    PUBLIC. Every action in the order the server took it, with the card it drew. Browsers watch it live.
--   rk_deal   shuffles a new 52-card deck for a round (once; later calls get the same deal) and deals round the table:
--             everyone's first card, the dealer's up card, everyone's second, the hole card (kept secret unless he has 21).
--   rk_act    one action by one seat. Draws its card off the top of that round's deck (7-or-higher / 7-or-lower take the
--             first card that matches), logs it, returns it. Peek returns the hole card to the caller only.
--   rk_dealer turns the hole card over and draws for the dealer to 17 (he stands on all 17s). Once.
-- Cards are numbers 0-51: rank = n % 13 + 1 (1 = ace, 11-13 = J Q K), suit = n / 13.
-- Prototype limits: a player is whoever their browser says it is (no sign-in), and the game's own rules (may this seat
-- play Peek?) are checked by every browser from the log: a seat that plays something it does not hold forfeits the hand.

create table if not exists public.rk_round (
  match text not null,
  round int not null,
  seats text[] not null,
  deck smallint[] not null,
  hands jsonb not null,
  dealer smallint[] not null,
  hole smallint not null,
  done boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (match, round)
);
alter table public.rk_round enable row level security;            -- and no policies at all: the page cannot read or write it

create table if not exists public.rk_log (
  id bigint generated always as identity primary key,
  match text not null,
  round int not null,
  seq int not null,
  pid text not null,
  a text not null,
  draw text not null,
  card smallint,
  extra jsonb,
  created_at timestamptz not null default now(),
  unique (match, round, seq)
);
alter table public.rk_log enable row level security;
drop policy if exists "anyone can read the table log" on public.rk_log;
create policy "anyone can read the table log" on public.rk_log for select to anon, authenticated using (true);   -- read only: only the functions write
grant select on public.rk_log to anon, authenticated;
do $$ begin alter publication supabase_realtime add table public.rk_log; exception when duplicate_object then null; end $$;   -- browsers see new rows live

-- a blackjack total: aces count 11 when that does not bust
create or replace function public.rk_total(cards smallint[]) returns int language plpgsql immutable as $$
declare t int := 0; aces int := 0; c smallint;
begin
  if cards is null then return 0; end if;
  foreach c in array cards loop
    if c is null then continue; end if;
    if c % 13 = 0 then aces := aces + 1; t := t + 1; else t := t + least(10, c % 13 + 1); end if;
  end loop;
  if aces > 0 and t + 10 <= 21 then t := t + 10; end if;
  return t;
end $$;

create or replace function public.rk_shuffled() returns smallint[] language sql volatile as $$
  select array_agg(x::smallint order by gen_random_uuid()) from generate_series(0, 51) x
$$;

create or replace function public.rk_deal(p_match text, p_round int, p_seats text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rk_round; d smallint[]; hands jsonb := '{}'::jsonb; n int; i int; up smallint; hole smallint;
begin
  n := coalesce(array_length(p_seats, 1), 0);
  if p_match !~ '^[a-z0-9]{4,40}$' or p_round not between 1 and 99 or n not between 1 and 6 then raise exception 'bad deal'; end if;
  select * into r from public.rk_round where match = p_match and round = p_round;
  if not found then
    delete from public.rk_round where created_at < now() - interval '2 days';      -- tidy away old tables
    d := public.rk_shuffled();
    for i in 1..n loop hands := jsonb_set(hands, array[p_seats[i]], jsonb_build_array(d[i])); end loop;
    up := d[n + 1];
    for i in 1..n loop hands := jsonb_set(hands, array[p_seats[i]], (hands -> p_seats[i]) || to_jsonb(d[n + 1 + i])); end loop;
    hole := d[2 * n + 2];
    insert into public.rk_round (match, round, seats, deck, hands, dealer, hole) values (p_match, p_round, p_seats, d[2 * n + 3:52], hands, array[up], hole) on conflict do nothing;
    select * into r from public.rk_round where match = p_match and round = p_round;   -- (someone else may have dealt it a moment before)
  end if;
  return jsonb_build_object('seats', to_jsonb(r.seats), 'hands', r.hands, 'up', r.dealer[1], 'left', coalesce(array_length(r.deck, 1), 0),
    'bj', public.rk_total(array[r.dealer[1], r.hole]) = 21,
    'hole', case when public.rk_total(array[r.dealer[1], r.hole]) = 21 then r.hole end);
end $$;

create or replace function public.rk_act(p_match text, p_round int, p_pid text, p_n int, p_a text, p_draw text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rk_round; cnt int; s int; c smallint; k int; e public.rk_log; ex jsonb := null;
begin
  if p_a !~ '^[HS012]$' or p_draw not in ('none', 'p', 'p+', 'p-', 'd', 'peek') then raise exception 'bad act'; end if;
  select * into r from public.rk_round where match = p_match and round = p_round for update;   -- one action at a time per table
  if not found then raise exception 'no such round'; end if;
  if not (p_pid = any (r.seats)) then raise exception 'not at this table'; end if;
  select count(*) into cnt from public.rk_log where match = p_match and round = p_round and pid = p_pid;
  if p_n < cnt then                                                -- a resend: hand back the one already logged
    select * into e from public.rk_log where match = p_match and round = p_round and pid = p_pid order by seq offset p_n limit 1;
    return jsonb_build_object('seq', e.seq, 'card', e.card, 'extra', e.extra, 'hole', case when e.draw = 'peek' then r.hole end);
  end if;
  if p_n > cnt or r.done then raise exception 'out of order'; end if;
  if p_draw in ('p', 'p+', 'p-', 'd') and coalesce(array_length(r.deck, 1), 0) = 0 then r.deck := public.rk_shuffled(); end if;   -- (a fresh deck if this one runs dry)
  if p_draw in ('p', 'd') then c := r.deck[1]; r.deck := r.deck[2:];
  elsif p_draw in ('p+', 'p-') then
    k := null;
    for i in 1..array_length(r.deck, 1) loop
      if (p_draw = 'p+' and r.deck[i] % 13 + 1 >= 7) or (p_draw = 'p-' and r.deck[i] % 13 + 1 <= 7) then k := i; exit; end if;
    end loop;
    k := coalesce(k, 1); c := r.deck[k]; r.deck := r.deck[1:k - 1] || r.deck[k + 1:];
  end if;
  if p_draw = 'd' then
    r.dealer := r.dealer || c;
    if public.rk_total(r.dealer || r.hole) > 21 then ex := jsonb_build_object('bust', true, 'hole', r.hole); end if;
  end if;
  update public.rk_round set deck = r.deck, dealer = r.dealer where match = p_match and round = p_round;
  select coalesce(max(l.seq) + 1, 0) into s from public.rk_log l where l.match = p_match and l.round = p_round;
  insert into public.rk_log (match, round, seq, pid, a, draw, card, extra) values (p_match, p_round, s, p_pid, p_a, p_draw, c, ex);
  return jsonb_build_object('seq', s, 'card', c, 'extra', ex, 'hole', case when p_draw = 'peek' then r.hole end);
end $$;

create or replace function public.rk_dealer(p_match text, p_round int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rk_round; s int; c smallint;
begin
  select * into r from public.rk_round where match = p_match and round = p_round for update;
  if not found then raise exception 'no such round'; end if;
  if not r.done then
    select coalesce(max(l.seq) + 1, 0) into s from public.rk_log l where l.match = p_match and l.round = p_round;
    insert into public.rk_log (match, round, seq, pid, a, draw, card) values (p_match, p_round, s, 'D', 'R', 'none', r.hole); s := s + 1;
    while public.rk_total(r.dealer || r.hole) < 17 loop
      if coalesce(array_length(r.deck, 1), 0) = 0 then r.deck := public.rk_shuffled(); end if;
      c := r.deck[1]; r.deck := r.deck[2:]; r.dealer := r.dealer || c;
      insert into public.rk_log (match, round, seq, pid, a, draw, card) values (p_match, p_round, s, 'D', 'D', 'none', c); s := s + 1;
    end loop;
    update public.rk_round set deck = r.deck, dealer = r.dealer, done = true where match = p_match and round = p_round;
  end if;
  return jsonb_build_object('n', (select count(*) from public.rk_log where match = p_match and round = p_round));
end $$;

revoke all on function public.rk_deal(text, int, text[]) from public;
revoke all on function public.rk_act(text, int, text, int, text, text) from public;
revoke all on function public.rk_dealer(text, int) from public;
grant execute on function public.rk_deal(text, int, text[]) to anon, authenticated;
grant execute on function public.rk_act(text, int, text, int, text, text) to anon, authenticated;
grant execute on function public.rk_dealer(text, int) to anon, authenticated;
