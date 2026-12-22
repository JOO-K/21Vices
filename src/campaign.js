// CAMPAIGN (12-22, Eric): one player, three acts, like a deck-builder's climb. Each act is three small foes and then a
// boss. The DEALER keeps the table as ever; the foe sits beside you and you each play your own hand against him.
//  - ORDER: you play first, then the foe (it sees your cards; you see only its first card until the hand is over),
//    then the dealer. Each hand is settled against the dealer on its own, the usual way.
//  - MONEY: you start the run with 100 and keep whatever you end each fight with. Each foe sits down with its own
//    purse (bigger every fight). A fight is always THREE hands; hold more coin than the foe after the third and you
//    win (dead level plays one more hand). Go broke and the run is over. A foe that goes broke just sits out.
//  - BETS: each of you stakes a share of your own purse (1/8, 1/4, 1/2, all). 1/8 is the least, so you can't coast.
//  - TRICKS: every foe has one of its own (uses per fight), played on its own turn when it judges best (oppTurn).
// Everything here is pure (no drawing, no DOM): blackjack.js runs the table.

export const ROUNDS = 3;

// the foes. coin = the purse it sits down with (12-22, Eric: 100 / 200 / 330 / 800 for Act I); skill 0..1 = how often
// it plays, bets and tricks the best it can rather than by feel. Act I is "pretty competent, not pro"; Acts II and III
// step up evenly (about .55 to .75, then .8 to 1), each boss a notch above its foes.
export const ACTS = [
  {
    name: 'ACT I', title: 'THE TAVERN', paint: 'tavern',
    foes: [
      { id: 'rat', name: 'RAT', short: 'RAT', who: 'The rat', coin: 100, skill: .3, tricks: [['claw', 1]] },
      { id: 'boy', name: 'CRYBABY', short: 'CRYBABY', who: 'The crybaby', coin: 200, skill: .35, tricks: [['cry', 1]] },
      { id: 'intern', name: 'TAVERN INTERN', short: 'TAVERN INTERN', who: 'The intern', coin: 330, skill: .4, tricks: [['oddjob', 1]] },
      { id: 'barkeep', name: 'BARKEEP', short: 'BARKEEP', who: 'The barkeep', coin: 800, skill: .5, tricks: [['checkid', 1]], boss: true },
    ],
  },
  {
    // 12-22 (Eric): the harbour. Purses ten times Act I's; sharper foes (the evenly spaced step from Act I)
    name: 'ACT II', title: 'THE HARBOUR', paint: 'harbour',
    foes: [
      { id: 'sailor', name: 'SAILOR SAM', short: 'SAILOR SAM', who: 'Sailor Sam', coin: 1000, skill: .55, tricks: [['heave', 2]] },
      { id: 'chef', name: 'CHEF CLIFF', short: 'CHEF CLIFF', who: 'Chef Cliff', coin: 2000, skill: .6, tricks: [['rations', 2]] },
      { id: 'parrot', name: "CAPTAIN'S PARROT", short: "CAPTAIN'S PARROT", who: "The captain's parrot", coin: 3300, skill: .65, tricks: [['peek', 1], ['mimic', 1]] },
      { id: 'nia', name: 'CAPTAIN NIA', full: 'CAPTAIN NIA T. PAC', short: 'CAPTAIN NIA', who: 'Captain Nia', coin: 8000, skill: .75, tricks: [['parley', 1], ['jolly', 1]], boss: true },
    ],
  },
  {
    // 12-22 (Eric): the royal court. Purses ten times Act II's; the sharpest foes, the Vice King playing his best
    name: 'ACT III', title: 'THE ROYAL COURT', paint: 'court',
    foes: [
      { id: 'jester', name: 'JESTER JEFE', short: 'JESTER JEFE', who: 'Jester Jefe', coin: 10000, skill: .8, tricks: [['flatulence', 1], ['trickery', 2]] },
      { id: 'enoch', name: 'EUNUCH ENOCH', short: 'EUNUCH ENOCH', who: 'Eunuch Enoch', coin: 20000, skill: .85, tricks: [['council', 1], ['peek', 1]] },
      { id: 'queen', name: 'THE 21 QUEEN', short: 'THE 21 QUEEN', who: 'The 21 Queen', coin: 33000, skill: .9, tricks: [['beckon', 1], ['half', 1]] },
      { id: 'king', name: 'THE VICE KING', short: 'THE VICE KING', who: 'The Vice King', coin: 80000, skill: 1, tricks: [['diplomacy', 1], ['bribe', 1], ['half', 1]], boss: true },
    ],
  },
];
// one word for each, where there is little room (the side panel's road)
export const ONE = { rat: 'RAT', boy: 'CRYBABY', intern: 'INTERN', barkeep: 'BARKEEP', sailor: 'SAM', chef: 'CLIFF', parrot: 'PARROT', nia: 'NIA', jester: 'JEFE', enoch: 'ENOCH', queen: 'QUEEN', king: 'KING' };

