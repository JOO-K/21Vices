// ROYALE (12-21): six at one table, last one standing. Everything here that is not drawing:
//  - the ROUND: one shared 52-card deck a round. At a table of people the deck is on the SERVER (sql/royale_deck.sql):
//    the server takes the actions one at a time and logs every card; at a bot table it is local. Every card reaches
//    the round as a log entry (applyEntry), so every browser sees the same cards land.
//    (simHand below is the older one-shoe-per-seat hand, no longer used by the table.)
//  - the RULES: everyone sits down with START_COIN and the same three upgrades (a new random three each table). A round waits for all six. Go broke and
//    you are out at once; after every CUT_EVERY rounds the lowest coin at the table is out too (if nobody went broke
//    that round). The last one left wins. With six players that is 15 rounds at most.
//  - RANKED: points by finishing place, scaled by your rating against the room's (see points()).
//  - the NET: Supabase Realtime, no server of our own. The QUEUE is a presence list per kind (normal / ranked); the six
//    who have waited longest form a table, each of them working that out alike. The TABLE is a broadcast channel; the
//    lowest player id still connected is the HOST, whose only job is to call each round closed (when every player still
//    in has sent a move, or the time is up) so every browser applies the same moves.
//  - BOTS: "fill with bots" sits you at a table of five bots on this device alone (normal games only). A bot's play is a
//    pure function of the seed, so nothing about them goes over the wire.
// Known weakness (prototype): the seed is known to every browser, so a player who reads the code could work out the
// dealer's hole card. A real launch deals on a server.
import { SB } from './scores.js';
import { makeShoe, betFor, handTotal, isBlackjack, isHigh, isLow, dealerHits, drawFor, forceDealer, settle, UPGRADES } from './blackjack.js';
import { rng } from './daily.js';

export const SEATS = 6, START_COIN = 100, CUT_EVERY = 3;
export const FILL_MS = 3000;
export const DEALER_FLIP_MS = 400, DEALER_STEP_MS = 650, RESULT_PAUSE_MS = 500;   // the end of a round on screen: the hole card turns, then each dealer card lands, then the results
export const dealerShowMs = n => DEALER_FLIP_MS + Math.max(0, n - 2) * DEALER_STEP_MS + RESULT_PAUSE_MS;
// UPGRADES (12-21, Eric: "the nerfed one"): the meter, one bar less per bet than the other modes: 1/8 earns nothing,
// 1/4 one bar, 1/2 two, Double or Nothing three. Eight bars = at the start of the next round you are offered three
// (from the seed, so everyone can check them) and may take one; your pick goes round with your bet
export const RBARS = [0, 1, 2, 3], METER_FULL = 8;
export function offersFor(seed, r, seat) {
  const d = rng(seed + '|' + r + '|' + seat + '|offer'), pool = UPGRADES.filter(tp => tp !== 'dealer'), out = [], w = () => 1;   // 12-21 (Eric): no Dealer Draws in Royale (one dealer for six: too hard to balance)
  while (out.length < 3 && pool.length) { let x = d() * pool.reduce((a, tp) => a + w(tp), 0), k = 0; while (k < pool.length - 1 && (x -= w(pool[k])) >= 0) k++; out.push(pool.splice(k, 1)[0]); }
  return out;
}
// a pick = { i: which of the three offers, slot: which of your three slots it goes in }; anything else = no thanks
export function applyPick(slots, offers, pick) {
  if (!pick || !offers || !offers[pick.i] || !(pick.slot >= 0 && pick.slot < 3)) return slots;
  const out = slots.slice(); out[pick.slot | 0] = offers[pick.i]; return out;
}
// 12-21 (Eric): a round is two timed parts. BET: everyone chooses a stake, nobody sees a card; when every bet is in (or
// the bet clock runs out: 1/8 for you) the cards are dealt. PLAY: hit / stand / upgrades on the play clock (then you stand)
export const BET_MS = 10000, TURN_MS = 25000;   // 12-21: betting quicker (was 15 s)
// FOR TESTING (12-21, Eric: "fill it with bots for now"): once the longest-waiting player in a queue has waited this long,
// bots take the empty seats (normal AND ranked). 0 = off: the table waits for six real players
export const BOT_FILL_MS = 30000, BOT_STEP_MS = 2500;   // 12-21 (Eric): bots start filling a queue after 30 s (time for friends to join), then one more every 2.5 s
const BET_CLOSE_MS = BET_MS + 1500, CLOSE_MS = TURN_MS + 8000, REVEAL_MS = 4200, GO_MS = 3000 + 3000 + 900,   /* bots walk in (FILL_MS), 3 2 1, START! */ SEAT_WAIT_MS = 12000, SETTLE_MS = 1300;
// BOT USERNAMES (12-21, Eric: "should sound like usernames people would use, pretty broad"). Built from the seed's dice
// out of a broad mix of the ways people name themselves online: word + word, a name + a number, a word + a year, a
// lil / big / xx prefix, a repeated letter... Letters and digits only, at most 10 (the same rule as the page's Username box).
const UA = ['DARK', 'LUCKY', 'SILENT', 'MAD', 'LIL', 'BIG', 'EPIC', 'SHY', 'CHILL', 'SALTY', 'ICY', 'RED', 'BLUE', 'GOLD', 'NEON', 'COZY', 'SPICY', 'SNEAKY', 'HAPPY', 'LAZY', 'TINY', 'WILD', 'GRIM', 'SLY', 'MEGA', 'ULTRA', 'SUPER', 'NOT', 'REAL', 'OG', 'SAD', 'RICH', 'BROKE', 'FAST', 'SLOW', 'ZEN', 'ODD', 'HOLY', 'TOXIC', 'SOFT'];
const UN = ['WOLF', 'ACE', 'KING', 'CAT', 'NINJA', 'DOG', 'GOOSE', 'TACO', 'PANDA', 'JOKER', 'VIPER', 'FOX', 'BEAR', 'TOAST', 'BEAN', 'GHOST', 'SHARK', 'CROW', 'DUCK', 'FROG', 'MOOSE', 'RAVEN', 'TIGER', 'LLAMA', 'PIXEL', 'BYTE', 'DICE', 'CHIP', 'CARD', 'JACK', 'QUEEN', 'BLADE', 'STORM', 'NOVA', 'MANGO', 'PEACH', 'NOODLE', 'WAFFLE', 'CACTUS', 'COMET', 'GAMER', 'BANDIT', 'HUSTLER', 'PILOT', 'WIZARD', 'GOBLIN', 'KNIGHT', 'MONK', 'SAGE', 'HAWK'];
const UP = ['JAKE', 'MIA', 'SAM', 'ALEX', 'NOAH', 'EMMA', 'LEO', 'ZOE', 'MAX', 'LILY', 'KAI', 'NINA', 'OMAR', 'IVY', 'LUCA', 'ARIA', 'BEN', 'JADE', 'ELI', 'RUBY', 'MARCO', 'SOFIA', 'DEV', 'KIM', 'RAY', 'TONY', 'MEG', 'JOSH', 'TESS', 'ANDY', 'YUKI', 'RAJ', 'PEDRO', 'HANA', 'FINN', 'NICO'];
function botName(d) {
  for (let k = 0; k < 12; k++) { const n = botName1(d); if (n.length <= 10) return n; }   // too long: roll again (never chop a word)
  return 'PLAYER' + Math.floor(d() * 9000 + 1000);
}
function botName1(d) {
  const pick = a => a[Math.floor(d() * a.length)], num = () => { const x = d(); return x < .35 ? String(Math.floor(d() * 99) + 1) : x < .55 ? String(Math.floor(d() * 9)) : x < .75 ? String(1985 + Math.floor(d() * 25)).slice(d() < .5 ? 2 : 0) : String(Math.floor(d() * 900) + 100); };
  const f = d(); let n;
  if (f < .2) n = pick(UA) + pick(UN);                       // DARKWOLF, LILTACO
  else if (f < .38) n = pick(UP) + num();                   // JAKE99, MIA2004
  else if (f < .52) n = pick(UN) + num();                   // TOAST7, VIPER420
  else if (f < .62) n = pick(UN) + pick(UN);                // TACOKING, DUCKBLADE
  else if (f < .70) n = pick(UA) + pick(UP);                // SALTYSAM, LILMIA
  else if (f < .77) n = 'XX' + pick(UN) + 'XX';             // XXGHOSTXX
  else if (f < .84) n = pick(UP) + pick(UN);                // ALEXWOLF
  else if (f < .90) n = 'THE' + pick(UN);                   // THEGOOSE
  else if (f < .95) { const w = pick(UN); n = w + w.slice(-1).repeat(1 + Math.floor(d() * 3)); }   // NOODLEEE
  else n = pick(UA) + pick(UN) + num();                     // ICYFOX11
  return n.replace(/[^A-Z0-9]/g, '');
}

