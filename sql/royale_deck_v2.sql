-- 21 VICES ROYALE: HIDDEN HITS (run once, after royale_deck.sql, in the 21Vices project's SQL editor).
-- 12-21 (Eric): while a round is played you see only each player's FIRST card. So the public log no longer carries the
-- cards players draw: a hit is logged as "a card was drawn" plus whether that hand is now finished, and only the player
-- who drew it gets the card back. When the round is over (the dealer has played) rk_reveal hands every browser the
-- hidden cards so all can settle it. The server now keeps each seat's hand itself, so it knows when a hand reaches 21 or busts.

alter table public.rk_round add column if not exists drawn jsonb not null default '{}'::jsonb;   -- seq -> card, for every hidden draw

create or replace function public.rk_hand(h jsonb) returns smallint[] language sql immutable as $$
  select coalesce(array(select x::smallint from jsonb_array_elements_text(h) x), '{}'::smallint[])
$$;

create or replace function public.rk_act(p_match text, p_round int, p_pid text, p_n int, p_a text, p_draw text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rk_round; cnt int; s int; c smallint; k int; e public.rk_log; ex jsonb := null; hand smallint[]; done boolean := false;
begin
  if p_a !~ '^[HS012]$' or p_draw not in ('none', 'p', 'p+', 'p-', 'd', 'peek') then raise exception 'bad act'; end if;
  select * into r from public.rk_round where match = p_match and round = p_round for update;   -- one action at a time per table
  if not found then raise exception 'no such round'; end if;
  if not (p_pid = any (r.seats)) then raise exception 'not at this table'; end if;
  select count(*) into cnt from public.rk_log where match = p_match and round = p_round and pid = p_pid;
  if p_n < cnt then                                                -- a resend: hand back the one already logged
    select * into e from public.rk_log where match = p_match and round = p_round and pid = p_pid order by seq offset p_n limit 1;
    return jsonb_build_object('seq', e.seq, 'card', coalesce(e.card, (r.drawn ->> e.seq::text)::smallint), 'extra', e.extra, 'hole', case when e.draw = 'peek' then r.hole end);
  end if;
  if p_n > cnt or r.done then raise exception 'out of order'; end if;
  if p_draw in ('p', 'p+', 'p-', 'd') and coalesce(array_length(r.deck, 1), 0) = 0 then r.deck := public.rk_shuffled(); end if;
  if p_draw in ('p', 'd') then c := r.deck[1]; r.deck := r.deck[2:];
  elsif p_draw in ('p+', 'p-') then
    k := null;
    for i in 1..array_length(r.deck, 1) loop
      if (p_draw = 'p+' and r.deck[i] % 13 + 1 >= 7) or (p_draw = 'p-' and r.deck[i] % 13 + 1 <= 7) then k := i; exit; end if;
    end loop;
    k := coalesce(k, 1); c := r.deck[k]; r.deck := r.deck[1:k - 1] || r.deck[k + 1:];
  end if;
  hand := public.rk_hand(r.hands -> p_pid);
  if p_a = 'H' and c is not null then hand := hand || c;                                   -- a hit
  elsif p_a in ('0', '1', '2') and p_draw = 'p' and c is not null then hand := hand[1:array_length(hand, 1) - 1] || c;   -- a swap: the last card out, the new one in
  end if;
  if p_draw = 'd' then
    r.dealer := r.dealer || c;
    if public.rk_total(r.dealer || r.hole) > 21 then ex := jsonb_build_object('bust', true, 'hole', r.hole); end if;
  end if;
  done := p_a = 'S' or (c is not null and p_draw <> 'd' and public.rk_total(hand) >= 21);
  if done then ex := coalesce(ex, '{}'::jsonb) || jsonb_build_object('done', true); end if;
  select coalesce(max(l.seq) + 1, 0) into s from public.rk_log l where l.match = p_match and l.round = p_round;
  update public.rk_round set deck = r.deck, dealer = r.dealer, hands = jsonb_set(r.hands, array[p_pid], to_jsonb(hand)),
    drawn = case when c is not null and p_draw <> 'd' then r.drawn || jsonb_build_object(s::text, c) else r.drawn end
    where match = p_match and round = p_round;
  -- the public log: a player's own draw is NOT written here (only that player gets it back); the dealer's forced card is
  insert into public.rk_log (match, round, seq, pid, a, draw, card, extra) values (p_match, p_round, s, p_pid, p_a, p_draw, case when p_draw = 'd' then c end, ex);
  return jsonb_build_object('seq', s, 'card', c, 'extra', ex, 'hole', case when p_draw = 'peek' then r.hole end);
end $$;

-- the deal as one seat may see it: your own two cards, everyone else's FIRST card only (and which seats were dealt 21,
-- since those hands are finished at once). The full deal stays on the server until rk_reveal. Bots' hands come in full
-- (the browser that runs them needs them). The old rk_deal, which handed out every card, is closed to the page below.
create or replace function public.rk_deal2(p_match text, p_round int, p_seats text[], p_pid text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x jsonb; r public.rk_round; hands jsonb := '{}'::jsonb; bjs text[] := '{}'; q text; h smallint[];
begin
  x := public.rk_deal(p_match, p_round, p_seats);                 -- deals it if nobody has yet
  select * into r from public.rk_round where match = p_match and round = p_round;
  foreach q in array r.seats loop
    h := public.rk_hand(r.hands -> q);
    if public.rk_total(h[1:2]) = 21 then bjs := bjs || q; end if;
    hands := hands || jsonb_build_object(q, case when q = p_pid or q like 'bot:%' then to_jsonb(h[1:2]) else to_jsonb(h[1:1]) end);
  end loop;
  return jsonb_build_object('seats', to_jsonb(r.seats), 'hands', hands, 'bjs', to_jsonb(bjs), 'up', x -> 'up', 'left', x -> 'left', 'bj', x -> 'bj', 'hole', x -> 'hole');
end $$;

-- once the dealer has played: every hidden card of the round, seq -> card
create or replace function public.rk_reveal(p_match text, p_round int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.rk_round;
begin
  select * into r from public.rk_round where match = p_match and round = p_round;
  if not found then raise exception 'no such round'; end if;
  if not r.done then raise exception 'not over yet'; end if;
  return jsonb_build_object('drawn', r.drawn, 'hands', (select jsonb_object_agg(q, to_jsonb((public.rk_hand(r.hands -> q))[1:2])) from unnest(r.seats) q));   -- (the starting two of every seat)
end $$;

revoke all on function public.rk_reveal(text, int) from public;
revoke all on function public.rk_deal2(text, int, text[], text) from public;
grant execute on function public.rk_deal2(text, int, text[], text) to anon, authenticated;
revoke execute on function public.rk_deal(text, int, text[]) from anon, authenticated;   -- the page uses rk_deal2 now
grant execute on function public.rk_reveal(text, int) to anon, authenticated;
grant execute on function public.rk_act(text, int, text, int, text, text) to anon, authenticated;