// what each trick's CARD says on its face (two short lines, like the upgrade cards)
export const ABILITY_CARD = { claw: ['CLAW', ''], cry: ['CRY', ''], oddjob: ['ODD', 'JOB'], checkid: ['CHECK', 'ID'], heave: ['HEAVE', 'HO'], rations: ['RATIONS', ''], peek: ['PEEK', ''], mimic: ['MIMIC', ''], parley: ['PARLEY', ''], jolly: ['JOLLY', 'ROGER'], flatulence: ['FLATUS', ''], trickery: ['TRICKS', ''], council: ['COUNCIL', ''], beckon: ['BECKON', ''], half: ['HALF', 'LOSS'], diplomacy: ['DIPLO', ''], bribe: ['BRIBE', ''] };
export const ABILITY = {
  claw: { name: 'CLAW', lines: ['ONE OF YOUR CARDS', 'LOSES 1 VALUE.', 'NEVER AN ACE.'] },
  cry: { name: 'CRY', lines: ['HIS TEARS WASH THE', 'CARDS AWAY: THE HAND', 'IS DEALT AGAIN.'] },
  oddjob: { name: 'ODD JOB', lines: ['SWAPS A ROYAL OF HIS', 'FOR A RANDOM CARD', 'THAT IS NOT ONE.'] },
  checkid: { name: 'CHECK ID', lines: ['WHEN HE GOES OVER', '21 HE PUSHES THE', 'HAND, NOT A BUST.'] },
  heave: { name: 'HEAVE HO', lines: ['ONE OF HIS CARDS', 'GAINS 1 VALUE.', 'NEVER AN ACE.'], brief: '+1 TO A CARD' },
  rations: { name: 'RATIONS', lines: ['HE ADDS A 1, 2 OR', '3 TO HIS HAND.', 'HIS CHOICE.'], brief: 'ADDS A 1, 2 OR 3' },
  peek: { name: 'PEEK', lines: ["SEES THE DEALER'S", 'HIDDEN CARD.', ''], brief: "SEES DEALER'S CARD" },
  mimic: { name: 'MIMIC', lines: ['HIS LEFT CARD', 'BECOMES YOUR', 'FIRST CARD.'], brief: 'COPIES YOUR CARD' },
  parley: { name: 'PARLEY', lines: ['SWAPS HER FIRST', 'CARD WITH YOURS.', 'YOU CAN BUST!'], brief: 'SWAPS FIRST CARDS' },
  jolly: { name: 'JOLLY ROGER', lines: ['SHE PLAYS TWO', 'HANDS. THE BETTER', 'ONE COUNTS.'], brief: 'PLAYS TWO HANDS' },
  flatulence: { name: 'FLATULENCE', lines: ['EVERY CARD SHOWN', 'AT THE DEAL LOSES', '3. HIS SHOWS 4+.'], brief: 'DEALT CARDS -3' },
  trickery: { name: 'TRICKERY', lines: ['HE DRAWS HIS HIT', 'AGAIN, UNLESS IT', 'BUSTED HIM.'], brief: 'REDRAWS A HIT' },
  council: { name: 'COUNCIL MEETING', lines: ['HIS NEXT HIT IS A', 'KING, QUEEN', 'OR JACK.'], brief: 'HITS A ROYAL' },
  beckon: { name: 'BECKON', lines: ['SHE TAKES YOUR', 'LAST CARD INTO', 'HER OWN HAND.'], brief: 'STEALS YOUR CARD' },
  half: { name: 'HALF LOSS', lines: ['IF THIS HAND', 'LOSES, ONLY HALF', 'THE STAKE GOES.'], brief: 'LOSES ONLY HALF' },
  diplomacy: { name: 'DIPLOMACY', lines: ['HE SEES THE TOP', 'TWO CARDS, TAKES', 'ONE. ONE GOES DOWN.'], brief: 'BEST OF TWO HITS' },
  bribe: { name: 'BRIBE NOBLE', lines: ['EVERY CARD SHOWN', 'ABOVE 7 BUT HIS', 'BECOMES A 2.'], brief: 'HIGH CARDS TO 2S' },
};

/* ------------------------------------------------------------------ cards */

// a card's worth: J Q K are 10, an ace 11 (or 1); a CLAWED card (c.m = how much it lost) is worth that much less, at least 1
export const cardVal = c => (c.v ? c.v : c.r === 1 ? 11 : Math.max(1, Math.min(10, c.r) - (c.m || 0)));   // c.v: a RATIONS card (worth exactly 1, 2 or 3); c.m < 0: HEAVE HO raised it
export function total(cards) {
  let t = 0, aces = 0;
  for (const c of cards) { if (c.r === 1) aces++; t += cardVal(c); }
  while (t > 21 && aces) { t -= 10; aces--; }
  return { total: t, soft: aces > 0 };
}
export const natural = cards => cards.length === 2 && total(cards).total === 21;
export const isRoyal = c => c.r > 10;