const ELO0 = 1000, K = 32, TABLE = 'tl_royale';

/* ------------------------------------------------------------------ the sim */

export const shoeFor = (seed, r, seat) => makeShoe(6, rng(seed + '|' + r + '|' + seat));
export const dealerShoe = (seed, r) => makeShoe(6, rng(seed + '|' + r + '|D'));
// the seat's first card this round (the one everyone may see) and the dealer's up card
export const firstCard = (seed, r, seat) => { const s = shoeFor(seed, r, seat); return s[s.length - 1]; };
export const dealerUp = (seed, r) => { const s = dealerShoe(seed, r); return s[s.length - 1]; };

// one hand. acts = a string of H, S, 0, 1, 2 (an upgrade slot), or a function (state) -> next act, for bots and autoplay.
// Mirrors the table in blackjack.js move for move: deal P D P D, a blackjack ends it, a bust ends it, 21 stands,
// standing lets the dealer draw to 17, Dealer Draws can bust him on the spot, Shield halves a loss.
export function simHand(seed, r, seat, coin, slots, b, acts) {
  const shoe = shoeFor(seed, r, seat), ds = dealerShoe(seed, r), sl = slots.slice(), player = [], dealer = [];
  const bet = betFor(coin, b);
  let armed = null, peeked = false, shielded = false, done = false, used = '';
  player.push(shoe.pop()); dealer.push(ds.pop()); player.push(shoe.pop()); dealer.push(ds.pop());
  const dealerPlays = () => { while (dealerHits(dealer)) dealer.push(ds.pop()); done = true; };
  if (isBlackjack(player) || isBlackjack(dealer)) done = true;
  for (let k = 0; !done && k < 40; k++) {
    const a = typeof acts === 'function' ? acts({ player, dealer, slots: sl, armed, peeked, shielded, bet, coin }) : acts[k];
    if (a == null) { dealerPlays(); break; }       // ran out of choices (the clock ran out): stand
    used += a;
    if (a === 'H') {
      player.push(drawFor(shoe, armed)); armed = null;
      const t = handTotal(player).total;
      if (t > 21) done = true; else if (t === 21) dealerPlays();
    } else if (a === 'S') dealerPlays();
    else {
      const i = +a, tp = sl[i];
      if (!tp || ((tp === 'high' || tp === 'low') && armed) || (tp === 'peek' && peeked) || (tp === 'shield' && shielded)) continue;   // the table refuses these, and so does the sim
      sl[i] = null;
      if (tp === 'dealer') { if (forceDealer(dealer, ds).bust) done = true; }
      else if (tp === 'peek') peeked = true;
      else if (tp === 'shield') shielded = true;
      else if (tp === 'swap') { player.pop(); player.push(shoe.pop()); const t = handTotal(player).total; if (t > 21) done = true; else if (t === 21) dealerPlays(); }
      else armed = tp;
    }
  }
  const res = settle(player, dealer, bet);
  if (shielded && res.net < 0) res.net = -Math.ceil(bet / 2);
  return { bet, net: res.net, outcome: res.outcome, pc: player, dc: dealer, slots: sl, acts: used };
}

// THE BOTS (12-21, Eric: "make the players better, but not everyone super good"). Every bot has a SKILL from 0 to 1:
// at each choice it plays the real strategy with that chance, and a sloppy one otherwise. All of it is a pure function
// of the seed and the table, so every browser works out the same bot moves. The real strategy:
//  - hit / stand by basic strategy (this game has no doubles or splits); with Peek, by the dealer's real total
//  - upgrades: Peek first, Shield on a big stake, Dealer Draws when he is likely to bust, 7-or-higher on 11 or less,
//    7-or-lower on 12-15
//  - bets that know the cut: lowest on a cut round = stake enough to pass the next one up (all in if need be), just above
//    the lowest = stake small to stay there, in the last two = all in when behind on the cut, small when ahead;
//    otherwise coast on 1/8
//  - picks: Dealer Draws > Peek > 7-or-higher = Shield > 7-or-lower > Swap, replacing its weakest if the offer is better
const cardVal = c => (c.r === 1 ? 11 : Math.min(10, c.r));
export function basicHit(total, soft, up) {
  if (soft) return total <= 17 || (total === 18 && up >= 9);
  if (total <= 11) return true;
  if (total === 12) return !(up >= 4 && up <= 6);
  if (total <= 16) return up >= 7;
  return false;
}
// one action for bot seat i on the live table (only the host asks; the answer goes round like anyone's).
// The smart line also COUNTS: it knows every card still unseen (the deck, plus the dealer's hole card unless it peeked)
// and leans off basic strategy when the odds of busting on a hit are clearly high or clearly low.
export function botAct(m, i) {
  const s = m.seats[i], h = m.hands[i], skill = s.skill || 0, d = rng(m.seed + '|' + m.round + '|' + i + '|' + h.acts.length + '|act');
  const t = handTotal(h.cards), p = t.total, up = cardVal(m.dealer[0]), has = tp => h.slots.indexOf(tp), smart = d() < skill;
  if (!smart) {                                     // sloppy: a rough line to hit to, and now and then an upgrade on a whim
    if (d() < .15) { const k = h.slots.findIndex(tp => tp && !(tp === 'peek' && h.peeked) && !(tp === 'shield' && h.shielded) && !((tp === 'high' || tp === 'low') && h.armed)); if (k >= 0) return String(k); }
    return p < 13 + Math.floor(d() * 5) ? 'H' : 'S';
  }
  if (has('peek') >= 0 && !h.peeked && h.cards.length === 2) return String(has('peek'));
  if (has('shield') >= 0 && !h.shielded && h.bet >= s.coin * .45) return String(has('shield'));
  const holeK = h.peeked ? (m.botHole && m.botHole[s.pid]) || (m.deck ? m.hole : null) : null, D = holeK ? handTotal([m.dealer[0], holeK, ...m.dealer.slice(2)]).total : 0;
  if (has('dealer') >= 0 && ((holeK && D >= 12 && D <= 16) || (!holeK && up >= 4 && up <= 6 && p >= 12))) return String(has('dealer'));
  let hit;
  if (holeK && D >= 17) hit = p < D;                       // he stands on D: get past it or lose anyway
  else if (holeK && D >= 12) hit = p <= 11;               // he is stiff and must draw: do not bust first
  else {
    hit = basicHit(p, t.soft, up);
    if (!t.soft && p >= 12) {                                 // the count: how many unseen cards would bust a hit
      const pool = unseen(m, i), bust = pool.filter(c => Math.min(10, c.r) > 21 - p).length / Math.max(1, pool.length);   // every card not yet face up (the deck and the hole card)
      if (hit && bust > .62) hit = false; else if (!hit && p <= 16 && bust < .3) hit = true;
    }
  }
  if (hit && !h.armed && !t.soft && p <= 11 && has('high') >= 0) return String(has('high'));
  if (hit && !h.armed && !t.soft && p >= 12 && p <= 15 && has('low') >= 0) return String(has('low'));
  return hit ? 'H' : 'S';
}
// the bet button (0-3) for bot seat i at the start of round r
export function botBet(m, r, i) {
  const me = m.seats[i], d = rng(m.seed + '|' + r + '|' + i + '|bet'), coin = me.coin;
  if (d() >= (me.skill || 0)) { const x = d(); return x < .45 ? 0 : x < .75 ? 1 : x < .92 ? 2 : 3; }   // sloppy: whatever it feels like
  const alive = m.seats.filter(q => q.alive), others = alive.filter(q => q !== me).map(q => q.coin).sort((a, b) => a - b);
  const cut = r % CUT_EVERY === 0, enough = need => { for (let b = 0; b < 3; b++) if (betFor(coin, b) > need) return b; return 3; };
  if (!others.length) return 0;
  if (alive.length === 2) {
    const opp = others[0];
    if (coin <= opp) return cut ? enough(opp - coin) : (opp - coin > coin / 2 ? 2 : 1);
    return cut ? 0 : 1;
  }
  const lowest = coin <= others[0], second = !lowest && coin <= others[1];
  if (lowest) return cut ? enough(others[0] - coin) : (others[0] - coin > coin / 3 ? 2 : 1);
  if (second && cut && coin - others[0] < coin / 4) return 0;     // just clear of the bottom on a cut round: do not risk it
  return 0;                                        // safe: coast on 1/8 (the ladder sim: coasting when not threatened places top three 64% vs 60% for 1/4)
}
const PICK_VAL = { dealer: 6, peek: 4, high: 3, shield: 3, low: 2, swap: 1 };
function botPick(slots, offers, skill, d) {
  if (!offers) return null;
  if (d() >= skill) { const free = slots.indexOf(null); return free >= 0 ? { i: Math.floor(d() * 3), slot: free } : null; }
  const best = offers.reduce((bi, tp, k) => (PICK_VAL[tp] > PICK_VAL[offers[bi]] ? k : bi), 0), free = slots.indexOf(null);
  if (free >= 0) return { i: best, slot: free };
  const worst = slots.reduce((wi, tp, k) => (PICK_VAL[tp] < PICK_VAL[slots[wi]] ? k : wi), 0);
  return PICK_VAL[offers[best]] > PICK_VAL[slots[worst]] ? { i: best, slot: worst } : null;
}
// SKILL BY RATING, from the ladder simulation (12-21, re-run on the one-deck rules; tools/royale-ladder.mjs): 240 bots
// of every skill on the points ladder, tables mixed at random as a small queue makes them, 40,000 tables, seats acting
// in random order on the shared deck. Where each skill settled, centred on 1000:
//   skill 0 ~ 870, .25 ~ 950, .5 ~ 1000, .7 ~ 1050, .9 ~ 1100, 1 ~ 1120.
// The spread is narrow because Royale is mostly luck: against five average bots the best one (which also counts the
// deck) wins about 20% of tables (a random seat 17%, the worst 11.5%) and makes the top three 65% (the worst 38%).
// Humans above ~1120 out-play every bot.
export const SKILL_AT = [[870, 0], [950, .25], [1000, .5], [1050, .7], [1100, .9], [1120, 1]];
export function skillFor(rating) {
  const t = SKILL_AT; if (rating <= t[0][0]) return t[0][1]; if (rating >= t[t.length - 1][0]) return t[t.length - 1][1];
  for (let k = 1; k < t.length; k++) if (rating <= t[k][0]) { const [r0, s0] = t[k - 1], [r1, s1] = t[k]; return s0 + (s1 - s0) * (rating - r0) / (r1 - r0); }
  return .5;
}
export const BOT_LEVELS = { easy: 900, normal: 1000, hard: 1115 };   // Play Bots: the rating the house's five play at
// bots for a table: names not already taken, ratings scattered round `around` (the room's players' average)
function makeBots(seed, taken, n, around = ELO0) {
  const used = new Set(taken), d = rng(seed + '|bots'), bots = [];
  while (bots.length < n) { const nm = botName(d); if (used.has(nm)) continue; used.add(nm); const elo = Math.round(around + (d() + d() + d() - 1.5) * 120); bots.push({ pid: 'bot:' + bots.length + ':' + nm.toLowerCase(), name: nm, bot: true, elo, skill: skillFor(elo) }); }
  return bots;
}
// the three every seat starts with: a different set each table, the same for all six (Dealer Draws rare, as everywhere)
export const startSlots = seed => offersFor(seed, 0, 'start');

