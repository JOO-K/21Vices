// 21 VICES (born LUCKY SLAY 21, briefly DARK MARK) - the card table at the Tavernlucky: blackjack in the world the
// court cards come from (late-medieval Europe: oak, brass, baize, parchment), still seen through the CRT.
// Self-contained: one 320x240 canvas, own bitmap font, WebAudio bleeps. Fake money only.
// The DAILY build of the Slayyyter room's machine (spindeck_website_proto/exp/slay3d/src/arcade-blackjack.js):
// same game, but the cards come from the day. Attempt N of a day deals the same shoe, the same upgrade offers and
// the same prizes to everyone (seed = day | game | attempt), the board is today's only, and each hand is logged
// in daily.js so the page can show today's best, attempts and streak.
// LAYOUT (12-21 evening): sign board with a vine border and HOW TO PLAY / sound (y 8-43); a strip that runs the crier's
// ticker until you bet and then shows the HIGH SCORE large (44-59); the table (61-182, x 8-215) and a wider side post
// (217-311: COIN, BET, the three upgrades); the counter with the buttons (184-230). DY is how far the table moved down.
// UPGRADES are three CARDS in the side post: the dealer (dealer draws), a 7 under a greater-or-equal sign, a 7 under a
// less-or-equal sign, each with its words underneath in a 3x5 letter. (They were ALE / PIPE / AXE "vices" for an hour on
// 12-21; Eric meant the vices for the playing cards, so those three now make the crest on the card BACK.)
// You start every attempt holding one of each, and every second hand you are handed one more: which one is the
// day's own sequence (the same for everyone, every attempt), announced as the next hand opens.

import { top, submit, clean } from './scores.js';
import * as Daily from './daily.js';
import { ACTS, ABILITY, ROUNDS as C_ROUNDS, FACES, FACE_PAL, settleFoe, fightOver, oppTurn, oppBet, ABILITY_CARD, ONE, betterOf } from './campaign.js';
import { createRoyale, myPid, dealerShowMs, DEALER_FLIP_MS, DEALER_STEP_MS, TURN_MS, BET_MS, CUT_EVERY, SEATS, FILL_MS } from './royale.js';

export const title = 'BLACKJACK';

const W = 320, H = 240;
const STORE = 'tl:vbest';                        // (was tl:bjbest, which held hundredths)
// THE SHAPE OF A GAME (12-23). An upgrade after every hand let people bet 1/8 for ever and never lose to the dealer.
// What is ON: upgrades are EARNED BY STAKING. A meter fills by the share of your coin you put down (1/8 a hand = an
// offer about every eight hands; Double or Nothing = one every hand); a full meter = the pick-one-of-three offer.
// What is built but OFF (Eric: "by meter for now, and min bet is always 1/8"): a fixed-length game scored on the coin
// you finish with (set HANDS to 21), and a rising minimum bet with a Double-or-Nothing last hand (set RISE_AT to 15,
// needs HANDS). With both 0 the game is as before: it runs until you are broke and the score is the most you held.
// 12-23 later (Eric: "max hands 21"): the CAP IS ON for Daily and Practice, because small bets kept a player alive for
// hundreds of hands and that is what fed upgrade farming. Infinite has no cap. The score is the MOST you held
// (SCORE_END false; true = score the coin you finish with instead). RISE_AT stays off.
// 12-23 latest (Eric): Daily and Practice KEEP the 21 hands (it stops early grinding on 1/8 while you are still
// under 1,000); Infinite has no cap. All three modes also have the meter getting dearer as you get richer (barsFor, below).
export const HANDS = 21, RISE_AT = 0, SCORE_END = false;   // Eric: the score is the HIGHEST you got to; the cap only stops endless spamming
const NAMEKEY = 'tl:name';
const GAME = 'vices';                            // the id for daily stats and the board (was 'blackjack' while money had cents)
const START_BANK = 100;                        // 12-22: money is whole coins now, no hundredths; you start with 100
export const FRACS = [1 / 8, 1 / 4, 1 / 2, 1];   // 12-22: 1/3 is gone
const FRAC_LABEL = ['1/8', '1/4', '1/2'];

/* ------------------------------------------------------------------ pure rules */

export function handTotal(cards) {
  let t = 0, aces = 0;
  for (const c of cards) {
    if (c.r === 1) { aces++; t += 11; } else t += c.v || Math.max(1, (c.r > 10 ? 10 : c.r) - (c.m || 0));   // c.v: a RATIONS card   // c.m: the rat's CLAW took that much off (campaign)
  }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { total: t, soft: aces > 0 };
}
export function isBlackjack(cards) { return cards.length === 2 && handTotal(cards).total === 21; }
export function dealerHits(cards) { return handTotal(cards).total < 17; }   // stands on all 17s
export function betFor(bank, i) {
  if (bank <= 0) return 0;
  return Math.min(bank, Math.max(1, Math.round(bank * FRACS[i])));
}
// net = change to bankroll relative to before the bet was placed (cents)
export function settle(player, dealer, bet) {
  const p = handTotal(player).total, d = handTotal(dealer).total;
  const pb = isBlackjack(player), db = isBlackjack(dealer);
  if (p > 21) return { outcome: 'bust', net: -bet };
  if (pb && db) return { outcome: 'push', net: 0 };
  if (pb) return { outcome: 'blackjack', net: Math.round(bet * 1.5) };
  if (db) return { outcome: 'lose', net: -bet };
  if (d > 21 || p > d) return { outcome: 'win', net: bet };
  if (p < d) return { outcome: 'lose', net: -bet };
  return { outcome: 'push', net: 0 };
}
export function makeShoe(decks = 6, rnd = Math.random) {
  const shoe = [];
  for (let k = 0; k < decks; k++) for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) shoe.push({ r, s });
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = shoe[i]; shoe[i] = shoe[j]; shoe[j] = tmp;
  }
  return shoe;
}
// --- upgrades ---
// UPGRADES, 12-22 (evening): you hold at most THREE, one to a slot, never two stacked. You start an attempt with the
// classic three; after EVERY hand the house offers three (drawn from all six kinds) and you may take one. If your three
// slots are full you must give one up to take it, so there is a reason to spend them. In the daily game the offers come
// from the date and the hand number, so everyone is offered the same three at the same moment; in practice they are random.
export const UPGRADES = ['dealer', 'high', 'low', 'peek', 'swap', 'shield'];   // every kind there is in the offers
export const EPICS = ['parley'];                      // 12-22 (Eric): EPIC upgrades, sold only in the campaign's shop
const ALL_UPS = [...UPGRADES, ...EPICS];
export const START = ['dealer', 'high', 'peek'];   // 12-21 (Eric): Daily and Practice sit down with Dealer Draws, 7 or Higher and Peek       // what you sit down with: three commons (12-23: Dealer Draws is rare now, so it is no longer handed out)
export const MAX_TOKENS = 3;                          // how many you can hold
export const MAX_EACH = 9;                            // the most you can hold of one kind
export const EARN_EVERY = 0;                          // 12-22: upgrades are no longer earned in play (see dayRules)
export const startInv = () => ({ dealer: 1, high: 1, low: 1 });
// THE DAY'S CONDITIONS (12-22). Everything that differs from one day to the next comes from the date, so everyone who
// sits down on a given day plays under exactly the same conditions:
//   - the CARDS: attempt N of the day is dealt from the same shuffled shoe for everyone (seed = day | game | N), so the
//     dealer's cards and your own are the same as everyone else's for as long as you make the same choices;
//   - the UPGRADES: a fixed handful for the day (3 to 6 in all, at most 3 of a kind, some days none of one kind).
//     Every attempt starts with that handful; none are earned during play any more.
// To set a day by hand, put it in SPECIAL; anything not listed is drawn from the date.
const SPECIAL = {
  // '2026-12-25': { dealer: 3, high: 0, low: 3 },
};
export function dayRules(day) {
  if (SPECIAL[day]) return { dealer: 0, high: 0, low: 0, ...SPECIAL[day] };
  const r = Daily.rng(day + '|vices|rules'), inv = { dealer: 0, high: 0, low: 0 }, total = 3 + Math.floor(r() * 4);
  for (let got = 0, tries = 0; got < total && tries < 60; tries++) { const tp = UPGRADES[Math.floor(r() * UPGRADES.length) % UPGRADES.length]; if (inv[tp] < 3) { inv[tp]++; got++; } }
  return inv;
}
export const isLow = c => c.r <= 7;            // A,2..7
export const isHigh = c => c.r >= 7;           // 7..K
// take the first card (from the top of the shoe = end of the array) that matches; null if none
export function drawMatching(shoe, pred) {
  for (let i = shoe.length - 1; i >= 0; i--) if (pred(shoe[i])) return shoe.splice(i, 1)[0];
  return null;
}
// the player's next card: an armed LOW/HIGH token pulls the first matching card out of the shoe
export function drawFor(shoe, armed) {
  return (armed === 'low' && drawMatching(shoe, isLow)) || (armed === 'high' && drawMatching(shoe, isHigh)) || shoe.pop();
}
// DEALER DRAWS: the dealer takes the top card now. bust = dealer's real total (hole card included) is over 21
export function forceDealer(dealer, shoe) {
  const card = shoe.pop();
  dealer.push(card);
  return { card, bust: handTotal(dealer).total > 21 };
}
// one more of a random card. full = you already hold nine of that kind, so nothing was added
export function grantToken(inv, rnd = Math.random) {
  const got = UPGRADES[Math.floor(rnd() * UPGRADES.length) % UPGRADES.length];
  if (inv[got] >= MAX_EACH) return { got, full: true };
  inv[got] = (inv[got] || 0) + 1;
  return { got, full: false };
}
// a sum of coins: written out in full with commas up to 99,999; from 100,000 in thousands (100K, 115.25K); then 1M,
// 1.23M ... Two decimals at most, never rounded up
export function short(c) {
  c = Math.max(0, Math.floor(c));
  if (c < 100000) return String(c).replace(/\B(?=(\d{3})+$)/g, ',');
  const [div, unit] = c < 1e6 ? [1e3, 'K'] : c < 1e9 ? [1e6, 'M'] : [1e9, 'B'];
  return String(Math.floor(c / (div / 100)) / 100) + unit;         // whole-number division first: 115,000 must be 115K, not 114.99K
}
export function fmt(c) { return '$' + short(c); }

/* ------------------------------------------------------------------ bitmap font (5x7) */

const FONT = {
  ' ': [0, 0, 0, 0, 0, 0, 0],
  A: [0x0E, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11], B: [0x1E, 0x11, 0x11, 0x1E, 0x11, 0x11, 0x1E],
  C: [0x0E, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0E], D: [0x1E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1E],
  E: [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x1F], F: [0x1F, 0x10, 0x10, 0x1E, 0x10, 0x10, 0x10],
  G: [0x0E, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0F], H: [0x11, 0x11, 0x11, 0x1F, 0x11, 0x11, 0x11],
  I: [0x0E, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0E], J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0C],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11], L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1F],
  M: [0x11, 0x1B, 0x15, 0x15, 0x11, 0x11, 0x11], N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0E, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E], P: [0x1E, 0x11, 0x11, 0x1E, 0x10, 0x10, 0x10],
  Q: [0x0E, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0D], R: [0x1E, 0x11, 0x11, 0x1E, 0x14, 0x12, 0x11],
  S: [0x0F, 0x10, 0x10, 0x0E, 0x01, 0x01, 0x1E], T: [0x1F, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0E], V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0A, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1B, 0x11], X: [0x11, 0x11, 0x0A, 0x04, 0x0A, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0A, 0x04, 0x04, 0x04, 0x04], Z: [0x1F, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1F],
  0: [0x0E, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0E], 1: [0x04, 0x0C, 0x04, 0x04, 0x04, 0x04, 0x0E],
  2: [0x0E, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1F], 3: [0x1F, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0E],
  4: [0x02, 0x06, 0x0A, 0x12, 0x1F, 0x02, 0x02], 5: [0x1F, 0x10, 0x1E, 0x01, 0x01, 0x11, 0x0E],
  6: [0x06, 0x08, 0x10, 0x1E, 0x11, 0x11, 0x0E], 7: [0x1F, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  8: [0x0E, 0x11, 0x11, 0x0E, 0x11, 0x11, 0x0E], 9: [0x0E, 0x11, 0x11, 0x0F, 0x01, 0x02, 0x0C],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04], '$': [0x04, 0x0F, 0x14, 0x0E, 0x05, 0x1E, 0x04],
  '.': [0, 0, 0, 0, 0, 0x0C, 0x0C], ',': [0, 0, 0, 0, 0x0C, 0x04, 0x08],
  '-': [0, 0, 0, 0x1F, 0, 0, 0], '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  ':': [0, 0x0C, 0x0C, 0, 0x0C, 0x0C, 0], "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '?': [0x0E, 0x11, 0x01, 0x02, 0x04, 0x00, 0x04], '+': [0, 0x04, 0x04, 0x1F, 0x04, 0x04, 0],
  '%': [0x18, 0x19, 0x02, 0x04, 0x08, 0x13, 0x03], '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08], '*': [0, 0x04, 0x15, 0x0E, 0x15, 0x04, 0],
  '=': [0, 0, 0x1F, 0, 0x1F, 0, 0], '<': [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
  '>': [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
  /* ^ = up arrow, ~ = down arrow */ '^': [0x04, 0x0E, 0x15, 0x04, 0x04, 0x04, 0x04], '~': [0x04, 0x04, 0x04, 0x04, 0x15, 0x0E, 0x04],
  '#': [0x0A, 0x0A, 0x1F, 0x0A, 0x1F, 0x0A, 0x0A],
  /* } = greater than or equal, { = less than or equal */ '}': [0x10, 0x0C, 0x02, 0x0C, 0x10, 0, 0x1F], '{': [0x01, 0x06, 0x08, 0x06, 0x01, 0, 0x1F],
};
// 7x7 suits: heart, diamond, club, spade
const SUITS = [
  [0x36, 0x7F, 0x7F, 0x7F, 0x3E, 0x1C, 0x08],
  [0x08, 0x1C, 0x3E, 0x7F, 0x3E, 0x1C, 0x08],
  [0x1C, 0x1C, 0x7F, 0x7F, 0x6B, 0x08, 0x1C],
  [0x08, 0x1C, 0x3E, 0x7F, 0x7F, 0x6B, 0x1C],
];
const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const TICK = 'HEAR YE!! COIN FOR THE BOLD *** THE HOUSE STANDS ON 17 *** FORTUNE FAVOURS THE FOOLISH *** ' +
  'KINGS, QUEENS AND KNAVES ALL WELCOME *** NO BLADES AT THE TABLE *** ' +
  'DOUBLE OR NOTHING = DOUBLE THE FUN!! *** ALE IS EXTRA *** ';

/* ------------------------------------------------------------------ module state */

let host = null, opts = {}, cv = null, g = null, bg = null, raf = 0, lastFrame = 0, now = 0;
let queue = [];
let ac = null, master = null, muted = false;
let spr = {};            // logo coin sprites by size
let stamp = null;
let lights = [];
let running = false;

let state, bank, bet, best, hands, shoe, player, dealer, hole, outcome, lastNet, lastBet;
let inv, armed, offer, runBest, runHands, idleAt, wasAttract;
let nm, ns, board, boardAt, myRow, myRank, scoresAt, asyncId = 0, timers = [];
let tagSpr = null;                                    // "Daily" / "Practice", tilted beside the name
let vineSpr = null;                                   // the living vines over the name
let log = [], crowd = null, crowdReal = false, overAt = 0, scroll = 0, dragY = null, todayBest = 0;   // this attempt's hands; today's other scores; the results screen
let rules = { dealer: 1, high: 1, low: 1 };           // (dayRules: not used while upgrades are drafted)
let slots = [null, null, null], peeked = false, shielded = false;   // the three you hold; this hand's Peek and Shield
let offers = [], offerSel = 0, draftRow = 0, pickTp = null, slotSel = 0;   // the three on offer; where the keys are; the one being placed
// ROYALE (12-21, see royale.js): six at one table, last one standing. rz = the table / queue controller; dshoe = this
// round's dealer cards (in Royale the dealer has his own shoe, the same for every seat); racts = what you chose this hand
let royale = false, rz = null, dshoe = null, racts = '', rbet = 0, rWarned = false, rPick = null;   // rPick = the upgrade you took this round ({ i, slot }), sent with your bet
let practice = false, seedStr = '';
let hoverTrick = -1, shopHover = -1;                                   // which of the foe's tricks the pointer is on (its description shows)
let campaign = false, cz = null, faceSpr = {}, foeCardSpr = {}, campName = '', campSpr = null, foeHand = [], foeHand2 = [], foeIdx = 0, foeHole = true;   // CAMPAIGN (campaign.js): the run; the foes' faces; the foe's name in the strip                   // practice = random cards, nothing counts toward the day
let meter = 0;                                        // how far toward the next upgrade offer (1 = an offer is due)
// the smallest bet button allowed on the hand about to be played: 0 = any, 1 = 1/4 and up, 3 = Double or Nothing only
const cap = () => infinite ? 0 : HANDS;                // how many hands this game runs (0 = no end)
const handNo = () => runHands + 1, minIdx = () => RISE_AT && cap() && handNo() >= cap() ? 3 : RISE_AT && handNo() >= RISE_AT ? 1 : 0;
// INFINITE MODE (12-23): no end and no reset. Your coin is in two places: on the TABLE (what you bet from) and in your
// STASH (safe, saved on this device, and what the leaderboard ranks). Between hands you may CASH OUT part of the table
// into the stash, or DEPOSIT from the stash onto the table (the side panel's buttons, or a press on the COIN box).
// Lose everything on the table and you deposit again; lose the stash too and the house stakes you a fresh 100.
// The controls live on a second small canvas (the "side panel", AX_W x AX_H) that the page shows through its own tube.
let infinite = false, stash = 0, ax = null, axHost = null, lbOpen = false, axSel = -1;
const AX_W = 180, AX_H = 154, INF_KEY = 'tl:infinite';
let crtOn = true;                                     // whether the page is showing the picture through the tube (the CRT button)
let focusUp = -1;                                     // which upgrade the arrow keys are on; -1 = the buttons have the keys
let marq = null, hiSpr = null, hiStr = '';            // the strip in a serif face: the ticker (three colours) and the high-score line
let labelSpr = null, hoverUp = -1;                    // DEALER / YOU in blackletter; which vice the pointer is on
let startSpr = null;                                  // START DAILY / CHALLENGE in the blackletter (buildTitle)
let backSpr = null, titleSpr = null, helpOn = false;   // the card back, the blackletter title, the how-to-play notice
let upRnd = Math.random, pending = false, popKind = null, popAt = 0, cardSpr = {};   // the day's upgrade sequence, the card owed, the one being announced
let rnd = Math.random, day = '', runNo = 0, runLive = false;   // the day's dice, and whether this attempt has been spent
let sel, pressI, pressT, resultAt, brokeAt, toastMsg, toastEnd, shakeEnd, flashAt, flashKind, coins, creditBlink;

/* ------------------------------------------------------------------ drawing helpers */

function R(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); }
function text(s, x, y, col, sx = 1, sy = 1) {
  s = String(s).toUpperCase();
  g.fillStyle = col;
  for (let i = 0; i < s.length; i++, x += 6 * sx) {
    if (x > W || x + 6 * sx < 0) continue;
    if (s[i] === '$') {                             // a silver piece; a little smaller than tall letters, a gap after it
      const d = coinD(sy);
      if (!noCoin && coinG[7]) g.drawImage(coinG[d] || coinG[16], x, y + Math.floor((7 * sy - d) / 2), d, d);
      x += d + coinGap(sy) - 6 * sx; g.fillStyle = col; continue;
    }
    const gl = FONT[s[i]] || FONT['?'];
    for (let r = 0; r < 7; r++) {
      const row = gl[r];
      if (!row) continue;
      for (let c = 0; c < 5; c++) if (row & (16 >> c)) g.fillRect(x + c * sx, y + r * sy, sx, sy);
    }
  }
}
const MINI = {                                      // [width, five rows]; mostly 3 wide, a few narrower or wider
  A: [3, 2, 5, 7, 5, 5], B: [3, 6, 5, 6, 5, 6], C: [3, 3, 4, 4, 4, 3], D: [3, 6, 5, 5, 5, 6], E: [2, 3, 2, 3, 2, 3], F: [3, 7, 4, 6, 4, 4], G: [3, 3, 4, 5, 5, 3], H: [3, 5, 5, 7, 5, 5], I: [1, 1, 1, 1, 1, 1],
  J: [3, 1, 1, 1, 5, 2], K: [3, 5, 5, 6, 5, 5], L: [2, 2, 2, 2, 2, 3], M: [5, 17, 27, 21, 17, 17], N: [4, 9, 13, 11, 9, 9], O: [3, 7, 5, 5, 5, 7], P: [3, 6, 5, 6, 4, 4], Q: [3, 2, 5, 5, 7, 3], R: [3, 6, 5, 6, 5, 5],
  S: [3, 3, 4, 2, 1, 6], T: [3, 7, 2, 2, 2, 2], U: [3, 5, 5, 5, 5, 7], V: [3, 5, 5, 5, 5, 2], W: [3, 5, 5, 5, 7, 5], X: [3, 5, 5, 2, 5, 5], Y: [3, 5, 5, 2, 2, 2], Z: [3, 7, 1, 2, 4, 7],
  0: [3, 7, 5, 5, 5, 7], 1: [2, 1, 3, 1, 1, 1], 2: [3, 6, 1, 2, 4, 7], 3: [3, 6, 1, 2, 1, 6], 4: [3, 5, 5, 7, 1, 1], 5: [3, 7, 4, 6, 1, 6], 6: [3, 3, 4, 6, 5, 2], 7: [3, 7, 1, 2, 2, 2], 8: [3, 2, 5, 2, 5, 2], 9: [3, 2, 5, 3, 1, 6],
  '%': [3, 5, 1, 2, 4, 5], '+': [3, 0, 2, 7, 2, 0], '-': [3, 0, 0, 7, 0, 0], "'": [1, 1, 1, 0, 0, 0], ',': [1, 0, 0, 0, 1, 1], '.': [1, 0, 0, 0, 0, 1], ':': [1, 0, 1, 0, 1, 0], '!': [1, 1, 1, 1, 0, 1], '(': [2, 1, 2, 2, 2, 1], ')': [2, 2, 1, 1, 1, 2], ' ': [2, 0, 0, 0, 0, 0] };
const miniW = str => { let w = -1; for (const ch of String(str)) w += (MINI[ch] || MINI[' '])[0] + 1; return w; };
// at: 0 = centred on x (the default), -1 = starting at x, 1 = ending at x
function mini(str, x0, y, col, at = 0) {
  str = String(str).toUpperCase(); const w = miniW(str);
  g.fillStyle = col; let x = Math.round(at === 0 ? x0 - w / 2 : at < 0 ? x0 : x0 - w);
  for (const ch of str) { const gl = MINI[ch] || MINI[' ']; for (let r = 0; r < 5; r++) for (let c = 0; c < gl[0]; c++) if (gl[r + 1] & (1 << (gl[0] - 1 - c))) g.fillRect(x + c, y + r, 1, 1); x += gl[0] + 1; }
}
let coinG = {}, noCoin = false;                     // the text coin at 7 and 14 pixels; noCoin = this pass is only a drop shadow
const coinD = sy => sy <= 1 ? 7 : Math.round(7 * sy * .72), coinGap = sy => sy <= 1 ? 2 : 4;
function tw(s, sx = 1, sy = sx) { s = String(s); return s.length * 6 * sx - sx + (s.split('$').length - 1) * (coinD(sy) + coinGap(sy) - 6 * sx); }
function textS(s, x, y, col, sh, sx = 1, sy = 1) { noCoin = true; text(s, x + sx, y + sx, sh, sx, sy); noCoin = false; text(s, x, y, col, sx, sy); }
function textC(s, cx, y, col, sx = 1, sy = 1, sh) {
  const x = Math.round(cx - tw(s, sx, sy) / 2);
  if (sh) textS(s, x, y, col, sh, sx, sy); else text(s, x, y, col, sx, sy);
}
function suit(i, x, y, col, k = 1) {
  g.fillStyle = col;
  const gl = SUITS[i];
  for (let r = 0; r < 7; r++) for (let c = 0; c < 7; c++) if (gl[r] & (64 >> c)) g.fillRect(x + c * k, y + r * k, k, k);
}
function fit(c, max) { return fmt(c); }           // sums are always short now (see short()), so nothing needs cutting to fit
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function withCtx(c, fn) { const old = g; g = c.getContext('2d'); g.imageSmoothingEnabled = false; fn(g); g = old; }

