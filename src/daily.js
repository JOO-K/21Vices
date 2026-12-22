// The daily layer shared by the page and every game: which day it is, what you did today, and the day's dice.
// Everything is kept on this device (localStorage 'tl:daily'): { games: { <game>: { best, days: { 'YYYY-MM-DD': { best, runs, hands } } } } }
const KEY = 'tl:daily';
const pad = n => String(n).padStart(2, '0');

// the day as the player's own calendar sees it (like the daily word games: it turns over at local midnight)
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const msToMidnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d;
const shift = (day, n) => { const [y, m, d] = day.split('-').map(Number); return today(new Date(y, m - 1, d + n)); };

function load() {
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); if (o && typeof o === 'object' && o.games) return o; } catch (e) { /* private mode */ }
  return { games: {} };
}
function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode */ } }
function slot(o, game, day) {
  const g = o.games[game] || (o.games[game] = { best: 0, days: {} });
  return g.days[day] || (g.days[day] = { best: 0, runs: 0, hands: 0 });
}

// what you did on a day: { best, runs, hands }
export function get(game, day = today()) {
  const g = load().games[game];
  return { best: 0, runs: 0, hands: 0, ...((g && g.days[day]) || {}) };
}
export const allBest = game => { const g = load().games[game]; return (g && g.best) || 0; };

// a run has really begun (first bet placed): it counts as one of today's attempts
export function startRun(game, day = today()) {
  const o = load(); slot(o, game, day).runs++;
  const days = Object.keys(o.games[game].days).sort();               // keep about a year
  while (days.length > 400) delete o.games[game].days[days.shift()];
  save(o);
}
// the final score of a finished game (the day's best, and the best ever, are kept from these)
export function score(game, day, v) { const o = load(), s = slot(o, game, day); if (v > s.best) s.best = v; if (v > o.games[game].best) o.games[game].best = v; save(o); }
// the day's game is over: keep what its end card needs (the score and the hands), so the card can be shown again all day
export function finish(game, day, data) { const o = load(); slot(o, game, day).done = data; save(o); }
// one hand played; score = the run's best so far
export function hand(game, day, score) {
  const o = load(), s = slot(o, game, day);
  s.hands++;
  if (score > s.best) s.best = score;
  if (score > o.games[game].best) o.games[game].best = score;
  save(o);
}
// days played in a row, ending today (or yesterday, if today has not been played yet)
export function streak(game) {
  const g = load().games[game]; if (!g) return 0;
  const played = d => g.days[d] && g.days[d].runs > 0;
  let d = today(), n = 0;
  if (!played(d)) d = shift(d, -1);
  while (played(d)) { n++; d = shift(d, -1); }
  return n;
}
// the last n days, oldest first: [{ day, best, runs }]
export function history(game, n = 7) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) { const day = shift(today(), -i); out.push({ day, ...get(game, day) }); }
  return out;
}

// a repeatable random stream from a string: the same seed deals the same cards to everyone
export function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  let a = (h ^ (h >>> 16)) >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