/* ------------------------------------------------------------------ the table, without the clock (the game and the ladder both use these) */

export function makeTable(id, players, ranked, bots, me) {
  const start = startSlots(id);
  const seats = players.slice().sort((a, b) => (a.pid < b.pid ? -1 : 1)).map(p => ({ pid: p.pid, name: p.name || 'NO NAME', elo: p.elo || ELO0, bot: !!p.bot, skill: p.skill == null ? 0 : p.skill, coin: START_COIN, shown: START_COIN, slots: start.slice(), meter: 0, draft: false, offers: null, alive: true, place: 0, away: false, last: null, first: null }));
  return { id, seed: id, ranked, bots, seats, me: seats.findIndex(s => s.pid === me), round: 0, roundAt: 0, phase: 'go', goAt: 0, mv: {}, closed: {}, applied: {}, present: new Set(seats.map(s => s.pid)), log: [], winner: -1, bt: {}, bc: {}, bets: null, phaseAt: 0 };
}
export function openRound(m, r) {
  m.round = r; m.phase = 'bet'; m.mv[r] = m.mv[r] || {}; m.bt[r] = m.bt[r] || {}; m.bets = null;
  m.seats.forEach((s, i) => { s.first = s.alive ? firstCard(m.seed, r, i) : null; s.prevCoin = s.coin; s.delta = 0; s.bet = 0; s.offers = s.alive && s.draft ? offersFor(m.seed, r, i) : null; });
  m.up = dealerUp(m.seed, r);
}
// the close of betting: p = { r, bets: { pid: button|null }, picks: { pid: pick|null } } for the people; bots decide here
export function applyBets(m, p) {
  m.bc[p.r] = p; m.bets = {};
  m.seats.forEach((s, i) => {
    if (!s.alive) return;
    const b = s.bot ? botBet(m, p.r, i) : (p.bets && p.bets[s.pid] != null ? p.bets[s.pid] : 0); m.bets[s.pid] = b;
    if (s.draft) { s.slots = applyPick(s.slots, s.offers, s.bot ? botPick(s.slots, s.offers, s.skill, rng(m.seed + '|' + p.r + '|' + i + '|pick')) : p.picks && p.picks[s.pid]); s.draft = false; s.meter = 0; }   // the offer is spent either way
  });
  m.seats.forEach(s => { if (s.alive) s.bet = betFor(s.coin, m.bets[s.pid]); });
  m.phase = 'play';
}
// THE SHARED DECK (12-21, Eric): one fresh 52-card deck a round for the whole table, dealer included. The deal goes
// round in seat order (everyone's first card, the dealer's up card, everyone's second, the hole card). After that every
// hit, swap or forced dealer draw comes off the top of the SAME deck in the order the actions happen, so a 2 someone
// else draws is a 2 you will not get: act fast, or watch and count. Everyone's cards lie face up as they land. The one
// dealer plays out once every hand is finished; if Dealer Draws busts him, every hand still standing wins.
// WHERE THE DECK LIVES. At a table of people it is on the SERVER (sql/royale_deck.sql): nobody's browser knows a card
// before it is drawn; the server takes the actions one at a time, draws their cards and writes them to a public log
// that every browser watches. At a bot table (and at any table if the server's deck is not installed) it is LOCAL:
// shuffled from the table's seed, and the host draws from it. Either way every card reaches the round as a LOG ENTRY
// { seq, pid, a, draw, card, extra }, and applyEntry is the only thing that changes the round, so all browsers agree.
export const deckFor = (seed, r, k = 0) => makeShoe(1, rng(seed + '|' + r + '|deck|' + k));
export const toCard = n => (n == null ? null : { r: n % 13 + 1, s: Math.floor(n / 13) });
export const HIDDEN = () => ({ r: 0, s: 0, hidden: true });   // a card someone drew that you may not see until the round is over
const same = (a, b) => a && b && a.r === b.r && a.s === b.s;
function refill(m) { if (m.deck && !m.deck.length) { m.deckN = (m.deckN || 0) + 1; m.deck = deckFor(m.seed, m.round, m.deckN); } }
// LOCAL deck: the deal, from the seed (every browser makes the same one)
export function dealLocal(m) {
  m.deckN = 0; m.deck = deckFor(m.seed, m.round, 0);
  const order = m.seats.map((s, i) => i).filter(i => m.seats[i].alive), hands = {}, take = () => { const c = m.deck.pop(); refill(m); return c; };
  order.forEach(i => { hands[m.seats[i].pid] = [take()]; });
  const up = take();
  order.forEach(i => { hands[m.seats[i].pid].push(take()); });
  const hole = take(), bj = handTotal([up, hole]).total === 21 && isBlackjack([up, hole]);
  return { hands, up, hole, bj, left: m.deck.length, local: true };
}
// LOCAL deck: which card an action would draw (the host asks; the entry carries it; applyEntry takes it out of every copy)
export function localPick(m, draw, deck = m.deck) {
  if (draw === 'p' || draw === 'd') return deck[deck.length - 1];
  if (draw === 'p+' || draw === 'p-') { for (let k = deck.length - 1; k >= 0; k--) if (draw === 'p+' ? isHigh(deck[k]) : isLow(deck[k])) return deck[k]; return deck[deck.length - 1]; }
  return null;
}
// the deal, from either deck: d = { hands: { pid: [card, card] }, up, hole (known only if he has 21, or locally), bj, left }
export function setDeal(m, d) {
  m.dealRes = d; m.hands = {}; m.dealerBust = false; m.dealerBJ = !!d.bj; m.left = d.left; m.burnt = [];
  m.hole = d.hole || null; m.dealer = [d.up, d.bj ? d.hole : null];   // null = the hole card, face down
  m.seats.forEach((s, i) => {
    if (!s.alive || !d.hands[s.pid]) return;
    m.hands[i] = { cards: d.hands[s.pid].slice(), done: false, armed: null, peeked: false, shielded: false, forfeit: false, slots: s.slots.slice(), bet: betFor(s.coin, (m.bets || {})[s.pid] || 0), acts: '' };
    if (m.dealerBJ || isBlackjack(m.hands[i].cards) || (d.bjs || []).includes(s.pid)) m.hands[i].done = true;
  });
  m.alog = [];
}
// what an action has to draw, given the hand as it stands (null = the hand may not do that)
export function drawFor_(h, a) {
  if (a === 'H') return h.armed === 'high' ? 'p+' : h.armed === 'low' ? 'p-' : 'p';
  if (a === 'S') return 'none';
  const tp = h.slots[+a];
  if (!tp || ((tp === 'high' || tp === 'low') && h.armed) || (tp === 'peek' && h.peeked) || (tp === 'shield' && h.shielded)) return null;
  return tp === 'dealer' ? 'd' : tp === 'peek' ? 'peek' : tp === 'swap' ? 'p' : 'none';
}
// one entry of the round's log. Returns what happened, for the screen (null = nothing to show)
export function applyEntry(m, e) {
  m.alog.push(e);
  const take = c => { if (!c) return; m.left = Math.max(0, m.left - 1); if (m.deck) { for (let k = m.deck.length - 1; k >= 0; k--) if (same(m.deck[k], c)) { m.deck.splice(k, 1); break; } refill(m); } };
  if (e.pid === 'D') {                              // the dealer at the end: his hole card turned over, then his draws
    if (e.a === 'R') { m.hole = e.card; m.dealer[1] = e.card; } else { m.dealer.push(e.card); take(e.card); }
    return { dealer: true, a: e.a, card: e.card };
  }
  const i = m.seats.findIndex(s => s.pid === e.pid), h = m.hands[i];
  if (!h || h.done) return null;
  const want = drawFor_(h, e.a);
  h.acts += e.a;
  if (want === null || want !== e.draw) { h.forfeit = true; h.done = true; return { i, a: e.a, forfeit: true }; }   // played what it does not hold: the hand is lost
  const ev = { i, a: e.a, card: e.card };
  const fin = () => { if ((e.card && !h.cards.some(c => c.hidden) && handTotal(h.cards).total >= 21) || (e.extra && e.extra.done)) h.done = true; };
  if (e.a === 'H') { h.armed = null; h.cards.push(e.card || HIDDEN()); take(e.card); m.left = Math.max(0, m.left - (e.card ? 0 : 1)); fin(); }
  else if (e.a === 'S') h.done = true;
  else {
    const k = +e.a, tp = h.slots[k]; h.slots[k] = null; ev.tp = tp;
    if (tp === 'dealer') {
      m.dealer.push(e.card); take(e.card);
      if (e.extra && e.extra.bust) { m.hole = e.extra.hole; m.dealer[1] = e.extra.hole; m.dealerBust = true; ev.bust = true; Object.values(m.hands).forEach(x => { x.done = true; }); }
    } else if (tp === 'peek') h.peeked = true;
    else if (tp === 'shield') h.shielded = true;
    else if (tp === 'swap') { m.burnt.push(h.cards.pop()); h.cards.push(e.card || HIDDEN()); take(e.card); m.left = Math.max(0, m.left - (e.card ? 0 : 1)); fin(); }
    else h.armed = tp;
  }
  return ev;
}
export const allDone = m => !!m.hands && Object.values(m.hands).every(h => h.done);
// every card still unseen by the table (for counting): 52 less every face-up card this round
export function unseen(m, me = -1) {
  const seen = []; Object.entries(m.hands || {}).forEach(([k, h]) => { if (+k === me) seen.push(...h.cards); else if (h.cards[0]) seen.push(h.cards[0]); });
  seen.push(m.dealer[0], ...m.dealer.slice(2).filter(Boolean));
  const out = []; for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) { const k = seen.findIndex(c => c && c.r === r && c.s === s); if (k >= 0) seen.splice(k, 1); else out.push({ r, s }); }
  return out;
}
// the dealer's play at the end, worked out on a LOCAL deck (the server does this itself with rk_dealer)
export function localDealerEntries(m) {
  const deck = m.deck.slice(), d = m.dealer.slice(); d[1] = m.hole; const out = [['D', 'R', 'none', m.hole]];
  if (!m.dealerBust) while (dealerHits(d)) { const c = deck.pop(); d.push(c); out.push(['D', 'D', 'none', c]); }
  return out;
}
// every hand is finished and the dealer has played: settle every seat, and make the cut
export function settleRound(m, quit = []) {
  m.applied[m.round] = true; m.phase = 'reveal';
  const r = m.round, alive = m.seats.filter(s => s.alive);
  m.seats.forEach((s, i) => {
    const h = m.hands[i]; if (!s.alive || !h) return;
    const res = h.forfeit ? { outcome: 'bust', net: -h.bet } : settle(h.cards, m.dealer, h.bet); if (h.shielded && res.net < 0 && !h.forfeit) res.net = -Math.ceil(h.bet / 2);
    const b = (m.bets || {})[s.pid] || 0;
    s.last = { bet: h.bet, net: res.net, outcome: res.outcome, forfeit: h.forfeit, pc: h.cards.slice(), dc: m.dealer.slice(), slots: h.slots.slice(), acts: h.acts }; s.delta = res.net; s.coin = Math.max(0, s.coin + res.net); s.slots = h.slots.slice();
    s.meter = Math.min(METER_FULL, s.meter + RBARS[b]); if (s.meter >= METER_FULL) s.draft = true;   // a full bar: an offer next round
  });
  // who is out: everyone broke, else on a cut round the lowest coin (ties: the lower coin before the round, then the later seat)
  const quits = s => (quit.includes(s.pid) ? 1 : 0);   // left the table: out, below anyone else out this round
  let out = alive.filter(s => s.coin <= 0 || quits(s));
  if (!out.length && r % CUT_EVERY === 0 && alive.length > 1) out = [alive.slice().sort((a, b) => a.coin - b.coin || a.prevCoin - b.prevCoin || m.seats.indexOf(b) - m.seats.indexOf(a))[0]];
  if (out.length >= alive.length) out = alive.slice().sort((a, b) => quits(b) - quits(a) || a.prevCoin - b.prevCoin).slice(0, alive.length - 1);   // all broke at once: the one who had most before the round wins
  out.sort((a, b) => quits(a) - quits(b) || b.prevCoin - a.prevCoin || b.coin - a.coin);
  let left = alive.length; out.forEach(s => { s.place = left--; s.alive = false; s.outRound = r; });
  m.outNow = out.map(s => m.seats.indexOf(s));
  const still = m.seats.filter(s => s.alive);
  if (still.length === 1) { still[0].place = 1; m.winner = m.seats.indexOf(still[0]); }
  m.log.push({ r, coins: m.seats.map(s => s.coin), out: m.outNow });
  return m.outNow;
}
// a whole action on a LOCAL deck in one go (the ladder simulation): pick the card, apply the entry
export function localStep(m, i, a) {
  const s = m.seats[i], h = m.hands[i], draw = drawFor_(h, a) || 'none', c = localPick(m, draw);
  let extra = null; if (draw === 'd') { const d = m.dealer.slice(); d[1] = m.hole; d.push(c); if (handTotal(d).total > 21) extra = { bust: true, hole: m.hole }; }
  return applyEntry(m, { seq: m.alog.length, pid: s.pid, a, draw, card: c, extra });
}
export function localDealer(m) { for (const [q, a, draw, c] of localDealerEntries(m)) applyEntry(m, { seq: m.alog.length, pid: q, a, draw, card: c, extra: null }); }
// rebuild the round from its deal and a full log (a missed message)
export function replayRound(m, log) {
  if (m.dealRes && m.dealRes.local) setDeal(m, dealLocal(m)); else setDeal(m, m.dealRes);
  for (const e of log) applyEntry(m, e);
}