/* ------------------------------------------------------------------ static art */

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const GILT = { stem: '#c9a13a', under: '#8a6218', leaf: '#e6c35a', hi: '#fff3c4', lo: '#b8862a', berry: ['#c8322c', '#8c1010', '#a8322c'] };
const LIVE = { stem: '#4a7a2a', under: '#12240c', leaf: '#6aa03a', hi: '#b6dc74', lo: '#2f5a1e', berry: ['#c8322c', '#8c1010', '#e0584a'] };
// a vine from (x0, y0) to x1: a waving stem with thorns, leaves and (when big) berries and a curl at the end
function vine(P, x0, x1, y0, amp, k, ph, big, pal = GILT) {
  const dir = x1 > x0 ? 1 : -1, len = Math.abs(x1 - x0);
  for (let i = 0; i <= len; i++) {
    const x = x0 + dir * i, y = y0 + amp * Math.sin(i * k + ph), up = Math.cos(i * k + ph) > 0 ? -1 : 1;
    P(x, y, 1, big ? 2 : 1, pal.under); P(x, y, 1, 1, pal.stem);
    if (i % (big ? 5 : 7) === 2) P(x, y + up * 2, 1, 1, pal.stem);                                    // thorn
    if (i % (big ? 9 : 13) === 5) { const ly = y + up * (big ? 4 : 3); P(x - 1, ly, 3, 1, pal.leaf); P(x, ly - 1, 1, 3, pal.leaf); P(x, ly, 1, 1, pal.hi); if (big) { P(x - 2, ly + up, 2, 1, pal.leaf); P(x + 1, ly - up, 2, 1, pal.lo); } }   // leaf
    if (big && i % 18 === 12) { const by = y - up * 3; P(x, by, 2, 2, pal.berry[0]); P(x + 2, by + 1, 2, 2, pal.berry[1]); P(x - 1, by + 2, 2, 2, pal.berry[2]); }   // a bunch of berries
  }
  if (big) { const ey = y0 + amp * Math.sin(len * k + ph); for (const [a, b] of [[0, -1], [1, -2], [2, -2], [3, -1], [3, 0], [2, 1], [1, 1]]) P(x1 + dir * a, ey + b, 1, 1, pal.leaf); }   // a curl to finish
}
// living vines that have grown across the name on the sign; drawn over the title each frame
function buildVines(geo) {
  vineSpr = mk(W, 46);
  const c = vineSpr.getContext('2d'), P = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const g2 = geo || { two: 108, s: 213, w: 7 };                      // where the 2 and the s stand (measured once the font is in)
  let mask = null; if (titleSpr) try { mask = titleSpr[0].getContext('2d').getImageData(0, 0, 180, 34).data; } catch (e) { /* no mask: the vine just stays in front */ }
  const inked1 = (x, y) => { x = Math.round(x) - 70; y = Math.round(y) - 9; return !!mask && x >= 0 && y >= 0 && x < 180 && y < 34 && mask[(y * 180 + x) * 4 + 3] > 0; };
  const climb = (cx, dir, half) => {
    const y0 = 38, y1 = 13, n = (y0 - y1) * 2;
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = y0 - t * (y0 - y1), a = t * Math.PI * 2 + (dir > 0 ? 0 : Math.PI), x = cx + dir * (half + 3) * Math.sin(a), front = Math.cos(a) * dir > -0.15;
      if (!front && inked1(x, y)) continue;                           // this stretch passes behind the letter
      P(x - 1, y, 4, 1, LIVE.under); P(x, y, 2, 1, front ? LIVE.leaf : LIVE.stem);     // a stout, bright stem so the climb reads
      if (i % 7 === 3) { const s2 = Math.sin(a) * dir > 0 ? 1 : -1; P(x + s2 * 2, y - 1, 2, 2, LIVE.leaf); P(x + s2 * 3, y - 2, 1, 1, LIVE.hi); P(x + s2 * 2, y + 1, 1, 1, LIVE.lo); }
    }
    for (const [a, b] of [[0, -1], [1, -2], [2, -2], [3, -1], [3, 0], [2, 1]]) P(cx + dir * a, y1 + b, 1, 1, LIVE.leaf);   // a tendril feeling for the next hold
  };
  vine(P, 64, g2.two - 3, 38, 2.6, .34, .5, true, LIVE); climb(g2.two, 1, g2.w);
  vine(P, 256, g2.s + 3, 38, 2.6, .34, 2.1, true, LIVE); climb(g2.s, -1, g2.w - 1);
}
const DY = 7, TX = 112;                              // the table sits 7 lower than the old machine's; TX = the felt's centre line
function buildBg() {
  bg = mk(W, H);
  const c = bg.getContext('2d');
  const im = c.createImageData(W, H), d = im.data;
  const dith = (x0, y0, w, h, a, b, horiz) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      const t = horiz ? (x - x0) / w : (y - y0) / h;
      const col = t * 16 > BAYER[(y & 3) * 4 + (x & 3)] + 0.5 ? b : a;
      const i = (y * W + x) * 4;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
  };
  dith(0, 0, W, H, [34, 18, 9], [34, 18, 9]);                       // the frame: black oak
  dith(7, 7, 306, 226, [78, 46, 22], [40, 22, 10]);                 // the booth: walnut, darker toward the floor
  dith(8, 8, 304, 36, [122, 26, 24], [58, 10, 12]);                 // the sign board: oxblood
  dith(8, 44, 304, 16, [16, 10, 6], [16, 10, 6]);                   // the strip: crier's ticker, then the high score
  dith(8, 61, 207, 122, [184, 138, 54], [104, 70, 22]);             // brass table rim
  // 12-22 (Eric): practice red, royale blue, campaign a dark orange
  if (royale) dith(10, 63, 203, 118, [34, 78, 124], [16, 38, 78]);     // the royale table: blue cloth
  else if (campaign) dith(10, 63, 203, 118, [84, 36, 8], [40, 15, 3]);   // the campaign table: dark orange cloth
  else if (infinite) dith(10, 63, 203, 118, [96, 40, 96], [50, 18, 62]);   // the infinite table: plum cloth
  else if (practice) dith(10, 63, 203, 118, [118, 34, 30], [62, 12, 14]);  // the practice table: oxblood cloth, so you can tell at a glance nothing here counts
  else dith(10, 63, 203, 118, [34, 96, 56], [14, 54, 42]);          // baize
  dith(217, 61, 95, 122, [98, 64, 32], [50, 30, 14]);               // the side post: leather
  dith(8, 184, 304, 46, [84, 50, 24], [40, 22, 10]);                // the counter: oak planks
  c.putImageData(im, 0, 0);
  c.fillStyle = 'rgba(0,0,0,.4)';                                   // plank seams and board ends on the counter
  for (const y of [199, 214]) c.fillRect(8, y, 304, 1);
  for (const [x, y] of [[96, 184], [212, 184], [58, 200], [170, 200], [262, 200], [120, 215], [232, 215]]) c.fillRect(x, y, 1, 15);
  c.fillStyle = 'rgba(255,220,150,.10)'; for (const y of [185, 200, 215]) c.fillRect(8, y, 304, 1);
  c.fillStyle = '#c9912a'; c.fillRect(8, 44, 304, 1); c.fillRect(8, 59, 304, 1);
  // the vine: a gothic border of stem, thorn, leaf and berry round the sign, with a heavier spray either side of the name
  const P = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); };
  const run = (...a) => vine(P, ...a);
  run(12, 307, 11, 1.4, .42, 0); run(12, 307, 40, 1.4, .42, 2.2);
  for (let y = 12; y < 40; y += 1) { P(10 + Math.round(1.2 * Math.sin(y * .5)), y, 1, 1, '#c9a13a'); P(309 + Math.round(1.2 * Math.sin(y * .5 + 2)), y, 1, 1, '#c9a13a'); }
  run(96, 58, 26, 7, .2, .4, true); run(224, 262, 26, 7, .2, .4, true);
  run(96, 62, 30, 4, .31, 2.6, true); run(224, 258, 30, 4, .31, 2.6, true);
  // more vine: up both sides of the frame, along its foot, and round the table's corners
  const V = (x, y, w, h, col) => P(y, x, h, w, col);                // the same routine, turned on its side
  vine(V, 46, 232, 4, 1.3, .36, 0); vine(V, 46, 232, 315, 1.3, .36, 1.6);
  // (the vine along the foot of the frame made way for the house's small print: see draw())
  run(12, 60, 64, 2.2, .3, 0, true); run(211, 163, 64, 2.2, .3, 1.2, true);
}
function buildLights() {
  lights = [];
  for (let i = 0; i < 32; i++) lights.push([5 + i * 10, 3]);
  for (let i = 0; i < 22; i++) lights.push([316, 13 + i * 10.2]);
  for (let i = 0; i < 32; i++) lights.push([315 - i * 10, 236]);
  for (let i = 0; i < 22; i++) lights.push([3, 227 - i * 10.2]);
}
// coin sprite: a silver piece with the king's face on it (crown, eyes, nose, beard)
// the head on the coin: a crowned king in profile, facing left, as on any struck coin (16 x 16; smaller coins sample it)
// 12-22 (late): the king in PROFILE, facing left, as on a struck coin: crown with jewels, brow, nose, moustache, beard, the
// hair behind the ear, the cut of the neck. (It was full-face for a while; Eric asked for the side view, like a quarter.)
const HEAD = ['....................', '.......d.d.d.d......', '.......ddddddd......', '......dlmlmlmld.....', '......ddddddddd.....', '.....dmmmmmmmmdd....', '....dmmmmmmmmmmdd...', '....dmdmmmmmmmdmd...', '...dmmmmmmmmmmdmd...', '..dmmmmmmmmmmmdmd...', '...ddmmmmmmmmmdmd...', '....dmmmmmmmmmddd...', '....ddddmmmmmmd.....', '....dmmmmmmmmmd.....', '....dmdmdmmmmd......', '.....dmdmdmmd.......', '......dddmmmd.......', '.....dmmmmmmmd......', '....dddddddddd......', '....................'];
function buildSprite(size) {
  const c = mk(size, size), x = c.getContext('2d'), r = size / 2, at = (px, py) => HEAD[Math.min(19, Math.floor((py + .5) * 20 / size))][Math.min(19, Math.floor((px + .5) * 20 / size))];
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const dd = Math.hypot(px + 0.5 - r, py + 0.5 - r);
    if (dd > r) continue;
    let col = px + py < size * 0.85 ? '#eceff2' : '#cfd4da';                                  // the field
    const ch = at(px, py);
    if (size > 8 && dd > r - 1.15) col = (px + py) & 1 ? '#8d939c' : '#5b6069';               // the reeded edge
    else if (ch === 'd') col = '#4f555f'; else if (ch === 'm') col = '#b3b9c1'; else if (ch === 'l') col = '#ffffff';   // the king, in relief
    x.fillStyle = col; x.fillRect(px, py, 1, 1);
  }
  return c;
}
function buildSprites() { spr = { 20: buildSprite(20), 16: buildSprite(16), 12: buildSprite(12) }; coinG = { 16: buildSprite(16), 10: buildSprite(10), 7: buildSprite(7) }; }
// the back of every card: oxblood, a gilt lattice, a diamond boss in the middle
function buildBack() {
  backSpr = mk(CW, CH);
  withCtx(backSpr, () => {
    R(0, 0, CW, CH, '#000'); R(1, 1, CW - 2, CH - 2, '#ead9b0'); R(2, 2, CW - 4, CH - 4, '#5a1012');
    R(3, 3, CW - 6, 1, '#e6c35a'); R(3, CH - 4, CW - 6, 1, '#e6c35a'); R(3, 3, 1, CH - 6, '#e6c35a'); R(CW - 4, 3, 1, CH - 6, '#e6c35a');
    // two gilt vines climbing the card and crossing, leaves and berries, as on the sign
    const P = (x, y, w, h, col) => { if (x >= 4 && x + w <= CW - 4 && y >= 4 && y + h <= CH - 4) R(Math.round(x), Math.round(y), w, h, col); }, V = (x, y, w, h, col) => P(y, x, h, w, col);
    vine(V, 5, 30, 9, 3.2, .5, 0, true); vine(V, 30, 5, 16, 3.2, .5, 1.3, true);
    R(11, 16, 4, 4, '#e6c35a'); R(12, 15, 2, 6, '#e6c35a'); R(10, 17, 6, 2, '#e6c35a'); R(12, 17, 2, 2, '#8c1010');   // a boss where they cross
  });
}
// the name over the door, in blackletter: the web font drawn small, then cut to hard pixels (gold, bright, shadow)
const TITLE_FONT = "700 31px 'Grenze Gotisch'";   // 12-21: was UnifrakturCook, whose V read as a D
const LABEL_FONT = "400 15px 'Grenze Gotisch'";   // 12-22: 700, then 500, read as too bold in the tags
const MARQ_FONT = "400 13px 'IM Fell English SC'";   // the strip (ticker and high score): a serif, old-print small capitals
// a line of any length in a web font, cut to hard pixels; the canvas is made as wide as the words
function inkLine(str, font, col, cut = 96) {
  const m = mk(1, 1).getContext('2d'); m.font = font; const w = Math.ceil(m.measureText(str).width) + 2;
  const c = inked(str, font, w, 15, 11, col, false, cut); if (c) c.inkW = w; return c;
}
const TITLE = str => str.toLowerCase().replace(/(^|[\s!*=,.-])([a-z])/g, (q, a, b) => a + b.toUpperCase());   // small caps want Title Case
// a word in the web font, drawn small and cut to hard pixels in one colour; null if the font gave nothing
function inked(str, font, w, h, base, col, cx, cut = 105) {
  const c = mk(w, h), x = c.getContext('2d');
  x.font = font; x.textAlign = cx ? 'center' : 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; x.fillText(str, cx ? w / 2 : 0, base);
  const im = x.getImageData(0, 0, w, h), d = im.data; let any = 0;
  for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > cut) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255; any++; } else d[i + 3] = 0; }
  x.putImageData(im, 0, 0);
  c.inkW = Math.ceil(x.measureText(str).width);
  return any > 20 ? c : null;
}
function buildTitle() {
  const t = [[255, 215, 90], [255, 243, 196], [36, 8, 6]].map(col => inked('21 Vices', TITLE_FONT, 180, 34, 27, col, true));
  titleSpr = t[0] && t[1] && t[2] ? t : null;
  if (titleSpr) {                                   // find the 2 and the s, so the vines can climb exactly those
    const m = mk(1, 1).getContext('2d'); m.font = TITLE_FONT; const all = m.measureText('21 Vices').width, w2 = m.measureText('2').width, ws = m.measureText('s').width, x0 = 160 - all / 2;
    buildVines({ two: Math.round(x0 + w2 / 2), s: Math.round(x0 + all - ws / 2), w: Math.round(w2 / 2) });
  }
  const THIN = 188;                                 // cut high: only the solid middle of each stroke is kept, so the bowls of B, o and e stay open
  const l = { dealer: inked('Dealer', LABEL_FONT, 60, 15, 12, [255, 215, 90], false, THIN), you: inked('You', LABEL_FONT, 60, 15, 12, [240, 226, 189], false, 146),   // a touch heavier than the rest: at THIN the Y went spindly
    shoe: inked('Shoe', LABEL_FONT, 60, 15, 12, [217, 201, 160], false, 160),
    coin: inked('Coin', LABEL_FONT, 60, 15, 12, [255, 243, 196], false, THIN), bet: inked('Bet', LABEL_FONT, 60, 15, 12, [255, 243, 196], false, THIN) };   // the side post's two headings, in the same blackletter
  for (const a of ACTS) for (const f of a.foes) l['f_' + f.id] = inked(TITLE(f.short), LABEL_FONT, 110, 15, 12, [255, 215, 90], false, THIN);   // the foes' names in the tag
  labelSpr = l.dealer && l.you ? l : null;
  // the Daily's START DAILY CHALLENGE button, in the same thin blackletter, larger: [white line 1, line 2, dark shadow 1, 2]
  const SF = "400 22px 'Grenze Gotisch'", st = [[255, 255, 255], [36, 8, 6]].flatMap(col => ['Start Daily', 'Challenge'].map(w => inked(w, SF, 168, 26, 19, col, true, 150)));
  startSpr = st.every(Boolean) ? st : null;
  // which game this is, written small and tilted off the upper right of the name, a sprig of vine round it
  const word = campaign ? 'Campaign' : royale ? 'Royale' : infinite ? 'Infinite' : practice ? 'Practice' : 'Daily', wd = inked(word, "400 15px 'Grenze Gotisch'", 70, 16, 12, [255, 243, 196], false, 170), sh = inked(word, "400 15px 'Grenze Gotisch'", 70, 16, 12, [36, 8, 6], false, 170);
  tagSpr = null;
  if (wd && sh) {
    const w = wd.inkW + 16; tagSpr = mk(w, 26);
    const c = tagSpr.getContext('2d'), P = (x, y, ww, hh, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), ww, hh); };
    P(4, 5, w - 8, 17, '#1c0606'); P(5, 4, w - 10, 19, '#1c0606'); P(5, 6, w - 10, 15, '#4a0c0c');                   // a dark plaque so the word reads over the gilt spray behind it
    vine(P, 3, w - 4, 4, 1.8, .55, .4, false, LIVE); vine(P, w - 4, 3, 22, 1.8, .55, 2.6, false, LIVE);            // over and under the word
    for (const [x, dir] of [[3, -1], [w - 4, 1]]) for (let y = 5; y < 22; y++) P(x + dir * Math.round(1.5 * Math.sin((y - 5) / 17 * Math.PI)), y, 1, 1, y % 5 === 2 ? LIVE.leaf : LIVE.stem);   // and round both ends
    c.drawImage(sh, 9, 7); c.drawImage(wd, 8, 6);
  }
  const line = TITLE(TICK).replace(/\*\*\*/g, '\u2766').replace(/!!/g, '!');
  const mq = [[255, 215, 90], [240, 226, 189], [232, 150, 74]].map(col => inkLine(line, MARQ_FONT, col));
  marq = mq[0] && mq[1] && mq[2] ? mq : null; hiSpr = null; hiStr = '';
}
function buildCards() {
  cardSpr = {};
  for (const tp of ALL_UPS) {
    const c = mk(28, 60), col = UP_COL[tp], ink = '#2a1408';   // 28 x 60; the bottom 11 rows are the live count strip
    withCtx(c, () => {
      R(0, 0, 28, 60, '#000'); R(1, 1, 26, 58, col); R(2, 2, 24, 46, '#ead9b0');
      R(3, 3, 22, 1, '#b89a6a'); R(3, 46, 22, 1, '#b89a6a'); R(3, 3, 1, 44, '#b89a6a'); R(24, 3, 1, 44, '#b89a6a');   // a ruled border, like a woodcut
      if (tp === 'dealer') {                        // the house's man: feathered cap, moustache, green doublet, a card in hand
        R(16, 5, 1, 3, '#f4ead0'); R(17, 6, 1, 2, '#f4ead0');
        R(9, 7, 8, 2, '#7a1616'); R(8, 9, 10, 1, '#7a1616');
        R(10, 10, 6, 5, '#e8b890'); R(11, 12, 1, 1, '#000'); R(14, 12, 1, 1, '#000'); R(11, 14, 4, 1, '#4a2c10');
        R(8, 16, 10, 13, '#2f5a2a'); R(11, 16, 4, 1, '#f4ead0'); R(8, 24, 10, 1, '#c9912a');
        R(13, 18, 8, 11, '#000'); R(14, 19, 6, 9, '#f4ead0'); R(15, 21, 1, 2, '#b01818'); R(18, 21, 1, 2, '#b01818'); R(15, 22, 4, 2, '#b01818'); R(16, 24, 2, 1, '#b01818');
        mini('DEALER', 14, 33, ink); mini('DRAWS', 14, 40, ink);
      } else if (tp === 'peek') {                   // an eye, lashes and all
        for (const [x, y, w] of [[9, 11, 10], [7, 12, 14], [6, 13, 16], [5, 14, 18], [5, 15, 18], [5, 16, 18], [6, 17, 16], [7, 18, 14], [9, 19, 10]]) R(x, y, w, 1, '#000');
        for (const [x, y, w] of [[9, 12, 10], [7, 13, 14], [6, 14, 16], [6, 15, 16], [6, 16, 16], [7, 17, 14], [9, 18, 10]]) R(x, y, w, 1, '#fff8e0');
        R(11, 12, 6, 7, col); R(12, 11, 4, 9, col); R(13, 14, 2, 3, '#000'); R(12, 13, 1, 1, '#fff');
        R(8, 8, 1, 2, ink); R(13, 7, 1, 2, ink); R(14, 7, 1, 2, ink); R(19, 8, 1, 2, ink); R(8, 22, 1, 2, ink); R(19, 22, 1, 2, ink);
        mini('PEEK', 14, 33, ink); mini('DEALER', 14, 40, ink);
      } else if (tp === 'swap') {                   // one card out, one card in
        R(4, 7, 10, 14, '#000'); R(5, 8, 8, 12, '#f4ead0'); R(7, 11, 4, 4, '#b01818'); R(8, 10, 2, 6, '#b01818');
        R(14, 15, 10, 14, '#000'); R(15, 16, 8, 12, '#f4ead0'); R(17, 19, 4, 5, '#101010'); R(18, 18, 2, 7, '#101010');
        R(16, 8, 5, 1, col); R(20, 9, 1, 4, col); R(19, 11, 3, 1, col); R(20, 12, 1, 1, col);
        R(7, 26, 5, 1, col); R(7, 22, 1, 4, col); R(6, 23, 3, 1, col); R(7, 22, 1, 1, col);
        mini('SWAP', 14, 33, ink); mini('CARD', 14, 40, ink);
      } else if (tp === 'parley') {                 // 12-22 (Eric): a smiling pirate: tricorn, eye patch, a gold tooth in the grin
        R(5, 9, 18, 3, '#1c1c22'); R(8, 6, 12, 4, '#1c1c22'); R(4, 8, 2, 2, '#1c1c22'); R(22, 8, 2, 2, '#1c1c22'); R(8, 11, 12, 1, '#c9a13a'); R(13, 7, 2, 2, '#f4ead0');
        R(8, 12, 12, 13, ink); R(9, 12, 10, 12, '#e8b890'); R(9, 12, 10, 2, '#c8322c');   // face under a red headscarf
        R(10, 15, 3, 2, '#1c1c22'); R(9, 14, 10, 1, '#1c1c22'); R(15, 15, 2, 2, '#1c1c22');   // patch, its band, the good eye
        R(11, 20, 6, 1, '#1c1c22'); R(10, 19, 1, 1, '#1c1c22'); R(17, 19, 1, 1, '#1c1c22'); R(12, 21, 4, 1, '#1c1c22'); R(14, 20, 1, 1, '#ffd75a');   // the grin, a gold tooth
        R(9, 22, 10, 2, '#6e3e1c'); R(18, 17, 2, 3, '#ffd75a');   // beard; an earring
        mini('PARLEY', 14, 33, ink); mini('SWAP UP', 14, 40, ink);
      } else if (tp === 'shield') {                 // a heater shield with a red cross
        for (const [x, y, w] of [[7, 6, 14], [7, 7, 14], [7, 8, 14], [7, 9, 14], [7, 10, 14], [7, 11, 14], [7, 12, 14], [7, 13, 14], [7, 14, 14], [7, 15, 14], [7, 16, 14], [7, 17, 14], [8, 18, 12], [8, 19, 12], [9, 20, 10], [9, 21, 10], [10, 22, 8], [11, 23, 6], [12, 24, 4], [13, 25, 2]]) { R(x, y, w, 1, '#000'); if (y > 6 && w > 2) R(x + 1, y, w - 2, 1, y < 9 ? '#c3c8cf' : '#8f959e'); }
        R(13, 8, 2, 14, '#b01818'); R(9, 12, 10, 2, '#b01818'); R(8, 8, 1, 9, '#e6e9ed');
        mini('LOSE', 14, 33, ink); mini('HALF', 14, 40, ink);
      } else {                                      // the sign over the 7, both in ink, both centred
        text(tp === 'high' ? '}' : '{', 9, 6, ink, 2, 1);
        text('7', 9, 15, ink, 2, 2);
        mini('7 OR', 14, 33, ink); mini(tp === 'high' ? 'HIGHER' : 'LOWER', 14, 40, ink);
      }
    });
    cardSpr[tp] = c;
  }
}
function speaker(x, y, off) {                       // 13 x 9 loudspeaker: two waves when on, a cross when off
  g.fillStyle = '#fff';
  g.fillRect(x, y + 3, 3, 3); g.fillRect(x + 3, y + 2, 1, 5); g.fillRect(x + 4, y + 1, 1, 7); g.fillRect(x + 5, y, 1, 9);
  if (off) for (let k = 0; k < 5; k++) { g.fillRect(x + 8 + k, y + 2 + k, 1, 1); g.fillRect(x + 12 - k, y + 2 + k, 1, 1); }
  else {
    g.fillRect(x + 8, y + 2, 1, 1); g.fillRect(x + 9, y + 3, 1, 3); g.fillRect(x + 8, y + 6, 1, 1);
    g.fillRect(x + 10, y, 1, 1); g.fillRect(x + 11, y + 1, 1, 1); g.fillRect(x + 12, y + 2, 1, 5); g.fillRect(x + 11, y + 7, 1, 1); g.fillRect(x + 10, y + 8, 1, 1);
  }
}
function buildStamp() {
  stamp = mk(136, 48);
  withCtx(stamp, () => {
    R(0, 0, 136, 48, '#8c1010'); R(3, 3, 130, 42, '#ffd75a'); R(5, 5, 126, 38, '#8c1010'); R(6, 6, 124, 36, '#ffd75a');
    textS('BUST!', 10, 7, '#8c1010', '#3a0c08', 4, 5);
  });
}

/* ------------------------------------------------------------------ audio */

// 12-23: the sounds are no longer square-wave bleeps (Eric: "not so 8 bit", the card sound was jarring). Everything is
// made from soft voices with a quick rise and a natural fall: PLUCKS (a string, for tunes), BELLS (struck metal, for
// coin), a breath of filtered NOISE (a card sliding), and a low THUD. All still generated; there are no sound files.
let hiss = null;                                      // half a second of white noise, made once per audio context
function audioInit() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.22;
    const soft = ac.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 6500;     // takes the edge off everything
    master.connect(soft); soft.connect(ac.destination);
    hiss = ac.createBuffer(1, Math.floor(ac.sampleRate * .5), ac.sampleRate);
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch (e) { ac = null; }
}
// one voice: an oscillator through its own gain, up fast and dying away. glide = where the pitch slides to (a thud)
function voice(type, f, t, dur, vol, attack = .005, glide = 0) {
  const o = ac.createOscillator(), gn = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + dur);
  gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + attack); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(gn); gn.connect(master); o.start(t); o.stop(t + dur + .03);
}
function pluck(f, delay = 0, dur = .4, vol = .5) { if (!ac || muted) return; try { const t = ac.currentTime + delay; voice('triangle', f, t, dur, vol); voice('sine', f * 2, t, dur * .5, vol * .22); } catch (e) { /* ignore */ } }
function bell(f, delay = 0, dur = .6, vol = .3) { if (!ac || muted) return; try { const t = ac.currentTime + delay; voice('sine', f, t, dur, vol); voice('sine', f * 2.76, t, dur * .6, vol * .3); voice('sine', f * 5.4, t, dur * .3, vol * .12); } catch (e) { /* ignore */ } }
function thud(f, delay = 0, dur = .18, vol = .6) { if (!ac || muted) return; try { voice('sine', f, ac.currentTime + delay, dur, vol, .004, f * .5); } catch (e) { /* ignore */ } }
function swish(delay = 0, dur = .07, vol = .4, freq = 3000, q = .9) {
  if (!ac || muted || !hiss) return;
  try {
    const t = ac.currentTime + delay, src = ac.createBufferSource(), bp = ac.createBiquadFilter(), gn = ac.createGain();
    src.buffer = hiss; bp.type = 'bandpass'; bp.frequency.setValueAtTime(freq, t); bp.frequency.exponentialRampToValueAtTime(freq * .55, t + dur); bp.Q.value = q;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(vol, t + .008); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(gn); gn.connect(master); src.start(t, Math.random() * .3, dur + .05);
  } catch (e) { /* ignore */ }
}
function tone(f, dur, delay = 0) { pluck(f, delay, Math.max(.12, dur * 2), .4); }   // (kept for anything that still asks for a plain note)
const sfx = {
  deal() { swish(0, .075, .42, 3400); thud(190, .012, .06, .16); },                                  // a card slid off the deck and laid down
  btn() { swish(0, .022, .2, 2200, 2.5); thud(330, 0, .045, .14); },                                 // a soft wooden tick
  win() { [523, 659, 784, 1047].forEach((f, i) => pluck(f, i * .085, .5, .42)); bell(1568, .34, .7, .12); },          // a rising chord on a lute
  bj() { [523, 659, 784, 1047, 1319].forEach((f, i) => pluck(f, i * .075, .55, .42)); bell(2093, .38, .9, .16); bell(2637, .5, .9, .12); },
  lose() { pluck(330, 0, .5, .34); pluck(262, .17, .6, .34); pluck(196, .36, .9, .36); },             // three notes falling
  bust() { thud(120, 0, .32, .75); pluck(147, .03, .6, .22); },                                      // a low knock on the table
  push() { pluck(392, 0, .3, .3); pluck(392, .15, .4, .26); },
  coin() { bell(1760, 0, .5, .26); bell(2637, .06, .65, .2); },                                      // silver on silver
  practice() { [392, 494, 587, 784, 988].forEach((f, i) => pluck(f, i * .07, .45, .36)); bell(1175, .36, .8, .16); },   // sitting down at the practice table: a quick run up the strings
  trick() { thud(98, 0, .4, .7); pluck(233, .06, .5, .34); pluck(220, .22, .5, .34); pluck(208, .38, .8, .34); },   // a foe plays its trick: a knock and a sly slide down
  daily() { [587, 440, 294].forEach((f, i) => pluck(f, i * .13, .6, .36)); thud(147, .4, .5, .4); },                 // back to the daily: three notes down and a low bell
};

/* ------------------------------------------------------------------ game flow */

function after(ms, fn) { queue.push({ t: performance.now() + ms, fn }); }
function toast(msg, ms = 2400) { toastMsg = msg; toastEnd = performance.now() + ms; }
function saveBest() { try { localStorage.setItem(storeKey(), String(best)); } catch (e) { /* private mode */ } }

const UP_NAME = { parley: 'PARLEY', dealer: 'DEALER DRAWS', low: '7 OR LOWER', high: '7 OR HIGHER', peek: 'PEEK', swap: 'SWAP', shield: 'SHIELD' };
const UP_FOOT = { dealer: 'DRAW', high: '7 UP', low: '7 DOWN', peek: 'PEEK', swap: 'SWAP', shield: 'SHIELD' };   // under each card in your slots
const UP_SCROLL = { dealer: ['DEALER MUST', 'DRAW A CARD', 'RIGHT NOW'], high: ['NEXT HIT IS', 'A 7 OR', 'HIGHER'], low: ['NEXT HIT IS', 'A 7 OR', 'LOWER'],
  peek: ['SEE THE', "DEALER'S", 'HIDDEN CARD'], swap: ['TRADE YOUR', 'LAST CARD', 'FOR A NEW'], shield: ['IF YOU LOSE', 'THIS HAND,', 'LOSE HALF'], parley: ['YOUR 1ST', 'CARD FOR THE', "DEALER'S UP"] };   // 11 letters a line at most: the sheet is narrow
