// Royale bot calibration (12-21). Run from the project folder:  node tools/royale-ladder.mjs skill   (win rates by skill)
//                                     MIX=1 node tools/royale-ladder.mjs ladder 40000   (rating each skill settles at)
// Uses the game's own rules (makeTable / openRound / applyBets / dealRound / applyAct / settleRound in src/royale.js). Put the result in SKILL_AT.
// Royale ladder: (1) how often each skill level wins / places; (2) what rating each skill settles at on the points ladder
import { makeTable, openRound, applyBets, dealLocal, setDeal, localStep, localDealer, allDone, settleRound, botAct, points, SEATS } from '../src/royale.js';
const R = (a => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(12345);
let gid = 0;
function play(skills) {           // one table of six bots; returns their places (1 = winner)
  const players = skills.map((sk, i) => ({ pid: 'p' + i, name: 'B' + i, bot: true, skill: sk, elo: 1000 }));
  const m = makeTable('lad' + (gid++).toString(36) + Math.floor(R() * 1e9).toString(36), players, false, true, 'none');
  for (let r = 1; m.winner < 0 && r < 60; r++) {
    openRound(m, r); applyBets(m, { r, bets: {}, picks: {} }); setDeal(m, dealLocal(m));
    // one deck: the seats act in a random order, one action at a time, as they would at a live table
    for (let k = 0; k < 400 && !allDone(m); k++) { const open = Object.keys(m.hands).filter(i => !m.hands[i].done); const i = +open[Math.floor(R() * open.length)]; localStep(m, i, botAct(m, i)); }
    localDealer(m); settleRound(m);
  }
  const byPid = Object.fromEntries(m.seats.map(s => [s.pid, s.place || 1]));
  return { places: players.map(p => byPid[p.pid]), rounds: m.round };
}
const mode = process.argv[2] || 'both';
if (mode !== 'ladder') {
  // (1) one bot of skill X against five of skill .5
  const levels = [0, .2, .4, .5, .6, .8, 1];
  console.log('skill vs five at 0.5: win% / avg place / top3%');
  let rounds = 0, games = 0;
  for (const x of levels) {
    let w = 0, pl = 0, t3 = 0; const N = 1500;
    for (let g = 0; g < N; g++) { const sk = [x, .5, .5, .5, .5, .5]; const res = play(sk); const p = res.places[0]; rounds += res.rounds; games++; if (p === 1) w++; if (p <= 3) t3++; pl += p; }
    console.log(x.toFixed(1), (w / N * 100).toFixed(1) + '%', (pl / N).toFixed(2), (t3 / N * 100).toFixed(1) + '%');
  }
  console.log('avg rounds per table', (rounds / games).toFixed(1));
}
if (mode !== 'skill') {
  // (2) a ladder: 240 bots with skills spread 0..1, rating 1000, matched six at a time among near ratings (like a queue), points() after each table
  const pop = Array.from({ length: 240 }, (_, i) => ({ skill: i / 239, r: 1000 }));
  const GAMES = +(process.argv[3] || 12000);
  for (let g = 0; g < GAMES; g++) {
    const a = Math.floor(R() * pop.length), byR = pop.map((p, i) => i).sort((x, y) => Math.abs(pop[x].r - pop[a].r) - Math.abs(pop[y].r - pop[a].r));
    const pick = (process.env.MIX ? byR.slice().sort(() => R() - .5) : byR.slice(0, 18).sort(() => R() - .5)).slice(0, SEATS);   // six at random (MIX) or from the 18 nearest in rating
    const res = play(pick.map(i => pop[i].skill)), nr = points(pick.map(i => pop[i].r), res.places);
    pick.forEach((i, k) => { pop[i].r = nr[k]; });
  }
  console.log('\nladder after', GAMES, 'tables: rating by skill band');
  for (let b = 0; b < 10; b++) { const band = pop.filter(p => p.skill >= b / 10 && p.skill < (b + 1) / 10 + (b === 9 ? .01 : 0)); const avg = band.reduce((s, p) => s + p.r, 0) / band.length; console.log('skill ' + (b / 10).toFixed(1) + '-' + ((b + 1) / 10).toFixed(1), Math.round(avg)); }
  const all = pop.map(p => p.r).sort((a, b) => a - b); console.log('rating spread: min', all[0], 'p10', all[24], 'median', all[120], 'p90', all[216], 'max', all[239]);
}