/* ------------------------------------------------------------------ Elo */

// RANKED POINTS (12-21, Eric): 1st gets the most, then 2nd, then 3rd. Ratings start at 1000 and can go below it, so
// 4th-6th give some back (4th a little, 6th most). Scaled by your rating against the room's: a gain is the full amount
// level with the others, about a fifth 400 above them, near double 400 below; a loss the other way round
export const PLACE_PTS = [30, 18, 8, -8, -18, -30];
export function points(ratings, places) {
  return ratings.map((ri, i) => {
    const others = ratings.filter((_, j) => j !== i), avg = others.reduce((a, v) => a + v, 0) / Math.max(1, others.length);
    const pts = PLACE_PTS[places[i] - 1] || 0, f = 2 / (1 + Math.pow(10, (ri - avg) / 400));
    return Math.max(0, Math.round(ri + pts * (pts >= 0 ? f : 2 - f)));
  });
}
// (plain Elo, kept for reference: every pair of seats counted as one game)
export function elo(ratings, places) {
  const n = ratings.length;
  return ratings.map((ri, i) => {
    let d = 0;
    for (let j = 0; j < n; j++) if (j !== i) { const e = 1 / (1 + Math.pow(10, (ratings[j] - ri) / 400)), s = places[i] < places[j] ? 1 : places[i] > places[j] ? 0 : .5; d += s - e; }
    return Math.round(ri + K * d / (n - 1));
  });
}