let scrollSpr = null;
// the strip the table's calls are written on: beige like a dirty scroll, as long as the words need (w = the band's
// width), its two ends folded back behind it and cut to swallow tails. Drawn fresh each frame, centred on cx
function ribbon(cx, y, w) {
  w = Math.min(196, Math.max(46, w + (w & 1))); const x = Math.round(cx - w / 2);
  for (const side of [0, 1]) {                                      // the tails first: lower, darker, behind the band
    const tx = side ? x + w - 5 : x - 8;
    for (let r = 0; r < 11; r++) {                                  // row by row, leaving the swallow-tail notch undrawn so the baize shows through it
      const dep = Math.max(0, 5 - Math.abs(r - 5)), x0 = side ? tx : tx + dep, len = 13 - dep, yy = y + 3 + r;
      R(x0, yy, len, 1, '#2a1d0e');
      if (r > 0 && r < 10) R(x0 + (side ? 0 : 1), yy, len - 1, 1, r === 1 ? '#cdb47c' : r > 7 ? '#8a6a3a' : '#b79b64');
    }
    R(side ? x + w - 5 : x, y + 11, 5, 3, '#4a3218');                // the fold, in shadow
  }
  R(x, y, w, 13, '#2a1d0e'); R(x + 1, y + 1, w - 2, 11, '#e2cf9c');
  R(x + 1, y + 1, w - 2, 1, '#f0e2b6'); R(x + 1, y + 11, w - 2, 1, '#b79b64'); R(x + 1, y + 10, w - 2, 1, '#cdb680'); R(x + 1, y + 1, 2, 11, '#cdb680'); R(x + w - 3, y + 1, 2, 11, '#cdb680');   // light above, grubby below and at the ends
  for (let k = 0; k < w - 14; k += 17) { R(x + 6 + k, y + 3 + (k % 5), 5, 2, '#d6c08a'); R(x + 13 + k, y + 8 - (k % 3), 1, 1, '#a88a56'); }                                                  // stains and foxing
}
function buildScroll() {
  scrollSpr = mk(93, 58);
  withCtx(scrollSpr, () => {
    // the sheet: the torn sides Eric liked (12-22, second go): the margin wanders a pixel at a time, with three bites
    let seed = 20; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const edge = () => { const e = []; let v = 1; for (let y = 0; y < 58; y++) { const r = rnd(); v += r < .3 ? -1 : r > .7 ? 1 : 0; v = Math.max(0, Math.min(3, v)); e.push(v); } for (let k = 0; k < 3; k++) { const at = 9 + Math.floor(rnd() * 38), deep = 3 + Math.floor(rnd() * 3); for (let q = -deep; q <= deep; q++) if (e[at + q] != null) e[at + q] = Math.max(e[at + q], deep - Math.abs(q) + 1); } return e; };
    const L = edge(), Rr = edge();
    for (let y = 4; y < 54; y++) {
      const l = 3 + L[y], r = 90 - Rr[y];
      R(l, y, r - l, 1, '#e6d3a0');
      R(l, y, 1, 1, '#5a4020'); R(r - 1, y, 1, 1, '#5a4020');                               // the scorched, dirty edge itself
      R(l + 1, y, 1, 1, '#a88a56'); R(r - 2, y, 1, 1, '#a88a56'); R(l + 2, y, 2, 1, '#cdb680'); R(r - 4, y, 2, 1, '#cdb680');   // and the skin darkening toward it
    }
    for (let x = 60, y = 30; x < 78; x++) { R(x, y, 1, 1, '#a88a56'); if (rnd() < .45) y += rnd() < .5 ? -1 : 1; }   // a tear running in from the right
    for (const [x, y, w, h] of [[18, 14, 10, 3], [52, 41, 13, 4], [70, 15, 7, 2], [12, 36, 6, 3], [34, 46, 8, 2]]) { R(x, y, w, h, '#dbc790'); R(x + 1, y + h, w - 3, 1, '#dbc790'); }   // stains
    for (let k = 0; k < 14; k++) R(8 + Math.floor(rnd() * 76), 10 + Math.floor(rnd() * 38), 1, 1, '#b89a62');                                                                        // foxing
    R(8, 27, 77, 1, '#d8c48c');                                                                                                                                                      // an old fold
    // the rolled ends (12-22, fifth go: Eric wants the first look back, seen a little from the LEFT so only the left
    // cap shows, shaded as a round roll, but THINNER and more RUGGED). 7 pixels thick, not 9 or 10; the cap a narrow
    // ellipse with the wound skin inside it; the right end frayed in steps; nicks and worn patches along the roll
    const SHADE = ['#f0e2b6', '#e6d3a0', '#d6bf88', '#bfa46e', '#9c7f4c'];
    const roll = (y, nicks) => {
      for (let k = 0; k < 7; k++) {                                   // the roll: dark rim above and below, five tones between
        const fray = [2, 0, 1, 0, 2, 1, 3][k], x1 = 92 - fray;        // the right end is torn back unevenly
        if (k === 0 || k === 6) R(5, y + k, x1 - 6, 1, '#2a1d0e'); else { R(4, y + k, x1 - 4, 1, SHADE[k - 1]); R(x1, y + k, 1, 1, '#2a1d0e'); }
      }
      for (const [x, w] of nicks) { R(x, y, w, 1, 'rgba(0,0,0,0)'); g.clearRect(x, y, w, 1); R(x, y + 1, w, 1, '#2a1d0e'); R(x + 1, y + 2, Math.max(1, w - 2), 1, '#bfa46e'); }   // bites out of its top edge
      for (const x of [19, 37, 58, 74]) { R(x + (y ? 4 : 0), y + 3, 3, 1, '#cdb47c'); R(x + 9 - (y ? 3 : 0), y + 4, 2, 1, '#a88a56'); }                                           // worn patches
      R(47 + (y ? 9 : 0), y + 1, 1, 5, '#8a6a3a');                                                                                                                                 // a crack across it
      // the left cap: a narrow ellipse, the skin wound inside
      R(1, y, 4, 7, '#2a1d0e'); R(0, y + 1, 6, 5, '#2a1d0e'); R(2, y + 1, 2, 5, '#e0cc98'); R(1, y + 2, 4, 3, '#e0cc98');
      R(2, y + 2, 2, 1, '#7a5c30'); R(4, y + 3, 1, 1, '#7a5c30'); R(2, y + 4, 2, 1, '#7a5c30'); R(1, y + 3, 1, 1, '#7a5c30'); R(2, y + 3, 1, 1, '#2a1d0e');
    };
    roll(0, [[22, 3], [63, 2]]); roll(50, [[33, 2], [70, 4]]);
    R(7, 7, 82, 1, '#b79b64'); R(7, 49, 82, 1, '#b79b64');            // their shadows on the sheet
  });
}
// TIERS (12-23, Eric): Dealer Draws measured about twice as strong as anything else, so it is RARE. A card's frame is
// its tier's colour (rare = blue, common = bronze), a rare turns up in an offer far less often (TIER_ODDS), and nobody
// starts with one. More tiers can be added here.
const TIER = { dealer: 'rare', low: 'common', high: 'common', peek: 'common', swap: 'common', shield: 'common', parley: 'epic' };
const TIER_COL = { common: '#8a6a3a', rare: '#2a5fd0', epic: '#8a2ab0' }, TIER_ODDS = { common: 1, rare: .25, epic: 0 };
const UP_COL = Object.fromEntries(Object.keys(TIER).map(tp => [tp, TIER_COL[TIER[tp]]]));
function rollOffer() { offer = false; }   // 12-21: the HIT bait is gone; a card now comes every second hand (finish -> next)
function say(ev, x) { if (campaign && cz) x = { ...(x || {}), foe: foe().who }; if (opts.onSay) try { opts.onSay(ev, x || {}); } catch (e) { /* the page's business */ } }   // for the dealer on the page: bet, deal, turn, hit, dealer, forced, result, broke
function stat() { if (opts.onStat) try { opts.onStat({ live: runLive }); } catch (e) { /* the page's business */ } }
// a fresh attempt: today's next shoe. It only counts as played once a bet goes down (placeBet)
const storeKey = () => STORE + (HANDS ? '-' + HANDS : '') + (campaign ? '-campaign' : royale ? '-royale' : infinite ? '-infinite' : practice ? '-practice' : '');
// 12-23: what Infinite keeps between visits: the two piles, your UPGRADES and the meter, when the next daily 100 is
// due, and YOUR OWN SEED (128 random bits made once on this device; every sitting deals from seed + sitting number, so
// your cards are yours alone. With no server there is no register of seeds to check against: two people drawing the
// same 128 bits is not a thing that happens, but it is chance, not a guarantee, until names and seeds live online).
let infSeed = '', infSits = 0, grantAt = 0;
const GRANT = 100, GRANT_MS = 864e5;
const newSeed = () => { try { return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { return Math.random().toString(16).slice(2) + Date.now().toString(16) + Math.random().toString(16).slice(2); } };
// the daily 100: one for every full 24 hours since the last (several if you stayed away)
function grant() {
  if (!infinite) return;
  if (!grantAt) grantAt = Date.now();
  const n = Math.floor((Date.now() - grantAt) / GRANT_MS);
  if (n > 0) {
    stash += GRANT * n; grantAt += n * GRANT_MS;
    const gaps = slots.filter(tp => !tp).length; slots = slots.map(tp => tp || 'peek');   // and every empty upgrade slot is refilled with a Peek (the weakest), so nobody comes back empty-handed
    toast('YOUR DAILY ' + fmt(GRANT * n) + (gaps ? ' AND ' + gaps + ' PEEK' + (gaps > 1 ? 'S' : '') : '') + ' ARRIVED', 3000); sfx.coin(); saveInf();
  }
}
const grantIn = () => { const s = Math.max(0, Math.ceil((grantAt + GRANT_MS - Date.now()) / 1000)), p = v => String(v).padStart(2, '0'); return p(s / 3600 | 0) + ':' + p((s / 60 | 0) % 60) + ':' + p(s % 60); };
const saveInf = () => { if (infinite) try { localStorage.setItem(INF_KEY, JSON.stringify({ stash, table: bank, slots, meter, seed: infSeed, sits: infSits, grantAt })); } catch (e) { /* private mode */ } stat(); };
const myTag = () => { let who = ''; try { who = clean(localStorage.getItem(NAMEKEY)); } catch (e) { /* private mode */ } return who || 'NO NAME'; };   // no made-up names: the page's Username box is where one comes from
// move coin between table and stash; frac of whichever it comes from (1 = all). Only between hands
function moveCoin(out, frac) {
  if (!infinite) return;
  if (state !== 'bet') { toast('BETWEEN HANDS ONLY', 1400); return; }
  const from = out ? bank : stash, amt = frac >= 1 ? from : Math.max(1, Math.round(from * frac));
  if (from <= 0) { toast(out ? 'NOTHING ON THE TABLE' : 'YOUR STASH IS EMPTY', 1500); return; }
  if (out) { bank -= amt; stash += amt; toast('CASHED OUT ' + fmt(amt), 1500); } else { stash -= amt; bank += amt; toast('DEPOSITED ' + fmt(amt), 1500); }
  sfx.coin(); creditBlink = performance.now(); sel = Math.max(0, lastBet); saveInf();
}
function newRun() {
  const d = Daily.today();
  if (d !== day) { day = d; board = null; }
  runNo = practice ? runNo + 1 : Daily.get(GAME, day).runs + 1;
  // the daily game: attempt N of the day is the same shoe for everyone. Practice: a seed nobody else has
  seedStr = practice ? 'practice|' + Math.random().toString(36).slice(2) + '|' + Date.now().toString(36) : day + '|' + GAME + '|' + runNo;
  rnd = Daily.rng(seedStr);
  shoe = makeShoe(6, rnd);
  meter = 0; slots = START.slice(); offers = []; pickTp = null; peeked = false; shielded = false; pending = false; popKind = null;
  runLive = false; log = []; scroll = 0; todayBest = practice ? 0 : Daily.get(GAME, day).best;
  stat();
}
// the three on offer after hand number k: the same three for everyone who reaches that hand of that attempt
function pickOffers() {
  const r = Daily.rng(seedStr + '|offer|' + runHands + (campaign && cz && cz.between ? '|reward' : '')), pool = UPGRADES.slice(), out = [];
  while (out.length < 3 && pool.length) {             // three different ones, drawn by their tier's odds (a rare is in about one offer in six)
    let x = r() * pool.reduce((a, tp) => a + TIER_ODDS[TIER[tp]], 0), k = 0;
    while (k < pool.length - 1 && (x -= TIER_ODDS[TIER[pool[k]]]) >= 0) k++;
    out.push(pool.splice(k, 1)[0]);
  }
  return out;
}
function toBet() { if (campaign && cz && cz.between) { const to = cz.between; cz.between = false; pickTp = null; offers = []; if (to === 'shop') shopBack(); else if (to === 'actdone') { state = 'actdone'; sel = 0; } else goMap(); return; }   // a boss's rare upgrade, taken (or kept back): back to where it was given
  pickTp = null; offers = []; if (infinite) saveInf(); state = 'bet'; sel = Math.max(lastBet, minIdx()); draftRow = 0; say(minIdx() === 3 ? 'last' : RISE_AT && handNo() === RISE_AT ? 'stakes' : 'bet'); }
// 12-21 (Eric): the Daily no longer starts on its own. It waits in 'ready' behind a dark veil with START DAILY CHALLENGE
// on the felt; the press is what makes the attempt official (counted in daily.js, stats on the page), not the first bet
function startDaily() {
  if (state !== 'ready') return;
  if (!runLive) { runLive = true; Daily.startRun(GAME, day); stat(); }
  state = 'bet'; sel = 0; creditBlink = performance.now(); sfx.coin(); say('bet', { first: true });
}
function drawReady(t) {
  R(0, 60, W, H - 60, 'rgba(6,3,1,0.72)');            // everything under the high-score strip goes dark
  for (let y = 60; y < H; y += 2) for (let x = (y >> 1) & 1; x < W; x += 2) R(x, y, 1, 1, '#000');   // and a 50% checker over that: a hard-pixel shade, not a soft one
  textC('THE SAME SHOE FOR EVERYONE', TX, 68, '#f0e2bd');   // 12-21 (Eric): the full-size letter, not the 3x5 one
  textC('ONE TRY. HIGHEST COIN COUNTS.', TX, 79, '#d9c9a0');
  textC('MAX ' + HANDS + ' HANDS.', TX, 90, '#d9c9a0');
  textC('ENTER OR PRESS TO BEGIN', TX, 158, (t / 400 | 0) & 1 ? '#ffd75a' : '#8a7a5a');
}
function openDraft() { offers = pickOffers(); offerSel = 1; draftRow = 0; slotSel = 0; state = 'draft'; sel = 0; say('draft'); }
function takeOffer(i) {
  if (state !== 'draft' || !offers[i]) return;
  const tp = offers[i], free = slots.indexOf(null);
  sfx.coin();
  if (free >= 0) { if (royale) rPick = { i, slot: free }; slots[free] = tp; toast('TOOK ' + UP_NAME[tp] + '!', 1500); toBet(); }
  else { pickTp = tp; slotSel = 0; draftRow = 0; state = 'replace'; sel = 0; }      // full hands: one has to go
}
function replaceSlot(i) { if (state !== 'replace' || !pickTp) return; if (campaign && cz) cz.placed = true; if (royale) rPick = { i: offers.indexOf(pickTp), slot: i }; toast(UP_NAME[pickTp] + ' FOR ' + UP_NAME[slots[i]], 1700); slots[i] = pickTp; sfx.coin(); toBet(); }
function skipDraft() { if (state === 'draft' || state === 'replace') { sfx.btn(); toBet(); } }
function useToken(i) {
  const tp = slots[i];
  if (state !== 'play' || !tp) return;
  if ((tp === 'high' || tp === 'low') && armed) { toast('ONE AT A TIME, KNAVE!', 1500); return; }
  if (tp === 'peek' && peeked) { toast('YOU HAVE SEEN IT ALREADY', 1500); return; }
  if (tp === 'shield' && shielded) { toast('ALREADY SHIELDED', 1500); return; }
  if (royale) { sfx.coin(); rz.act(String(i)); return; }   // Royale: the table's log plays it (one shared deck)
  slots[i] = null;                                  // spent: the slot is empty until you take another
  if (infinite) saveInf();
  sfx.coin();
  if (tp === 'dealer') {
    if (!shoe.length) shoe = makeShoe(6, rnd);
    const r = forceDealer(dealer, royale ? dshoe : shoe);
    r.card.t = performance.now();
    if (r.bust) { state = 'deal'; hole = false; offer = false; toast('DEALER BUSTS!! HA HA!!', 1500); after(700, campaign ? foeTurn : finish); }
    else toast('DEALER FORCED TO DRAW!', 1600);
    say('forced', { bust: r.bust });
  } else if (tp === 'parley') {                     // your first card and the dealer's up card change places
    const a = player[0], d = dealer[0];
    if (a && d) { player[0] = { ...d, t: performance.now() }; dealer[0] = { ...a, t: performance.now() }; }
    sfx.deal(); toast('PARLEY! YOUR CARD FOR HIS', 1600);
    const tt = handTotal(player).total;
    if (tt > 21) { state = 'deal'; if (campaign) after(380, foeTurn); else { hole = false; after(380, finish); } } else if (tt === 21) stand();
  } else if (tp === 'peek') { peeked = true; toast("YOU SEE THE DEALER'S CARD!", 1800); }
  else if (tp === 'shield') { shielded = true; toast('SHIELDED: LOSE ONLY HALF', 1800); }
  else if (tp === 'swap') {                         // your last card goes back; the next one in the shoe takes its place
    if (!shoe.length) shoe = makeShoe(6, rnd);
    player.pop(); give(player);
    const tt = handTotal(player).total;
    toast('SWAPPED YOUR LAST CARD!', 1600);
    if (tt > 21) { state = 'deal'; if (campaign) after(380, foeTurn); else { hole = false; after(380, finish); } } else if (tt === 21) stand();
  } else { armed = tp; toast('NEXT HIT: 7 OR ' + (tp === 'low' ? 'LOWER' : 'HIGHER') + '!', 1800); }
}
function give(hand, card) {
  if (!card && campaign && cz && cz.ultra && hand === player && hand.length < 2) card = { r: hand.length ? 13 : 1, s: Math.random() * 4 | 0 };   // TESTING: ULTRA LUCK deals you an ace and a king
  if (!shoe.length) shoe = makeShoe(6, rnd);
  const c = card || (royale && hand === dealer ? dshoe.pop() : shoe.pop());
  c.t = performance.now();
  hand.push(c);
  sfx.deal();
}
function placeBet(i, dealt) {
  if (royale && !dealt) {
    if (state !== 'bet' || !rz || !rz.m || rz.m.phase !== 'bet') return;
    rbet = i; lastBet = i; bet = betFor(bank, i); state = 'betwait'; rz.sendBet(rz.m.round, i, rPick); sfx.coin(); return;
  }
  if (state === 'bet' && bank <= 0 && infinite) { toast(stash > 0 ? 'DEPOSIT FROM YOUR STASH FIRST' : 'OUT OF COIN. ' + fmt(GRANT) + ' MORE IN ' + grantIn(), 2200); return; }
  if (state !== 'bet' || bank <= 0) return;
  if (i < minIdx()) { toast(minIdx() === 3 ? 'LAST HAND: DOUBLE OR NOTHING ONLY' : 'THE STAKES ARE UP: 1/4 OR MORE', 1700); return; }
  if (!runLive) { runLive = true; if (!practice) Daily.startRun(GAME, day); stat(); }
  peeked = false; shielded = false;
  lastBet = i; if (royale) { rbet = i; racts = ''; }
  bet = betFor(bank, i);
  // 12-23 (Eric: going all in was too strong): a fixed number of the meter's EIGHT bars per bet button, not the share
  // staked: 1/8 = 1 bar, 1/4 = 2, 1/2 = 3, Double or Nothing = 4. So two all-ins, or eight small bets, earn an offer
  if (!royale) meter = Math.min(1, (Math.round(meter * 8) + barsFor(i)) / 8);   // never past full: a big bet on a nearly full bar wastes the rest
  //                // the share of your coin on the table goes toward the next upgrade
  bank -= bet;
  if (campaign) { const f = foe(); cz.ob = cz.oc > 0 ? betFor(cz.oc, oppBet(cz.oc, bank + bet, Math.max(1, C_ROUNDS - cz.played), f.skill, Math.random)) : 0; cz.oc -= cz.ob; cz.idOn = false; cz.trick = null; cz.foeOut = null; cz.dk = false; cz.jolly = false; cz.half = false; foeHand = []; foeHand2 = []; foeIdx = 0; foeHole = true; saveCamp('hand'); }   // the foe stakes its own share (a broke foe sits out)
  if (infinite) saveInf();                          // the stake is at risk from the moment it is down: a reload does not give it back
  player = []; dealer = []; hole = true; outcome = null; coins = [];
  state = 'deal'; say('deal'); focusUp = -1;
  if (shoe.length < 60) { shoe = makeShoe(6, rnd); toast('SHUFFLING 6 DECKS...', 1400); }
  dealCards();
}
// the four cards out, yours first; then naturals, or your turn. (Campaign: the little boy's CRY deals again from here)
function dealCards() {
  const order = campaign && cz.ob ? [player, foeHand, dealer, player, foeHand, dealer] : [player, dealer, player, dealer];   // campaign: you, the foe, the dealer
  order.forEach((h, k) => after(160 + k * 230, () => give(h)));
  after(160 + order.length * 230, () => {
    if (campaign && isBlackjack(dealer)) { hole = false; foeHole = false; after(250, finish); return; }   // the dealer's natural ends it for both of you
    if (campaign && isBlackjack(player)) { foeTurn(); return; }   // your natural: nothing for you to do; the foe plays
    if (isBlackjack(player) || isBlackjack(dealer)) { hole = false; after(250, finish); }
    else { state = 'play'; sel = 0; rollOffer(); say('turn', { p: handTotal(player).total }); }
  });
}
function hit() {
  if (state !== 'play') return;
  offer = false; if (royale) { rz.act('H'); return; }
  if (!shoe.length) shoe = makeShoe(6, rnd);
  give(player, drawFor(shoe, armed));
  armed = null;
  const t = handTotal(player).total;
  if (t > 21) { state = 'deal'; if (campaign) after(380, foeTurn); else { hole = false; after(380, finish); } }
  else if (t === 21) stand();
  else { rollOffer(); say('hit', { p: t }); }
}
function stand() {
  if (state !== 'play') return;
  offer = false; if (royale) { sfx.btn(); rz.act('S'); return; }
  if (!campaign) { state = 'dealer'; say('dealer'); hole = false; }   // campaign: the foe plays before the dealer turns his card
  sfx.btn();
  if (campaign) { state = 'deal'; foeTurn(); } else dealerStep();
}
function dealerStep() {
  after(520, () => {
    if (dealerHits(dealer)) { give(dealer); dealerStep(); } else finish();
  });
}
function finish() {
  const r = settle(player, dealer, bet);
  if (shielded && r.net < 0) r.net = -Math.ceil(bet / 2);         // the Shield: a lost hand costs half
  if (campaign) {                                    // the foe's hand against the dealer, on its own
    let rf = cz.ob ? settleFoe(foeHand, dealer, cz.ob, cz.idOn) : { outcome: 'out', net: 0 };
    if (cz.ob && cz.jolly && foeHand2.length) { const r2 = settleFoe(foeHand2, dealer, cz.ob, cz.idOn); if (r2.net > rf.net) rf = r2; }   // JOLLY ROGER: the better hand counts
    if (cz.half && rf.net < 0) rf = { ...rf, net: -Math.ceil(cz.ob / 2) };   // HALF LOSS
    cz.oc += cz.ob + rf.net; cz.lastO = rf.net; cz.foeOut = rf.outcome; cz.played++; foeHole = false; hole = false;
  }
  outcome = r.outcome; lastNet = r.net;
  bank += bet + r.net;
  hands++; runHands++;
  if (infinite) saveInf();
  if (campaign) saveCamp('fight');
  if (SCORE_END) { runBest = bank; if (!practice) Daily.hand(GAME, day, 0); }     // fixed-length game: the score is what you hold now
  else {                                              // endless game: the score is the most you have held
    if (bank > runBest) runBest = bank;
    if (bank > best) { best = bank; saveBest(); }
    if (!practice) { Daily.hand(GAME, day, runBest); todayBest = Math.max(todayBest, runBest); }
  }
  stat();
  log.push({ n: runHands, pc: player.map(c => ({ r: c.r, s: c.s })), dc: dealer.map(c => ({ r: c.r, s: c.s })), pt: handTotal(player).total, dt: handTotal(dealer).total, outcome, net: r.net, bank });
  state = 'result'; sel = 0; focusUp = -1;
  say('result', { outcome, net: r.net, dealerBust: handTotal(dealer).total > 21, p: handTotal(player).total, d: handTotal(dealer).total });
  resultAt = flashAt = creditBlink = performance.now();
  flashKind = outcome;
  clearing = false; if (royale) { /* Royale never gets here: the shared table settles every hand (royale.js settleRound) */ } else { const id = ++handId; after(HOLD[outcome] || 2000, () => { if (id === handId) clearTable(); }); }   // Royale: the hand stays on the felt until the whole table is done
  if (outcome === 'win' || outcome === 'blackjack') {
    const n = outcome === 'blackjack' ? 46 : 26;
    for (let i = 0; i < n; i++) coins.push({ x: 10 + Math.random() * 290, y: -12 - Math.random() * 150, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60 });
    outcome === 'blackjack' ? sfx.bj() : sfx.win();
  } else if (outcome === 'bust') { shakeEnd = resultAt + 350; sfx.bust(); }
  else if (outcome === 'lose') { shakeEnd = resultAt + 200; sfx.lose(); }
  else sfx.push();
}
// 12-23: there is no "Deal Again" page. The result is HELD for a moment (longer for a blackjack), then the cards are
// taken off the table one at a time, and the bet buttons come back. A press during the hold skips the wait.
const METER_BARS = [1, 2, 3, 4];
// 12-23 late (Eric's idea): the bars get dearer as you get richer, in EVERY mode. Every tenfold step in what you own
// (in Infinite that is table + stash together, so coin parked in the stash still counts) takes one bar off every bet:
//   under 1,000: 1 2 3 4   |   1,000+: 0 1 2 3   |   10,000+: 0 0 1 2   |   100,000+: 0 0 0 1 (and it stays there)
// All in always earns at least one. The gold dots on each bet button show what it earns right now.
const INF_TIERS = [1000, 10000, 100000];
const barsFor = i => royale ? [0, 1, 2, 3][i] : barsForMain(i);   // Royale: one bar less, so 1/8 earns nothing
const barsForMain = i => { const own = infinite ? bank + stash : bank, tier = INF_TIERS.filter(v => own >= v).length; return Math.max(i === 3 ? 1 : 0, METER_BARS[i] - tier); };
let clearing = false, handId = 0;
const HOLD = { blackjack: 2600, win: 2000, bust: 2000, lose: 2000, push: 1700 }, CLEAR_STEP = 240;
function clearTable() {
  if (royale) return;
  if (state !== 'result' || clearing || performance.now() - resultAt < 450) return;
  clearing = true; coins = [];
  const id = handId, total = dealer.length + player.length + foeHand.length + foeHand2.length;
  for (let k = 0; k < total; k++) after(k * CLEAR_STEP, () => { if (id !== handId || state !== 'result') return; if (dealer.length) dealer.pop(); else if (foeHand2.length) foeHand2.pop(); else if (foeHand.length) foeHand.pop(); else player.pop(); sfx.deal(); });
  after(total * CLEAR_STEP + 260, () => { if (id !== handId || state !== 'result') return; clearing = false; next(); });
}
function next() {
  if (royale) return false;
  clearing = false;
  if (state !== 'result' || performance.now() - resultAt < 450) return false;
  coins = [];
  if (campaign) {
    player = []; dealer = []; foeHand = []; foeHand2 = []; outcome = null;
    const end = fightOver(bank, cz.oc, cz.played);
    if (end) { fightEnd(end); return true; }
    if (cz.played >= C_ROUNDS) toast('DEAD EVEN! ONE MORE HAND', 2600);
    if (meter >= 0.999) { meter = 0; openDraft(); } else toBet();
    return true;
  }
  if (infinite && bank <= 0) {                      // cleaned out at the table: it is not over, you go back to your stash
    player = []; dealer = []; outcome = null;
    if (stash <= 0) toast('CLEANED OUT. ' + fmt(GRANT) + ' MORE IN ' + grantIn(), 3200);
    saveInf(); toBet(); return true;
  }
  if (bank <= 0 || (cap() && runHands >= cap())) { endRun(); return false; }   // broke (or, in a fixed-length game, the last hand is played)
  player = []; dealer = []; outcome = null;         // 12-22: the table is cleared while you choose a bet
  if (meter >= 0.999) { meter = 0; openDraft(); }       // nothing carries over: the bar starts again from empty   // you have staked a whole purse's worth since the last one: the house's offer of three
  else toBet();
  return true;
}
function loadBoard() {
  const id = asyncId;
  boardAt = performance.now();
  try { top(GAME, day, 10).then(b => { if (running && id === asyncId && b && b.rows && state !== 'scores' && state !== 'saving') board = b; }, () => {}); } catch (e) { /* ignore */ }
}
function toName() {
  if (state !== 'broke' || performance.now() - brokeAt < 600) return;
  let last = '';
  try { last = clean(localStorage.getItem(NAMEKEY)); } catch (e) { /* ignore */ }
  nm = (last || 'AAA').padEnd(6, ' ').split('');
  ns = 0;
  state = 'name'; sel = 5;
}
const LETTERS = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function nameKey(k) {
  if (state !== 'name') return;
  if (k.length === 1 && k >= 'a' && k <= 'z') { nm[ns] = k.toUpperCase(); if (ns < 5) ns++; }
  else if (k === ' ') { nm[ns] = ' '; if (ns < 5) ns++; }
  else if (k === 'Backspace') { if (nm[ns] !== ' ') nm[ns] = ' '; else if (ns > 0) { ns--; nm[ns] = ' '; } }
  else if (k === 'Delete') nm[ns] = ' ';
  else if (k === 'ArrowLeft') ns = Math.max(0, ns - 1);
  else if (k === 'ArrowRight') ns = Math.min(5, ns + 1);
  else if (k === 'ArrowUp' || k === 'ArrowDown') nm[ns] = LETTERS[(LETTERS.indexOf(nm[ns]) + (k === 'ArrowUp' ? 1 : 26)) % 27];
  else if (k === 'Enter') { confirmName(); return; }
  sfx.btn();
}
function confirmName() {
  if (state !== 'name') return;
  const name = clean(nm.join('')) || 'AAA';
  try { localStorage.setItem(NAMEKEY, name); } catch (e) { /* ignore */ }
  myRow = { name, score: runBest };
  state = 'saving';
  const id = ++asyncId;
  let done = false, tm = 0;
  const fin = res => {
    if (done) return;
    done = true; clearTimeout(tm);
    if (!running || id !== asyncId) return;
    if (res && Array.isArray(res.rows)) board = res;
    else {                                          // network trouble: show what we know plus this score
      const rows = [...((board && board.rows) || []), myRow].sort((a, b) => b.score - a.score).slice(0, 10);
      board = { rows, shared: false, rank: rows.indexOf(myRow) + 1 };
    }
    myRank = board.rank || 0;
    state = 'scores'; scoresAt = performance.now(); sel = 0;
    sfx.coin(); stat();
  };
  tm = setTimeout(() => fin(null), 6000); timers.push(tm);
  try { submit(GAME, day, name, runBest, 10).then(fin, () => fin(null)); } catch (e) { fin(null); }
}
function isAttract(t) { return false; }             // 12-21: an idle machine no longer cycles the score table
// today's other scores, for the curve. Real ones when the shared board is on and has enough of them; until then a
// made-up crowd (the same for everyone on the day), which the screen says plainly: DEMO CROWD
function loadCrowd() {
  const r = Daily.rng(day + '|crowd'), demo = [];
  for (let i = 0; i < 400; i++) { const g1 = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()); demo.push(SCORE_END ? (r() < .32 ? 0 : Math.max(1, Math.round(Math.exp(Math.log(START_BANK * 1.5) + .8 * g1)))) : Math.max(START_BANK, Math.round(Math.exp(Math.log(START_BANK * 1.9) + .45 * g1)))); }
  crowd = demo; crowdReal = false;
  const id = asyncId;
  try { top(GAME, day, 500).then(b => { if (running && id === asyncId && b && b.shared && b.rows.length >= 30) { crowd = b.rows.map(q => q.score); crowdReal = true; } }, () => {}); } catch (e) { /* stays the demo crowd */ }
}
function endRun() {
  state = 'over'; overAt = performance.now(); sel = 1; scroll = 0; focusUp = -1; coins = [];
  if (SCORE_END) runBest = bank;
  if (runBest > best) { best = runBest; saveBest(); }
  if (!practice) { Daily.score(GAME, day, runBest); todayBest = Math.max(todayBest, runBest); }
  if (bank <= 0) { sfx.lose(); say('broke'); } else { sfx.bj(); say('end'); }
  loadCrowd();
  if (!practice) Daily.finish(GAME, day, { score: runBest, log });   // the day's game is played: from now until midnight the Daily screen is this end card
  stat();
  let who = ''; try { who = clean(localStorage.getItem(NAMEKEY)); if (!who) { who = Array.from({ length: 6 }, () => String.fromCharCode(65 + Math.random() * 26 | 0)).join(''); } } catch (e) { who = 'AAAAAA'; }   // a nameless player's score goes under a throwaway tag; it is not saved as their name
  if (!practice) try { submit(GAME, day, who, runBest, 10).catch(() => {}); } catch (e) { /* the board is optional */ }      // posted under a random tag: nobody types a name any more
}
const beat = () => crowd && crowd.length ? Math.round(crowd.filter(v => v < runBest).length / crowd.length * 100) : 0;
function shareRun() {
  const marks = log.map(h => h.net > 0 ? (h.outcome === 'blackjack' ? 'B' : 'W') : h.net < 0 ? 'L' : 'P').join('');
  let done = null;
  if (opts.onShare) try { done = opts.onShare({ score: runBest, text: short(runBest), hands: log.length, beat: beat(), real: crowdReal, marks, attempt: runNo, todayBest }); } catch (e) { /* the page's business */ }
  Promise.resolve(done).then(ok => { if (running) toast(ok === false ? 'COULD NOT COPY HERE' : 'COPIED!! PASTE IT ANYWHERE', 1800); }, () => { if (running) toast('COULD NOT COPY HERE', 1800); });   // say so only once the page has really copied it
}
function findCoin() {
  if ((state !== 'scores' && state !== 'over') || performance.now() - (state === 'over' ? overAt : scoresAt) < 500) return;
  bank = START_BANK; runBest = START_BANK; runHands = 0;
  pending = false; popKind = null; armed = null; offer = false; myRow = null; myRank = 0;
  idleAt = performance.now();
  player = []; dealer = []; outcome = null; bet = 0;
  newRun();
  if (!board) loadBoard();
  state = 'bet'; sel = lastBet;
  creditBlink = performance.now();
  toast('YOU FOUND ' + fmt(START_BANK) + ' UNDER THE TABLE!'); say('bet', { again: true });
  sfx.coin();
}

/* ------------------------------------------------------------------ buttons */