/* ------------------------------------------------------------------ settling */

// the foe's hand against the dealer (the usual rules); idOn = its CHECK ID turned its bust into a push
export function settleFoe(hand, dealer, bet, idOn) {
  const p = total(hand).total, d = total(dealer).total, pb = natural(hand), db = natural(dealer);
  if (p > 21) return idOn ? { outcome: 'push', net: 0 } : { outcome: 'bust', net: -bet };
  if (pb && db) return { outcome: 'push', net: 0 };
  if (pb) return { outcome: 'blackjack', net: Math.round(bet * 1.5) };
  if (db) return { outcome: 'lose', net: -bet };
  if (d > 21 || p > d) return { outcome: 'win', net: bet };
  if (p < d) return { outcome: 'lose', net: -bet };
  return { outcome: 'push', net: 0 };
}
// is the fight over? 'win' | 'lose' | null (play on). Always three hands; dead level plays one more
export function fightOver(youCoin, oppCoin, played) {
  if (youCoin <= 0) return 'lose';
  if (played < ROUNDS) return null;
  return youCoin > oppCoin ? 'win' : youCoin < oppCoin ? 'lose' : null;
}

/* ------------------------------------------------------------------ the foe's mind */

// It judges with an infinite deck (every rank 1/13) against the dealer's up card; EV per coin staked.
const DMEMO = new Map(), PMEMO = new Map();
function addCard(T, soft, r) {
  let n = (soft ? 1 : 0) + (r === 1 ? 1 : 0), t = T + (r === 1 ? 11 : Math.min(10, r));
  while (t > 21 && n > 0) { t -= 10; n--; }
  return [t, n > 0];
}
// where the dealer ends from a total: { 17..21, 22 = bust } (he stands on all 17s)
function dealerFrom(T, soft) {
  const k = T + '|' + soft; let m = DMEMO.get(k); if (m) return m;
  m = {};
  if (T >= 17) m[Math.min(T, 22)] = 1;
  else for (let r = 1; r <= 13; r++) { const [t, s] = addCard(T, soft, r); const sub = dealerFrom(t, s); for (const v in sub) m[v] = (m[v] || 0) + sub[v] / 13; }
  DMEMO.set(k, m); return m;
}
// the dealer as the foe sees him: dl = his up card, or { known: his cards } once the parrot has PEEKed
const upVal = c => (c.r === 1 ? 11 : cardVal(c));   // the dealer's up card as it stands (FLATULENCE and BRIBE NOBLE change it)
const dkey = dl => (dl.known ? 'k' + total(dl.known).total + (total(dl.known).soft ? 's' : '') : upVal(dl) + (dl.r === 1 ? 'a' : ''));
const dealerEnds = dl => { if (dl.known) { const t = total(dl.known); return dealerFrom(t.total, t.soft); } return dealerFrom(upVal(dl), dl.r === 1); };
// what standing on T is worth against the dealer
export function standEV(T, dl) {
  if (T > 21) return -1;
  const d = dealerEnds(dl); let v = 0;
  for (const k in d) { const x = +k; v += d[k] * (x > 21 || T > x ? 1 : T === x ? 0 : -1); }
  return v;
}
function best(T, soft, dl) {
  const k = T + '|' + soft + '|' + dkey(dl); let m = PMEMO.get(k); if (m) return m;
  const sv = standEV(T, dl);
  if (T >= 21) m = { ev: sv, act: 'stand' };
  else { let hv = 0; for (let r = 1; r <= 13; r++) { const [t, s] = addCard(T, soft, r); hv += (t > 21 ? -1 : best(t, s, dl).ev) / 13; } m = hv > sv ? { ev: hv, act: 'hit' } : { ev: sv, act: 'stand' }; }
  PMEMO.set(k, m); return m;
}
const handEV = (cards, dl) => { if (natural(cards)) return 1.5; const t = total(cards); return t.total > 21 ? -1 : best(t.total, t.soft, dl).ev; };
const yourEV = (you, dl) => { if (natural(you)) return 1.5; const t = total(you).total; return t > 21 ? -1 : standEV(t, dl); };   // your turn is over: you stand where you are
const swap = (cards, k, c) => cards.map((x, j) => (j === k ? c : x));