/* ------------------------------------------------------------------ ratings on the board */

const rest = (q, opt = {}) => fetch(`${SB.url}/rest/v1/${TABLE}${q}`, { ...opt, headers: { apikey: SB.key, Authorization: 'Bearer ' + SB.key, 'Content-Type': 'application/json', ...(opt.headers || {}) } });
const ELO_KEY = 'tl:elo';
function cachedElo() { try { const o = JSON.parse(localStorage.getItem(ELO_KEY) || 'null'); if (o && Number.isFinite(o.r)) return o; } catch (e) { /* ignore */ } return { r: ELO0, n: 0 }; }
function cacheElo(o) { try { localStorage.setItem(ELO_KEY, JSON.stringify(o)); } catch (e) { /* ignore */ } }
export async function loadElo(pid) {
  try {
    const r = await rest(`?select=rating&pid=eq.${encodeURIComponent(pid)}&order=id.desc&limit=200`);
    if (r.ok) { const rows = await r.json(); const o = rows.length ? { r: rows[0].rating, n: rows.length } : { r: ELO0, n: 0 }; cacheElo(o); return { ...o, shared: true }; }
  } catch (e) { /* offline */ }
  return { ...cachedElo(), shared: false };
}
function saveElo(match, pid, name, place, rating) {
  cacheElo({ r: rating, n: cachedElo().n + (place ? 1 : 0) });
  try { rest('', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ match, pid, name, place, rating }) }).catch(() => {}); } catch (e) { /* ignore */ }
}

/* ------------------------------------------------------------------ the net */

let sbP = null;
const client = () => sbP || (sbP = import('https://esm.sh/@supabase/supabase-js@2.49.4').then(m => m.createClient(SB.url, SB.key, { auth: { persistSession: false } })));
// a player id that stays with this device (ranked rating follows it). ?tab=N in the address makes a separate player per tab, for testing
export function myPid() {
  let p = ''; try { p = localStorage.getItem('tl:pid') || ''; if (!/^[a-f0-9]{16}$/.test(p)) { p = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('tl:pid', p); } } catch (e) { p = Math.random().toString(16).slice(2, 18).padEnd(16, '0'); }
  const t = /[?&]tab=([a-z0-9]{1,6})/i.exec(location.search); return t ? p + ':' + t[1].toLowerCase() : p;
}
const hash = s => { let h1 = 0x811c9dc5, h2 = 0x1000193; for (let i = 0; i < s.length; i++) { h1 = Math.imul(h1 ^ s.charCodeAt(i), 16777619); h2 = Math.imul(h2 ^ s.charCodeAt(i), 2246822519); } return ((h1 >>> 0).toString(36) + (h2 >>> 0).toString(36)); };