const BTN_COL = [['#8c1c1c', '#d0625a', '#460a0a'], ['#27456e', '#7f9cc4', '#10203a'], ['#2f6a30', '#84c07a', '#123414'], ['#8a5a1c', '#d9a860', '#40280a']];   // oxblood, ink blue, bottle green, ale
function buttons() {
  if (royale && state !== 'bet' && state !== 'play' && state !== 'draft' && state !== 'replace') return [];
  if (campaign && state === 'map') return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[2], kind: 'big', sz: 2, label: 'ONWARD', hint: 'MEET ' + foe().name, act: goIntro }];
  if (campaign && state === 'intro') return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[0], kind: 'big', sz: 2, label: 'RUMBLE!', hint: 'THREE HANDS. MORE COIN WINS', act: beginFight }];
  if (campaign && state === 'fightwon') return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[2], kind: 'big', sz: 2, label: 'ONWARD', hint: 'BACK TO THE MAP', act: goMap }];
  if (campaign && state === 'actdone' && !cz.rare) return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[1], kind: 'big', sz: 2, label: 'REWARD', hint: 'A RARE UPGRADE FOR THE BOSS', act: bossReward }];
  if (campaign && state === 'actdone' && !cz.shopped) return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[3], kind: 'big', sz: 2, label: 'THE SHOP', hint: 'SPEND YOUR COIN ON UPGRADES', act: openShop }];
  if (campaign && state === 'shop') return [{ x: 96, y: 190, w: 128, h: 34, col: BTN_COL[3], kind: 'key', label: 'LEAVE', act: leaveShop }];
  if (campaign && state === 'actdone' && ACTS[cz.act + 1]) return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[2], kind: 'big', sz: 2, label: 'ONWARD', hint: 'TO ' + ACTS[cz.act + 1].title, act: nextAct }];
  if (campaign && (state === 'runover' || state === 'actdone')) return [{ x: 50, y: 188, w: 220, h: 38, col: BTN_COL[3], kind: 'big', label: 'NEW RUN', hint: state === 'actdone' ? 'FROM THE RAT AGAIN' : 'BACK TO THE RAT WITH 100', act: newCampaign }];
  if (state === 'ready') return [{ x: 26, y: 104, w: 172, h: 46, col: BTN_COL[2], kind: 'start', act: startDaily }];   // 12-21: the Daily waits for this press (on the felt)
  if (state === 'bet') {
    const bs = [];
    for (let i = 0; i < 3; i++) bs.push({ x: 10 + i * 57, y: 188, w: i === 2 ? 55 : 54, h: 38, col: BTN_COL[[0, 1, 3][i]], kind: 'frac', i, off: i < minIdx(), act: () => placeBet(i) });   // three shares; the small ones shut as the stakes rise
    bs.push({ x: 182, y: 188, w: 128, h: 38, col: (now / 250 | 0) & 1 ? ['#c9912a', '#ffe9a8', '#5a3a0a'] : ['#e6b84a', '#fff3c4', '#6a4a10'], kind: 'don', i: 3, act: () => placeBet(3) });   // wider by half the old 1/3 button
    return bs;
  }
  if (state === 'play') return [
    { x: 10, y: 188, w: 146, h: 38, col: offer && (now / 200 | 0) & 1 ? ['#d0a000', '#fff080', '#705000'] : BTN_COL[2], kind: 'big', label: 'HIT', offer, hot: offer || !!armed,
      hint: offer ? '+FREE UPGRADE IF U HIT+' : armed ? 'NEXT: 7 OR ' + (armed === 'low' ? 'LOWER' : 'HIGHER') : '(H) ONE MORE CARD', act: hit },
    { x: 162, y: 188, w: 148, h: 38, col: BTN_COL[0], kind: 'big', label: 'STAND', hint: "(S) I'M GOOD", act: stand },
  ];
  if (state === 'result') return [];                // nothing to press: the table clears itself (clearTable)
  if (state === 'draft') return [{ x: 96, y: 190, w: 128, h: 34, col: BTN_COL[3], kind: 'key', label: 'NO THANKS', act: skipDraft }];
  if (state === 'replace') return [{ x: 86, y: 190, w: 148, h: 34, col: BTN_COL[3], kind: 'key', label: 'KEEP MINE', act: skipDraft }];
  if (state === 'over') return [
    { x: 10, y: 188, w: 120, h: 38, col: BTN_COL[1], kind: 'big', label: 'SHARE', sz: 2, hint: 'COPY TO CLIPBOARD', act: shareRun },
    practice ? { x: 136, y: 188, w: 174, h: 38, col: BTN_COL[2], kind: 'big', label: 'PLAY AGAIN', hint: 'A NEW RANDOM TABLE', act: findCoin }
      : { x: 136, y: 188, w: 174, h: 38, col: BTN_COL[2], kind: 'big', label: 'PRACTICE', hint: 'THE DAILY IS DONE. PLAY ON FOR FUN', act: () => { if (opts.onPractice) opts.onPractice(); } },   // one daily a day: after it, this screen is the Daily screen
  ];
  if (state === 'broke') return [{ x: 38, y: 189, w: 244, h: 36, col: BTN_COL[3], kind: 'wide', label: 'ENTER YOUR NAME', act: toName }];
  if (state === 'name') {
    const bs = ['<', '^', '~', '>', 'DEL'].map((label, i) => ({ x: 10 + i * 43, y: 189, w: 40, h: 36, col: BTN_COL[i === 4 ? 0 : 1], kind: 'key', label, act: () => nameKey(['ArrowLeft', 'ArrowUp', 'ArrowDown', 'ArrowRight', 'Backspace'][i]) }));
    bs.push({ x: 225, y: 189, w: 85, h: 36, col: BTN_COL[2], kind: 'key', label: 'OK', act: confirmName });
    return bs;
  }
  if (state === 'scores') return [{ x: 38, y: 189, w: 244, h: 36, col: BTN_COL[3], kind: 'wide', label: 'LOOK UNDER THE TABLE', small: true, act: findCoin }];
  return [];
}
function press(i) {
  const bs = buttons();
  if (!bs[i]) return;
  sel = i; pressI = i; pressT = performance.now();
  sfx.btn();
  bs[i].act();
}
function drawButtons(t) {
  const bs = buttons();
  if (!bs.length) {
    R(37, 192, 246, 30, '#000'); R(38, 193, 244, 28, '#555');
    textC(royale ? royaleIdle() : state === 'saving' ? 'SAVING...' : state === 'foe' ? foe().short + "'S TURN..." : state === 'dealer' ? "DEALER'S TURN..." : 'NO MORE BETS...', 160, 200, '#bbb', 1, 2);
    return;
  }
  bs.forEach((b, i) => {
    const pr = i === pressI && t - pressT < 130 ? 1 : 0, x = b.x + pr, y = b.y + pr;
    if (i === sel && focusUp < 0 && !((state === 'draft' || state === 'replace') && draftRow === 0)) { const c = (t / 160 | 0) & 1 ? '#fff' : '#ffd75a'; R(x - 2, y - 2, b.w + 4, b.h + 4, c); }
    R(x - 1, y - 1, b.w + 2, b.h + 2, '#000');
    R(x, y, b.w, b.h, b.col[0]);
    R(x, y, b.w, 2, b.col[1]); R(x, y, 2, b.h, b.col[1]);
    R(x, y + b.h - 2, b.w, 2, b.col[2]); R(x + b.w - 2, y, 2, b.h, b.col[2]);
    const cx = x + b.w / 2;
    if (b.off) { R(x, y, b.w, b.h, 'rgba(12,6,3,0.78)'); mini('SHUT', cx, y + 16, '#8a7a5a'); return; }
    if ((b.kind === 'frac' || b.kind === 'don') && state === 'bet') { const nb = barsFor(b.kind === 'don' ? 3 : b.i); for (let k = 0; k < nb; k++) { R(x + 2, y + 3 + k * 5, 4, 4, '#000'); R(x + 3, y + 4 + k * 5, 2, 2, '#ffd75a'); } }   // how many meter bars this bet earns
    if (b.kind === 'frac') {
      textC(FRAC_LABEL[b.i], cx - 2, y + 5, '#fff', 2, 2, '#000');
      R(x + 3, y + 24, b.w - 6, 11, '#000');
      textC(fit(betFor(bank, b.i), 6), cx, y + 26, '#ffd75a');
    } else if (b.kind === 'don') {
      textS('DOUBLE OR', x + 10, y + 3, '#8c1010', '#fff', 1, 2);   // 12-23: three to the right, clear of the meter dots
      textS('NOTHING!', x + 10, y + 19, '#000', '#fff', 1, 2);
      g.drawImage(spr[16], x + 90, y + 3 + ((t / 200 | 0) & 1));   // a size down: the 20 was too tall for the button
      R(x + 70, y + 21, 52, 12, '#000');
      textC(fit(bank, 6), x + 96, y + 23, '#ffd75a');
    } else if (b.kind === 'big') {
      const big = b.sz || (b.label.length > 6 ? 2 : 3);   // long words (PLAY AGAIN) go a size down; a button can ask for its own size
      textC(b.label, b.offer ? x + 42 : cx, y + (big === 3 ? 4 : 7), '#fff', big, big, '#000');
      if (b.offer) {                                // the bait: a flashing burst on the button
        const a = (t / 140 | 0) & 1, bx = x + 82, by = y + 3, c1 = a ? '#c8322c' : '#ffd75a', c2 = a ? '#ffd75a' : '#c8322c';
        R(bx - 3, by + 4, 64, 12, c1); R(bx + 4, by - 2, 50, 24, c1); R(bx, by + 1, 58, 18, c2);
        textC('+UPGRADE!', bx + 29, by + 3, a ? '#8c1010' : '#fff', 1, 2);
      }
      mini(b.hint, cx, y + 29, b.hot && (t / 150 | 0) & 1 ? '#fff' : '#ffd75a');   // 12-22: the yellow line under a button is in the small letter
    } else if (b.kind === 'start') {
      if (startSpr) { const sx = Math.round(cx - 84); g.drawImage(startSpr[2], sx + 1, y + 1); g.drawImage(startSpr[3], sx + 1, y + 20); g.drawImage(startSpr[0], sx, y); g.drawImage(startSpr[1], sx, y + 19); }
      else { textC('START DAILY', cx, y + 6, '#fff', 2, 2, '#000'); textC('CHALLENGE', cx, y + 24, '#fff', 2, 2, '#000'); }
      R(x + 2, y + b.h - 4, b.w - 4, 1, (t / 300 | 0) & 1 ? '#ffd75a' : b.col[1]);
    } else if (b.kind === 'key') {
      textC(b.label, cx, y + 11, '#fff', 2, 2, '#000');
    } else {
      if (b.small) textC(b.label, cx, y + 10, '#fff', 1, 2, '#000');
      else textC(b.label, cx, y + 9, '#fff', 2, 2, '#000');
      textC('PRESS ANY BUTTON', cx, y + 26, (t / 300 | 0) & 1 ? '#ffd75a' : '#f0e2bd');
    }
  });
}

/* ------------------------------------------------------------------ scene */

const CW = 26, CH = 36;
function drawCard(c, x, y, down) {
  R(x, y, CW, CH, '#000'); R(x + 1, y + 1, CW - 2, CH - 2, '#f4ead0');
  if (down) { g.drawImage(backSpr, x, y); return; }
  if (c.ration) {                                   // Chef Cliff's RATIONS: a loaf and the number it is worth
    R(x + 1, y + 1, CW - 2, CH - 2, '#efe0b8'); text(String(c.v), x + 3, y + 3, '#6a3a12');
    R(x + 6, y + 16, 14, 8, '#000'); R(x + 7, y + 15, 12, 8, '#c08a3c'); R(x + 8, y + 15, 10, 2, '#e0b060'); R(x + 9, y + 18, 1, 3, '#8a5a24'); R(x + 13, y + 18, 1, 3, '#8a5a24'); R(x + 16, y + 18, 1, 3, '#8a5a24');
    mini('RATION', x + 13, y + 27, '#6a3a12'); return;
  }
  const col = c.s < 2 ? '#b01818' : '#101010', rk = RANKS[c.r];
  text(rk, x + 3, y + 3, col);
  suit(c.s, x + 17, y + 3, col);
  if (c.r > 10) {                                   // court cards: a gilt panel under a little crown, and the card's vice on it
    R(x + 4, y + 14, 18, 19, col); R(x + 5, y + 15, 16, 17, '#e6c35a');
    R(x + 7, y + 12, 2, 2, col); R(x + 12, y + 11, 2, 3, col); R(x + 17, y + 12, 2, 2, col);
    const ox = x + 5, oy = y + 15;
    if (c.r === 13) {                               // King: ale
      R(ox + 3, oy + 5, 8, 11, '#000'); R(ox + 4, oy + 6, 6, 9, '#9a6a2c'); R(ox + 4, oy + 8, 6, 1, '#3a2110'); R(ox + 4, oy + 12, 6, 1, '#3a2110');
      R(ox + 11, oy + 7, 2, 1, '#000'); R(ox + 12, oy + 7, 1, 6, '#000'); R(ox + 11, oy + 12, 2, 1, '#000');
      R(ox + 2, oy + 2, 10, 4, '#000'); R(ox + 3, oy + 3, 8, 2, '#fff8e0'); R(ox + 4, oy + 2, 3, 1, '#fff8e0'); R(ox + 8, oy + 1, 2, 2, '#fff8e0');
    } else if (c.r === 12) {                        // Queen: a pipe
      R(ox + 1, oy + 8, 6, 7, '#000'); R(ox + 2, oy + 9, 4, 5, '#8a5a22'); R(ox + 2, oy + 8, 4, 1, '#e8964a');
      R(ox + 6, oy + 12, 3, 2, '#3a2110'); R(ox + 8, oy + 10, 3, 2, '#3a2110'); R(ox + 10, oy + 8, 3, 2, '#3a2110'); R(ox + 12, oy + 6, 3, 2, '#3a2110');
      R(ox + 4, oy + 5, 1, 2, '#6a6a64'); R(ox + 5, oy + 3, 1, 2, '#6a6a64'); R(ox + 3, oy + 1, 2, 2, '#6a6a64');
    } else {                                        // Jack: an axe
      R(ox + 8, oy + 1, 2, 15, '#5a3618'); R(ox + 8, oy + 1, 1, 15, '#a8742e');
      R(ox + 2, oy + 2, 6, 9, '#000'); R(ox + 3, oy + 3, 5, 7, '#cfd3d6'); R(ox + 2, oy + 4, 1, 5, '#fff'); R(ox + 10, oy + 3, 3, 5, '#3a3e47');
    }
  } else suit(c.s, x + 6, y + 15, col, 2);
  if (c.v) { R(x + 15, y + 27, 10, 8, '#5a2a8a'); mini('=' + c.v, x + 20, y + 29, '#fff'); }   // BRIBE NOBLE: it counts as a 2 now
  else if (c.m < 0) { R(x + 15, y + 27, 10, 8, '#2f6a30'); mini('+' + (-c.m), x + 20, y + 29, '#fff'); }   // HEAVE HO: what it gained
  else if (c.m) {                                   // the rat's CLAW: three red scratches and what it lost
    const a = c.clawAt ? Math.min(1, (now - c.clawAt) / 260) : 1;
    g.fillStyle = '#c8322c';
    for (let k = 0; k < 3; k++) for (let j = 0; j < Math.round(18 * a); j++) g.fillRect(x + 5 + k * 6 + (j >> 2), y + 8 + j, 2, 1);
    R(x + 15, y + 27, 10, 8, '#c8322c'); mini('-' + c.m, x + 20, y + 29, '#fff');
  }
}
function drawHand(cards, y, t, hideSecond, x0 = 16, room = 160) {
  const n = cards.length;
  const step = n > 1 ? Math.min(22, Math.floor((room - CW) / (n - 1))) : 0;
  cards.forEach((c, i) => {
    const k = Math.min(1, (t - c.t) / 140);
    const tx = x0 + i * step;
    drawCard(c, Math.round(183 + (tx - 183) * k), Math.round(60 + (y - 60) * k), hideSecond && i === 1);
  });
}
function tag(s, x, y, w, border) { R(x, y, w, 11, border); R(x + 1, y + 1, w - 2, 9, '#000'); text(s, x + 3, y + 2, '#fff'); }
// DEALER / YOU: the blackletter word in a boxed tag; returns the tag's width (bitmap letters until the font is in)
function nameTag(key, x, y, border, plain) {
  const sp = labelSpr && labelSpr[key];
  if (!sp) { const s = plain || key.toUpperCase(), w = tw(s) + 6; R(x, y - 1, w, 13, border); R(x + 1, y, w - 2, 11, '#000'); text(s, x + 3, y + 2, '#fff'); return w; }
  const w = sp.inkW + 7;
  R(x, y - 2, w, 15, border); R(x + 1, y - 1, w - 2, 13, '#000'); g.drawImage(sp, 0, 0, sp.width, 13, x + 3, y - 1, sp.width, 13);
  return w;
}

function drawTable(t) {
  // shoe
  if (!(campaign && state === 'bet')) {              // campaign: the shoe steps aside while the felt shows where the fight stands
    for (let i = 3; i >= 0; i--) drawCard(null, 183 + i, 60 - i, true);
    const shoeSp = labelSpr && labelSpr.shoe;         // "Shoe" in the blackletter, like the other labels on the table
    if (shoeSp) g.drawImage(shoeSp, 0, 0, shoeSp.width, 14, Math.round(197 - shoeSp.inkW / 2), 97, shoeSp.width, 14); else text('SHOE', 185, 99, '#d9c9a0');
  }

  const quiet = campaign && state === 'bet';         // campaign: while you choose a stake the felt shows where the fight stands, so the name tags wait until you bet
  const dw = quiet ? 0 : nameTag('dealer', 14, 59, '#ffd75a');  // both tags start the same distance from the rim
  if (dealer.length) {
    const d = handTotal(dealer).total;
    tag(hole && !peeked ? '??' : String(d), 14 + dw + 3, 59, (hole && !peeked) || d > 9 ? 17 : 11, '#c8322c');
  }
  if (campaign) drawFoeTags(t);                    // its stake and its trick (under its cards, if it holds a lot of them)
  drawHand(dealer, 72, t, hole && !peeked);
  if (shielded && state !== 'result') { const sx = 14 + dw + 26; R(sx, 58, 45, 13, '#46566a'); R(sx + 1, 59, 43, 11, '#000'); mini('SHIELDED', sx + 22, 62, '#c3c8cf'); }

  const yw = quiet ? 0 : nameTag('you', 14, 112, '#f0e2bd');
  if (player.length) {
    const p = handTotal(player);
    const s = p.soft && p.total < 21 ? (p.total - 10) + '/' + p.total : String(p.total);
    tag(s, 14 + yw + 3, 112, tw(s) + 6, '#c8322c');
  }
  if (campaign) { drawHand(player, 125, t, false, 16, 96); drawFoeSide(t); }   // two hands on the one row: yours, the foe's
  else drawHand(player, 125, t, false);
  if (armed) {
    const s = campaign ? 'NEXT 7' + (armed === 'low' ? '-' : '+') : 'NEXT: ' + (armed === 'low' ? '7 OR LOWER' : '7 OR HIGHER');
    tag(s, campaign ? 14 + yw + 30 : 96, 112, tw(s) + 6, (t / 160 | 0) & 1 ? '#ffd75a' : UP_COL[armed]);
  }

  // bet chips
  if (bet && state !== 'bet' && state !== 'broke' && !campaign) {
    const n = [1, 2, 4, 7][lastBet];
    for (let i = 0; i < n; i++) g.drawImage(spr[20], 186, 132 - i * 3);
    text('BET', 187, 152, '#fff');
  }

  // status line: every call on the table is written in ink on a strip of dirty parchment cut to the length of the words
  const INK = '#2a1408', RUST = '#8c1010';
  let msg, col = INK;
  if (t < toastEnd) { msg = toastMsg; col = (t / 150 | 0) & 1 ? RUST : INK; }
  else if (state === 'bet') { msg = minIdx() === 3 ? 'LAST HAND: DOUBLE OR NOTHING!!' : minIdx() === 1 ? 'STAKES ARE UP: 1/4 OR MORE' : 'PLACE YOUR WAGER!'; col = (t / 400 | 0) & 1 ? RUST : INK; }
  else if (state === 'deal') msg = 'DEALING...';
  else if (state === 'play') msg = focusUp >= 0 ? 'ENTER PLAYS IT. DOWN GOES BACK' : 'HIT OR STAND??';
  else if (state === 'foe') msg = foe().short + "'S TURN...";
  else if (state === 'dealer') msg = "DEALER'S TURN...";
  else if (state === 'result') {
    msg = outcome === 'push' ? 'PUSH - YOUR BET IS RETURNED' : lastNet > 0 ? 'YOU WIN ' + fit(lastNet, 12) + '!!' : 'YOU LOSE ' + fit(-lastNet, 12);
    col = lastNet > 0 ? '#2f5a1e' : lastNet < 0 ? RUST : INK;
  }
  if (msg) { ribbon(TX, 160, tw(msg, 1, 1) + 18); textC(msg, TX, 163, col); }

  if (campaign) drawCampFelt(t);                    // between hands: where the fight stands; a trick being played
  // the house's offer after each hand: three to choose from; or, with your hands full, which of yours to give up
  drawDraftBox(t);

  // the upgrade you were just handed, shown big until you bet
  if (popKind && state === 'bet' && t - popAt < 4000) {
    R(22, 60, 180, 96, '#000'); R(23, 61, 178, 94, (t / 160 | 0) & 1 ? '#ffd75a' : '#fff'); R(25, 63, 174, 90, '#1c100a');
    g.drawImage(cardSpr[popKind], 0, 0, 28, 48, 30, 67, 49, 84);
    textC('NEW UPGRADE!!', 142, 74, (t / 200 | 0) & 1 ? '#ffd75a' : '#e8964a', 1, 2);
    textC(UP_NAME[popKind], 142, 98, '#fff', 1, 2);
    textC('PRESS UP TO REACH IT', 142, 126, '#f0e2bd');
  }

  // result banner / stamp (it stays up while the cards come off)
  if (state === 'result') {
    const age = t - resultAt;
    if (outcome === 'bust') {
      const k = age < 180 ? 3 - 2 * (age / 180) : 1;
      g.save(); g.translate(TX - 4, 134); g.rotate(-0.2); g.scale(k, k);
      g.drawImage(stamp, -68, -24); g.restore();
    } else {
      const B = { blackjack: ['BLACKJACK!!', '#a8322c', '#e6b84a'], win: ['WINNER!!', '#2f6a30', '#c8322c'], push: ['PUSH', '#555', '#777'], lose: ['YOU LOSE', '#4a0c0c', '#2a1408'] }[outcome];
      const bl = (t / 180 | 0) & 1;
      R(13, 95, 198, 29, '#000'); R(14, 96, 196, 27, bl ? '#fff' : '#ffd75a'); R(16, 98, 192, 23, bl ? B[1] : B[2]);
      textC(B[0], TX, 99, '#fff', 2, 2, '#000');
      const sub = handTotal(player).total + ' VS ' + handTotal(dealer).total + (outcome === 'blackjack' ? '  PAYS 3 TO 2' : outcome === 'push' ? '' : outcome === 'lose' ? '  HOUSE WINS' : '  NICE ONE');
      textC(sub, TX, 114, '#fff', 1, 1, '#000');
    }
  }
}

// the side post, in real screen rows (not shifted by DY): CREDIT and BET in one line down the left edge, then the vices
const PX = 220, PW = 89;
function panelBox(y, label, val, border, vcol) {
  R(PX, y, PW, 29, border); R(PX + 1, y + 1, PW - 2, 27, '#000');   // 12-23: three rows shorter each, so the upgrade cards show whole above the meter
  //   // 12-22: six rows taller each, taken from the name strip the upgrade slots no longer have
  const sp = labelSpr && labelSpr[label.toLowerCase()];
  if (sp) g.drawImage(sp, 0, 0, sp.width, 14, PX + 5, y + 1, sp.width, 14); else text(label, PX + 5, y + 3, '#fff');
  // the sum: the small letters grown by half (10 high), not doubled (14 high, which read as too tall); plain size if it would not fit
  if (val[0] !== '$') { numText(val, PX + 5, y + 15, vcol, 1.5); return; }
  const num = val.slice(1), k = tw(num) * 1.5 + 17 <= PW - 8 ? 1.5 : 1;
  g.drawImage(coinG[10], PX + 5, y + 15); numText(num, PX + 19, y + (k > 1 ? 15 : 17), vcol, k);
}
// THE RESULTS (12-22), in place of GAME OVER and the name entry. Laid out in table rows (drawn inside the DY shift):
// left, your score for this attempt, today's best, where you fall among today's players on a bell-shaped curve, and
// the day's upgrades; right, every hand you played, newest first, in a strip that scrolls (wheel, drag, up / down)
const ROWH = 34, LIST = { x: 158, y: 68, w: 150, h: 106 };
// a playing card small enough for the history: 11 x 15, the rank over a 5 x 5 suit
const PIP = [[0x0A, 0x1F, 0x1F, 0x0E, 0x04], [0x04, 0x0E, 0x1F, 0x0E, 0x04], [0x0E, 0x15, 0x1F, 0x04, 0x0E], [0x04, 0x0E, 0x1F, 0x15, 0x0E]];
function tinyCard(c, x, y) {
  const col = c.s < 2 ? '#b01818' : '#101010';
  R(x, y, 11, 15, '#000'); R(x + 1, y + 1, 9, 13, '#f4ead0');
  if (c.r === 10) { R(x + 2, y + 2, 1, 5, col); g.fillStyle = col; for (const [px, py, w, h] of [[4, 2, 4, 1], [4, 6, 4, 1], [4, 2, 1, 5], [7, 2, 1, 5]]) g.fillRect(x + px, y + py, w, h); }   // "10": a thin 1 and a thin 0
  else text(RANKS[c.r], x + 3, y + 1, col);
  g.fillStyle = col; const gl = PIP[c.s]; for (let r = 0; r < 5; r++) for (let q = 0; q < 5; q++) if (gl[r] & (16 >> q)) g.fillRect(x + 3 + q, y + 9 + r, 1, 1);
}
function tinyHand(cards, x, y, room) { const step = cards.length > 1 ? Math.min(12, Math.floor((room - 11) / (cards.length - 1))) : 0; cards.forEach((c, i) => tinyCard(c, x + i * step, y)); }
function drawOver(t) {
  R(8, 54, 304, 122, '#120a06'); for (let y = 54; y < 176; y += 2) R(8, y, 304, 1, '#1a0f09'); R(8, 54, 304, 1, '#c9912a'); R(8, 175, 304, 1, '#c9912a'); R(153, 58, 1, 114, '#5a3618');
  // your score
  text('YOUR SCORE', 14, 58, '#b89a6a');
  const sc = short(runBest); g.drawImage(spr[16], 14, 69); text(sc, 34, 70, '#ffd75a', 2, 2);   // 12-22: a size down; at 3x it ran into the line below
  text(practice ? 'PRACTICE BEST ' + fmt(best) : 'DAILY BEST ' + fmt(todayBest), 14, 90, '#f0e2bd'); text(log.length + (log.length === 1 ? ' HAND' : ' HANDS'), 108, 58, '#b89a6a');
  // the curve: today's scores in 26 bins along a logarithmic axis, your bin in gold
  const gx = 14, gy = 111, gw = 130, gh = 29, lo = Math.log(START_BANK * (SCORE_END ? .2 : 1)), hi = Math.log(START_BANK * (SCORE_END ? 16 : 12)), bins = new Array(26).fill(0);
  const binOf = v => SCORE_END ? (v <= 0 ? 0 : Math.max(1, Math.min(25, 1 + Math.floor((Math.log(v) - lo) / (hi - lo) * 25)))) : Math.max(0, Math.min(25, Math.floor((Math.log(Math.max(START_BANK, v)) - lo) / (hi - lo) * 26)));   // fixed-length game: the first bar is everyone who went broke
  if (crowd) for (const v of crowd) bins[binOf(v)]++;
  const peak = Math.max(1, ...bins), mine = binOf(runBest), grow = Math.min(1, (t - overAt) / 700);
  R(gx, gy + gh, gw, 1, '#8a6a3a');
  bins.forEach((b, i) => { const h = Math.max(i === mine ? 3 : 0, Math.round(b / peak * (gh - 2) * grow)); R(gx + i * 5, gy + gh - h, 4, h, i === mine ? ((t / 300 | 0) & 1 ? '#fff3c4' : '#ffd75a') : i < mine ? '#8a6a3a' : '#5a4426'); });
  mini('YOU BEAT ' + beat() + '% OF THE HALL', gx, gy + gh + 4, '#f0e2bd', -1);   // 12-22: no YOU label or marker line: your bar is simply the lit one
  if (!crowdReal) mini('DEMO CROWD', gx + gw, gy + 1, '#6a5238', 1);
  // the day's challenge: which upgrades the house allows today
  mini('YOU START WITH', 14, 163, '#b89a6a', -1);
  START.forEach((tp, i) => { const x = 76 + i * 16; R(x, 157, 13, 17, '#000'); g.drawImage(cardSpr[tp], 4, 4, 20, 30, x + 1, 158, 11, 15); });
  if (practice) { R(gx - 1, gy - 12, gw + 2, gh + 26, '#120a06'); textC('PRACTICE RUN', gx + gw / 2, gy + 4, '#ffd75a'); mini('RANDOM CARDS. NOTHING HERE COUNTS', gx + gw / 2, gy + 18, '#b89a6a'); mini('TOWARD THE DAILY.', gx + gw / 2, gy + 25, '#b89a6a'); }
  // the hands
  text('YOUR HANDS', LIST.x, 58, '#b89a6a');
  const rows = log, max = Math.max(0, rows.length * ROWH - LIST.h); scroll = Math.max(0, Math.min(max, scroll));
  g.save(); g.beginPath(); g.rect(LIST.x, LIST.y, LIST.w, LIST.h); g.clip();
  rows.forEach((h, i) => {                             // one hand: your cards, the dealer's, what it paid; the verdict top right; a rule under it
    const y = LIST.y + i * ROWH - Math.round(scroll); if (y > LIST.y + LIST.h || y + ROWH < LIST.y) return;
    const col = h.net > 0 ? '#a8d46a' : h.net < 0 ? '#e89a8a' : '#f0e2bd', word = { blackjack: 'BLACKJACK', win: 'WIN', lose: 'LOSE', bust: 'BUST', push: 'PUSH' }[h.outcome], X = LIST.x;
    mini('YOU ' + h.pt, X + 1, y + 3, '#b89a6a', -1); mini('DLR ' + h.dt, X + 53, y + 3, '#b89a6a', -1);
    tinyHand(h.pc, X + 1, y + 12, 48); tinyHand(h.dc, X + 53, y + 12, 48);
    const cx = X + 124, amt = (h.net > 0 ? '+' : h.net < 0 ? '-' : '') + short(Math.abs(h.net)), aw = 9 + tw(amt);
    mini('TURN ' + h.n, cx, y + 3, '#8a7a5a'); mini(word, cx, y + 11, col);
    g.drawImage(coinG[7], Math.round(cx - aw / 2), y + 19); text(amt, Math.round(cx - aw / 2) + 9, y + 19, col);
    R(X, y + ROWH - 2, LIST.w - 6, 1, '#5a3618');
  });
  g.restore();
  if (max > 0) { const th = Math.max(12, LIST.h * LIST.h / (rows.length * ROWH)); R(LIST.x + LIST.w - 3, LIST.y, 2, LIST.h, '#2a1a0e'); R(LIST.x + LIST.w - 3, LIST.y + (LIST.h - th) * scroll / max, 2, th, '#c9912a'); }
  else if (!rows.length) text('NO HANDS PLAYED', LIST.x + 28, LIST.y + 44, '#6a5238');
  if (t < toastEnd) { ribbon(160, 159, tw(toastMsg) + 18); textC(toastMsg, 160, 162, '#2a1408'); }   // "copied" and the like, on the same ribbon the table uses
}
let numCv = null;
function numText(str, x, y, col, k) {
  if (k === 1) { text(str, x, y, col); return; }
  if (!numCv) numCv = mk(120, 7);
  const w = tw(str); withCtx(numCv, c => { c.clearRect(0, 0, 120, 7); text(str, 0, 0, col); });
  g.imageSmoothingEnabled = false; g.drawImage(numCv, 0, 0, w, 7, x, y, Math.round(w * k), Math.round(7 * k));
}
function invRect(i) { return { x: PX + 1 + i * 29, y: 125, w: 28, h: 49 }; }   // the card's face only: its name is printed on it, so no strip underneath
function drawPanel(t) {
  const shownUp = state === 'replace' && draftRow === 0 ? slotSel : hoverUp >= 0 ? hoverUp : focusUp;
  const blink = t - creditBlink < 900 && (t / 90 | 0) & 1;
  panelBox(63, 'COIN', fit(bank, 11), '#ffd75a', blink ? '#fff' : '#a8d46a');
  panelBox(93, 'BET', state === 'bet' || (campaign && CAMP_SCREENS.has(state)) ? '-----' : fit(bet, 11), '#c8322c', '#ffd75a');
  R(PX, 123, PW, 59, '#c9912a'); R(PX + 1, 124, PW - 2, 57, '#000');
  // the meter, UNDER the upgrades: how much you have staked toward the next offer; ticks at the eighths; it flashes when one is due
  const full = meter >= 0.999, mw = PW - 4;
  R(PX + 2, 176, mw, 4, '#2a1a0e'); R(PX + 2, 176, Math.round(mw * Math.min(1, meter)), 4, full ? ((t / 160 | 0) & 1 ? '#fff' : '#ffd75a') : '#c9912a');
  for (let k = 1; k < 8; k++) R(PX + 2 + Math.round(mw * k / 8), 176, 1, 4, '#000');
  for (let i = 0; i < MAX_TOKENS; i++) {
    const r = invRect(i), tp = slots[i], live = !!tp && state === 'play', pick = state === 'replace' && draftRow === 0 && i === slotSel;
    if (tp) { g.drawImage(cardSpr[tp], 0, 0, 28, 48, r.x, r.y, 28, 48); R(r.x, r.y + 48, r.w, 1, '#000'); }
    else { R(r.x, r.y, r.w, r.h, '#000'); R(r.x + 1, r.y + 1, r.w - 2, r.h - 2, '#140b06'); for (let q = 3; q < r.h - 3; q += 4) { R(r.x + 3, r.y + q, 1, 2, '#4a3218'); R(r.x + r.w - 4, r.y + q, 1, 2, '#4a3218'); } for (let q = 3; q < r.w - 3; q += 4) { R(r.x + q, r.y + 3, 2, 1, '#4a3218'); R(r.x + q, r.y + r.h - 4, 2, 1, '#4a3218'); } mini('EMPTY', r.x + 14, r.y + 22, '#5a4426'); }
    if (tp && !live && shownUp !== i && state !== 'replace') R(r.x, r.y, r.w, r.h, 'rgba(0,0,0,0.28)');
    if (pick || shownUp === i || live) {            // 12-22: on your turn every card you hold is lit, steadily (no chasing glint), so it is plain they can be played now
      const c = pick ? ((t / 160 | 0) & 1 ? '#ffd75a' : '#fff') : shownUp === i ? '#fff' : '#ffd75a';
      if (live && shownUp !== i && !pick) { R(r.x - 1, r.y - 1, r.w + 2, 1, '#8a6218'); R(r.x - 1, r.y + r.h, r.w + 2, 1, '#8a6218'); R(r.x - 1, r.y, 1, r.h, '#8a6218'); R(r.x + r.w, r.y, 1, r.h, '#8a6218'); }   // a soft outer edge to the glow
      R(r.x, r.y, r.w, 1, c); R(r.x, r.y + r.h - 1, r.w, 1, c); R(r.x, r.y, 1, r.h, c); R(r.x + r.w - 1, r.y, 1, r.h, c);
    }
  }
  if (shownUp >= 0 && slots[shownUp]) {             // a scroll unrolls over COIN and BET and says what the upgrade does
    const tp = slots[shownUp];
    R(PX - 2, 61, PW + 4, 61, '#3e2714');           // the post's own leather behind it, so COIN and BET do not peep round the ragged sides
    g.drawImage(scrollSpr, 218, 62);
    textC('UPGRADE', 265, 73, UP_COL[tp]);
    R(243, 82, 44, 1, '#b89a62');
    UP_SCROLL[tp].forEach((ln, k) => textC(ln, 265, 86 + k * 8, '#2a1408'));
  } else if (campaign && cz && state === 'shop' && cz.shop && cz.shop[shopHover]) {   // a card in the shop under the pointer: the same scroll
    const tp = cz.shop[shopHover].tp;
    R(PX - 2, 61, PW + 4, 61, '#3e2714');
    g.drawImage(scrollSpr, 218, 62);
    textC(TIER[tp].toUpperCase(), 265, 73, UP_COL[tp]);
    R(243, 82, 44, 1, '#b89a62');
    UP_SCROLL[tp].forEach((ln, k) => textC(ln, 265, 86 + k * 8, '#2a1408'));
  } else if (campaign && cz && cz.tricks[hoverTrick]) {   // 12-22 (Eric): a foe's trick under the pointer: the same scroll, saying what it does
    const ab = cz.tricks[hoverTrick][0], nm = ABILITY[ab].name;
    R(PX - 2, 61, PW + 4, 61, '#3e2714');
    g.drawImage(scrollSpr, 218, 62);
    if (tw(nm) <= 66) textC(nm, 265, 73, '#8c1010'); else mini(nm, 265, 74, '#8c1010');
    R(243, 82, 44, 1, '#b89a62');
    ABILITY[ab].lines.filter(Boolean).forEach((ln, k) => mini(ln, 265, 87 + k * 8, '#2a1408'));
  }
}
function drawBroke(t) {
  R(8, 54, 304, 121, '#000');
  for (let y = 54; y < 175; y += 2) R(8, y, 304, 1, '#1c0c08');
  R(8, 54, 304, 2, '#c8322c'); R(8, 173, 304, 2, '#c8322c');
  textC('GAME OVER', 160, 62, (t / 220 | 0) & 1 ? '#c8322c' : '#ffd75a', 4, 5, '#3a0c08');
  if ((t / 400 | 0) & 1) textC('OUT OF COIN', 160, 106, '#fff', 2, 2);
  textC('YOU ARE BROKE. NOT A COIN LEFT.', 160, 127, '#e89a8a');
  textC('CONTINUE? ' + (9 - ((t - brokeAt) / 1000 | 0) % 10), 160, 140, '#f0e2bd', 1, 2);
  textC('HANDS ' + hands + '   HI SCORE ' + fit(best, 12), 160, 161, '#ffd75a');
  g.drawImage(spr[20], 22, 104 + ((t / 300 | 0) & 1)); g.drawImage(spr[20], 278, 104 + (((t / 300 | 0) + 1) & 1));
}