// what one trick is worth now, in hands (coins of swing over the bigger of the two stakes), with how to play it
function trickOptions(ab, st) {
  const { opp, you, ob, yb } = st, dl = st.dk ? { known: st.dk } : st.up, unit = Math.max(1, ob, yb), o = total(opp), now = handEV(opp, dl), out = [];
  const mine = h => (handEV(h, dl) - now) * ob / unit;                 // a change to its own hand
  if (natural(you) && ['claw', 'cry', 'parley', 'flatulence', 'beckon', 'bribe'].includes(ab)) return out;   // 12-22 (Eric): you go first; a blackjack is yours, no trick can take it back
  if (ab === 'claw') {
    const before = yourEV(you, dl);
    you.forEach((c, k) => {                                       // a card of yours (never an ace, never one worth 1)
      if (c.r === 1 || cardVal(c) <= 1 || total(you).total > 21) return;
      out.push({ gain: (before - yourEV(swap(you, k, { ...c, m: (c.m || 0) + 1 }), dl)) * yb / unit, target: k });
    });
  } else if (ab === 'cry') {                                      // a fresh deal is worth about nothing to either of you
    out.push({ gain: (yourEV(you, dl) * yb - now * ob) / unit });
  } else if (ab === 'oddjob') {
    opp.forEach((c, k) => {
      if (!isRoyal(c)) return;
      let ev = 0; for (let r = 1; r <= 10; r++) ev += handEV(swap(opp, k, { r, s: c.s }), dl) / 10;
      out.push({ gain: (ev - now) * ob / unit, target: k });
    });
  } else if (ab === 'checkid') { if (o.total > 21) out.push({ gain: ob / unit }); }   // a bust becomes a push
  else if (ab === 'heave') {                                      // +1 to a card that is not an ace (the first such, so it is never a choice that matters)
    const k = opp.findIndex(c => c.r !== 1);
    if (k >= 0 && o.total <= 21) out.push({ gain: mine(swap(opp, k, { ...opp[k], m: (opp[k].m || 0) - 1 })), target: k });
  } else if (ab === 'rations') {
    if (o.total < 21) for (let n = 1; n <= 3; n++) out.push({ gain: mine([...opp, { r: 0, v: n, s: 0 }]), target: n });
  } else if (ab === 'peek') {                                     // knowing his card matters most on a total that could go either way
    if (!st.dk && o.total <= 21) out.push({ gain: o.total >= 12 && o.total <= 16 ? .35 : o.total === 17 ? .2 : .05 });
  } else if (ab === 'mimic') {
    if (you[0] && o.total <= 21 + 10) out.push({ gain: mine(swap(opp, 0, { r: you[0].r, s: you[0].s, m: you[0].m, v: you[0].v })), target: 0 });
  } else if (ab === 'parley') {                                   // her first card for yours: it can bust you
    if (you[0] && opp[0]) { const y2 = swap(you, 0, opp[0]), o2 = swap(opp, 0, you[0]); out.push({ gain: ((yourEV(you, dl) - yourEV(y2, dl)) * yb + (handEV(o2, dl) - now) * ob) / unit }); }
  } else if (ab === 'flatulence') {                               // the cards shown at the deal (your two, the dealer's up card, its own first) lose 3; its own must show 4 or more
    if (opp[0] && cardVal(opp[0]) >= 4 && opp[0].r !== 1) {
      const lo = c => (c && c.r !== 1 ? { ...c, m: (c.m || 0) + 3 } : c), y2 = you.map((c, k) => (k < 2 ? lo(c) : c)), o2 = swap(opp, 0, lo(opp[0])), dl2 = st.dk ? { known: swap(st.dk, 0, lo(st.dk[0])) } : lo(st.up);
      out.push({ gain: ((yourEV(you, dl) - yourEV(y2, dl2)) * yb + (handEV(o2, dl2) - now) * ob) / unit });
    }
  } else if (ab === 'trickery') {                                 // its last hit, drawn again (not if that hit bust it)
    if (opp.length > 2 && o.total <= 21) { let ev = 0; for (let r = 1; r <= 13; r++) ev += handEV(swap(opp, opp.length - 1, { r, s: 0 }), dl) / 13; out.push({ gain: (ev - now) * ob / unit }); }
  } else if (ab === 'council') {                                  // a royal for its next hit
    if (o.total < 21) out.push({ gain: mine([...opp, { r: 13, s: 0 }]) });
  } else if (ab === 'beckon') {                                   // your last card into her hand
    if (you.length >= 2 && o.total < 21) { const y2 = you.slice(0, -1), o2 = [...opp, you[you.length - 1]]; out.push({ gain: ((yourEV(you, dl) - yourEV(y2, dl)) * yb + (handEV(o2, dl) - now) * ob) / unit }); }
  } else if (ab === 'half') {                                     // a losing hand costs half: worth what it is likely to lose
    if (!st.half) out.push({ gain: Math.max(0, -now) * .5 * ob / unit });
  } else if (ab === 'diplomacy') {                                // the better of the top two for its hit
    if (o.total < 21) { let ev = 0; for (let a = 1; a <= 13; a++) for (let b = 1; b <= 13; b++) ev += Math.max(handEV([...opp, { r: a, s: 0 }], dl), handEV([...opp, { r: b, s: 0 }], dl)) / 169; out.push({ gain: (ev - now) * ob / unit }); }
  } else if (ab === 'bribe') {                                    // every card shown above 7 but its own becomes a 2
    const to2 = c => (c && c.r !== 1 && cardVal(c) > 7 ? { ...c, v: 2 } : c), y2 = you.map(to2), dl2 = st.dk ? { known: swap(st.dk, 0, to2(st.dk[0])) } : to2(st.up);
    out.push({ gain: ((yourEV(you, dl) - yourEV(y2, dl2)) * yb + (handEV(opp, dl2) - now) * ob) / unit });
  } else if (ab === 'jolly') {                                    // a second hand, the better counts: worth most when this one is poor
    if (!st.jolly && opp.length === 2) out.push({ gain: Math.max(0, .1 - now) * .6 * ob / unit });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

// THE FOE'S MOVE on its turn. st = { opp (the hand it is playing), you, up (the dealer's up card), dk (his cards, once
// PEEKed), ob, yb (the two stakes), tricks: [[name, uses left], ...], jolly, skill, left (hands left counting this one), rnd }.
// Returns { act: 'stand' | 'hit' | 'bust' | 'trick', ab, target }. Several tricks can go in one turn.
// Sharp (a roll under its skill): the best play it can see, and a trick kept back for a big enough swing.
// By feel: hits under 17 like the dealer, and grabs for a trick when things look bad.
export function oppTurn(st) {
  const { opp, skill, left, rnd } = st, o = total(opp), sharp = rnd() < skill, dl = st.dk ? { known: st.dk } : st.up;
  let pick = null;
  for (const [ab, n] of st.tricks) if (n > 0) { const b = trickOptions(ab, st)[0]; if (b && b.gain > 0 && (!pick || b.gain > pick.gain)) pick = { ...b, ab }; }
  if (pick) {
    const need = left <= 1 ? .05 : left === 2 ? .25 : .45;
    if (sharp ? pick.gain >= need : pick.gain >= .3 && rnd() < .6) return { act: 'trick', ab: pick.ab, target: pick.target };
  }
  if (o.total > 21) return { act: 'bust' };
  if (natural(opp) || o.total === 21) return { act: 'stand' };
  if (sharp) return { act: best(o.total, o.soft, dl).act };
  return { act: o.total < 17 ? 'hit' : 'stand' };
}

// DIPLOMACY: of two cards, the one that leaves its hand better
export function betterOf(opp, a, b, up, dk) { const dl = dk ? { known: dk } : up; return handEV([...opp, a], dl) >= handEV([...opp, b], dl) ? a : b; }

// THE FOE'S STAKE (0..3 = 1/8, 1/4, 1/2, all). Sharp: ahead, the least; behind, what it takes to pass you, all of it on
// the last hand. By feel: mostly small, bigger when behind
export function oppBet(oppCoin, youCoin, left, skill, rnd) {
  const gap = youCoin - oppCoin, fr = [1 / 8, 1 / 4, 1 / 2, 1];
  if (rnd() < skill) {
    if (gap < 0) return 0;
    const need = left <= 1 ? gap + youCoin / 8 + 1 : gap * .6;
    for (let i = 0; i < 4; i++) if (oppCoin * fr[i] >= need) return i;
    return 3;
  }
  const x = rnd();
  if (gap > 0) return x < .25 ? 1 : x < .7 ? 2 : 3;
  return x < .55 ? 0 : x < .85 ? 1 : x < .97 ? 2 : 3;
}

// a non-royal card for ODD JOB: ace to ten, any suit
export const plainCard = rnd => ({ r: 1 + Math.floor(rnd() * 10), s: Math.floor(rnd() * 4) });

// THE FOES' FACES (24 x 24): one letter a pixel, "." = clear; FACE_PAL says what each letter is
export const FACE_PAL = {'k': '#1a0e08', 'd': '#5e554c', 'g': '#8a7f74', 'l': '#beb4a5', 'p': '#e89aa0', 'r': '#e0302a', 'w': '#f0e8d8', 'n': '#e06a80', 't': '#f4ead0', 's': '#e8b890', 'h': '#6e3e1c', 'e': '#1e1e28', 'c': '#e8786e', 'f': '#b06e46', 'm': '#78281e', 'x': '#3c5aaa', 'y': '#dcdce6', 'q': '#78beff', 'a': '#ece6d2', 'v': '#c83c32', 'b': '#503018', 'u': '#c49678', 'o': '#fadcbe', 'z': '#3c1410', 'G': '#46783c', 'N': '#283c78', 'R': '#d03028', 'B': '#1c1c22', 'Y': '#f0c030', 'O': '#e88a20', 'P': '#3caa3c', 'L': '#8ad25a', 'S': '#f4f0e0', 'H': '#d8783a', 'U': '#6e328c', 'E': '#f0ece2', 'M': '#a02422', 'K': '#2c2830', 'W': '#d6d2c8', 'Q': '#e6e2d6'};
export const FACES = {
  rat: [
    '...kkkk.........kkkkk...',
    '..kddddk.......kdddddk..',
    '.kddppddk.....kdddpdddk.',
    'kddppppddk....kdpppppdk.',
    'kdppppppdk...kddpppppddk',
    'kdppppppdkkkkkddpppppddk',
    'kddppppdggggggggpppppdk.',
    '.kddppggggggggggggpdddk.',
    '..kddggggggggggggggddk..',
    '...kkggggggggggggggkk...',
    '...kggggwrggggwrggggk...',
    '...kggggrrggggrrggggk...',
    '...kggggggggggggggggk...',
    '...kggggggggggggggggk...',
    '....kggggllllllggggk....',
    '..wwwwggggllllggggwwww..',
    '...w.kggggllllggggk.w...',
    '.ww...kkgggllgggkk...ww.',
    '........kkgllgkk........',
    '..........knnk..........',
    '..........kggk..........',
    '...........tt...........',
    '...........tt...........',
    '........................',
  ],
  boy: [
    '......k.khk..k.khk......',
    '.....khkkkkkkhkkk.......',
    '.....kkhhhhhhhhhhkk.....',
    '....khhhhhhhhhhhhhhk....',
    '...khhhhhhhhhhhhhhhhk...',
    '...khhhhhhhhhhhhhhhhk...',
    '..khhhhhhhhhhhhhhhhhhk..',
    '...khhhhhhhhhhhhhhhhk...',
    '...khhhhhhhhhhhhhhhhk...',
    '...khhhhhhhhhhhhhhhhk...',
    '....khshhhhhhhhhhshk....',
    '....kssssssssssssssk....',
    '....ksswwwsssswwwssk....',
    '....ksswwesssswwessk....',
    '....kssweessssweessk....',
    '....ksfqsssssssssfsk....',
    '....kscqssssssssccsk....',
    '.....kqsssssssssssk.....',
    '......kssssmmssssk......',
    '.......kssmzzmssk.......',
    '....kkkkksssssskkkkk....',
    '...kxxxxxxxxxxxxxxxxk...',
    '...kyyyyyyyyyyyyyyyyk...',
    '...kxxxxxxxxxxxxxxxxk...',
  ],
  intern: [
    '........................',
    '......kkkkkkkkkkkk......',
    '.....kaaaaaaaaaaaak.....',
    '....kaaaaaaaaaaaaaak....',
    '....kaaaaaaaaaaaaaak....',
    '....kvvvvvvvvvvvvvvk....',
    '...kaaaaaaaaaaaaaaaak...',
    '...kaaaaaaaaaaaaaaaak...',
    '...khhsssssssssssshhk...',
    '...khhsssssssssssshhk...',
    '...khhsssssssssssshhk...',
    '...khhsbbbssssbbbshhk...',
    '....kssseessssseessk....',
    '....ksssuusssssuussk....',
    '....kssssssnnssssssk....',
    '....kssssssnnssssssk....',
    '.....kssssssssssssk.....',
    '.....kssssmmmmssssk.....',
    '......kssssssssssk......',
    '...kkkkkksssssskkkkkk...',
    '..kwwwwwGGGGGGGGwwwwwk..',
    '..kwwwwwGGGttGGGwwwwwk..',
    '..kwwwwwGGGttGGGwwwwwk..',
    '..kwwwwwGGGGGGGGwwwwwk..',
  ],
  barkeep: [
    '........................',
    '........................',
    '........kkkkkkkk........',
    '.......kssssssssk.......',
    '......kssoossssssk......',
    '.....ksssossssssssk.....',
    '.....kssssssssssssk.....',
    '....kssssssssssssssk....',
    '...kksssssssssssssskk...',
    '..khhssbbbbssbbbbsshhk..',
    '..khhssseesssseessshhk..',
    '..khhssseesnnseessshhk..',
    '..khhsssssnnnnssssshhk..',
    '..khhsssssnnnnssssshhk..',
    '...kkhsssssnnssssshkk...',
    '....khshhhhhhhhhhshk....',
    '.....khhhhhhhhhhhhk.....',
    '......kssssssssssk......',
    '.......kssmmmmssk.......',
    '..kkkkkkkkkkkkkkkkkkkk..',
    '.kwwwvvvvwwrrwwvvvvwwwk.',
    '.kwwwvvvvwrrrrwvvvvwwwk.',
    '.kwwwvvvvwwwwwwvvvvwwwk.',
    '.kwwwvvvvwwwwwwvvvvwwwk.',
  ],
  sailor: [
    '........................',
    '......kkkkkkkkkkkk......',
    '.....kwwwwwwwwwwwwk.....',
    '....kwwwwwwwwwwwwwwk....',
    '....kwwwwwwwwwwwwwwk....',
    '....kwwwwwwwwwwwwwwk....',
    '...kNNNNNNNNNNNNNNNNk...',
    '...kNNNNNNNNNNNNNNNNk...',
    '...khhsssssssssssshhk...',
    '...khhsssssssssssshhk...',
    '...khhsbbbssssbbbshhk...',
    '....kssseesssseesssk....',
    '....kssseesssseesssk....',
    '....kssssssnnssssssk....',
    '....kssssssnnssssssk....',
    '....kssdsdsdsdsdsdsk....',
    '.....kdsdsmmmmdsdsk.....',
    '.....ksdsdsdsdsdsdk.....',
    '......ksdsdsdsdsdk......',
    '...kkkkkkdsdsdsdkkkkk...',
    '..kwwwwwwwRRRRwwwwwwwk..',
    '..kNNNNNNNRRRRNNNNNNNk..',
    '..kwwwwwwwwwwwwwwwwwwk..',
    '..kNNNNNNNNNNNNNNNNNNk..',
  ],
  chef: [
    '......kkkwwwwwwkkk......',
    '.....kwwwwwwwwwwwwk.....',
    '....kwwwwwwwwwwwwwwk....',
    '....kwwwwwwwwwwwwwwk....',
    '....kwwwwwwwwwwwwwwk....',
    '....kwwwwwwwwwwwwwwk....',
    '.....kwwwwwwwwwwwwk.....',
    '.....kwwwwwwwwwwwwk.....',
    '.....kyyyyyyyyyyyyk.....',
    '......kksssssssskk......',
    '......kssssssssssk......',
    '.....ksbbbssssbbbsk.....',
    '....kssseesssseesssk....',
    '....kssseesnnseesssk....',
    '....kssssssnnssssssk....',
    '....kssssssnnssssssk....',
    '....kshssssnnsssshsk....',
    '....ksshhhhhhhhhhssk....',
    '.....kssssssssssssk.....',
    '......ksssmmmmsssk......',
    '...kkkkksssssssskkkkk...',
    '..kwwwwwwRRRRRRwwwwwwk..',
    '..kwwwwywRRRRRRwywwwwk..',
    '..kwwwwwwwwwwwwwwwwwwk..',
  ],
  parrot: [
    '.........k..k...........',
    '........kPkkPk..........',
    '.........kPkkPk.........',
    '.......kkkkPkkk.........',
    '......kPPPPPPPPk........',
    '.....kPRRRRPPPPPk.......',
    '....kPRRRRRRPPPPPk......',
    '...kPPRRRRRRPPPPPPk.....',
    '...kPPPwwwwPPPPPPPk.....',
    '..kPPPwwwwwwPPPPPPPk....',
    '..kPPPwwwwewPYYYYYYk....',
    '..kPPPwwweewPYYYYYYk....',
    '..kPPPwwweewYYYOOOOYk...',
    '..kPPPPLLLLPYYOOOOOOk...',
    '..kPPPLLLLLLYYOOOOOOk...',
    '...kPLLLLLLLLYOOOOOOk...',
    '...kPLLLLLLLLYOOOOOOk...',
    '....kLLLLLLLLYYOOOOk....',
    '....kLLLLLLLLPBBBBk.....',
    '.....kLLLLLLPPBBBBOk....',
    '....kkkLLLLkkkkkkkk.....',
    '...kPPPPPPPPPPPPPPk.....',
    '...kPPLLLLLLLLLLPPk.....',
    '...kPPLLLLLLLLLLPPk.....',
  ],
  nia: [
    '.......kkBBBBBBkk.......',
    '......kBBBBBBBBBBk......',
    '.....kBBBBBBBBBBBBk.....',
    '....kBBBBBBSSBBBBBBk....',
    '.k..kBBBBBBSSBBBBBBk..k.',
    'kBkkkkBBBBSBBSBBBBkkkkBk',
    'kBBBBBBBBBBBBBBBBBBBBBBk',
    'kBBBBBBBBBBBBBBBBBBBBBBk',
    'kBYYYYYYYYYYYYYYYYYYYYBk',
    '.kkkkkHHHHHHHHHHHHkkkkk.',
    '.....kHHHHHHHHHHHHk.....',
    '....ksHHHHHHHHHHHHsk....',
    '....kssssssssssssssk....',
    '....ksswwwsssswwwssk....',
    '...kksswwesssswwesskk...',
    '..kHHHsweessssweesHHHk..',
    '..kHHHssssssssssssHHHk..',
    '..kHHHfsfsssssssfsfHHk..',
    '..kHHHccszsssszsccHHHk..',
    '..kHHHkssszwzzssskHHHk..',
    '..kHHHkkksssssskkkHHHk..',
    '..kHHHkkkkkkkkkkkkHHHk..',
    '...kRRRRRRRRRRRRRRRRk...',
    '....kRRRRYRRRRYRRRRk....',
  ],
  jester: [
    '...kkkk..kkkYkk..kkkk...',
    '..kMMMMkkYYYYYYkkGGGGk..',
    '.kMMMMMYYYYYYYYYYGGGGGk.',
    '.kMMMMMYYYYYYYYYYGGGGGk.',
    '.kMMMMMYYYYYYYYYYGGGGGk.',
    '.kMMMMMYYYYYYYYYYGGGGGk.',
    '.kMMMMMMkYYYYYYkGGGGGGk.',
    '.kMMMMKKKKKKKKKKKKGGGGk.',
    '.kYMMMKKKKKKKKKKKKGGGkYk',
    '..kkkkksssssssssskkkk.k.',
    '.....kssssssssbbbsk.....',
    '.....ksbbbssssssssk.....',
    '.....ksswesssswessk.....',
    '.....ksseesssseessk.....',
    '.....ksssssnnsssssk.....',
    '.....ksssssnnsssssk.....',
    '......ksmssssssmsk......',
    '.......ksmmmmmmsk.......',
    '....EEEEEEEEEEEEEEEE....',
    '...kEWEWEWEWEWEWEWEWk...',
    '..kMEEEEEEEEEEEEEEEEMk..',
    '..kMMMMMMMMYYMMMMMMMMk..',
    '..kMMMMMMMMYYMMMMMMMMk..',
    '..kMMMMMMMMYYMMMMMMMMk..',
  ],
  enoch: [
    '........................',
    '........................',
    '........................',
    '........kkkkkkkk........',
    '.......kssssssssk.......',
    '......kssssssssosk......',
    '.....kssssssssssosk.....',
    '.....kssssssssssssk.....',
    '....kssssssssssssssk....',
    '....kssssssssssssssk....',
    '....kssssssssssssssk....',
    '....kssssssssssssssk....',
    '....ksssbbbssbbbsssk....',
    '....kssseesssseesssk....',
    '...kYssssssssssssssk....',
    '....kssssssnnssssssk....',
    '.....kssssssssssssk.....',
    '.....kssmssssssmssk.....',
    '......kssmmmmmmssk......',
    '...kkkkksssssssskkkkk...',
    '..kUUUYYYYYYYYYYYYUUUk..',
    '..kUUUUUUUUYYUUUUUUUUk..',
    '..kUUUUUUUUYYUUUUUUUUk..',
    '..kUUUUUUUUUUUUUUUUUUk..',
  ],
  queen: [
    '............k...........',
    '.........k.kYk.k........',
    '........kYkkMkkYk.......',
    '....kkkkkYYYYYYYkkkk....',
    '...kQWQQWYYYYYYYQWQQk...',
    '...kWQQWQhhhhhhQWQQWk...',
    '..kWQQWhEhEhEhEhEQWQQk..',
    '..kQQWQhhhsssshhhWQQWk..',
    '.kQQWQhhhsssssshhhQWQQk.',
    '.kQWQQhhsssssssshhWQQWk.',
    'kQWQQWhsssssssssshQQWQQk',
    'kWQQWQhsssssssssshQWQQWk',
    'kQQWQQWsswesswessQWQQWQk',
    '.kWQQWQsswesswessWQQWQk.',
    '.kQQWQQssssssssssQQWQQk.',
    '..kWQQWscssssssscQWQQk..',
    '..kQQWQQssssssssQWQQWk..',
    '...kWQQWQssMMMsQWQQWk...',
    '...kQQWQQWssssQWQQWQk...',
    '...kkkkkkkkkkkkkkkkkk...',
    '..kMMMMMMMKKKKMMMMMMMk..',
    '..kMMMMMEMEKEKEMEMMMMk..',
    '..kMMMMMMMKKKKMMMMMMMk..',
    '..kMMMMMMMKKKKMMMMMMMk..',
  ],
  king: [
    '...........kk...........',
    '.........kkYMkk.........',
    '......kkkYYYYYYkkk......',
    '.....kYYkGYYYYYGYYk.....',
    '.....kYYkYYYYYYkYYk.....',
    '.....kYYYYYYYYYYYYYk....',
    '.....kYYYYYYYYYYYYYk....',
    '.....khhsssssssshhk.....',
    '.....khhsssssssshhk.....',
    '.....khhsssssssshhk.....',
    '.....khhhhhsshhhhhk.....',
    '.....khhewssssewhhk.....',
    '.....khheesssseehhk.....',
    '.....khhsssnnssshhk.....',
    '.....ksssssnnsssssk.....',
    '......kshhhhhhhhsk......',
    '......ksssmmmmsssk......',
    '.......ksshhhhssk.......',
    '...EEEEEEEEEEEEEEEEEE...',
    '..kWEWEWEWEWEWEWEWEWEk..',
    '.kKEEEEEEEEEEEEEEEEEEKk.',
    '.kKKKKKKKKKYYKKKKKKKKKk.',
    '.kKKKKYKKKKYYKKKKYKKKKk.',
    '.kKKKKKKKKKYYKKKKKKKKKk.',
  ],
};