// the controller. on(ev, data): 'change' (anything to redraw), 'round', 'reveal', 'end', 'toast'
export function createRoyale({ pid, getName, on }) {
  const R = {
    phase: 'lobby',                                 // lobby | queue | seating | match | done
    kind: 'normal', count: 0, queuedAt: 0, rating: cachedElo(), err: '',
    m: null,                                         // the table: { id, seed, ranked, bots, seats, me, round, roundAt, phase: 'go'|'play'|'reveal'|'done', ... }
    queue, cancel, fillBots, act, sendBet, leave, destroy, isHost: () => isHost(),
  };
  let feed = null, sb = null, lobby = null, chan = null, dead = false, tick = 0, groupT = 0, fillT = 0, seatT = 0, myAt = 0;
  const emit = (ev, x) => { try { on(ev, x); } catch (e) { console.warn('royale', e); } };
  loadElo(pid).then(o => { R.rating = o; emit('change'); });

  async function queue(kind) {
    if (R.phase !== 'lobby' && R.phase !== 'done') return;
    R.kind = kind === 'ranked' ? 'ranked' : 'normal'; R.phase = 'queue'; R.count = 1; R.queuedAt = Date.now(); R.err = ''; R.m = null; myAt = myAt || Date.now();
    emit('change');
    try { sb = sb || await client(); } catch (e) { R.err = 'NO CONNECTION'; R.phase = 'lobby'; emit('change'); return; }
    if (dead || R.phase !== 'queue') return;
    lobby = sb.channel('tl21-q-' + R.kind, { config: { presence: { key: pid } } });
    lobby.on('presence', { event: 'sync' }, () => onLobby());
    lobby.subscribe(st => {
      if (st === 'SUBSCRIBED') lobby.track({ pid, name: getName(), elo: R.rating.r, at: myAt });
      else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') { R.err = 'QUEUE UNREACHABLE'; emit('change'); }
    });
  }
  function lobbyList() {
    if (!lobby) return [];
    const seen = new Map();
    for (const metas of Object.values(lobby.presenceState())) for (const p of metas) if (p && p.pid && !seen.has(p.pid)) seen.set(p.pid, p);
    return [...seen.values()].sort((a, b) => a.at - b.at || (a.pid < b.pid ? -1 : 1));
  }
  function onLobby() {
    if (R.phase !== 'queue') return;
    const list = lobbyList(); R.count = list.length; R.waiting = list.map(p => ({ pid: p.pid, name: p.name })); emit('change');
    clearTimeout(groupT); clearTimeout(fillT);
    const nb = botsIn(list); if (nb) { R.waiting = R.waiting.concat(botsFor(list).slice(0, nb).map(b => ({ pid: b.pid, name: b.name }))); R.count = list.length + nb; emit('change'); }   // the bots that have sat down so far
    const group = pickGroup(list);
    if (!group) { if (BOT_FILL_MS && list.length) fillT = setTimeout(onLobby, Math.max(200, list[0].at + BOT_FILL_MS + nb * BOT_STEP_MS - Date.now() + 50)); return; }
    if (!group.some(p => p.pid === pid)) return;
    const key = group.map(p => p.pid).join(',');
    groupT = setTimeout(() => {                     // the six must look the same for a moment before we go
      if (R.phase !== 'queue') return;
      const g2 = pickGroup(lobbyList());
      if (!g2 || g2.map(p => p.pid).join(',') !== key) return;
      seat(g2, R.kind === 'ranked');
    }, SETTLE_MS);
  }
  // the table to form from the queue: the six longest waiting; or, once the first has waited BOT_FILL_MS, everyone here
  // plus bots. The bots are named from the players' ids, so every browser in the group makes the same ones
  const botsIn = list => (!list.length || !BOT_FILL_MS || list.length >= SEATS ? 0 : Math.min(SEATS - list.length, Math.max(0, Math.floor((Date.now() - list[0].at - BOT_FILL_MS) / BOT_STEP_MS) + 1)));
  const botsFor = list => makeBots(list.map(p => p.pid).join(','), list.map(p => p.name), SEATS - list.length, list.reduce((a, p) => a + (p.elo || ELO0), 0) / list.length);   // at the room's level, so a ranked table is a fair one
  function pickGroup(list) {
    if (list.length >= SEATS) return list.slice(0, SEATS);
    if (list.length + botsIn(list) < SEATS) return null;
    return [...list, ...botsFor(list)];
  }
  function cancel() {
    clearTimeout(groupT); clearTimeout(fillT); clearTimeout(seatT); R.fillAt = 0;
    if (lobby) { try { lobby.untrack(); sb.removeChannel(lobby); } catch (e) { /* ignore */ } lobby = null; }
    if (chan) { try { sb.removeChannel(chan); } catch (e) { /* ignore */ } chan = null; }
    if (R.phase === 'queue' || R.phase === 'seating') { R.phase = 'lobby'; myAt = 0; }
    emit('change');
  }

  /* ---- the table */
  function newTable(players, ranked, bots) {
    const sorted = players.slice().sort((a, b) => (a.pid < b.pid ? -1 : 1));
    const id = (bots ? 'b' : 'm') + hash(sorted.map(p => p.pid).join(',') + '|' + (bots ? Date.now() : players.filter(p => !p.bot).reduce((a, p) => Math.min(a, p.at || 0), Infinity)));
    return makeTable(id, players, ranked, bots, pid);
  }
  function seat(group, ranked) {
    if (lobby) { try { lobby.untrack(); sb.removeChannel(lobby); } catch (e) { /* ignore */ } lobby = null; }
    R.phase = 'seating'; R.m = newTable(group, ranked, false); emit('change');
    const m = R.m;
    chan = sb.channel('tl21-t-' + m.id, { config: { broadcast: { self: true }, presence: { key: pid } } });
    chan.on('broadcast', { event: 'go' }, () => { if (m === R.m && m.phase === 'go' && R.phase === 'seating') begin(); });
    chan.on('broadcast', { event: 'rq' }, ({ payload }) => onRq(payload));
    chan.on('broadcast', { event: 'lg' }, ({ payload }) => onEntry(payload));
    chan.on('broadcast', { event: 'sync' }, ({ payload }) => onSync(payload));
    chan.on('broadcast', { event: 'quit' }, ({ payload }) => { if (payload && payload.pid) (m.quit = m.quit || new Set()).add(payload.pid); });
    chan.on('broadcast', { event: 'cl' }, ({ payload }) => onClose(payload));
    chan.on('broadcast', { event: 'bt' }, ({ payload }) => onBet(payload));
    chan.on('broadcast', { event: 'bc' }, ({ payload }) => onBetsClosed(payload));
    chan.on('broadcast', { event: 'need' }, ({ payload }) => { if (!isHost()) return; if (payload.k === 'lg') { if (payload.r === m.round && m.alog && !serverDeck(m)) send('sync', { r: m.round, log: m.alog }); return; } const c = payload.k === 'bc' ? m.bc[payload.r] : m.closed[payload.r]; if (c) send(payload.k === 'bc' ? 'bc' : 'cl', c); });
    chan.on('presence', { event: 'sync' }, () => {
      const here = new Set(); for (const metas of Object.values(chan.presenceState())) for (const p of metas) if (p && p.pid) here.add(p.pid);
      m.present = here; m.seats.forEach(s => { s.away = !s.bot && !here.has(s.pid); });
      if (R.phase === 'seating' && m.seats.every(s => s.bot || here.has(s.pid)) && isHost()) send('go', {});
      emit('change');
    });
    chan.subscribe(st => { if (st === 'SUBSCRIBED') chan.track({ pid }); });
    seatT = setTimeout(() => {                      // somebody never sat down: back in the queue, keeping your place in it
      if (R.m !== m || R.phase !== 'seating') return;
      try { sb.removeChannel(chan); } catch (e) { /* ignore */ } chan = null; R.m = null; R.phase = 'lobby';
      emit('toast', 'A PLAYER WENT MISSING. BACK IN THE QUEUE'); queue(R.kind);
    }, SEAT_WAIT_MS);
  }
  function fillBots(level = 'normal') {
    if (R.phase !== 'lobby' && R.phase !== 'queue' && R.phase !== 'done') return;
    if (R.phase === 'queue') cancel();
    const bots = makeBots(pid + '|' + Date.now(), [getName()], SEATS - 1, BOT_LEVELS[level] || BOT_LEVELS.normal); R.level = level;
    R.kind = 'normal'; R.m = newTable([{ pid, name: getName(), elo: R.rating.r }, ...bots], false, true); R.phase = 'seating';
    begin();
  }
  const send = (ev, payload) => { if (R.m && R.m.bots) setTimeout(() => (ev === 'rq' ? onRq(payload) : ev === 'lg' ? onEntry(payload) : ev === 'cl' ? onClose(payload) : ev === 'bt' ? onBet(payload) : ev === 'bc' ? onBetsClosed(payload) : null), 0); else if (chan) chan.send({ type: 'broadcast', event: ev, payload }); };
  // the host: the lowest player id still at the table (bots never host). At a bot table that is always you
  function isHost() { const m = R.m; if (!m) return false; if (m.bots) return true; const h = m.seats.filter(s => !s.bot && m.present.has(s.pid)).map(s => s.pid).sort()[0]; return h === pid; }

  function begin() {
    const m = R.m; clearTimeout(seatT);
    R.phase = 'match'; m.phase = 'go'; m.goAt = Date.now(); m.startElo = R.rating.r;
    if (m.ranked) { const me = m.seats[m.me], worst = points(m.seats.map(s => s.elo), m.seats.map((s, i) => (i === m.me ? SEATS : 1)))[m.me]; saveElo(m.id, pid, me.name, 0, worst); }   // a ranked table counts as last place until it is played out: walking out of a losing game does not save your rating
    emit('change');
    setTimeout(() => { if (R.m === m) startRound(1); }, GO_MS);
    clearInterval(tick); tick = setInterval(onTick, 200);
  }
  function startRound(r) {
    const m = R.m; if (!m || dead) return;
    openRound(m, r); m.roundAt = m.phaseAt = Date.now();
    m.seats.forEach((s, i) => { s.botDone = s.bot ? m.phaseAt + 800 + Math.floor(rng(m.seed + '|' + r + '|' + i + '|b')() * 3200) : 0; });
    emit('round', { r }); emit('change');
  }
  // the BET part: stakes go round the table; the host calls them closed; then everyone deals
  function sendBet(r, b, pick) { const m = R.m; if (!m || m.round !== r || m.phase !== 'bet' || !m.seats[m.me] || !m.seats[m.me].alive) return; send('bt', { r, pid, b: Math.max(0, Math.min(3, b | 0)), pick: pick && pick.i >= 0 ? { i: pick.i | 0, slot: pick.slot | 0 } : null }); }
  function onBet(p) {
    const m = R.m; if (!m || !p || p.r !== m.round) return;
    const si = m.seats.findIndex(s => s.pid === p.pid); if (si < 0 || !m.seats[si].alive) return;
    (m.bt[p.r] = m.bt[p.r] || {}); if (m.bt[p.r][p.pid] == null) { m.bt[p.r][p.pid] = p.b; (m.pk = m.pk || {})[p.r + '|' + p.pid] = p.pick || null; }
    emit('change'); checkBets();
  }
  const betIn = (m, s) => s.bot ? Date.now() >= s.botDone : (m.bt[m.round] || {})[s.pid] != null;
  function checkBets() {
    const m = R.m; if (!m || m.phase !== 'bet' || m.bc[m.round] || !isHost()) return;
    const waiting = m.seats.filter(s => s.alive && (s.bot ? !betIn(m, s) : m.present.has(s.pid) && !betIn(m, s)));
    if (waiting.length && Date.now() - m.phaseAt < BET_CLOSE_MS) return;
    const bets = {}, picks = {}; m.seats.forEach(s => { if (s.alive && !s.bot) { const b = (m.bt[m.round] || {})[s.pid]; bets[s.pid] = b == null ? null : b; picks[s.pid] = b == null ? null : (m.pk || {})[m.round + '|' + s.pid] || null; } });
    m.bc[m.round] = { r: m.round, bets, picks }; send('bc', m.bc[m.round]);
  }
  // the cards: on the server's deck at a table of people (falls back to the local deck if the server's is not installed)
  const serverDeck = m => !m.bots && !m.local && sb;
  const rpc = (fn, args) => sb.rpc(fn, args).then(({ data, error }) => { if (error) throw error; return data; });
  const missing = e => e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|does not exist/i.test(e.message || ''));
  async function onBetsClosed(p) {
    const m = R.m; if (!m || !p || p.r !== m.round || m.phase !== 'bet') return;
    applyBets(m, p); m.revealed = false; m.revealing = false; m.phase = 'dealing'; m.pending = null; m.buf = {}; m.cnt = {}; m.seqNext = 0; m.shadow = null; m.gapAt = 0; m.closing = false; m.busy = false; m.peekHole = null; m.botHole = {};
    let d = null;
    if (serverDeck(m)) {
      const seats = m.seats.filter(s => s.alive).map(s => s.pid);
      for (let k = 0; k < 4 && !d; k++) {
        try {
          let x; try { x = await rpc('rk_deal2', { p_match: m.id, p_round: p.r, p_seats: seats, p_pid: pid }); } catch (e) { if (!missing(e)) throw e; x = await rpc('rk_deal', { p_match: m.id, p_round: p.r, p_seats: seats }); }   // (rk_deal2 = only your own second card)
          d = { hands: Object.fromEntries(Object.entries(x.hands).map(([q, cs]) => [q, cs.length > 1 ? cs.map(toCard) : [toCard(cs[0]), HIDDEN()]])), bjs: x.bjs || [], up: toCard(x.up), hole: toCard(x.hole), bj: x.bj, left: x.left };
        }
        catch (e) { if (missing(e)) { m.local = true; emit('toast', 'SERVER DECK NOT INSTALLED: LOCAL DECK'); break; } await new Promise(res => setTimeout(res, 600)); }
      }
      if (!d && !m.local) { m.local = true; }       // (the server would not answer: play on with the local deck)
    }
    if (R.m !== m || m.round !== p.r) return;
    if (!d) d = dealLocal(m); else {
      m.deck = null;
      if (!feed || feed.mid !== m.id) {             // the server's log, live (its own channel, so a missing table could never break the main one)
        if (feed) try { sb.removeChannel(feed); } catch (e) { /* ignore */ }
        feed = sb.channel('tl21-log-' + m.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'rk_log', filter: 'match=eq.' + m.id }, ({ new: row }) => onEntry(row));
        feed.mid = m.id; feed.subscribe();
      }
    }
    setDeal(m, d); m.phase = 'play';
    m.phaseAt = Date.now() + (2 * Object.keys(m.hands).length + 3) * 240 + 150;   // the clock (and the bots) start once the cards are out: the screen deals them one by one (blackjack.js DEAL_STEP)
    m.seats.forEach(s => { if (s.bot) s.botNext = m.phaseAt + 1200 + Math.floor(Math.random() * 2600); });
    for (const q of Object.keys(m.early || {})) if (+q === p.r) { (m.early[q] || []).forEach(onEntry); delete m.early[q]; }
    emit('deal', { r: p.r }); emit('change'); checkClose();
  }
  // you act (or the host acts for a bot, or stands someone whose time is up)
  function act(a) {
    const m = R.m; if (!m || m.phase !== 'play' || !m.hands) return;
    const h = m.hands[m.me]; if (!h || h.done || m.pending) return;
    const draw = drawFor_(h, String(a)); if (draw === null) return;
    m.pending = { n: h.acts.length, a: String(a), draw, at: Date.now() };
    request(pid, m.pending.n, m.pending.a, draw);
  }
  function request(who, n, a, draw) {
    const m = R.m;
    if (serverDeck(m)) {                            // the server takes it, draws, logs; we put its answer in straight away (the live feed brings it too)
      return rpc('rk_act', { p_match: m.id, p_round: m.round, p_pid: who, p_n: n, p_a: a, p_draw: draw }).then(x => {
        if (R.m !== m) return;
        if (draw === 'peek' && x.hole != null) { if (who === pid) m.peekHole = toCard(x.hole); else m.botHole[who] = toCard(x.hole); }
        onEntry({ round: m.round, seq: x.seq, pid: who, a, draw, card: x.card, extra: x.extra, answer: true });   // (the server's own answer: never skipped)
      }, e => { console.warn('rk_act', e && e.message); });
    }
    send('rq', { r: m.round, pid: who, n, a, draw });
  }
  function onRq(p) {                                // LOCAL deck, the host: draw the card, put it on the end of the log
    const m = R.m; if (!m || !p || !isHost() || p.r !== m.round || m.phase !== 'play' || m.closed[m.round] || serverDeck(m)) return;
    const i = m.seats.findIndex(s => s.pid === p.pid); if (i < 0 || !m.hands[i]) return;
    if (p.n !== (m.cnt[p.pid] || 0) || !/^[HS012]$/.test(p.a)) return;   // a resend of one already in the log, or nonsense
    m.cnt[p.pid] = p.n + 1;
    if (!m.shadow || (m.seqNext || 0) === m.alog.length) m.shadow = m.deck.slice();   // a copy, so draws queued before they echo back never repeat a card
    const c = localPick(m, p.draw, m.shadow);
    if (c) { m.shadow.splice(m.shadow.lastIndexOf(c), 1); if (!m.shadow.length) m.shadow = deckFor(m.seed, m.round, (m.deckN || 0) + 1); }
    let extra = null;
    if (p.draw === 'd') { const d = m.dealer.slice(); d[1] = m.hole; d.push(c); if (handTotal(d).total > 21) extra = { bust: true, hole: { r: m.hole.r, s: m.hole.s } }; }
    if (p.draw === 'peek' && p.pid !== pid) m.botHole[p.pid] = m.hole;
    send('lg', { round: m.round, seq: m.seqNext++, pid: p.pid, a: p.a, draw: p.draw, card: c ? { r: c.r, s: c.s } : null, extra });
  }
  // every entry, from the server's feed, the server's answer, or the host: applied strictly in order
  function onEntry(e) {
    const m = R.m; if (!m || !e) return;
    const r = e.round != null ? e.round : e.r;
    if (r !== m.round) return;
    if (m.phase === 'dealing' || m.phase === 'bet') { (m.early = m.early || {})[r] = (m.early[r] || []).concat([e]); return; }   // came before our own deal finished (or before the close of betting reached us): keep it
    if (m.phase !== 'play' || e.seq < m.alog.length) return;
    if (serverDeck(m) && !e.answer && e.card == null && /^p[+-]?$/.test(e.draw || '') && (e.pid === pid || (isHost() && /^bot:/.test(e.pid)))) return;   // our own CARD draw (p, p+, p-; not peek): the server's answer brings it with the card
    const card = e.card == null ? null : typeof e.card === 'number' ? toCard(e.card) : e.card;
    const extra = e.extra && e.extra.hole != null && typeof e.extra.hole === 'number' ? { ...e.extra, hole: toCard(e.extra.hole) } : e.extra || null;
    m.buf[e.seq] = { seq: e.seq, pid: e.pid, a: e.a, draw: e.draw, card, extra };
    while (m.buf[m.alog.length]) {
      const x = m.buf[m.alog.length]; delete m.buf[x.seq];
      if (x.pid !== 'D') m.cnt[x.pid] = Math.max(m.cnt[x.pid] || 0, m.alog.filter(y => y.pid === x.pid).length + 1);
      const ev = applyEntry(m, x);
      if (!serverDeck(m)) m.seqNext = Math.max(m.seqNext || 0, m.alog.length);
      if (x.pid === pid) m.pending = null;
      if (ev) emit('act', ev);
    }
    m.gapAt = Object.keys(m.buf).length ? m.gapAt || Date.now() : 0;
    emit('change'); checkClose(); tryFinish();
  }
  function onSync(p) {                              // LOCAL deck: a full copy of the log from the host
    const m = R.m; if (!m || !p || p.r !== m.round || m.phase !== 'play' || !Array.isArray(p.log) || p.log.length < m.alog.length) return;
    replayRound(m, p.log); m.buf = {}; m.gapAt = 0; m.seqNext = m.alog.length; m.shadow = null; m.cnt = {}; m.alog.forEach(e => { if (e.pid !== 'D') m.cnt[e.pid] = (m.cnt[e.pid] || 0) + 1; });
    if (m.pending && ((m.hands[m.me] || {}).acts || '').length > m.pending.n) m.pending = null;
    emit('act', { i: -1 }); emit('change'); tryFinish();
  }
  async function fetchLog() {                       // SERVER deck: anything the live feed dropped, straight from the log
    const m = R.m; if (!m || m.fetching) return; m.fetching = true;
    try {
      const { data, error } = await sb.from('rk_log').select('round,seq,pid,a,draw,card,extra').eq('match', m.id).eq('round', m.round).gte('seq', m.alog.length).order('seq');
      if (!error && R.m === m) data.forEach(onEntry);
    } catch (e) { /* try again next tick */ }
    m.fetching = false;
  }
  const moved = (m, s) => m.phase === 'bet' ? betIn(m, s) : m.hands && m.hands[m.seats.indexOf(s)] ? m.hands[m.seats.indexOf(s)].done : true;
  R.moved = s => R.m ? moved(R.m, s) : false;
  // the host: once every hand is finished, the dealer plays (on the server, or from the local deck), then the close
  async function checkClose() {
    const m = R.m; if (!m || m.phase !== 'play' || m.closing || !isHost() || !allDone(m) || Object.keys(m.buf).length) return;
    if (!serverDeck(m) && (m.seqNext || 0) !== m.alog.length) return;
    m.closing = true;
    if (serverDeck(m)) {
      try { const x = await rpc('rk_dealer', { p_match: m.id, p_round: m.round }); if (R.m === m) send('cl', { r: m.round, n: x.n, quit: [...(m.quit || [])] }); }
      catch (e) { m.closing = false; }
    } else {
      for (const [q, a, draw, c] of localDealerEntries(m)) send('lg', { round: m.round, seq: m.seqNext++, pid: q, a, draw, card: c ? { r: c.r, s: c.s } : null, extra: null });
      send('cl', { r: m.round, n: m.seqNext, quit: [...(m.quit || [])] });
    }
  }
  function onClose(p) { const m = R.m; if (!m || !p || p.r !== m.round || m.applied[p.r]) return; m.closed[p.r] = p; tryFinish(); }
  function tryFinish() {                            // the close has come and the whole log is in: settle, show, next round
    const m = R.m; if (!m || m.phase !== 'play' || m.applied[m.round]) return;
    const c = m.closed[m.round]; if (!c || m.alog.length < c.n) { if (c && serverDeck(m)) fetchLog(); else if (c && Date.now() - (m.needAt || 0) > 1500) { m.needAt = Date.now(); send('need', { r: m.round, k: 'lg' }); } return; }
    if (serverDeck(m) && !m.revealed) {             // the hidden cards come out only now
      if (m.revealing) return; m.revealing = true;
      rpc('rk_reveal', { p_match: m.id, p_round: m.round }).then(x => {
        if (R.m !== m) return;
        const drawn = x && x.drawn ? x.drawn : x;
        if (x && x.hands) m.dealRes = { ...m.dealRes, hands: Object.fromEntries(Object.entries(x.hands).map(([q, cs]) => [q, cs.map(toCard)])) };   // everyone's starting two, now the round is over
        const log = m.alog.map(e => ({ ...e, card: e.card || (drawn && drawn[e.seq] != null ? toCard(drawn[e.seq]) : null) }));
        replayRound(m, log); m.revealed = true; m.revealing = false; tryFinish();
      }, e => { m.revealing = false; if (missing(e)) { m.revealed = true; tryFinish(); } });   // (an older server put every card in the log already)
      return;
    }
    const r = m.round; settleRound(m, c.quit || []); m.revealAt = Date.now();
    if (m.outNow.includes(m.me)) rateMe(m.seats[m.me].place);
    emit('reveal', { r, out: m.outNow }); emit('change');
    setTimeout(() => { if (R.m !== m || dead) return; if (m.winner >= 0) finishMatch(); else startRound(r + 1); }, REVEAL_MS + dealerShowMs(m.dealer.length));   // (longer when the dealer draws more)
  }
  function hostTick() {                             // bots take their turns; the clock stands whoever has not finished
    const m = R.m; if (!m || m.phase !== 'play' || !isHost() || m.closing) return;
    if (m.busy && Date.now() - (m.busyAt || 0) < 5000) return;   // one request at a time (a request with no answer in 5 s is given up)
    if (!serverDeck(m) && (m.seqNext || 0) !== m.alog.length) return;   // wait for the last draw to come back round first
    const now = Date.now(), late = now - m.phaseAt >= CLOSE_MS;
    for (const [k, h] of Object.entries(m.hands)) {
      const i = +k, s = m.seats[i]; if (h.done) continue;
      let a = null;
      if (s.bot) { if (now >= s.botNext) { a = botAct(m, i); s.botNext = now + 700 + Math.floor(Math.random() * 1700); } }
      else if (late || !m.present.has(s.pid)) a = 'S';
      if (a == null) continue;
      const draw = drawFor_(h, a) || 'none';
      m.busy = true; m.busyAt = Date.now(); const done = () => { m.busy = false; };
      const pr = request(s.pid, h.acts.length, a, draw); if (pr && pr.then) pr.then(done, done); else done();
      return;
    }
  }
  // RANKED: your rating is settled the moment your place is known (out, or the winner), or when you leave. Your points
  // depend only on your own place and the room's ratings, so nobody has to wait for the end of the table
  function rateMe(place) {
    const m = R.m; if (!m || !m.ranked || m.rated || !place) return;
    const me = m.seats[m.me], r = points(m.seats.map(s => s.elo), m.seats.map((s, i) => (i === m.me ? place : 1)))[m.me];
    m.rated = true; m.myElo = r; m.myPlace = place; saveElo(m.id, pid, me.name, place, r); R.rating = { r, n: (R.rating.n || 0) + 1 };
    emit('rated', { r, d: r - me.elo, place });
  }
  function finishMatch() {
    const m = R.m; m.phase = 'done'; R.phase = 'done'; clearInterval(tick); myAt = 0;
    rateMe(m.seats[m.me].place);
    emit('end', { place: m.seats[m.me].place }); emit('change');
    if (chan) setTimeout(() => { if (R.phase === 'done' && chan) { try { sb.removeChannel(chan); } catch (e) { /* ignore */ } chan = null; } }, 4000);
  }
  function onTick() {
    const m = R.m; if (!m || dead) return;
    if (m.phase === 'bet') {
      checkBets();
      if (!m.bots && Date.now() - m.phaseAt > BET_CLOSE_MS + 6000 && Date.now() - (m.needAt || 0) > 4000) { m.needAt = Date.now(); send('need', { r: m.round, k: 'bc' }); }
      emit('change');
    } else if (m.phase === 'play') {
      hostTick(); checkClose(); tryFinish();
      if (m.pending && Date.now() - m.pending.at > 2000) { m.pending.at = Date.now(); request(pid, m.pending.n, m.pending.a, m.pending.draw); }   // no answer: ask again (the server and the host both ignore a repeat)
      if (!m.bots && m.gapAt && Date.now() - m.gapAt > 1200 && Date.now() - (m.needAt || 0) > 2000) { m.needAt = Date.now(); if (serverDeck(m)) fetchLog(); else send('need', { r: m.round, k: 'lg' }); }
      if (!m.bots && Date.now() - m.phaseAt > CLOSE_MS + 6000 && Date.now() - (m.needAt || 0) > 4000) { m.needAt = Date.now(); if (serverDeck(m)) fetchLog(); send('need', { r: m.round }); }   // the close never came: ask again
      emit('change');
    }
  }
  function leave() {
    const m = R.m;
    if (m && R.phase === 'match' && m.seats[m.me] && m.seats[m.me].alive && m.phase !== 'done') {
      rateMe(m.seats.filter(s => s.alive).length);   // leaving = out now, in the worst place still open
      if (chan) try { chan.send({ type: 'broadcast', event: 'quit', payload: { pid } }); } catch (e) { /* ignore */ }
    }
    if (chan) { try { sb.removeChannel(chan); } catch (e) { /* ignore */ } chan = null; }
    if (feed) { try { sb.removeChannel(feed); } catch (e) { /* ignore */ } feed = null; }
    clearInterval(tick); R.m = null; R.phase = 'lobby'; myAt = 0;
    if (m && m.phase !== 'done' && !m.bots) emit('toast', 'YOU LEFT THE TABLE');
    emit('change');
  }
  function destroy() { dead = true; clearTimeout(groupT); clearTimeout(fillT); clearTimeout(seatT); clearInterval(tick); try { if (lobby) sb.removeChannel(lobby); if (chan) sb.removeChannel(chan); } catch (e) { /* ignore */ } if (feed) try { sb.removeChannel(feed); } catch (e) { /* ignore */ } lobby = chan = feed = null; }
  return R;
}