function drawName(t) {
  R(8, 54, 304, 121, '#000');
  for (let y = 54; y < 175; y += 2) R(8, y, 304, 1, '#14100c');
  R(8, 54, 304, 2, '#f0e2bd'); R(8, 173, 304, 2, '#f0e2bd');
  textC('ENTER YOUR NAME', 160, 59, (t / 250 | 0) & 1 ? '#ffd75a' : '#e8964a', 2, 2, '#3a0c08');
  textC('YOUR RUN PEAKED AT ' + fit(runBest, 12), 160, 78, '#fff');
  for (let i = 0; i < 6; i++) {
    const x = 79 + i * 28, on = i === ns && state === 'name';
    R(x, 92, 24, 30, on ? '#ffd75a' : '#555'); R(x + 1, 93, 22, 28, on ? '#2a1408' : '#000');
    if (nm[i] !== ' ') text(nm[i], x + 5, 96, '#fff', 3, 3);
    else R(x + 6, 116, 12, 2, '#555');
    if (on) { text('^', x + 9, 84, '#f0e2bd'); text('~', x + 9, 124, '#f0e2bd'); if ((t / 200 | 0) & 1) R(x + 3, 118, 18, 2, '#c8322c'); }
  }
  if (state === 'saving') textC('SAVING' + '...'.slice(0, 1 + (t / 300 | 0) % 3), 160, 142, '#ffd75a', 2, 2);
  else {
    textC('TYPE A-Z   ARROWS MOVE + CHANGE   ENTER = OK', 160, 138, '#f0e2bd');
    textC('6 LETTERS MAX. KEEP IT CLEAN.', 160, 152, '#e89a8a');
  }
  textC('HANDS ' + hands, 160, 164, '#888');
}
function drawScores(t, attract) {
  R(8, 54, 304, 121, '#000');
  for (let y = 54; y < 175; y += 2) R(8, y, 304, 1, '#1c100a');
  R(8, 54, 304, 2, '#a8322c'); R(8, 173, 304, 2, '#a8322c');
  textC("TODAY'S BEST", 160, 57, ['#ffd75a', '#f0e2bd', '#e8964a'][(t / 250 | 0) % 3], 2, 2, '#3a0c08');
  g.drawImage(spr[12], 70, 58); g.drawImage(spr[12], 238, 58);
  const rows = board ? board.rows : null;
  if (!rows) textC('LOADING...', 160, 105, '#fff', 1, 2);
  else if (!rows.length) textC('NO SCORES YET - BE THE FIRST!', 160, 105, '#fff', 1, 2);
  else rows.slice(0, 10).forEach((r, i) => {
    const x = i < 5 ? 16 : 166, y = 75 + (i % 5) * 16, mine = !attract && myRank === i + 1;
    if (mine) R(x - 4, y - 1, 146, 16, (t / 200 | 0) & 1 ? '#6a2a10' : '#3a1c0a');
    text(String(i + 1).padStart(2, ' ') + ' ' + r.name.padEnd(6, ' ') + ' ' + fit(r.score, 11), x, y, mine ? '#ffd75a' : i === 0 ? '#ffd75a' : i < 3 ? '#f0e2bd' : '#fff', 1, 2);
  });
  if (attract) { if ((t / 400 | 0) & 1) textC('PRESS ANY BUTTON TO PLAY', 160, 157, '#ffd75a'); }
  else if (myRow) textC(myRank ? 'YOU ARE #' + myRank + ' WITH ' + fit(myRow.score, 12) + '!!' : fit(myRow.score, 12) + ' IS NOT IN THE TOP 10. SAD!', 160, 157, '#ffd75a');
  if (board && !board.shared) textC('THIS TABLE ONLY', 160, 165, '#999');
}

const HB = { x: 32, y: 24, w: 256, h: 192 };       // 80% of the picture each way
// HOW TO PLAY (12-22, Eric: smaller, simpler; the upgrades on a page of their own; no key instructions, no red footer)
let helpPage = 0;
const HELP_RULES = ['BEAT THE DEALER: GET CLOSER TO 21.', 'GO OVER 21 AND YOU ARE BUST.', 'CARDS 2 TO 10 COUNT AS SHOWN.', 'J, Q AND K COUNT 10. AN ACE IS 1 OR 11.', 'DEALER STANDS ON 17.', 'BLACKJACK PAYS 3 TO 2.'];
const helpBtn = () => (helpPage ? { x: HB.x + 10, y: HB.y + HB.h - 22, w: 62, h: 14, label: '< RULES' } : { x: HB.x + HB.w - 82, y: HB.y + HB.h - 22, w: 72, h: 14, label: 'UPGRADES >' });
function drawHelp(t) {
  const { x, y, w, h } = HB, ink = '#2a1408', red = '#8c1010', rule = '#b89a6a';
  R(0, 0, W, H, 'rgba(10,5,2,0.6)');
  R(x - 2, y - 2, w + 4, h + 4, '#000'); R(x - 1, y - 1, w + 2, h + 2, '#c9912a'); R(x, y, w, h, '#ead9b0');
  R(x + 3, y + 3, w - 6, 1, rule); R(x + 3, y + h - 4, w - 6, 1, rule); R(x + 3, y + 3, 1, h - 6, rule); R(x + w - 4, y + 3, 1, h - 6, rule);
  textC(helpPage ? 'UPGRADES' : 'HOW TO PLAY', 160, 32, red, 2, 2);
  R(x + 40, 48, w - 80, 1, rule);
  R(x + w - 21, y + 6, 15, 15, '#000'); R(x + w - 20, y + 7, 13, 13, (t / 300 | 0) & 1 ? '#a8322c' : red); text('X', x + w - 16, y + 10, '#fff');
  if (!helpPage) {
    const lines = HELP_RULES.slice();
    if (campaign) lines.splice(4, 0, 'YOU, THEN THE FOE, THEN THE DEALER.', 'AFTER 3 HANDS, MORE COIN WINS.');
    else if (royale) lines.push('LOWEST COIN OUT EVERY ' + CUT_EVERY + ' ROUNDS. BROKE = OUT.');
    lines.forEach((ln, k) => mini(ln, 160, 62 + k * 14, ink));
  } else {                                          // every kind, by how rare it is
    const row = (label, col, tps, y0) => { mini(label, 160, y0, col); const n = tps.length, x0 = 160 - (n * 34 - 6) / 2; tps.forEach((tp, i) => g.drawImage(cardSpr[tp], 0, 0, 28, 48, Math.round(x0 + i * 34), y0 + 8, 28, 48)); };
    row('COMMON', '#6a4a20', UPGRADES.filter(tp => TIER[tp] === 'common'), 54);
    mini('RARE', 120, 116, TIER_COL.rare); g.drawImage(cardSpr.dealer, 0, 0, 28, 48, 106, 124, 28, 48);
    mini('EPIC', 200, 116, TIER_COL.epic); g.drawImage(cardSpr.parley, 0, 0, 28, 48, 186, 124, 28, 48);
  }
  const b = helpBtn(); R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, '#000'); R(b.x, b.y, b.w, b.h, '#8a5a1c'); R(b.x, b.y, b.w, 1, '#d9a860'); textC(b.label, b.x + b.w / 2, b.y + 4, '#fff');
}

function draw(dt) {
  const t = now;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.imageSmoothingEnabled = false;
  R(0, 0, W, H, '#000');
  if (t < shakeEnd) g.translate((t / 40 | 0) & 1 ? 2 : -2, (t / 55 | 0) & 1 ? 1 : -1);
  g.drawImage(bg, 0, 0);

  // (12-21: the bulbs round the rim are gone; the tube is lit by the two wall candles, in crt.js)

  // the sign: the name in blackletter between the vine sprays, HOW TO PLAY on the left, sound on the right
  if (titleSpr) { g.drawImage(titleSpr[2], 72, 11); g.drawImage(titleSpr[(t / 300 | 0) & 1], 70, 9); }
  else textC('21 VICES', 160, 13, (t / 300 | 0) & 1 ? '#fff3c4' : '#fff', 2, 3, '#2a0c08');
  if (vineSpr) g.drawImage(vineSpr, 0, 0);
  if (tagSpr) { g.save(); g.translate(215, 14); g.rotate(.2); g.drawImage(tagSpr, -Math.round(tagSpr.width / 2), -13); g.restore(); }   // tilted: its right end hangs lower than its left
  R(10, 14, 46, 24, '#000'); R(11, 15, 44, 22, '#8c1c1c'); R(11, 15, 44, 1, '#d0625a'); R(11, 36, 44, 1, '#460a0a');
  textC('HOW TO', 33, 18, '#fff'); textC('PLAY', 33, 27, '#fff');
  // two small buttons, one over the other: sound, and the tube's CURVE (only the bulge; the page does the switching, see opts.onCrt)
  R(274, 14, 36, 12, '#000'); R(275, 15, 34, 10, muted ? '#555' : '#2f6a30'); speaker(286, 16, muted);
  R(274, 27, 36, 11, '#000'); R(275, 28, 34, 9, crtOn ? '#27456e' : '#555'); textC('CURVE', 292, 29, crtOn ? '#fff' : '#bbb');

  // the strip: the crier until you sit down, then the high score, large
  if (royale) drawRoyaleStrip(t);
  else if (campaign) drawCampStrip(t);
  else if (infinite) {                                   // the strip shows what you have put by
    const num = short(stash), key = 'stash';
    if (marq) { if (key !== hiStr || !hiSpr) { hiSpr = [inkLine('Your Stash', MARQ_FONT, [255, 215, 90])]; hiStr = key; } if (hiSpr[0]) { const w = hiSpr[0].inkW + 6 + 10 + 4 + tw(num), x = Math.round(160 - w / 2); g.drawImage(hiSpr[0], x, 45); g.drawImage(coinG[10], x + hiSpr[0].inkW + 6, 47); text(num, x + hiSpr[0].inkW + 20, 49, '#ffd75a'); } }
    else textC('YOUR STASH  ' + fmt(stash), 160, 48, '#ffd75a');
  } else if (runLive || state === 'over') {
    const top = bank >= best && runHands > 0 && state === 'result', num = fit(best, 12).slice(1), key = num + (top && (t / 150 | 0) & 1 ? 'w' : 'g');
    if (marq) {                                       // "High Score", the coin, the sum: serif, redrawn only when it changes
      const white = key.endsWith('w');               // the words in the serif; the sum in the game's own digits (the serif's old-style 1 and 0 read as I and o)
      if (key !== hiStr || !hiSpr) { hiSpr = [inkLine('High Score', MARQ_FONT, white ? [255, 255, 255] : [255, 215, 90])]; hiStr = key; }
      if (cap() && state !== 'over') { const hn = 'HAND ' + Math.min(cap(), handNo() - (state === 'bet' || state === 'draft' || state === 'replace' ? 0 : 1)) + '/' + cap(); text(hn, 306 - tw(hn), 49, minIdx() ? '#e8964a' : '#b89a6a'); }
      if (hiSpr[0]) { const w = hiSpr[0].inkW + 6 + 10 + 4 + tw(num), x = Math.round(160 - w / 2); g.drawImage(hiSpr[0], x, 45); g.drawImage(coinG[10], x + hiSpr[0].inkW + 6, 47); text(num, x + hiSpr[0].inkW + 20, 49, white ? '#fff' : '#ffd75a'); }
    } else textC('HIGH SCORE  ' + fit(best, 12), 160, 48, top && (t / 150 | 0) & 1 ? '#fff' : '#ffd75a');
  } else {
    g.save(); g.beginPath(); g.rect(8, 45, 304, 14); g.clip();
    if (marq) { const sp = marq[(t / 700 | 0) % 3], wpx = sp.inkW + 14, off = (t / 26 | 0) % wpx; g.drawImage(sp, 8 - off, 45); g.drawImage(sp, 8 - off + wpx, 45); if (wpx < 320) g.drawImage(sp, 8 - off + 2 * wpx, 45); }
    else { const wpx = TICK.length * 6, off = (t / 22 | 0) % wpx, tc = ['#ffd75a', '#f0e2bd', '#e8964a'][(t / 700 | 0) % 3]; text(TICK, 8 - off, 49, tc); text(TICK, 8 - off + wpx, 49, tc); }
    g.restore();
  }

  const attract = isAttract(t);
  if (attract && !wasAttract && t - boardAt > 30000) loadBoard();
  wasAttract = attract;
  const table = !(state === 'over' || state === 'broke' || state === 'name' || state === 'saving' || state === 'scores' || attract);
  g.save(); g.translate(0, DY);                     // everything on the table was laid out for the old machine, 7 higher
  if (state === 'over') drawOver(t);
  else if (state === 'broke') drawBroke(t);
  else if (state === 'name' || state === 'saving') drawName(t);
  else if (!table) drawScores(t, attract);
  else if (royale) drawRoyale(t);
  else drawTable(t);
  if (campaign && table) drawCampScreen(t);
  g.restore();
  if (table) drawPanel(t);
  if (royale) drawRoyaleVeil(t);
  if (state === 'ready') { const s0 = sel; state = 'bet'; sel = -1; drawButtons(t); state = 'ready'; sel = s0; drawReady(t); }   // the bet buttons wait, dimmed, under the veil
  drawButtons(t);
  textC('FOR AMUSEMENT ONLY - NO CASH VALUE', 160, 232, '#b89a6a');   // back by request (12-22): it sits on the frame under the counter

  // coin shower
  for (const c of coins) {
    c.vy += 260 * dt; c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.y < H) g.drawImage(spr[20], Math.round(c.x), Math.round(c.y));
  }
  // screen flash (slow, low alpha)
  const fa = t - flashAt;
  if (flashKind && fa < 720) {
    if (flashKind === 'win' || flashKind === 'blackjack') { if ((fa / 120 | 0) % 2 === 0) R(0, 0, W, H, 'rgba(255,240,60,0.28)'); }
    else if (flashKind !== 'push' && fa < 300) R(0, 0, W, H, 'rgba(255,0,20,' + (0.4 * (1 - fa / 300)).toFixed(2) + ')');
  }
  if (helpOn) drawHelp(t);
}

// the side panel's buttons, in its own 180 x 136 pixels. off = cannot be used just now
function axButtons() {
  if (royale) return qButtons();
  if (campaign) return campButtons();
  if (lbOpen) return [{ x: 10, y: AX_H - 26, w: 160, h: 18, label: 'BACK', col: BTN_COL[3], act: () => { lbOpen = false; } }];
  const now2 = state === 'bet', bs = [];
  // 12-23 (Eric): CASH OUT in four sizes; DEPOSIT is HALF or ALL only (a small deposit made a small table, and small tables farm the meter cheaply)
  // 12-23 later (Eric): ONE cash-out button, and it takes everything. Partial cash-outs let you shave the table down to any size you liked
  bs.push({ x: 10, y: 58, w: 160, h: 18, label: 'ALL', col: BTN_COL[2], off: !now2 || bank <= 0, act: () => moveCoin(true, 1) });
  [['1/2', .5], ['ALL', 1]].forEach(([label, fr], k) => bs.push({ x: 10 + k * 81, y: 93, w: 79, h: 18, label, col: BTN_COL[1], off: !now2 || stash <= 0, act: () => moveCoin(false, fr) }));
  bs.push({ x: 10, y: 124, w: 160, h: 20, label: 'LEADERBOARD', col: BTN_COL[3], act: () => { lbOpen = true; } });
  return bs;
}
// where your stash stands among everyone's. With no shared board there is only you on it, so this is 1 until there is one
const stashRank = () => 1;
function drawStash(t) {
  R(0, 0, AX_W, AX_H, '#1c100a'); R(2, 2, AX_W - 4, AX_H - 4, '#c9912a'); R(3, 3, AX_W - 6, AX_H - 6, '#2a180c');
  for (let y = 4; y < AX_H - 4; y += 6) R(3, y, AX_W - 6, 1, '#301c0e');
  const right = (str, y, col) => text(str, 170 - tw(str), y, col);
  const draw1 = (b, k) => {
    R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, k === axSel ? '#ffd75a' : '#000'); R(b.x, b.y, b.w, b.h, b.col[0]); R(b.x, b.y, b.w, 2, b.col[1]); R(b.x, b.y + b.h - 2, b.w, 2, b.col[2]);
    textC(b.label, b.x + b.w / 2, b.y + Math.floor((b.h - 7) / 2), '#fff', 1, 1, '#000');
    if (b.off) R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, 'rgba(12,6,3,0.68)');
  };
  if (lbOpen) {
    textC('RICHEST STASHES', 90, 8, '#ffd75a');
    R(10, 19, 160, 1, '#8a6a3a');
    const me = myTag(); text('#1', 10, 26, '#ffd75a'); text(me, 30, 26, '#fff'); const v = short(stash); g.drawImage(coinG[7], 170 - tw(v) - 10, 26); text(v, 170 - tw(v), 26, '#ffd75a');
    mini('THAT IS YOU. NOBODY ELSE IS LISTED YET:', 90, 48, '#b89a6a'); mini('THE SHARED BOARD IS NOT SWITCHED ON,', 90, 56, '#b89a6a'); mini('SO THIS DEVICE ONLY KNOWS YOUR STASH.', 90, 64, '#b89a6a');
    mini('ONLY COIN IN THE STASH COUNTS.', 90, 82, '#8a7a5a'); mini('COIN ON THE TABLE CAN STILL BE LOST.', 90, 90, '#8a7a5a');
  } else {
    text('YOUR STASH', 10, 8, '#b89a6a'); text('#' + stashRank(), 10 + tw('YOUR STASH') + 6, 8, '#ffd75a'); right(myTag(), 8, '#8a7a5a');
    g.drawImage(spr[16], 10, 20); text(short(stash), 30, 21, '#ffd75a', 2, 2);
    grant(); right('NEXT ' + GRANT + ' IN', 20, '#8a7a5a'); right(grantIn(), 30, '#b89a6a');
    R(10, 42, 160, 1, '#8a6a3a');
    text('CASH OUT', 10, 47, '#f0e2bd');
    text('DEPOSIT', 10, 82, '#f0e2bd');
    if (state !== 'bet') mini('BETWEEN HANDS ONLY', 90, 115, (t / 400 | 0) & 1 ? '#e8964a' : '#b89a6a');
  }
  axButtons().forEach(draw1);
}
function axPt(e) { const r = ax.getBoundingClientRect(); return [(e.clientX - r.left) * AX_W / (r.width || 1), (e.clientY - r.top) * AX_H / (r.height || 1)]; }
function axHit(x, y) { return axButtons().findIndex(b => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h); }
function onAx(e) { e.preventDefault(); e.stopPropagation(); audioInit(); const [x, y] = axPt(e), i = axHit(x, y); if (i < 0) return; const b = axButtons()[i]; if (b.off) { toast(b.why || (state !== 'bet' ? 'BETWEEN HANDS ONLY' : 'NOTHING THERE TO MOVE'), 1600); return; } sfx.btn(); b.act(); }
function onAxMove(e) { const [x, y] = axPt(e); axSel = axHit(x, y); }
function onAxLeave() { axSel = -1; }

function frame(ts) {
  if (!running) return;
  raf = requestAnimationFrame(frame);
  if (ts - lastFrame < 30) return;                 // ~30fps is plenty for this fine machine
  const dt = Math.min(0.1, (ts - lastFrame) / 1000);
  lastFrame = ts;
  now = performance.now();
  if (queue.length) {
    const due = [];
    queue = queue.filter(q => (q.t <= now ? (due.push(q), false) : true));
    due.sort((a, b) => a.t - b.t).forEach(q => q.fn());
  }
  draw(dt);
  if ((infinite || royale || campaign) && ax) withCtx(ax, () => (royale ? drawQueue(now) : campaign ? drawCampRoad(now) : drawStash(now)));
  if (royale) royaleTick(now);
  if (campaign && cz && state !== 'runover' && state !== 'actdone' && state !== 'shop') cz.ms = (cz.ms || 0) + dt * 1000;   // the run's clock
}

/* ------------------------------------------------------------------ campaign: you and a foe at the dealer's table */

// 12-22 (Eric). The rules and the foes' minds are in campaign.js; this is the table side. The dealer deals as ever;
// the foe sits on your right (its cards are `foeHand`, its second one face down until the hand is settled). Order:
// you, then the foe (foeTurn, maybe springing its trick: playTrick), then the dealer (dealerTurn). Three hands a fight.
// Between fights: the act's MAP (a tavern, the road left to right to the boss), then the foe's INTRO (its trick as a
// card on the right). While you face a foe it takes the 2D dealer's place on the page (opts.onFoe).
// The run is kept on this device (CAMP_KEY) at every step, and a hand in play is saved as LOST, so a reload can't
// take back a bad hand.
const CAMP_KEY = 'tl:campaign', CAMP_BEST = 'tl:campaign-best';
const CAMP_SCREENS = new Set(['map', 'intro', 'fightwon', 'runover', 'actdone', 'shop']);
const foe = () => ACTS[cz.act].foes[cz.foe];
// THE FACES: the little 24 x 24 drawings in campaign.js (12-22, Eric: "keep the original ones, they were cuter").
// faceSpr[id] = 24 x 24; faceBig[id] = the same doubled, pixel for pixel; faceDim[id] = greyed (a foe not reached yet)
let faceBig = {}, faceDim = {};
function buildFaces() {
  faceSpr = {}; faceBig = {}; faceDim = {};
  for (const id in FACES) {
    const c = mk(24, 24), x = c.getContext('2d');
    FACES[id].forEach((row, y) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') { x.fillStyle = FACE_PAL[row[i]] || '#f0f'; x.fillRect(i, y, 1, 1); } });
    faceSpr[id] = c;
    const bg = mk(48, 48), bx = bg.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(c, 0, 0, 48, 48); faceBig[id] = bg;
    const d = mk(24, 24), dx = d.getContext('2d'); dx.drawImage(c, 0, 0); const im = dx.getImageData(0, 0, 24, 24), p = im.data;
    for (let q = 0; q < p.length; q += 4) { const l = (p[q] * .3 + p[q + 1] * .59 + p[q + 2] * .11) * .55; p[q] = p[q + 1] = p[q + 2] = l; }
    dx.putImageData(im, 0, 0); faceDim[id] = d;
  }
}
// each foe's trick as a card, the same make as the upgrade cards: its face on the parchment, the trick's name under it
function buildFoeCards() {
  foeCardSpr = {};
  for (const a of ACTS) for (const f of a.foes) {
    const c = mk(28, 48), ink = '#2a1408';
    withCtx(c, () => {
      R(0, 0, 28, 48, '#000'); R(1, 1, 26, 46, f.boss ? '#8c1c1c' : '#5a3a7a'); R(2, 2, 24, 44, '#ead9b0');
      R(3, 3, 22, 1, '#b89a6a'); R(3, 44, 22, 1, '#b89a6a'); R(3, 3, 1, 42, '#b89a6a'); R(24, 3, 1, 42, '#b89a6a');
      R(5, 7, 18, 18, '#b89a6a'); R(6, 8, 16, 16, '#d9c39a');   // the face at two thirds, in a small ruled frame
      const fc = faceSpr[f.id]; if (fc) g.drawImage(fc, 0, 0, 24, 24, 6, 8, 16, 16);
      const ls = f.tricks.length > 1 ? f.tricks.map(x => ABILITY_CARD[x[0]][0]) : ABILITY_CARD[f.tricks[0][0]].filter(Boolean);
      const y0 = ls.length > 2 ? 27 : ls.length > 1 ? 30 : 33; ls.forEach((l, k) => mini(l, 14, y0 + k * (ls.length > 2 ? 6 : 7), ink));
    });
    foeCardSpr[f.id] = c;
  }
}
function drawFace(id, x, y, k, dim) { const big = !dim && k >= 2 && faceBig[id], c = big || (dim && faceDim[id]) || faceSpr[id]; if (c) g.drawImage(c, 0, 0, big ? 48 : 24, big ? 48 : 24, x, y, 24 * k, 24 * k); }
function crossOut(x, y, n) { for (let k = 0; k < n; k++) { R(x + k, y + k, 2, 1, '#c8322c'); R(x + n - 1 - k, y + k, 2, 1, '#c8322c'); } }
function setFoeFace(id) { if (opts.onFoe) try { opts.onFoe(null, id ? { rows: FACES[id], pal: FACE_PAL } : null); } catch (e) { /* the page's business */ } }

/* the run */
function saveCamp(stage) {
  if (!campaign || !cz) return;
  const o = { v: 3, act: cz.act, foe: cz.foe, bank, slots, meter, stage, oc: cz.oc, played: cz.played, tricks: cz.tricks, ms: Math.round(cz.ms || 0) };
  if (stage === 'hand') Object.assign(o, { stage: 'fight', oc: cz.oc + cz.ob, played: cz.played + 1 });   // saved as LOST (the foe's hand as a push): a reload in the middle of a hand forfeits it
  try { localStorage.setItem(CAMP_KEY, JSON.stringify(o)); } catch (e) { /* private mode */ }
}
// YOUR BEST (12-22, Eric): the most foes a run has beaten, and how long that run took to get there (play time: the clock
// runs while the campaign is open, and is kept with the run). Same count, the quicker time stands
const campBestRec = () => { try { const o = JSON.parse(localStorage.getItem(CAMP_BEST) || '0'); return typeof o === 'number' ? { n: o, ms: 0 } : o && typeof o.n === 'number' ? o : { n: 0, ms: 0 }; } catch (e) { return { n: 0, ms: 0 }; } };
const campBest = () => campBestRec().n;
function recordBest(n) { const b = campBestRec(), ms = Math.round(cz.ms || 0); if (n > b.n || (n === b.n && (!b.ms || ms < b.ms))) try { localStorage.setItem(CAMP_BEST, JSON.stringify({ n, ms })); } catch (e) { /* private mode */ } }
const clock = ms => { const s = Math.floor(ms / 1000), p = v => String(v).padStart(2, '0'); return (s >= 3600 ? Math.floor(s / 3600) + ':' + p(Math.floor(s / 60) % 60) : Math.floor(s / 60)) + ':' + p(s % 60); };
// 12-22 (Eric): which act and which foe you got up to ("ACT II - CHEF CLIFF"); the whole climb = BEAT THE VICE KING
const BEST_ALL = () => ACTS.reduce((a, x) => a + x.foes.length, 0);
const bestLabel = () => { let n = campBest(); if (!n) return 'NONE YET'; if (n >= BEST_ALL()) return 'BEAT ' + ACTS[ACTS.length - 1].foes.slice(-1)[0].name; for (const a of ACTS) { if (n <= a.foes.length) return a.name + ' - ' + a.foes[n - 1].name; n -= a.foes.length; } return 'NONE YET'; };
function loadCamp() {
  cz = { act: 0, foe: 0, oc: 0, ob: 0, played: 0, uses: 0, idOn: false, between: false, fighting: false, trick: null, last: null, endAt: 0, confirmAt: 0, lastO: 0, foeOut: null };
  bank = START_BANK; slots = START.slice(); meter = 0; foeHand = []; foeHole = true;
  let o = null; try { o = JSON.parse(localStorage.getItem(CAMP_KEY) || 'null'); } catch (e) { /* a new run */ }
  if (o && o.v === 3 && ACTS[o.act] && ACTS[o.act].foes[o.foe]) {
    cz.act = o.act; cz.foe = o.foe; bank = Math.max(0, Math.floor(o.bank) || 0); cz.ms = +o.ms || 0;
    if (Array.isArray(o.slots) && o.slots.length === MAX_TOKENS) slots = o.slots.map(tp => (ALL_UPS.includes(tp) ? tp : null));
    if (typeof o.meter === 'number') meter = Math.max(0, Math.min(1, o.meter));
    if (o.stage === 'fight') { cz.fighting = true; cz.oc = Math.max(0, Math.floor(o.oc) || 0); cz.played = o.played | 0; cz.tricks = Array.isArray(o.tricks) ? o.tricks : ACTS[o.act].foes[o.foe].tricks.map(x => x.slice()); }
  }
  runBest = bank;
  if (opts.aux) {
    axHost = opts.aux; ax = document.createElement('canvas'); ax.width = AX_W; ax.height = AX_H;
    ax.style.cssText = 'display:block;width:100%;height:100%;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;cursor:pointer;image-rendering:crisp-edges;image-rendering:pixelated;';
    axHost.textContent = ''; axHost.appendChild(ax);
    ax.addEventListener('pointerdown', onAx); ax.addEventListener('pointermove', onAxMove); ax.addEventListener('pointerleave', onAxLeave);
    withCtx(ax, () => drawCampRoad(now));
  }
}
function resumeCamp() {
  if (!cz.fighting) { goMap(); return; }
  setFoeFace(foe().id);
  const end = fightOver(bank, cz.oc, cz.played);
  if (end) fightEnd(end); else { toast('BACK AT THE TABLE', 1800); toBet(); }
}
function clearHands() { player = []; dealer = []; foeHand = []; foeHand2 = []; foeIdx = 0; outcome = null; bet = 0; hole = true; foeHole = true; }
function goMap() {
  state = 'map'; sel = 0; focusUp = -1; clearHands();
  const f = foe(); cz.oc = f.coin; cz.played = 0; cz.tricks = f.tricks.map(x => x.slice()); cz.idOn = false; cz.fighting = false; cz.trick = null; cz.ob = 0;
  setFoeFace(null); saveCamp('intro');
}
function goIntro() {
  state = 'intro'; sel = 0; focusUp = -1; clearHands();
  setFoeFace(foe().id); sfx.btn(); say('cIntro');
}
function beginFight() { cz.fighting = true; saveCamp('fight'); sfx.coin(); creditBlink = performance.now(); toBet(); }
function bossReward() {                            // beating a boss: a RARE upgrade (Dealer Draws), into a free slot or in place of one of yours
  cz.rare = true; cz.between = 'actdone'; offers = UPGRADES.filter(tp => TIER[tp] === 'rare'); offerSel = 0; draftRow = 0; state = 'draft'; takeOffer(0);
}
function fightEnd(end) {
  const a = ACTS[cz.act], f = foe();
  cz.last = { id: f.id, name: f.name, short: f.short, oc: cz.oc }; cz.fighting = false; cz.endAt = performance.now(); sel = 0; focusUp = -1;
  clearHands();
  if (end === 'win') {
    recordBest(cz.act * a.foes.length + cz.foe + 1);
    for (let i = 0; i < 40; i++) coins.push({ x: 10 + Math.random() * 290, y: -12 - Math.random() * 150, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60 });
    if (cz.foe >= a.foes.length - 1) {             // the boss: the act is cleared (a reload from here starts the next act's map)
      state = 'actdone'; cz.rare = false; cz.shopped = false; sfx.bj(); say('cActDone');
      if (ACTS[cz.act + 1]) { const o = { v: 3, act: cz.act + 1, foe: 0, bank: ACTS[cz.act + 1].foes[0].coin, slots, meter, stage: 'intro', ms: Math.round(cz.ms || 0) }; try { localStorage.setItem(CAMP_KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }
      else try { localStorage.removeItem(CAMP_KEY); } catch (e) { /* private mode */ }
    }
    else { state = 'fightwon'; sfx.win(); say('cWon'); cz.foe++; saveCamp('intro'); }
  } else { state = 'runover'; sfx.lose(); say('cOver'); try { localStorage.removeItem(CAMP_KEY); } catch (e) { /* private mode */ } }
}
// THE SHOP (12-22, Eric): at the end of every act, three upgrades for coin: a common (50), the rare (100), an epic (200)
const SHOP_PRICE = { common: 50, rare: 100, epic: 200 };
function openShop() {
  const commons = UPGRADES.filter(tp => TIER[tp] === 'common'), pick = a => a[Math.floor(Math.random() * a.length)];
  cz.shop = [pick(commons), pick(UPGRADES.filter(tp => TIER[tp] === 'rare')), pick(EPICS)].map(tp => ({ tp, price: SHOP_PRICE[TIER[tp]], sold: false }));
  state = 'shop'; offerSel = 0; draftRow = 0; sel = 0; sfx.coin();
}
function buyShop(i) {
  const it = cz.shop && cz.shop[i];
  if (state !== 'shop' || !it) return;
  if (it.sold) { toast('SOLD ALREADY', 1200); return; }
  if (bank < it.price) { toast('NOT ENOUGH COIN', 1400); return; }
  cz.buying = i; cz.placed = false;
  const free = slots.indexOf(null);
  if (free >= 0) { slots[free] = it.tp; cz.placed = true; shopBack(); toast('BOUGHT ' + UP_NAME[it.tp] + '!', 1500); return; }
  cz.between = 'shop'; pickTp = it.tp; slotSel = 0; draftRow = 0; state = 'replace'; sel = 0;   // your three are full: one has to go (KEEP MINE = no sale)
}
function shopBack() {
  const it = cz.shop && cz.shop[cz.buying];
  if (it && cz.placed) { it.sold = true; bank -= it.price; creditBlink = performance.now(); sfx.coin(); }
  cz.buying = -1; cz.placed = false; state = 'shop'; sel = 0;
}
function leaveShop() { cz.shopped = true; if (ACTS[cz.act + 1]) nextAct(); else { state = 'actdone'; sel = 0; } }   // 12-22 (Eric): out of the shop and straight into the next act
function drawShop(t) {
  (cz.shop || []).forEach((it, i) => {
    const cx = 46 + i * 66, on = i === offerSel && draftRow === 0;
    R(cx - 10, 84, 28, 48, 'rgba(0,0,0,0.45)'); R(cx - 11, 83, 28, 48, 'rgba(0,0,0,0.6)');   // 12-22 (Eric): a heavy drop shadow, not a board
    R(cx - 20, 131, 40, 17, 'rgba(12,6,3,0.78)');   // a dark band only behind the words, so they read over the paint
    if (on && !it.sold) R(cx - 17, 77, 34, 54, (t / 160 | 0) & 1 ? '#fff' : '#ffd75a');
    g.drawImage(cardSpr[it.tp], 0, 0, 28, 48, cx - 14, 80, 28, 48);
    mini(TIER[it.tp].toUpperCase(), cx, 132, UP_COL[it.tp] === '#8a6a3a' ? '#b89a6a' : UP_COL[it.tp]);
    const pw = 9 + tw(String(it.price)); g.drawImage(coinG[7], Math.round(cx - pw / 2), 140); text(String(it.price), Math.round(cx - pw / 2) + 9, 140, bank >= it.price ? '#ffd75a' : '#8a5a3a');
    if (it.sold) { R(cx - 14, 80, 28, 48, 'rgba(10,5,2,0.7)'); textC('SOLD', cx, 100, '#c8322c'); }
  });

}
function nextAct() { cz.act++; cz.foe = 0; cz.rare = false; bank = ACTS[cz.act].foes[0].coin; runBest = bank; creditBlink = performance.now(); sfx.coin(); goMap(); }   // 12-22 (Eric): a new act starts you level with its first foe's coin
function newCampaign(act = 0) {                      // act > 0: TESTING (the act list in the side panel) - straight to that act, with its first foe's coin
  try { localStorage.removeItem(CAMP_KEY); } catch (e) { /* private mode */ }
  queue = []; handId++;                                // whatever was still due on the table is dropped
  cz.pick = false; cz.ms = 0;
  cz.act = act; cz.foe = 0; cz.between = false; cz.confirmAt = 0; cz.last = null; cz.rare = false;
  bank = act ? ACTS[act].foes[0].coin : START_BANK; runBest = bank; slots = START.slice(); meter = 0; runHands = 0; hands = 0; log = [];
  peeked = false; shielded = false; armed = null; coins = []; pickTp = null; offers = [];
  sfx.coin(); creditBlink = performance.now(); goMap();
}
function giveUp() {
  if (!(cz.confirmAt && performance.now() - cz.confirmAt < 3000)) { cz.confirmAt = performance.now(); return; }   // 12-22 (Eric): it always asks first
  newCampaign();
}

/* the foe's turn, then the dealer's */
const foeCur = () => (foeIdx ? foeHand2 : foeHand);
function foeTurn() {
  if (!cz.ob || !foeHand.length) { dealerTurn(); return; }   // a broke foe sits the hand out
  state = 'foe'; foeIdx = 0; say('foeTurn'); foeStep(560);
}
function foeStep(ms) {
  const id = handId;
  after(ms, () => {
    if (!campaign || id !== handId || state !== 'foe') return;
    const f = foe(), m = oppTurn({ opp: foeCur(), you: player, up: dealer[0], dk: cz.dk ? dealer : null, ob: cz.ob, yb: bet, tricks: cz.tricks, jolly: cz.jolly, skill: f.skill, left: Math.max(1, C_ROUNDS - cz.played), rnd: Math.random });
    if (m.act === 'trick') playTrick(m.ab, m.target);
    else if (m.act === 'hit') { give(foeCur()); foeStep(640); }
    else if (cz.jolly && foeIdx === 0) { foeIdx = 1; foeStep(640); }   // JOLLY ROGER: on to her second hand
    else dealerTurn();
  });
}
// the dealer turns his card and draws to 17; if nobody is left standing on a live hand he only turns it
function dealerTurn() {
  state = 'dealer'; hole = false; say('dealer');
  const live = h => h.length && handTotal(h).total <= 21 && !isBlackjack(h);
  if (live(player) || (cz.ob && !cz.idOn && (live(foeHand) || (cz.jolly && live(foeHand2))))) dealerStep(); else after(520, finish);
}
// a trick: its name across the felt for a moment, then what it does
function playTrick(ab, target) {
  const id = handId, hand = foeCur(), tr = cz.tricks.find(x => x[0] === ab);
  if (tr) tr[1]--;
  cz.trick = { ab, at: performance.now() }; sfx.trick(); say('trick');
  const go = ms => { if (state === 'foe') foeStep(ms); };
  after(1100, () => {
    if (!campaign || id !== handId || state !== 'foe') return;
    const now2 = performance.now();
    if (ab === 'claw') { const c = player[target]; if (c) { c.m = (c.m || 0) + 1; c.clawAt = now2; } thud(140, 0, .2, .6); swish(0, .12, .5, 1800); go(900); }
    else if (ab === 'heave') { const c = hand[target]; if (c) { c.m = (c.m || 0) - 1; c.clawAt = now2; } sfx.coin(); go(900); }   // +1 to one of its cards
    else if (ab === 'rations') { hand.push({ r: 0, v: target, s: 0, t: now2, ration: true }); sfx.deal(); go(900); }   // a 1, 2 or 3 of its choosing
    else if (ab === 'flatulence') {                 // every card shown at the deal loses 3 (never an ace): your two, the dealer's up card, its own first
      for (const c of [player[0], player[1], dealer[0], hand[0]]) if (c && c.r !== 1) { c.m = (c.m || 0) + 3; c.clawAt = now2; }
      thud(70, 0, .6, .8); swish(0, .5, .35, 500, .5); go(1100);
    } else if (ab === 'trickery') { if (shoe.length < 20) shoe = makeShoe(6, rnd); hand.pop(); give(hand); go(900); }   // its last hit, drawn again
    else if (ab === 'council') { if (shoe.length < 20) shoe = makeShoe(6, rnd); give(hand, drawMatching(shoe, x => x.r > 10) || { r: 13, s: 0 }); go(900); }   // a royal
    else if (ab === 'beckon') { const c = player.pop(); if (c) { c.t = now2; hand.push(c); } sfx.deal(); go(900); }   // your last card into her hand
    else if (ab === 'half') { cz.half = true; sfx.coin(); go(700); }
    else if (ab === 'diplomacy') {                  // the top two: the better one for him, the other to the bottom of the shoe
      if (shoe.length < 20) shoe = makeShoe(6, rnd);
      const a = shoe.pop(), b = shoe.pop(), keep = betterOf(hand, a, b, dealer[0], cz.dk ? dealer : null);
      shoe.unshift(keep === a ? b : a); give(hand, keep); go(900);
    } else if (ab === 'bribe') {                    // every card shown above 7 (but his) becomes a 2: yours, and the dealer's up card
      for (const c of [...player, dealer[0]]) if (c && c.r !== 1 && handTotal([c]).total > 7) { c.v = 2; c.clawAt = now2; }
      sfx.coin(); go(1000);
    }
    else if (ab === 'peek') { cz.dk = true; sfx.btn(); go(700); }   // it knows the dealer's card now (it plays on that)
    else if (ab === 'mimic') { const y = player[0]; if (y) hand[0] = { r: y.r, s: y.s, m: y.m, v: y.v, t: now2 }; sfx.deal(); go(900); }
    else if (ab === 'parley') {                     // her first card and yours change places: you may be bust now
      const a0 = hand[0], b0 = player[0]; if (a0 && b0) { player[0] = { ...a0, t: now2 }; hand[0] = { ...b0, t: now2 }; } swish(0, .12, .5, 2400); sfx.deal(); go(900);
    } else if (ab === 'jolly') {                    // a second hand for her, dealt now
      cz.jolly = true; foeHand2 = []; give(foeHand2); after(230, () => give(foeHand2)); after(700, () => go(0));
    } else if (ab === 'oddjob') {
      if (shoe.length < 20) shoe = makeShoe(6, rnd);
      const c = drawMatching(shoe, x => x.r <= 10) || { r: 1 + Math.floor(Math.random() * 10), s: 0 };
      c.t = now2; hand[target] = c; sfx.deal(); go(900);
    } else if (ab === 'checkid') { cz.idOn = true; sfx.coin(); after(900, () => { if (id === handId && state === 'foe') { if (cz.jolly && foeIdx === 0) { foeIdx = 1; foeStep(0); } else dealerTurn(); } }); }
    else if (ab === 'cry') {                        // the tears wash the cards away: every hand comes off, the same stakes, a fresh deal
      const n = player.length + dealer.length + foeHand.length + foeHand2.length;
      for (let k = 0; k < n; k++) after(k * 110, () => { if (id !== handId) return; if (dealer.length) dealer.pop(); else if (foeHand2.length) foeHand2.pop(); else if (foeHand.length) foeHand.pop(); else player.pop(); sfx.deal(); });
      after(n * 110 + 500, () => { if (id !== handId) return; player = []; dealer = []; foeHand = []; foeHand2 = []; foeIdx = 0; hole = true; foeHole = true; peeked = false; armed = null; state = 'deal'; dealCards(); });
    }
  });
}

/* on the felt */
// the foe's half of your row: its name, its total (?? while its second card is down), its cards, how its hand went
function drawFoeSide(t) {
  const f = foe(), X = 116;
  if (state === 'bet') return;
  const sp = labelSpr && labelSpr['f_' + f.id], need = (sp ? sp.inkW + 7 : tw(f.short) + 6) + 3 + 24, NX = Math.min(X, 213 - need);   // a long name slides left to fit
  const fw = nameTag('f_' + f.id, NX, 112, '#e8964a', f.short);
  if (!cz.ob && !CAMP_SCREENS.has(state) && state !== 'bet') { mini('SITS OUT: BROKE', X + 48, 140, '#8a7a5a'); return; }
  if (foeHand.length) {
    const tt = h => String(handTotal(h).total), s = foeHole ? '??' : tt(foeHand) + (cz.jolly && foeHand2.length ? '/' + tt(foeHand2) : '');
    tag(s, NX + fw + 3, 112, tw(s) + 6, cz.idOn ? '#ffd75a' : '#c8322c');
  }
  if (cz.jolly && foeHand2.length) { drawHand(foeHand, 125, t, foeHole, X, 47); drawHand(foeHand2, 125, t, false, X + 50, 46); if (state === 'foe') R((foeIdx ? X + 50 : X) + 2, 163, 40, 2, '#ffd75a'); }   // her two hands side by side; a bar under the one she is playing
  else drawHand(foeHand, 125, t, foeHole, X, 96);
  if ((state === 'deal' || state === 'play') && cz.ob) {   // 12-22 (Eric): its wager beside its cards while you play; gone on its turn, so its hits have room
    const n = foeHand.length, bx = X + 26 + Math.max(0, n - 1) * Math.min(22, Math.floor(70 / Math.max(1, n - 1))) + 4, str = short(cz.ob);
    g.drawImage(coinG[7], bx, 137); text(str, bx + 9, 137, '#ffd75a');
  }
  if (state === 'result' && cz.foeOut && cz.foeOut !== 'out') {
    const n = cz.lastO, w = { blackjack: 'BLACKJACK', win: 'WIN', lose: 'LOSE', bust: 'BUST', push: cz.idOn ? 'ID: PUSH' : 'PUSH' }[cz.foeOut] + (n ? (n > 0 ? ' +' : ' -') + short(Math.abs(n)) : '');
    tag(w, X + 2, 148, tw(w) + 6, n > 0 ? '#2f6a30' : n < 0 ? '#8c1c1c' : '#555');
  }
}
// its trick, top right of the felt: name, and whether it is still to come
function drawFoeTags(t) {
  if (state === 'bet' || CAMP_SCREENS.has(state) || state === 'draft' || state === 'replace') return;
  const x = 122, y = 59, n = cz.tricks.length, h = 4 + n * 8;   // its tricks, and how many of each are left
  R(x, y, 58, h, '#000'); R(x + 1, y + 1, 56, h - 2, '#2a180c');
  cz.tricks.forEach(([ab, k], i) => {
    const on = (ab === 'checkid' && cz.idOn) || (ab === 'peek' && cz.dk) || (ab === 'jolly' && cz.jolly) || (ab === 'half' && cz.half), used = k <= 0 && !on;
    mini(ABILITY[ab].name + (on ? ' ON' : used ? '' : ' X' + k), x + 29, y + 3 + i * 8, on ? '#e8964a' : used ? '#5a4426' : '#f0e2bd');
  });
}
function drawCampFelt(t) {
  const f = foe();
  if (state === 'bet') {                            // where the fight stands, while you choose a stake
    const extra = cz.played >= C_ROUNDS, gap = bank - cz.oc;
    textC(extra ? 'TIE-BREAK HAND' : 'HAND ' + (cz.played + 1) + ' OF ' + C_ROUNDS, TX, 72, '#ffd75a', 1, 2);
    textC('YOU ' + short(bank) + '   ' + f.short + ' ' + short(cz.oc), TX, 92, '#f0e2bd');
    textC(gap > 0 ? 'YOU LEAD BY ' + short(gap) : gap < 0 ? 'YOU TRAIL BY ' + short(-gap) : 'DEAD EVEN', TX, 104, gap > 0 ? '#a8d46a' : gap < 0 ? '#e89a8a' : '#f0e2bd');
    mini('YOU BOTH PLAY THE DEALER', TX, 124, '#b89a6a');
    mini(extra ? 'MORE COIN AFTER THIS HAND WINS IT' : 'MORE COIN AFTER HAND ' + C_ROUNDS + ' WINS THE WAGER', TX, 132, '#8a7a5a');
  }
  const tr = cz.trick, age = tr ? t - tr.at : 1e9;
  if (tr && tr.ab === 'cry' && age < 2600) for (let k = 0; k < 46; k++) {   // tears: a blue rain over the felt
    const x = 10 + (k * 41) % 200, y = 61 + ((age * .16 + k * 53) % 118) | 0;
    R(x, y, 1, 3, '#78beff'); R(x, y + 3, 1, 1, '#c8e4ff');
  }
  if (tr && tr.ab === 'flatulence' && age < 2600) for (let k = 0; k < 90; k++) {   // a green fog drifting over the felt
    const x = 12 + ((k * 53 + age * .02 * (k % 3 + 1)) % 196) | 0, y = 64 + ((k * 29) % 110), a = Math.max(0, 1 - age / 2600);
    if (a > ((k * 7) % 10) / 10) R(x, y, 3, 2, k & 1 ? '#7a9a3a' : '#5a7a2a');
  }
  if (tr && age < 1500) {                           // the trick's name across the felt
    const bl = (t / 120 | 0) & 1;
    R(24, 80, 176, 56, '#000'); R(25, 81, 174, 54, bl ? '#ffd75a' : '#c8322c'); R(27, 83, 170, 50, '#1c100a');
    drawFace(f.id, 30, 85, 2);
    mini(f.name + ' USES', 84, 89, '#b89a6a', -1);
    const tn = ABILITY[tr.ab].name + '!'; textS(tn, 84, 99, '#ffd75a', '#000', tn.length > 9 ? 1 : 2, 2);   // a long name goes narrow, not off the edge
    mini(ABILITY[tr.ab].lines[0], 84, 119, '#f0e2bd', -1); mini(ABILITY[tr.ab].lines[1] + ' ' + ABILITY[tr.ab].lines[2], 84, 126, '#f0e2bd', -1);
  }
}
function drawCampStrip(t) {
  const a = ACTS[cz.act], f = foe();
  text(a.name, 12, 49, '#b89a6a');
  for (let i = 0; i < a.foes.length; i++) {        // a box a foe, spaced out; the boss's is a bigger red one with a crown
    const f = a.foes[i], x = 12 + tw(a.name) + 8 + i * 11, done = i < cz.foe || state === 'actdone', on = i === cz.foe && state !== 'actdone', lit = on ? ((t / 300 | 0) & 1 ? '#fff' : '#ffd75a') : null;
    if (f.boss) { R(x - 1, 48, 9, 9, lit || (done ? '#c9912a' : '#8c1c1c')); R(x, 49, 7, 7, done ? '#c9912a' : on ? '#c8322c' : '#4a0c0c'); R(x + 1, 51, 1, 2, '#ffd75a'); R(x + 3, 50, 1, 3, '#ffd75a'); R(x + 5, 51, 1, 2, '#ffd75a'); R(x + 1, 53, 5, 1, '#ffd75a'); }
    else R(x, 50, 6, 6, done ? '#c9912a' : lit || '#4a3218');
  }
  if (state === 'map' || state === 'fightwon' || state === 'actdone') return;
  const key = f.id + (marq ? '+' : '-');            // the foe's name in the serif once the font is in, its purse beside it (and its stake in a hand)
  if (campName !== key) { campSpr = marq ? inkLine(TITLE(f.name), MARQ_FONT, [255, 215, 90]) : null; campName = key; }
  const num = short(cz.oc), bs = '';   // (its stake is beside its cards now, not up here)
  if (campSpr) { const w = campSpr.inkW + 6 + 10 + 4 + tw(num + bs), x = Math.max(12 + tw(a.name) + 8 + a.foes.length * 11 + 6, Math.round(160 - w / 2)) /* centred, but never onto the act's boxes */; g.drawImage(campSpr, x, 45); g.drawImage(coinG[10], x + campSpr.inkW + 6, 47); text(num, x + campSpr.inkW + 20, 49, '#ffd75a'); if (bs) text(bs, x + campSpr.inkW + 20 + tw(num), 49, '#e8964a'); }
  else textC(f.name + '  ' + fmt(cz.oc) + bs, 160, 49, '#ffd75a');
  if (!CAMP_SCREENS.has(state)) { const hs = cz.played >= C_ROUNDS && state !== 'result' ? 'TIE-BREAK' : 'HAND ' + Math.min(C_ROUNDS, cz.played + (state === 'result' ? 0 : 1)) + '/' + C_ROUNDS; text(hs, 306 - tw(hs), 49, cz.played >= C_ROUNDS - 1 ? '#e8964a' : '#b89a6a'); }
}

// THE MAP (12-22, Eric): the inside of the tavern, and the road across it from left to right, foe by foe, to the boss
// at the bar. Drawn over the felt in table rows
// 12-22 (Eric: "use a real painting and pixelate it"): Adriaen Brouwer, Interior of a Tavern (c. 1630s, public domain;
// Wikimedia Commons, Google Art Project scan), cropped to the felt, cut down to 204 x 116 and 28 colours with
// error-diffusion dither (assets/tavern.png). The road runs across its floor
const ROAD = [[37, 113], [87, 118], [137, 112], [187, 117]];   // left to right to the boss, across the middle of the picture
const PAINT_X = 10, PAINT_Y = 57, PAINT_W = 204, PAINT_H = 116;
// Act II (12-22): Willem van de Velde the Younger, a harbour pier with ships (c. 1650s-60s, public domain; Boijmans Van
// Beuningen scan on Wikimedia Commons), cut down the same way (assets/harbour.png)
const paints = {};
function buildPainting(k = ACTS[cz.act].paint || 'tavern') {
  if (!paints[k]) { const im = new Image(); paints[k] = { im, ok: false }; im.onload = () => { paints[k].ok = true; }; im.src = new URL('../assets/' + k + '.png', import.meta.url).href; }
  return paints[k].ok ? paints[k].im : null;
}
// the painting in its gilt frame with a plaque on top (the act's map; the shop)
function drawFrame() {                              // the gilt frame round the board (the maps, the shop, the screens between fights)
  R(PAINT_X - 4, PAINT_Y - 4, PAINT_W + 8, PAINT_H + 8, '#1c100a');
  R(PAINT_X - 3, PAINT_Y - 3, PAINT_W + 6, PAINT_H + 6, '#c9912a'); R(PAINT_X - 2, PAINT_Y - 2, PAINT_W + 4, PAINT_H + 4, '#8a6218'); R(PAINT_X - 1, PAINT_Y - 1, PAINT_W + 2, PAINT_H + 2, '#2a180c');
  for (let k = 0; k < PAINT_W + 6; k += 6) { R(PAINT_X - 3 + k, PAINT_Y - 3, 2, 1, '#fff3c4'); R(PAINT_X - 3 + k, PAINT_Y + PAINT_H + 2, 2, 1, '#e6c35a'); }
}
function drawPainted(key, sign) {
  const paintSpr = buildPainting(key);
  drawFrame();
  if (paintSpr) g.drawImage(paintSpr, PAINT_X, PAINT_Y); else R(PAINT_X, PAINT_Y, PAINT_W, PAINT_H, '#24150a');
  const sw = tw(sign) + 12, sx = TX - sw / 2 | 0;
  R(sx - 1, PAINT_Y - 5, sw + 2, 13, '#1c100a'); R(sx, PAINT_Y - 4, sw, 11, '#c9912a'); R(sx + 1, PAINT_Y - 3, sw - 2, 9, '#2a180c'); textC(sign, TX, PAINT_Y - 2, '#ffd75a');
}
function drawTavern(t) {
  drawPainted(ACTS[cz.act].paint || 'tavern', ACTS[cz.act].name + ' - ' + ACTS[cz.act].title);
  const foes = ACTS[cz.act].foes, done = state === 'actdone';
  for (let i = 1; i < ROAD.length; i++) {                                    // the road: a line drawn with a quill, foe to foe
    const [ax, ay] = ROAD[i - 1], [bx, by] = ROAD[i], lit = i <= cz.foe || done, n = bx - ax;
    const pt = k => { const u = k / n; return [ax + k, ay + (by - ay) * u + Math.sin(u * Math.PI * 2 + i * 1.7) * 3 * Math.sin(u * Math.PI)]; };   // a hand's wobble, still at both ends
    for (let k = 0; k <= n; k++) { const [x, y] = pt(k); R(Math.round(x), Math.round(y) - 1, 1, 4, 'rgba(240,226,189,0.35)'); }   // a faint paper-pale edge, so the ink reads on the paint
    for (let k = 0; k <= n; k++) { const [x, y] = pt(k), w = 1 + (Math.sin(k * .45 + i) > -.2 ? 1 : 0); R(Math.round(x), Math.round(y), 1, w, lit ? '#8c1010' : '#2a1408'); }   // the ink, thick and thin as the nib turns; red once walked
  }
  foes.forEach((f, i) => {
    const [cx, cy] = ROAD[i], s = f.boss ? 32 : 28, x = cx - s / 2, y = cy - s / 2, beat = i < cz.foe || done, on = i === cz.foe && !done;
    R(x - 1, y - 1, s + 2, s + 2, on ? ((t / 300 | 0) & 1 ? '#fff' : '#ffd75a') : f.boss ? '#c8322c' : '#000');
    R(x, y, s, s, '#140b06'); drawFace(f.id, x + (s - 24) / 2, y + (s - 24) / 2, 1, !beat && !on);   // greyed until you reach it
    if (on) { const b = (t / 250 | 0) & 1; R(cx - 3, y - 8 + b, 7, 1, '#ffd75a'); R(cx - 2, y - 7 + b, 5, 1, '#ffd75a'); R(cx - 1, y - 6 + b, 3, 1, '#ffd75a'); R(cx, y - 5 + b, 1, 1, '#ffd75a'); }   // you are here
    const lines = f.short.includes(' ') ? [f.short.slice(0, f.short.lastIndexOf(' ')), f.short.slice(f.short.lastIndexOf(' ') + 1)] : [f.short];   // 12-22 (Eric): every name under its portrait; a long one on two lines
    lines.forEach((ln, k) => { const ly = y + s + 2 + k * 7; R(cx - (miniW(ln) >> 1) - 2, ly, miniW(ln) + 4, 7, '#000'); mini(ln, cx, ly + 1, on ? '#ffd75a' : beat ? '#8a7a5a' : '#f0e2bd'); });
  });
}
// the screens between fights, in the box the upgrade offer uses (the map has the whole felt)
function drawCampScreen(t) {
  if (!CAMP_SCREENS.has(state)) return;
  if (state === 'map') { drawTavern(t); return; }
  if (state === 'shop') { drawPainted('market', 'THE SHOP'); drawShop(t); return; }   // 12-22 (Eric): the shop over the whole board, a market behind it
  const a = ACTS[cz.act], f = foe(), x0 = 82;
  drawFrame(); R(PAINT_X, PAINT_Y, PAINT_W, PAINT_H, '#1c100a'); for (let y = PAINT_Y + 1; y < PAINT_Y + PAINT_H; y += 3) R(PAINT_X, y, PAINT_W, 1, '#22140c');   // 12-22 (Eric): the whole board, no gaps
  const face = (id, col, x) => { R(21, 73, 52, 52, col); R(22, 74, 50, 50, '#2a180c'); drawFace(id, 23, 75, 2); if (x) { R(22, 74, 50, 50, 'rgba(10,5,2,0.45)'); crossOut(24, 76, 46); } };
  if (state === 'intro') {                          // what it does on the left; its trick as a card on the right
    const L = 20;
    text(a.name + ' - ' + (f.boss ? 'THE BOSS' : 'FOE ' + (cz.foe + 1) + ' OF ' + a.foes.length), L, 63, f.boss ? '#e8964a' : '#b89a6a');
    textS(f.name, L, 75, '#ffd75a', '#000', 1, 2);
    g.drawImage(coinG[7], L, 93); text('COIN ' + short(f.coin), L + 10, 93, '#f0e2bd');
    f.tricks.forEach(([ab, n], k) => text(ABILITY[ab].name + ' X' + n, L, 105 + k * 10, '#e8964a'));
    if (f.full) mini('FULL NAME: ' + f.full, L, 108 + f.tricks.length * 10, '#8a7a5a', -1);
    mini('AFTER 3 HANDS, MORE COIN WINS.', L, 151, '#f0e2bd', -1);
    R(150, 67, 32, 52, (t / 300 | 0) & 1 ? '#ffd75a' : '#c9912a'); R(151, 68, 30, 50, '#000');   // its trick as a card, the size of yours, what it does underneath
    g.drawImage(foeCardSpr[f.id], 152, 69);
    if (f.tricks.length > 2) f.tricks.forEach(([ab], k) => mini(ABILITY[ab].brief, 166, 125 + k * 8, '#d9c9a0'));   // three: what each does, one line each (the names are on the left)
    else if (f.tricks.length > 1) f.tricks.forEach(([ab], k) => { mini(ABILITY[ab].name, 166, 124 + k * 14, '#e8964a'); mini(ABILITY[ab].brief, 166, 131 + k * 14, '#d9c9a0'); });
    else ABILITY[f.tricks[0][0]].lines.forEach((ln, k) => mini(ln, 166, 125 + k * 8, '#d9c9a0'));
  } else if (state === 'fightwon') {
    const l = cz.last || {};
    textC(l.name + ' IS BEATEN!', TX, 62, (t / 300 | 0) & 1 ? '#fff3c4' : '#ffd75a', 1, 2);
    R(TX - 15, 75, 30, 30, '#c9912a'); R(TX - 14, 76, 28, 28, '#2a180c'); drawFace(l.id, TX - 12, 78, 1); R(TX - 14, 76, 28, 28, 'rgba(10,5,2,0.45)'); crossOut(TX - 12, 78, 24);   // its face, half size, crossed out
    textC('YOU KEEP', TX, 110, '#b89a6a');
    const kw = 20 + tw(short(bank), 2), kx = Math.round(TX - kw / 2); g.drawImage(spr[16], kx, 120); text(short(bank), kx + 20, 121, '#ffd75a', 2, 2);
    textC('NEXT: ' + f.name, TX, 142, '#f0e2bd');
    mini('COIN ' + short(f.coin) + (f.boss ? '. THE BOSS.' : '.'), TX, 152, f.boss ? '#e8964a' : '#b89a6a');
  } else if (state === 'runover') {
    textS('RUN OVER', Math.round(TX - tw('RUN OVER', 2) / 2), 62, '#c8322c', '#000', 2, 2);
    R(TX - 10, 82, 20, 20, '#c8322c'); R(TX - 9, 83, 18, 18, '#2a180c'); g.drawImage(faceSpr[f.id], 0, 0, 24, 24, TX - 8, 84, 16, 16);   // the one who beat you, small, clear of the title
    textC(f.name + ' TAKES THE WAGER.', TX, 108, '#ffd75a');
    mini('YOU ' + short(bank) + '   ' + f.short + ' ' + short(cz.last ? cz.last.oc : cz.oc), TX, 120, '#b89a6a');
    mini(bank <= 0 ? 'YOU WENT BROKE.' : 'IT ENDED WITH MORE COIN.', TX, 128, '#e89a8a');
    mini('BEATEN THIS RUN: ' + cz.foe + ' OF ' + a.foes.length, TX, 141, '#f0e2bd');
    mini('YOUR BEST: ' + bestLabel(), TX, 149, '#8a7a5a');
  } else {                                          // 12-22 (Eric): smaller and centred
    textC(a.name + ' CLEARED!', TX, 64, (t / 300 | 0) & 1 ? '#fff3c4' : '#ffd75a', 1, 2);
    R(TX - 10, 84, 20, 20, '#c9912a'); R(TX - 9, 85, 18, 18, '#2a180c'); g.drawImage(faceSpr[f.id], 0, 0, 24, 24, TX - 8, 86, 16, 16); crossOut(TX - 8, 86, 16);
    textC('YOU WALK OUT WITH', TX, 112, '#b89a6a');
    const kw = 10 + tw(short(bank)), kx = Math.round(TX - kw / 2); g.drawImage(coinG[7], kx, 123); text(short(bank), kx + 10, 123, '#ffd75a');
    const nx = ACTS[cz.act + 1];
    mini(nx ? 'NEXT: ' + nx.name + ' - ' + nx.title : 'THE NEXT ACT IS STILL BEING BUILT.', TX, 140, '#f0e2bd');
  }
}

/* the side panel: the act's road, small, and the foe's trick in full */
// TESTING aids (the act list, ULTRA LUCK) only on this machine, never on the live site (12-22, Eric)
const DEV = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
function campButtons() {
  const sure = cz && cz.confirmAt && now - cz.confirmAt < 3000, bs = [];
  if (cz && DEV) {                                  // TESTING (12-22, Eric): press the act's name for a list of acts; one starts a new run there
    bs.push({ x: 6, y: 4, w: 58, h: 13, label: ACTS[cz.act].name + ' ~', col: BTN_COL[1], act: () => { cz.pick = !cz.pick; } });
    if (cz.pick) ACTS.forEach((a, k) => bs.push({ x: 6, y: 19 + k * 15, w: 110, h: 14, label: a.name + ' ' + a.title, col: BTN_COL[k === cz.act ? 2 : 3], act: () => newCampaign(k) }));
  }
  if (DEV) bs.push({ x: 5, y: 140, w: 62, h: 11, label: cz && cz.ultra ? 'LUCK: ON' : 'ULTRA LUCK', col: BTN_COL[cz && cz.ultra ? 2 : 0], act: () => { cz.ultra = !cz.ultra; toast(cz.ultra ? 'ULTRA LUCK: BLACKJACK EVERY HAND' : 'ULTRA LUCK OFF', 1800); } });   // TESTING (12-22, Eric): every hand you are dealt is a blackjack
  return [...bs, { x: 10, y: 90, w: 160, h: 15, label: sure ? 'ARE YOU SURE? PRESS AGAIN' : 'NEW RUN', col: BTN_COL[sure ? 0 : 3], act: giveUp }];
}
function drawCampRoad(t) {
  R(0, 0, AX_W, AX_H, '#1c100a'); R(2, 2, AX_W - 4, AX_H - 4, '#c9912a'); R(3, 3, AX_W - 6, AX_H - 6, '#2a180c');
  for (let y = 4; y < AX_H - 4; y += 6) R(3, y, AX_W - 6, 1, '#301c0e');
  if (!cz) return;
  const a = ACTS[cz.act], done = state === 'actdone';
  if (!DEV) text(a.name, 10, 8, '#ffd75a');
  text(a.title, 170 - tw(a.title), 8, '#b89a6a');
  R(10, 18, 160, 1, '#8a6a3a');
  a.foes.forEach((f, i) => {                        // 12-22 (Eric): a foe stays hidden until you reach it
    const x = 7 + i * 44, y = 26, beat = i < cz.foe || done, on = i === cz.foe && !done, seen = i <= cz.foe || done;   // 12-22: a little wider apart, for the larger names
    if (i) R(x - 15, y + 13, 14, 2, beat || on ? '#c9912a' : '#4a3218');
    R(x - 1, y - 1, 30, 30, on ? ((t / 300 | 0) & 1 ? '#fff' : '#ffd75a') : f.boss ? '#8c1c1c' : '#5a3618');
    R(x, y, 28, 28, '#140b06');
    drawFace(f.id, x + 2, y + 2, 1, !seen && !beat);   // 12-22 (Eric): every face shown, greyed until you reach it (no ? or X)
    textC(ONE[f.id] || f.short, x + 14, y + 32, on ? '#ffd75a' : seen ? '#d9c9a0' : '#6a5238');   // 12-22 (Eric): name and coin in the larger letter
    textC(short(f.coin), x + 14, y + 42, seen ? '#b89a6a' : '#5a4426');
  });
  R(10, 80, 160, 1, '#8a6a3a');
  if (done) mini('ACT CLEARED', 90, 84, '#ffd75a');   // (no FACING line: the lit portrait says it)
  campButtons().forEach((b, k) => {
    R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, k === axSel ? '#ffd75a' : '#000'); R(b.x, b.y, b.w, b.h, b.col[0]); R(b.x, b.y, b.w, 2, b.col[1]); R(b.x, b.y + b.h - 2, b.w, 2, b.col[2]);
    textC(b.label, b.x + b.w / 2, b.y + Math.floor((b.h - 7) / 2), '#fff', 1, 1, '#000');
  });
  const bb = campBestRec();
  textC('YOUR BEST', 90, 112, '#b89a6a');
  textC(bestLabel(), 90, 122, '#f0e2bd');
  if (bb.n >= BEST_ALL() && bb.ms) mini('IN ' + clock(bb.ms), 90, 133, '#ffd75a');   // the time, only for the whole climb
}

/* ------------------------------------------------------------------ royale: the table of six */

const ORD = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'TH' : ['TH', 'ST', 'ND', 'RD'][n % 10] || 'TH');
// the six seats (table rows, inside the DY shift), 12-21 (Eric): no boxes, set on the corners of a hexagon like an
// online poker table, clockwise from YOU at the lower left: left, upper left, upper right, right, lower right. These are
// the middles of the others' little blocks (status / name / coin / cards); your own corner is drawn by drawRoyale
const RSEAT = [[72, 150], [32, 116], [62, 83], [162, 83], [192, 116], [152, 150]];
function onRoyale(ev, x) {
  if (!running || !rz) return;
  const m = rz.m;
  if (ev === 'toast') { toast(x, 2200); return; }
  if (ev === 'rated' && !revealDone()) { rRated = x; return; }   // (said after the dealer has played)
  if (ev === 'rated') { stat(); toast('RATING ' + x.r + '  (' + (x.d >= 0 ? '+' : '') + x.d + ')', 3200); return; }   // the page's Royale ribbon and the panel follow at once
  if (ev === 'round' && m) {
    const me = m.seats[m.me];
    player = []; dealer = []; hole = true; outcome = null; bet = 0; rbet = 0; rWarned = false; armed = null; peeked = false; shielded = false; focusUp = -1; coins = [];
    if (me && me.alive) {
      bank = me.coin; slots = me.slots.slice();
      meter = me.meter / 8; rPick = null; offers = []; pickTp = null;
      if (me.draft && me.offers) { offers = me.offers.slice(); offerSel = 1; draftRow = 0; slotSel = 0; state = 'draft'; sel = 0; toast('A FULL BAR: PICK AN UPGRADE', 1800); sfx.coin(); say('draft'); }
      else { state = 'bet'; sel = 0; say('bet'); if (x.r > 1) sfx.btn(); }
    } else state = 'spect';
  }
  if (ev === 'deal' && m) {                           // every stake is in: the one deck is dealt round the table
    offers = []; pickTp = null; dealSchedule(m); rSync();
    say('deal');
  }
  if (ev === 'act' && m) {                            // someone acted (you, a player, a bot): draw it, and say so when it matters
    rSync();
    if (x.i < 0 || x.i === undefined) return;
    if (x.forfeit) { toast(m.seats[x.i].name + ' FORFEITS THE HAND', 2000); return; }
    const s = m.seats[x.i], mine = x.i === m.me, who = mine ? 'YOU' : s.name;
    if (x.tp === 'dealer') { toast(x.bust ? 'THE DEALER BUSTS! EVERY HAND STANDING WINS' : who + ' MADE THE DEALER DRAW', 2000); if (x.bust) sfx.win(); else sfx.deal(); say('forced', { bust: !!x.bust }); }
    if (!mine) return;
    if (x.card) { sfx.deal(); const tt = handTotal(player).total; if (tt > 21) { sfx.bust(); shakeEnd = performance.now() + 300; } else if (state === 'play') say('hit', { p: tt }); }
    if (x.tp === 'peek') toast("YOU SEE THE DEALER'S CARD!", 1800);
    else if (x.tp === 'shield') toast('SHIELDED: LOSE ONLY HALF', 1800);
    else if (x.tp === 'swap') toast('SWAPPED YOUR LAST CARD!', 1600);
    else if (x.tp === 'high' || x.tp === 'low') toast('NEXT HIT: 7 OR ' + (x.tp === 'low' ? 'LOWER' : 'HIGHER') + '!', 1800);
  }
  if (ev === 'reveal' && m) {
    const me = m.seats[m.me]; rSync(); hole = false;
    rReveal = { at: performance.now(), n: dealer.length, done: performance.now() + dealerShowMs(dealer.length) };
    dealer.forEach((c, k) => { c.t = k >= 2 ? dealerCardAt(k) : 0; });   // his draws slide out of the shoe one by one; the hole card turns where it lies
    for (let k = 1; k < dealer.length; k++) after(dealerCardAt(k) - performance.now(), () => sfx.deal());
    if (me) { slots = me.slots.slice(); meter = me.meter / 8; }
    state = me && me.last && (me.alive || me.outRound === m.round) ? 'result' : state; outcome = null;
    after(rReveal.done - performance.now(), () => {       // the results, once the dealer has finished
      if (!running || rz.m !== m) return;
      if (me) bank = me.coin;
      if (me && me.last && (me.alive || me.outRound === m.round)) {
        outcome = me.last.outcome; lastNet = me.last.net; flashAt = performance.now(); flashKind = outcome;
        if (outcome === 'win' || outcome === 'blackjack') outcome === 'blackjack' ? sfx.bj() : sfx.win(); else if (outcome === 'push') sfx.push(); else sfx.lose();
        say('result', { outcome, net: lastNet, dealerBust: handTotal(dealer).total > 21, p: handTotal(player).total, d: handTotal(dealer).total });
      }
      for (const i of x.out) {
        const s = m.seats[i];
        if (i === m.me) { toast('YOU ARE OUT. ' + ORD(s.place) + ' PLACE', 3200); sfx.bust(); }
        else toast(s.name + ' IS OUT' + (s.coin <= 0 ? ': BROKE' : ': LOWEST COIN'), 2600);
      }
      if (rRated) { const q = rRated; rRated = null; onRoyale('rated', q); }
    });
  }
  if (ev === 'end' && m) {
    stat();                                         // the page's Royale ribbon shows the new rating
    if (x.place === 1) { toast('YOU WIN THE TABLE!!', 4000); sfx.bj(); for (let i = 0; i < 46; i++) coins.push({ x: 10 + Math.random() * 290, y: -12 - Math.random() * 150, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 60 }); }
    state = 'lobby';
  }
}
// the screen follows the table: your hand, the dealer's, your upgrades and coin, as the shared round has them
function rSync() {
  const m = rz && rz.m; if (!m || !m.hands) return;
  const t0 = performance.now(), keep = (old, cards) => cards.map((c, k) => (old[k] && old[k].r === c.r && old[k].s === c.s ? old[k] : { r: c.r, s: c.s, t: t0 }));
  const me = m.seats[m.me], h = m.hands[m.me], dl = m.phase === 'play' ? m.dealer.slice(0, 2) : m.dealer.slice();   // his end-of-round cards wait for the reveal, which brings them out one by one
  if (dl[1] == null && h && h.peeked) dl[1] = m.peekHole || m.hole || null;     // you peeked: the server told you (or the local deck knows)
  dealer = keep(dealer, dl.map(c => c || { r: 13, s: 3, hidden: true }));   // the hole card, face down, until it is turned
  dealer.forEach((c, k) => { const w = dealtAt('D', k); if (w && k < 2 && m.phase === 'play') c.t = w; });
  if (h) {
    player = keep(player, h.cards); armed = h.armed; peeked = h.peeked; shielded = h.shielded; slots = h.slots.slice(); bet = h.bet;
    if (m.phase === 'play') { bank = me.coin - h.bet; state = dealing() ? 'deal' : h.done ? 'result' : 'play'; if (h.done && !dealing()) outcome = null; }
    player.forEach((c, k) => { const w = dealtAt(m.me, k); if (w && k < 2) c.t = w; });
  }
  hole = m.phase === 'play' && !(h && h.peeked && (m.peekHole || m.hole)) && !m.dealerBJ && !m.dealerBust;
}
// every frame: the coin under each name counts toward its new sum, and the clock plays for you when your time is up
// THE DEAL, CARD BY CARD (12-21, Eric: "so your card is the last one you see"). Only how it is shown: the cards are
// already known. Round the table from the seat after yours, you last; the dealer's up card; round again; his hole card;
// and your second card the very last of all. DEAL_STEP between cards; your buttons wait until it is done.
const DEAL_STEP = 240;
// THE DEALER'S PLAY (12-21, Eric: "one at a time instead of all at once"): when every hand is finished his hole card turns,
// then each card he draws lands, and only after his last one do the results show (words, coin, who is out, your rating)
let rReveal = null, rRated = null;                                    // { at, n, done }
const revealDone = () => !rReveal || performance.now() >= rReveal.done;
const dealerCardAt = k => (!rReveal ? 0 : k === 1 ? rReveal.at + DEALER_FLIP_MS : k >= 2 ? rReveal.at + DEALER_FLIP_MS + (k - 1) * DEALER_STEP_MS : 0);
let rDeal = null;                                     // { at, when: Map('seat|k' -> ms), end }
function dealSchedule(m) {
  const n = m.seats.length, order = []; for (let k = 1; k <= n; k++) { const i = (m.me + k) % n; if (m.hands && m.hands[i]) order.push(i); }   // ends with you (if you are in)
  const others = order.filter(i => i !== m.me), mine = order.includes(m.me), seq = [];
  order.forEach(i => seq.push(i + '|0')); seq.push('D|0');
  others.forEach(i => seq.push(i + '|1')); seq.push('D|1'); if (mine) seq.push(m.me + '|1');
  const at = performance.now() + 150, when = new Map(); seq.forEach((key, k) => when.set(key, at + k * DEAL_STEP));
  rDeal = { at, when, end: at + seq.length * DEAL_STEP, played: 0, n: seq.length };
}
const dealtAt = (who, k) => (rDeal && rDeal.when.has(who + '|' + k) ? rDeal.when.get(who + '|' + k) : 0);   // 0 = not part of the deal (or no deal running)
const dealing = () => rDeal && performance.now() < rDeal.end;
let rCount = null, rBots = 0;                          // the countdown number last sounded; bots seen sitting down
function royaleTick(t) {
  const m = rz && rz.m; if (!m) { rCount = null; rBots = 0; return; }
  if (rDeal && rDeal.played < rDeal.n && performance.now() >= rDeal.at + rDeal.played * DEAL_STEP) { rDeal.played++; sfx.deal(); }   // a card's flick as each lands
  if (rDeal && !dealing() && state === 'deal' && m.phase === 'play') { rSync(); if (state === 'play') { sel = 0; say('turn', { p: handTotal(player).total }); } }   // the deal is done: your turn
  if (m.phase === 'go' && m.seats[m.me]) slots = m.seats[m.me].slots.slice();   // the table's own three, from the moment you sit down
  if (m.phase === 'go' && rz.phase === 'match') {   // 12-21 (Eric): a note for each of 3, 2, 1 and a brighter one for START
    const since = Date.now() - m.goAt - FILL_MS, n = since < 0 ? null : since < 3000 ? 3 - Math.floor(since / 1000) : 0;
    if (m.bots) { const seated = m.seats.filter(q => q.bot).filter((q, k) => Date.now() >= m.goAt + (k + 1) * (FILL_MS / 6)).length; if (seated > rBots) { rBots = seated; sfx.coin(); } }
    if (n !== null && n !== rCount) { rCount = n; audioInit(); if (n > 0) { bell(523, 0, .5, .32); thud(110, 0, .2, .35); } else { bell(784, 0, .7, .34); bell(1047, .09, .8, .3); bell(1319, .18, .9, .26); } }
  } else if (m.phase !== 'go') { rCount = null; rBots = 0; }
  for (const s of m.seats) { if (m.phase !== 'play' && revealDone() && s.shown !== s.coin) { const d = s.coin - s.shown; s.shown = Math.abs(d) < 1 ? s.coin : s.shown + d * .12; } }
  if (m.phase === 'bet' && Date.now() - m.phaseAt >= BET_MS) { if (state === 'draft' || state === 'replace') { if (state === 'replace') rPick = null; toBet(); } if (state === 'bet') { toast('TIME! 1/8 FOR YOU', 1600); placeBet(0); } }
  if (m.phase !== 'play') return;
  if (state === 'play' && !m.pending && Date.now() - m.phaseAt >= TURN_MS) { toast('TIME! YOU STAND', 1400); stand(); }
}
function royaleIdle() {
  const p = rz ? rz.phase : 'lobby', m = rz && rz.m;
  if (p === 'lobby') return 'JOIN A QUEUE ON THE LEFT';
  if (p === 'queue') return 'WAITING FOR PLAYERS...';
  if (p === 'seating') return 'TAKING SEATS...';
  if (p === 'done') return 'GOOD GAME!';
  if (state === 'betwait') return 'WAITING FOR BETS...';
  if (state === 'spect') return 'YOU ARE OUT. WATCHING...';
  if (m && m.phase === 'reveal') return 'THE ROUND IS SETTLED';
  if (m && m.phase === 'go') return 'GET READY...';
  if (state === 'deal') return 'DEALING...';
  if (state === 'result') { const w = m ? m.seats.filter(s => s.alive && !rz.moved(s)).length : 0; return w ? 'WAITING FOR ' + w + ' MORE...' : 'SETTLING...'; }
  return "DEALER'S TURN...";
}
// a hand at any place: cards slide in from the little shoe
function handAt(cards, x0, y, step, t, hideSecond) {
  cards.forEach((c, i) => { if (c.t && t < c.t) return; const k = c.t ? Math.min(1, (t - c.t) / 140) : 1, tx = x0 + i * step; drawCard(c, Math.round(198 + (tx - 198) * k), Math.round(62 + (y - 62) * k), hideSecond && i === 1); });
}
function tinyBack(x, y) { R(x, y, 11, 15, '#000'); R(x + 1, y + 1, 9, 13, '#7a1c16'); R(x + 2, y + 2, 7, 11, '#a8322c'); R(x + 4, y + 5, 3, 5, '#ffd75a'); }
function seatBadge(s, i, cx, cy, t) {
  const m = rz.m, rev = m.phase === 'reveal' || m.phase === 'done', y = cy - 18, dim = !s.alive && (revealDone() || s.outRound !== m.round);
  // line 1: what just happened (+12 / -8), or what they are doing now
  const decided = revealDone() || (s.outRound != null && s.outRound !== m.round);   // this round's results wait for the dealer; an earlier knockout is old news
  if (!s.alive && s.place && decided) mini('OUT ' + ORD(s.place), cx, y, '#c8322c');
  else if (rev && s.last && decided) mini(resultWord(s.last), cx, y, s.last.net > 0 ? '#84c07a' : s.last.net < 0 ? '#e86a5a' : '#b89a6a');
  else if (rev && s.last) { const tt = handTotal(s.last.pc).total; mini(tt > 21 ? 'BUST' : 'STANDS ' + tt, cx, y, tt > 21 ? '#e86a5a' : '#f0e2bd'); }   // turned over, waiting on the dealer
  else if (s.away) mini('AWAY', cx, y, '#8a7a5a');
  else if (m.phase === 'play' && m.hands && m.hands[i]) { const hh = m.hands[i]; mini(hh.done ? 'DONE' : 'THINKING', cx, y, hh.done ? '#84c07a' : '#b89a6a'); }   // 12-21 (Eric): no totals while the round is played
  else if (m.phase === 'bet') mini(rz.moved(s) ? 'BET IN' : 'BETTING', cx, y, rz.moved(s) ? '#84c07a' : '#b89a6a');
  // the coin, small, over the name
  coinLine(s.shown, cx, y + 7, dim);
  mini(s.name, cx, y + 14, dim ? '#a8906a' : '#f0e2bd');
  // the cards, centred under: none while bets are being placed, the first one face up once dealt, the whole hand when settled
  if (rev && s.last && (s.alive || s.outRound === m.round)) tinyMid(s.last.pc, cx, y + 21);
  else if (s.alive && m.phase === 'play' && m.hands && m.hands[i]) { const t0 = dealtAt(i, 0), t1 = dealtAt(i, 1); if (!t0 || t >= t0) tinyCard(m.hands[i].cards[0], cx - 12, y + 21); if (!t1 || t >= t1) tinyBack(cx + 1, y + 21); }   // 12-21 (Eric): only their first card while the round is played; it stays at two
}
// what a seat's hand came to, for the line above its coin: WIN +12, LOSE -8, BUST -8, BLACKJACK +15, PUSH
function resultWord(l) { const d = l.net, n = (d > 0 ? ' +' : d < 0 ? ' -' : '') + (d ? short(Math.abs(d)) : ''); return (l.outcome === 'blackjack' ? 'BLACKJACK' : l.outcome === 'bust' ? 'BUST' : l.outcome === 'push' ? 'PUSH' : d > 0 ? 'WIN' : 'LOSE') + n; }
function coinLine(v, cx, y, dim) { const str = short(Math.round(v)), w = 6 + miniW(str), x = Math.round(cx - w / 2); coinDot(x, y, dim); mini(str, x + 6, y, dim ? '#b8a070' : '#ffd75a', -1); }
function tinyMid(cards, cx, y) { const n = cards.length, step = n > 1 ? Math.min(12, Math.floor(21 / (n - 1))) : 0, w = 11 + step * (n - 1); tinyHand(cards, Math.round(cx - w / 2), y, w); }
function coinDot(x, y, dim) { R(x + 1, y, 3, 5, dim ? '#7a6038' : '#a8742e'); R(x, y + 1, 5, 3, dim ? '#7a6038' : '#a8742e'); R(x + 1, y + 1, 3, 3, dim ? '#b8a070' : '#ffd75a'); }
function drawRoyale(t) {
  const m = rz && rz.m, live = m && (m.phase === 'play' || m.phase === 'reveal' || m.phase === 'done');
  // the shoe, small, at the head of the table; the dealer's name and cards in the middle of the felt
  for (let i = 2; i >= 0; i--) { R(194 + i, 61 - i, 13, 18, '#000'); if (backSpr) g.drawImage(backSpr, 0, 0, CW, CH, 195 + i, 62 - i, 11, 16); }   // the shoe stays in the upper right
  const shownD = m && m.phase === 'reveal' && rReveal ? dealer.filter((c, k) => k === 0 || t >= dealerCardAt(k)) : dealer;
  const dt = dealer.length && live ? (hole || shownD.length < 2 ? '?' : String(handTotal(shownD).total)) : '';
  if (m && m.hands && m.phase === 'reveal') mini('DECK ' + m.left, 201, 81, '#d9c9a0');   // what is left of the round's deck (shown once it is over: during it, the count would give hits away)
  if (!m || m.phase === 'go' || rz.phase === 'seating') { drawWaiting(t); return; }
  textC('DEALER' + (dt ? ' ' + dt : ''), TX, 77, '#ffd75a');
  if (live) handMid(dealer, 87, t, hole || (m && m.phase === 'reveal' && rReveal && t < rReveal.at + DEALER_FLIP_MS));
  if (state === 'draft' || state === 'replace') { drawDraftBox(t); return; }
  // the five others on the corners of a hexagon, clockwise from you
  for (let k = 1; k < SEATS; k++) { const i = (m.me + k) % m.seats.length, s = m.seats[i], [x, y] = RSEAT[k]; if (s) seatBadge(s, i, x, y, t); }
  // you, at the lower left: name, coin and total in the corner, your cards large beside them
  const me = m.seats[m.me], rev = m.phase === 'reveal' || m.phase === 'done';
  if (me && (!(m.phase === 'play' || rev) || (!me.alive && me.outRound !== m.round))) { seatBadge(me, m.me, RSEAT[0][0], RSEAT[0][1], t); return; }   // betting, or out (no more cards): an ordinary seat   // 12-21 (Eric): while bets go round you sit like everyone else; the corner and the big cards are for the deal
  if (me) {
    const dim = !me.alive && (me.outRound !== m.round || revealDone());
    const mx = 32;                                  // your corner's middle line
    if (rev && me.last && (me.alive || me.outRound === m.round) && revealDone()) mini(resultWord(me.last), mx, 138, me.last.net > 0 ? '#84c07a' : me.last.net < 0 ? '#e86a5a' : '#b89a6a');
    else if (m.phase === 'bet') mini(state === 'betwait' ? 'BET IN' : 'YOUR BET', mx, 138, state === 'betwait' ? '#84c07a' : '#ffd75a');
    coinLine(me.shown, mx, 145, dim);
    mini(me.name, mx, 152, dim ? '#b8a070' : '#ffd75a');
    if (player.length && !dealing()) { const p = handTotal(player); mini('HAND ' + (p.soft && p.total < 21 ? (p.total - 10) + '/' + p.total : p.total), mx, 159, '#f0e2bd'); }
    if (armed) mini('NEXT 7' + (armed === 'low' ? '-' : '+'), mx, 166, (t / 160 | 0) & 1 ? '#ffd75a' : UP_COL[armed]);
    const n = player.length, step = n > 1 ? Math.min(15, Math.floor((74 - CW) / (n - 1))) : 0;
    handAt(player, 56, 137, step, t, false);
    if (dim && me.place) mini('OUT ' + ORD(me.place), mx, 131, '#e86a5a');   // its own line, over the round's result
  }
}
// the table before the first round: seats fill as players come in (queue), bots walk in once it forms, then 3, 2, 1
function drawWaiting(t) {
  const m = rz && rz.m, p = rz ? rz.phase : 'lobby', going = p === 'match' && m && m.phase === 'go';
  let seats = [];
  if (m) {
    let bot = 0;
    seats = m.seats.map((s, i) => ({ s, i })).sort((a, b) => ((a.i - m.me + SEATS) % SEATS) - ((b.i - m.me + SEATS) % SEATS))
      .map(({ s }) => (s.bot && m.bots ? (going && Date.now() >= m.goAt + (++bot) * (FILL_MS / 6) ? s : null) : s));   // Play Bots: the five walk in one by one (at a queue table they already sat down while it filled)
  } else if (p === 'queue') {
    const me = myPid(), w = (rz.waiting || []).filter(q => q.pid !== me);
    seats = [{ name: qName() || 'YOU', coin: 100 }, ...w.map(q => ({ name: q.name, coin: 100 }))].slice(0, SEATS);
  }
  for (let k = 0; k < SEATS; k++) {
    const [cx, cy] = RSEAT[k], s = seats[k], y = cy - 18;
    if (s) { coinLine(100, cx, y + 7, false); mini(s.name, cx, y + 14, k === 0 ? '#ffd75a' : '#f0e2bd'); }
    else { mini('OPEN', cx, y + 10, '#5a3a2a'); for (let q = 0; q < 9; q++) if ((q + (t / 300 | 0)) % 3 === 0) R(cx - 9 + q * 2, y + 18, 1, 1, '#8a5a3a'); }
  }
  if (going) {                                      // 3, 2, 1 once every seat is taken
    const since = Date.now() - m.goAt - FILL_MS;
    if (since >= 0) { const n = 3 - Math.floor(since / 1000); if (n >= 1) bigDigit(String(n), TX, 106, 8 - Math.min(2, Math.floor((since % 1000) / 250)), t); else bigWord('START!', TX, 106, 3, t); }
    else textC('TAKING SEATS...', TX, 104, '#f0e2bd');
  } else textC('WAITING FOR PLAYERS', TX, 104, (t / 400 | 0) & 1 ? '#ffd75a' : '#f0e2bd');
}
// a big digit in the house style: each pixel of the 5x7 letter a square of ordered dither, gold over dark, with a black shadow
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function bigWord(str, cx, cy, k, t) { const w = str.length * 6 * k - k; for (let i = 0; i < str.length; i++) bigDigit(str[i], Math.round(cx - w / 2 + i * 6 * k + 2.5 * k), cy, k, t); }
function bigDigit(ch, cx, cy, k, t) {
  const gl = FONT[ch]; if (!gl) return;
  const x0 = Math.round(cx - 2.5 * k), y0 = Math.round(cy - 3.5 * k);
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (gl[r] & (16 >> c)) R(x0 + c * k + 2, y0 + r * k + 2, k, k, '#000');
  for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) if (gl[r] & (16 >> c)) {
    for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) {
      const X = x0 + c * k + xx, Y = y0 + r * k + yy, lit = (r * k + yy) / (7 * k);   // lighter at the top, darker at the foot, by the 4x4 Bayer threshold
      g.fillStyle = BAYER4[(Y & 3) * 4 + (X & 3)] / 16 > lit * .9 ? '#ffe27a' : '#b07a18'; g.fillRect(X, Y, 1, 1);
    }
  }
}
function drawDraftBox(t) {
  if (state !== 'draft' && state !== 'replace') return;
    R(12, 57, 199, 108, '#000'); R(13, 58, 197, 106, '#c9912a'); R(14, 59, 195, 104, '#1c100a');
    if (state === 'draft') {
      textC('CHOOSE AN UPGRADE', TX, 62, '#ffd75a');
      offers.forEach((tp, i) => {
        const cx = 46 + i * 66, on = i === offerSel && draftRow === 0;
        if (on) R(cx - 17, 71, 34, 54, (t / 160 | 0) & 1 ? '#fff' : '#ffd75a');
        g.drawImage(cardSpr[tp], 0, 0, 28, 48, cx - 14, 74, 28, 48);
        if (!on) R(cx - 14, 74, 28, 48, 'rgba(0,0,0,0.25)');
        UP_SCROLL[tp].forEach((ln, k) => mini(ln, cx, 129 + k * 7, on ? '#f0e2bd' : '#b89a6a'));   // what it does; its name is already on the card
      });
      mini(slots.includes(null) ? 'IT GOES IN YOUR EMPTY SLOT' : 'YOUR THREE ARE FULL: ONE MUST GO', TX, 155, '#8a7a5a');
    } else {
      textC('GIVE UP WHICH ONE?', TX, 62, '#ffd75a');
      g.drawImage(cardSpr[pickTp], 0, 0, 28, 48, 30, 80, 28, 48);
      mini('TAKING', 44, 132, '#b89a6a'); mini(UP_NAME[pickTp], 44, 139, '#ffd75a');
      textC('PICK ONE OF YOUR', 134, 88, '#f0e2bd'); textC('THREE ON THE', 134, 99, '#f0e2bd'); textC('RIGHT TO REPLACE', 134, 110, '#f0e2bd');
      const a = (t / 200 | 0) % 3; for (let k = 0; k < 3; k++) R(176 + k * 8, 128, 5, 5, k <= a ? '#ffd75a' : '#5a4426');
      R(200, 126, 3, 9, '#ffd75a'); R(203, 128, 2, 5, '#ffd75a'); R(205, 130, 2, 1, '#ffd75a');
    }
  }
// a hand centred in the middle of the felt, squeezed to fit between the side seats
function handMid(cards, y, t, hideSecond) {
  const n = cards.length, room = 64, step = n > 1 ? Math.min(15, Math.floor((room - CW) / (n - 1))) : 0, x0 = Math.max(TX - room / 2, Math.round(TX - (CW + step * Math.max(0, n - 1)) / 2));
  handAt(cards, x0, y, step, t, hideSecond);
}
// the strip: ROUND n, your clock as a bar that fills (and reddens, and flashes at the end), and three boxes to the next cut
function drawRoyaleStrip(t) {
  const m = rz && rz.m;
  if (!m || m.phase === 'go' || rz.phase !== 'match' && rz.phase !== 'done') {
    const s = rz && (rz.phase === 'queue' || rz.phase === 'seating') ? 'WAITING FOR PLAYERS ' + Math.min(SEATS, rz.count) + '/' + SEATS : m && m.phase === 'go' ? 'GET READY' : 'ROYALE: SIX SIT DOWN, ONE GETS UP';
    textC(s, 160, 48, '#ffd75a'); return;
  }
  const r = m.round;
  if (m.phase === 'done') { text('ROUND ' + r, 12, 48, '#ffd75a'); textC(m.seats[m.me].place === 1 ? 'YOU WON THE TABLE!' : 'THE TABLE IS DONE', 160, 48, '#fff3c4'); return; }
  text('ROUND ' + r, 12, 48, '#ffd75a');
  // the clock: a bar that fills over the bet clock, then over the play clock; what is happening is written on it
  const bx = 62, bw = 190, by = 45, lim = m.phase === 'bet' ? BET_MS : TURN_MS, f = m.phase === 'bet' || m.phase === 'play' ? Math.min(1, (Date.now() - m.phaseAt) / lim) : 0;
  R(bx - 1, by - 1, bw + 2, 13, '#000'); R(bx, by, bw, 11, '#2a1a0e');
  if (f > 0) {
    const col = f < .5 ? '#3c7a34' : f < .7 ? '#a8862a' : f < .85 ? '#b8601e' : '#a8221c', flash = f >= .85 && (t / 140 | 0) & 1;
    const fw = Math.round(bw * f); R(bx, by, fw, 11, flash ? '#e86a5a' : col); R(bx, by, fw, 1, 'rgba(255,255,255,0.3)');
  }
  const waitN = m.seats.filter(q => q.alive && !rz.moved(q)).length;
  let say2 = '';
  if (t < toastEnd) say2 = toastMsg;
  else if (m.phase === 'reveal' && !revealDone()) say2 = 'THE DEALER PLAYS...';
  else if (m.phase === 'reveal') say2 = state === 'result' ? (outcome === 'push' ? 'PUSH' : lastNet > 0 ? 'YOU WIN ' + short(lastNet) : lastNet < 0 ? 'YOU LOSE ' + short(-lastNet) : 'ROUND SETTLED') : 'ROUND SETTLED';
  else if (state === 'spect') say2 = 'WATCHING';
  else if (m.phase === 'bet') say2 = state === 'bet' ? 'PLACE YOUR BET' : 'WAITING FOR ' + waitN + (waitN === 1 ? ' BET' : ' BETS');
  else if (state === 'deal') say2 = 'DEALING...';
  else if (state === 'play') say2 = 'HIT OR STAND?';
  else if (state === 'dealer') say2 = "DEALER'S TURN";
  else if (state === 'result') { const tt = handTotal(player).total; say2 = (tt > 21 ? 'BUST' : isBlackjack(player) ? 'BLACKJACK' : 'STAND ON ' + tt) + (waitN ? '. WAITING FOR ' + waitN : ''); }
  if (say2) { noCoin = true; textC(say2, bx + bw / 2 + 1, by + 3, '#000'); noCoin = false; textC(say2, bx + bw / 2, by + 2, '#fff3c4'); }
  // three boxes: the rounds left until the lowest coin goes
  const done = (r - 1) % CUT_EVERY, settled = m.phase === 'reveal';
  for (let k = 0; k < CUT_EVERY; k++) {
    const x = 263 + k * 15, on = k < done || (settled && k === done), cur = k === done && !settled;
    R(x, 46, 12, 11, '#000'); R(x + 1, 47, 10, 9, on ? (r % CUT_EVERY === 0 ? '#c8322c' : '#ffd75a') : cur ? ((t / 300 | 0) & 1 ? '#8a6a3a' : '#2a1a0e') : '#2a1a0e');
  }
}
// before and after a table: the felt goes dark and says what is going on
function drawRoyaleVeil(t) {
  const p = rz ? rz.phase : 'lobby', m = rz && rz.m;
  if (p === 'queue' || p === 'seating' || p === 'match') return;   // waiting and playing: the table itself shows it
  R(0, 60, W, H - 60, 'rgba(6,3,1,0.72)');
  for (let y = 60; y < H; y += 2) for (let x = (y >> 1) & 1; x < W; x += 2) R(x, y, 1, 1, '#000');
  if (p === 'lobby' || (p === 'done' && !m)) {
    // 12-22 (Eric): no SIX SIT DOWN headline here, the strip already says it
    textC('EVERYONE STARTS WITH 100 COIN', TX, 82, '#f0e2bd');
    textC('AND THE SAME THREE UPGRADES.', TX, 92, '#f0e2bd');
    textC('LOWEST COIN OUT EVERY ' + CUT_EVERY + ' ROUNDS.', TX, 108, '#d9c9a0');
    textC('GO BROKE AND YOU ARE OUT AT ONCE.', TX, 118, '#d9c9a0');
    textC('ONE SHARED DECK A ROUND.', TX, 132, '#ffd75a');
    textC(DEV ? 'JOIN A QUEUE ON THE LEFT' : 'PLAY BOTS ON THE LEFT', TX, 148, (t / 400 | 0) & 1 ? '#ffd75a' : '#8a7a5a');
  } else if (p === 'queue') {
    textC('WAITING FOR PLAYERS', TX, 78, '#f0e2bd', 1, 2);
    textC(rz.count + ' / ' + SEATS, TX, 100, '#ffd75a', 3, 3);
    for (let k = 0; k < SEATS; k++) { const x = TX - SEATS * 9 + k * 18; R(x, 130, 12, 12, '#000'); R(x + 1, 131, 10, 10, k < rz.count ? '#ffd75a' : '#2a180c'); }
    const s = Math.floor((Date.now() - rz.queuedAt) / 1000); textC('WAITED ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), TX, 152, '#8a7a5a');
  } else if (p === 'seating') textC('TABLE FOUND. TAKING SEATS...', TX, 110, (t / 300 | 0) & 1 ? '#ffd75a' : '#f0e2bd', 1, 2);
  else if (m && m.phase === 'go') { textC('THE TABLE IS FULL', TX, 96, '#ffd75a', 1, 2); textC(m.ranked ? 'RANKED GAME' : m.bots ? 'A TABLE OF BOTS' : 'NORMAL GAME', TX, 118, '#f0e2bd'); }
  else if (p === 'done' && m) {
    textC(m.seats[m.me].place === 1 ? 'YOU WON THE TABLE!!' : 'YOU PLACED ' + ORD(m.seats[m.me].place), TX, 62, '#ffd75a', 1, 2);
    if (m.ranked && m.myElo != null) { const d = m.myElo - m.seats[m.me].elo; textC('RATING ' + m.myElo + '  (' + (d >= 0 ? '+' : '') + d + ')', TX, 79, d > 0 ? '#84c07a' : d < 0 ? '#e86a5a' : '#f0e2bd'); }
    else textC(m.bots ? 'BOTS: YOUR RATING STAYS ' + rz.rating.r : 'NORMAL GAME: RATING STAYS ' + rz.rating.r, TX, 79, '#b89a6a');
    m.seats.slice().sort((a, b) => a.place - b.place).forEach((s, k) => {
      const y = 90 + k * 11, mine = s === m.seats[m.me], c = mine ? '#ffd75a' : '#f0e2bd';
      text(ORD(s.place), 42, y, c); text(s.name, 72, y, c); const v = short(s.coin); text(v, 182 - tw(v), y, mine ? '#ffd75a' : '#b89a6a');
    });
    textC('QUEUE AGAIN ON THE LEFT', TX, 160, (t / 400 | 0) & 1 ? '#ffd75a' : '#8a7a5a');
  }
}
// the queue panel (the stash panel's place, AX_W x AX_H)
function qName() { const n = myTag(); return n === 'NO NAME' ? '' : n; }
function needName() { toast('TYPE A USERNAME FIRST (TOP LEFT)', 2200); if (opts.onNeedName) try { opts.onNeedName(); } catch (e) { /* the page's business */ } }
function qGo(kind) { if (!qName()) { needName(); return; } rz.queue(kind); }
function qButtons() {
  if (!rz) return [];
  const p = rz.phase, bs = [];
  if (p === 'lobby' || p === 'done') {
    // 12-22 (Eric): the people queues are COMING SOON on the live site (bots only while the bots get better); they still work on this machine
    const soon = !DEV, why = soon ? 'COMING SOON. PLAY BOTS FOR NOW' : null;
    bs.push({ x: 10, y: 44, w: 160, h: 26, label: 'QUEUE NORMAL', col: BTN_COL[2], off: soon, why, act: () => qGo('normal') });   // 12-21 (Eric): large buttons, no notes under them
    bs.push({ x: 10, y: 75, w: 160, h: 26, label: 'QUEUE RANKED', col: BTN_COL[1], off: soon, why, act: () => qGo('ranked') });
    [['EASY', 'easy'], ['NORMAL', 'normal'], ['HARD', 'hard']].forEach(([label, lv], k) => bs.push({ x: 10 + k * 55, y: 117, w: 50, h: 26, label, col: BTN_COL[3], act: () => { if (!qName()) { needName(); return; } rz.fillBots(lv); } }));   // Play Bots, at three strengths
  } else if (p === 'queue') {
    bs.push({ x: 10, y: 104, w: 160, h: 18, label: 'CANCEL', col: BTN_COL[0], act: () => rz.cancel() });
    if (rz.kind === 'normal') bs.push({ x: 10, y: 126, w: 160, h: 18, label: 'PLAY BOTS INSTEAD', col: BTN_COL[3], act: () => rz.fillBots() });
  } else if (p === 'match') bs.push({ x: 10, y: AX_H - 22, w: 160, h: 16, label: rz.m && !rz.m.seats[rz.m.me].alive ? 'LEAVE TABLE' : 'GIVE UP', col: BTN_COL[0], act: () => { rz.leave(); state = 'lobby'; player = []; dealer = []; } });
  return bs;
}
function drawQueue(t) {
  R(0, 0, AX_W, AX_H, '#1c100a'); R(2, 2, AX_W - 4, AX_H - 4, '#c9912a'); R(3, 3, AX_W - 6, AX_H - 6, '#2a180c');
  for (let y = 4; y < AX_H - 4; y += 6) R(3, y, AX_W - 6, 1, '#301c0e');
  const right = (str, y, col) => text(str, 170 - tw(str), y, col);
  const p = rz ? rz.phase : 'lobby', m = rz && rz.m, rt = rz ? rz.rating : { r: 1000, n: 0 };
  text('ROYALE', 10, 8, '#ffd75a'); right(qName() || 'NO NAME', 8, qName() ? '#f0e2bd' : '#e8964a');
  if (p === 'match' && m) {                         // the standings
    text('ROUND ' + m.round, 10, 20, '#b89a6a'); right(m.ranked ? 'RANKED' : m.bots ? 'BOTS' : 'NORMAL', 20, '#7f9cc4');
    R(10, 30, 160, 1, '#8a6a3a');
    m.seats.map((s, i) => ({ s, i })).sort((a, b) => (b.s.alive - a.s.alive) || (a.s.alive ? b.s.coin - a.s.coin : a.s.place - b.s.place)).forEach(({ s, i }, k) => {
      const y = 35 + k * 13, mine = i === m.me, c = !s.alive ? '#a8906a' : mine ? '#ffd75a' : '#f0e2bd';
      if (mine) R(8, y - 2, 164, 11, '#3a2410');
      text(s.alive ? String(k + 1) : 'X', 12, y, s.alive ? '#b89a6a' : '#8c1c1c'); text(s.name, 24, y, c);
      right(short(Math.round(s.shown)), y, c);
    });
  } else {
    text('RATING', 10, 20, '#b89a6a'); text(String(rt.r), 10 + tw('RATING') + 6, 20, '#ffd75a'); right(rt.n + ' RANKED', 20, '#8a7a5a');
    R(10, 30, 160, 1, '#8a6a3a');
    if (p === 'done' && m) {
      const me = m.seats[m.me]; text(me.place === 1 ? 'YOU WON!' : 'YOU PLACED ' + ORD(me.place), 10, 36, '#fff3c4');
      if (m.ranked && m.myElo != null) { const d = m.myElo - me.elo; right((d >= 0 ? '+' : '') + d, 36, d >= 0 ? '#84c07a' : '#e86a5a'); }
    } else if (p === 'queue') {
      text((rz.kind === 'ranked' ? 'RANKED' : 'NORMAL') + ' QUEUE', 10, 38, '#f0e2bd');
      g.drawImage(spr[16], 10, 52); text(rz.count + ' / ' + SEATS, 30, 53, '#ffd75a', 2, 2);
      const s = Math.floor((Date.now() - rz.queuedAt) / 1000); right(Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), 58, '#b89a6a');
      mini('THE TABLE STARTS WHEN SIX ARE HERE', 90, 80, '#8a7a5a');
      if (rz.err) mini(rz.err, 90, 90, '#e8964a');
    } else if (p === 'seating') textC('TAKING SEATS...', 90, 60, '#ffd75a');
    if (p === 'lobby' || p === 'done') mini('PLAY BOTS', 90, 108, '#b89a6a');
    if (p === 'lobby' && rz && rz.err) mini(rz.err, 90, 38, '#e8964a');
  }
  const bs = qButtons();
  bs.forEach((b, k) => {
    R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, k === axSel ? '#ffd75a' : '#000'); R(b.x, b.y, b.w, b.h, b.col[0]); R(b.x, b.y, b.w, 2, b.col[1]); R(b.x, b.y + b.h - 2, b.w, 2, b.col[2]);
    textC(b.label, b.x + b.w / 2, b.y + Math.floor((b.h - 7) / 2) - (b.why ? 4 : 0), '#fff', 1, 1, '#000');
    if (b.why) { R(b.x - 1, b.y - 1, b.w + 2, b.h + 2, 'rgba(12,6,3,0.6)'); mini('COMING SOON', b.x + b.w / 2, b.y + 16, '#ffd75a'); }
  });
}

/* ------------------------------------------------------------------ input */

const USED = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'Enter', ' ', '1', '2', '3', '4', '5', '7', '8', '9', 'h', 's', 'm', 'i', 'c', 'Escape']);
function toggleMute() { muted = !muted; if (!muted) sfx.btn(); try { localStorage.setItem('tl:mute', muted ? '1' : '0'); } catch (e) { /* private mode */ } }   // kept: across modes and visits
function toggleCrt() { crtOn = !crtOn; sfx.btn(); if (opts.onCrt) try { opts.onCrt(crtOn); } catch (e) { /* the page's business */ } }
function onKey(e) {
  if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;   // typing a name on the page is not playing
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
  const naming = state === 'name' || state === 'saving';      // name entry owns every letter key
  if (!USED.has(k) && !(naming && (/^[a-z]$/.test(k) || k === 'Backspace' || k === 'Delete'))) return;
  e.preventDefault(); e.stopPropagation();
  if (e.type !== 'keydown' || (e.repeat && !(naming && k.startsWith('Arrow')))) return;
  audioInit();
  if (k === 'Escape' || (k === 'i' && !naming)) { helpOn = !helpOn; helpPage = 0; sfx.btn(); return; }   // INFO: the how-to-play notice
  if (helpOn && (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'd' || k === 'a')) { helpPage = k === 'ArrowRight' || k === 'd' ? 1 : 0; sfx.btn(); return; }   // its two pages
  if (helpOn) { helpOn = false; sfx.btn(); return; }                // any other key folds it away
  const wasIdle = isAttract(performance.now());
  idleAt = performance.now();
  if (wasIdle) return;                              // any key just wakes the machine from attract mode
  if (naming) { nameKey(k); return; }
  if (k === 'm') { toggleMute(); return; }
  if (k === 'c') { toggleCrt(); return; }
  if (k === '7' || k === '8' || k === '9') { useToken(+k - 7); return; }
  if (state === 'over' && (k === 'ArrowUp' || k === 'ArrowDown')) { scroll += k === 'ArrowUp' ? -ROWH : ROWH; return; }
  if (state === 'shop') {                           // the shop: left / right along the three, down to LEAVE, Enter to buy
    if (k === 'ArrowLeft' || k === 'a') { if (draftRow === 0) offerSel = (offerSel + 2) % 3; }
    else if (k === 'ArrowRight' || k === 'd') { if (draftRow === 0) offerSel = (offerSel + 1) % 3; }
    else if (k === 'ArrowDown') draftRow = 1; else if (k === 'ArrowUp') draftRow = 0;
    else if (k === 'Enter' || k === ' ') { if (draftRow === 1) leaveShop(); else buyShop(offerSel); return; }
    else return;
    sfx.btn(); return;
  }
  if (state === 'draft' || state === 'replace') {     // the offer: left / right along the cards, down to the button, Enter to take
    const pick = state === 'draft';
    if (k === 'ArrowLeft' || k === 'a') { if (draftRow === 0) { if (pick) offerSel = (offerSel + 2) % 3; else slotSel = (slotSel + 2) % 3; } }
    else if (k === 'ArrowRight' || k === 'd') { if (draftRow === 0) { if (pick) offerSel = (offerSel + 1) % 3; else slotSel = (slotSel + 1) % 3; } }
    else if (k === 'ArrowDown') draftRow = 1; else if (k === 'ArrowUp') draftRow = 0;
    else if (k === 'Enter' || k === ' ') { if (draftRow === 1) skipDraft(); else if (pick) takeOffer(offerSel); else replaceSlot(slotSel); return; }
    else return;
    sfx.btn(); return;
  }
  const n = buttons().length, onTable = state === 'bet' || state === 'deal' || state === 'play' || state === 'dealer' || state === 'result';
  if (k === 'ArrowUp') { if (onTable && focusUp < 0) { const i = slots.findIndex(Boolean); focusUp = i < 0 ? 0 : i; sfx.btn(); } }      // up: to the upgrade cards
  else if (k === 'ArrowDown') { if (focusUp >= 0) { focusUp = -1; sfx.btn(); } }                                                                   // down: back to the buttons
  else if (focusUp >= 0 && (k === 'ArrowLeft' || k === 'a')) { focusUp = (focusUp + MAX_TOKENS - 1) % MAX_TOKENS; sfx.btn(); }
  else if (focusUp >= 0 && (k === 'ArrowRight' || k === 'd')) { focusUp = (focusUp + 1) % MAX_TOKENS; sfx.btn(); }
  else if (focusUp >= 0 && (k === 'Enter' || k === ' ')) {
    if (state !== 'play') toast('UPGRADES ARE PLAYED ON YOUR TURN', 1700); else if (!slots[focusUp]) toast('THAT SLOT IS EMPTY', 1500); else { const i = focusUp; focusUp = -1; useToken(i); }
  }
  else if (k === 'ArrowLeft' || k === 'a') { if (n) { sel = (sel - 1 + n) % n; sfx.btn(); } }
  else if (k === 'ArrowRight' || k === 'd') { if (n) { sel = (sel + 1) % n; sfx.btn(); } }
  else if (k === 'Enter' || k === ' ') { if (state === 'result') clearTable(); else if (n) press(Math.min(sel, n - 1)); }
  else if (k === 'h') { if (state === 'play') press(0); }
  else if (k === 's') { if (state === 'play') press(1); }
  else {                                            // 1-5: bet shortcuts (also straight from the result screen)
    const i = +k - 1;
    if (state === 'result' && !next()) return;
    if (state === 'bet') press(i);
  }
}
function pt(e) {
  const r = cv.getBoundingClientRect();
  return [(e.clientX - r.left) * W / (r.width || 1), (e.clientY - r.top) * H / (r.height || 1)];
}
function hitBtn(x, y) { return buttons().findIndex(b => x >= b.x - 1 && x <= b.x + b.w && y >= b.y - 1 && y <= b.y + b.h); }
function onDown(e) {
  e.preventDefault(); e.stopPropagation();
  audioInit();
  const [x, y] = pt(e);
  if (helpOn) {                                     // the X, or anywhere off the notice, closes it; the notice itself eats the tap
    const hb = helpBtn(); if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) { helpPage = 1 - helpPage; sfx.btn(); return; }
    if (x < HB.x || x > HB.x + HB.w || y < HB.y || y > HB.y + HB.h || (x >= HB.x + HB.w - 24 && y <= HB.y + 24)) { helpOn = false; sfx.btn(); }
    return;
  }
  if (y >= 10 && y <= 40 && x >= 8 && x <= 58) { helpOn = true; helpPage = 0; sfx.btn(); return; }
  if (y >= 10 && y < 26 && x >= 272 && x <= 312) { toggleMute(); return; }
  if (y >= 26 && y <= 40 && x >= 272 && x <= 312) { toggleCrt(); return; }
  const wasIdle = isAttract(performance.now());
  idleAt = performance.now();
  if (wasIdle) return;
  if (infinite && state === 'bet' && x >= PX && x <= PX + PW && y >= 63 && y <= 92) { moveCoin(false, .5); return; }   // the COIN box: put half your stash on the table
  if (state === 'shop') { for (let k = 0; k < 3; k++) { const cx = 46 + k * 66; if (x >= cx - 20 && x <= cx + 20 && y >= 76 + DY && y <= 148 + DY) { offerSel = k; draftRow = 0; buyShop(k); return; } } }
  if (state === 'draft') { for (let k = 0; k < 3; k++) { const cx = 46 + k * 66; if (x >= cx - 20 && x <= cx + 20 && y >= 70 + DY && y <= 158 + DY) { offerSel = k; draftRow = 0; takeOffer(k); return; } } }
  if (state === 'replace') { for (let k = 0; k < MAX_TOKENS; k++) { const r = invRect(k); if (x >= r.x && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h) { replaceSlot(k); return; } } }
  if (state === 'play') {
    for (let k = 0; k < MAX_TOKENS; k++) { const r = invRect(k); if (x >= r.x && x <= r.x + r.w && y >= r.y - 1 && y <= r.y + r.h) { useToken(k); return; } }
  }
  if (state === 'name' && y >= 82 + DY && y <= 132 + DY) { const k = Math.floor((x - 77) / 28); if (k >= 0 && k < 6) { ns = k; sfx.btn(); } return; }
  const i = hitBtn(x, y);
  if (i >= 0) press(i);
  else if (state === 'over') { if (x >= 156 && y >= 66 + DY && y <= 176 + DY) dragY = y; }
  else if (state === 'result') clearTable();        // a press anywhere skips the wait
  else if (state === 'broke' || state === 'scores') press(0);
}
function onMove(e) {
  if (isAttract(performance.now())) { idleAt = performance.now(); return; }
  const [x, y] = pt(e), i = hitBtn(x, y);
  if (dragY != null && state === 'over') { scroll += dragY - y; dragY = y; }
  hoverUp = -1;
  if (state === 'draft') for (let k = 0; k < 3; k++) { const cx = 46 + k * 66; if (x >= cx - 20 && x <= cx + 20 && y >= 70 + DY && y <= 158 + DY) { offerSel = k; draftRow = 0; } }
  if (!helpOn && (state === 'bet' || state === 'deal' || state === 'play' || state === 'dealer' || state === 'result' || state === 'draft' || state === 'replace')) for (let k = 0; k < MAX_TOKENS; k++) { const r = invRect(k); if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) hoverUp = k; }
  if (i >= 0 && state !== 'name') sel = i;
  shopHover = -1; if (state === 'shop') for (let k = 0; k < 3; k++) { const cx = 46 + k * 66; if (x >= cx - 14 && x < cx + 14 && y >= 80 + DY && y < 128 + DY) shopHover = k; }
  hoverTrick = -1;                                  // the foe's tricks, top right of the felt
  if (campaign && cz && x >= 122 && x < 180) { const k = Math.floor((y - DY - 60) / 8); if (k >= 0 && k < cz.tricks.length && !(state === 'bet' || CAMP_SCREENS.has(state) || state === 'draft' || state === 'replace')) hoverTrick = k; }
}
function onLeave() { hoverTrick = -1; shopHover = -1; hoverUp = -1; dragY = null; }
function onWheel(e) { if (state !== 'over') return; e.preventDefault(); scroll += Math.sign(e.deltaY) * ROWH; }
function onUp() { dragY = null; }
function eat(e) { e.stopPropagation(); if (e.type === 'contextmenu') e.preventDefault(); }
const EAT = ['mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'pointerup'];

/* ------------------------------------------------------------------ lifecycle */

export function start(hostEl, options) {
  if (running) stop();
  host = hostEl; opts = options || {}; infinite = !!opts.infinite; royale = !!opts.royale; campaign = !!opts.campaign; practice = !!opts.practice || infinite || royale || campaign; crtOn = opts.crt !== false;
  running = true;

  cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  cv.style.cssText = 'display:block;width:100%;height:100%;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;cursor:pointer;image-rendering:crisp-edges;image-rendering:pixelated;';
  host.textContent = '';
  host.appendChild(cv);
  g = cv.getContext('2d');
  g.imageSmoothingEnabled = false;

  buildBg(); buildLights(); buildSprites(); buildBack(); buildStamp(); buildCards(); buildScroll(); buildVines(); buildFaces(); buildFoeCards();
  titleSpr = null; labelSpr = null; startSpr = null; marq = null; hiSpr = null; hiStr = ''; hoverUp = -1; focusUp = -1; helpOn = false;
  if (document.fonts && document.fonts.load) {      // the blackletter title needs its web font; the bitmap one stands in until then
    const mine = cv;
    Promise.all([document.fonts.load(TITLE_FONT, '21 Vices'), document.fonts.load(LABEL_FONT, 'Dealer You'), document.fonts.load(MARQ_FONT, 'High Score')]).then(() => { if (running && cv === mine && document.fonts.check(TITLE_FONT, '21 Vices')) buildTitle(); }, () => {});
  }
  best = START_BANK;
  try { const v = parseInt(localStorage.getItem(storeKey()), 10); if (v > best) best = v; } catch (e) { /* ignore */ }
  bank = START_BANK; bet = 0; hands = 0; shoe = makeShoe(6, rnd);
  player = []; dealer = []; hole = true; outcome = null; lastNet = 0; lastBet = 0;
  state = 'bet'; sel = 0;                           // 12-22: the keys start on 1/8, the smallest bet
  pressI = -1; pressT = 0; resultAt = brokeAt = 0; clearing = false; handId++;
  toastMsg = ''; toastEnd = 0; shakeEnd = 0; flashAt = 0; flashKind = null; coins = []; creditBlink = 0;
  queue = []; muted = false; try { muted = localStorage.getItem('tl:mute') === '1'; } catch (e) { /* private mode */ } lastFrame = 0; now = performance.now();
  runNo = 0; lbOpen = false; axSel = -1;
  pending = false; popKind = null; armed = null; offer = false; runBest = START_BANK; runHands = 0; idleAt = now; wasAttract = false;
  nm = 'AAA   '.split(''); ns = 0; board = null; boardAt = 0; myRow = null; myRank = 0; scoresAt = 0; timers = [];
  asyncId++;
  if (opts.sound && sfx[opts.sound]) { audioInit(); sfx[opts.sound](); }   // the page asks for this when a ribbon is pressed (a press is what lets sound start)
  day = ''; newRun();
  if (opts.fresh && !practice) Daily.finish(GAME, day, null);   // testing: ?fresh in the address forgets that today's daily was played
  if (infinite) {                                   // pick up where you left: what was on the table and what was put by
    let o = null; try { o = JSON.parse(localStorage.getItem(INF_KEY) || 'null'); } catch (e) { /* ignore */ }
    if (o && typeof o.stash === 'number') {
      stash = Math.max(0, Math.floor(o.stash)); bank = Math.max(0, Math.floor(o.table || 0));
      if (Array.isArray(o.slots) && o.slots.length === MAX_TOKENS) slots = o.slots.map(tp => UPGRADES.includes(tp) ? tp : null);   // your upgrades stay with you
      if (typeof o.meter === 'number') meter = Math.max(0, Math.min(1, o.meter));
      infSeed = typeof o.seed === 'string' && o.seed.length >= 16 ? o.seed : newSeed(); infSits = (o.sits | 0); grantAt = +o.grantAt || Date.now();
    } else { stash = GRANT; bank = 0; infSeed = newSeed(); infSits = 0; grantAt = Date.now(); slots = ['dealer', 'high', 'low']; }   // a new Infinite player's three include ONE rare: Dealer Draws   // a new player: 100 in the stash, nothing on the table
    infSits++; seedStr = 'infinite|' + infSeed + '|' + infSits; rnd = Daily.rng(seedStr); shoe = makeShoe(6, rnd);   // your own cards: your seed, this sitting
    runBest = bank; grant(); saveInf();
    if (opts.aux) {
      axHost = opts.aux; ax = document.createElement('canvas'); ax.width = AX_W; ax.height = AX_H;
      ax.style.cssText = 'display:block;width:100%;height:100%;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;cursor:pointer;image-rendering:crisp-edges;image-rendering:pixelated;';
      axHost.textContent = ''; axHost.appendChild(ax);
      ax.addEventListener('pointerdown', onAx); ax.addEventListener('pointermove', onAxMove); ax.addEventListener('pointerleave', onAxLeave);
      withCtx(ax, () => drawStash(now));
    }
  }
  if (campaign) loadCamp();                        // the run you left, or a new one; the act's map takes the side panel
  if (royale) {                                     // the queue panel takes the stash panel's place; the table waits for six
    rWarned = false; slots = START.slice();
    rz = createRoyale({ pid: myPid(), getName: () => clean(myTag() === 'NO NAME' ? '' : myTag()) || 'NO NAME', on: onRoyale });
    if (opts.aux) {
      axHost = opts.aux; ax = document.createElement('canvas'); ax.width = AX_W; ax.height = AX_H;
      ax.style.cssText = 'display:block;width:100%;height:100%;background:#000;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;cursor:pointer;image-rendering:crisp-edges;image-rendering:pixelated;';
      axHost.textContent = ''; axHost.appendChild(ax);
      ax.addEventListener('pointerdown', onAx); ax.addEventListener('pointermove', onAxMove); ax.addEventListener('pointerleave', onAxLeave);
      withCtx(ax, () => drawQueue(now));
    }
  }
  const done = practice ? null : Daily.get(GAME, day).done;
  if (done && Array.isArray(done.log)) {            // today's daily is already played: show its end card, not a new game
    log = done.log; runBest = done.score || START_BANK; runHands = log.length; bank = 0; runLive = true;
    state = 'over'; overAt = now; sel = 1; scroll = 0; loadCrowd(); say('done');
  } else if (royale) { state = 'lobby'; sel = 0; bank = 100; }
  else if (campaign) resumeCamp();   // the rules are the SIX SIT DOWN text on the dark felt (12-21, Eric: no pop-up)
  else if (!practice) { state = 'ready'; sel = 0; }   // the Daily waits for START DAILY CHALLENGE
  else say('bet', { first: true });
  loadBoard();

  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerleave', onLeave);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('wheel', onWheel, { passive: false });
  EAT.forEach(n => cv.addEventListener(n, eat));

  // tiny debug handle, only with ?debug: __bj() reads, __bj({ bank, inv, offer, idle }) pokes (tests)
  if (opts.debug) window.__rz = () => rz;
  if (opts.debug) window.__cz = o => { if (o && cz) { const { st, ...rest } = o; Object.assign(cz, rest); if (st) state = st; } return cz && { ...cz, st: state, bank, p: handTotal(player).total, d: handTotal(dealer).total, pc: player.map(c => c.r + (c.m ? '-' + c.m : '')), dc: dealer.map(c => c.r), slots: slots.slice(), meter }; };
  if (opts.debug) window.__bj = o => {
    if (o) { if (o.bank != null) bank = o.bank; if (o.slots) slots = o.slots; if (o.hand != null) runHands = o.hand; if (o.meter != null) meter = o.meter; if ('offer' in o) offer = o.offer; if (o.idle) idleAt -= o.idle; }
    return { rz: rz && { phase: rz.phase, round: rz.m && rz.m.round, mp: rz.m && rz.m.phase, seats: rz.m && rz.m.seats.map(s => [s.name, s.coin, s.alive, s.place]) }, racts, st: state, bank, bet, hands, best, out: outcome, p: handTotal(player).total, d: handTotal(dealer).total, dn: dealer.length, day, runNo, slots: slots.slice(), offers: offers.slice(), meter, hand: runHands, minIdx: minIdx(), practice, infinite, stash, seed: seedStr, peeked, shielded, pop: popKind, help: helpOn, title: !!titleSpr, armed, offer, nm: nm.join(''), ns, run: runBest, rank: myRank, board, attract: isAttract(performance.now()), last: player.length ? player[player.length - 1].r : 0 };
  };
  raf = requestAnimationFrame(frame);
}

export function stop() {
  running = false;
  if (rz) { rz.destroy(); rz = null; } royale = false; campaign = false; cz = null;
  cancelAnimationFrame(raf); raf = 0;
  queue = [];
  asyncId++;
  timers.forEach(clearTimeout); timers = [];
  if (typeof window !== 'undefined') {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKey, true);
    try { delete window.__bj; } catch (e) { /* ignore */ }
  }
  if (cv) {
    cv.removeEventListener('pointerdown', onDown);
    cv.removeEventListener('pointermove', onMove);
    cv.removeEventListener('pointerleave', onLeave);
    cv.removeEventListener('pointerup', onUp);
    cv.removeEventListener('wheel', onWheel);
    EAT.forEach(n => cv.removeEventListener(n, eat));
  }
  if (ac) { try { ac.close(); } catch (e) { /* ignore */ } }
  ac = null; master = null; hiss = null;
  if (ax) { ax.removeEventListener('pointerdown', onAx); ax.removeEventListener('pointermove', onAxMove); ax.removeEventListener('pointerleave', onAxLeave); }
  if (axHost) axHost.textContent = ''; ax = null; axHost = null;
  if (host) host.textContent = '';
  host = null; cv = null; g = null; bg = null; stamp = null; spr = {}; cardSpr = {}; backSpr = null; titleSpr = null; labelSpr = null; tagSpr = null; coins = []; opts = {};
}

// the page's own "How to play" link opens the same notice
export function help(v) { if (running) { helpOn = v == null ? !helpOn : !!v; helpPage = 0; } }
