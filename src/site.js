// The page round the table: the house's name and the list of games in the upper left, the dealer in the lower left,
// the hall behind, and the tube in the centre. A mode = an entry in MODES + a module that exports start(host, opts) /
// stop() and draws on one canvas, logging its hands through daily.js. Only 21 Vices exists so far.
// 12-22: the page no longer shows a score panel or a board. Everything about a finished attempt is on the game's own
// results screen; the page only keeps today's best beside the game's name, and does the copying when Share is pressed.
import { makeCrt } from './crt.js';
import * as Daily from './daily.js';
import { startBg } from './bg.js';
import { startDealer } from './dealer2d.js';
import { clean } from './scores.js';

const SITE = '21 Vices';                           // the big name in the upper left (12-22: was "Tavernlucky"; the folder and storage keys still are)
// whole coins with commas to 99,999, then 115.25k, 1.2m (same rule as blackjack.js short())
const coins = c => { c = Math.max(0, Math.floor(c)); if (c < 100000) return String(c).replace(/\B(?=(\d{3})+$)/g, ','); const [v, u] = c < 1e6 ? [1e3, 'k'] : c < 1e9 ? [1e6, 'm'] : [1e9, 'b']; return Math.floor(c / (v / 100)) / 100 + u; };
// the two ways to play, each a ribbon on the left. Daily = the day's seeded cards, counted; Practice = random cards, as often as you like
const MODES = [
  { id: 'vices', name: 'Daily', file: './blackjack.js', fmt: coins, opts: {} },
  { id: 'practice', name: 'Practice', file: './blackjack.js', fmt: coins, opts: { practice: true } },
  { id: 'infinite', name: 'Infinite', file: './blackjack.js', fmt: coins, opts: { infinite: true } },   // no end: a saved stash you cash out to and deposit from
  { id: 'royale', name: 'Royale', file: './blackjack.js', fmt: coins, opts: { royale: true } },        // 12-21: six at a table over the net, last one standing (royale.js); the side panel is the queue
  { id: 'campaign', name: 'Campaign', file: './blackjack.js', fmt: coins, opts: { campaign: true } },  // 12-22: one player, three acts of foes heads-up (campaign.js); the side panel is the act's road
];

const $ = id => document.getElementById(id);
const host = $('host');
const dealer = startDealer($('dealer'), $('say'));   // the 2D dealer in the lower left, and what he is calling
let mode = null, game = null, crt = null, crt2 = null, raf = 0;   // crt2 = the tube for Infinite mode's side panel
// the game's CURVE button (or C) flattens the glass: only the bulge goes; scanlines, glow, mask and the fading edge stay. Remembered
let crtOn = true; try { crtOn = localStorage.getItem('tl:crt') !== '0'; } catch (e) { /* private mode */ }
// Infinite's side panel: as big as the room left of the table allows, its picture's bottom level with the table's,
// its right edge tucked up to the table's screen, and bent as a piece of the same glass (crt.setFrame)
function placeAux() {
  const aux = $('aux'), host = $('host'); if (aux.hidden) return;
  const pc = aux.querySelector('canvas'), AUX_R = pc && pc.height ? pc.width / pc.height : 180 / 154; aux.style.aspectRatio = String(AUX_R);
  if (matchMedia('(max-width: 1180px)').matches) { aux.style.left = aux.style.top = aux.style.width = aux.style.height = ''; if (crt2) crt2.setFrame(); return; }
  const h = host.getBoundingClientRect(), picBottom = h.bottom - .06 * h.height, topMin = $('sModes').getBoundingClientRect().bottom + 6;
  // 12-23 (Eric: too large, too low): three quarters of the room, and set in the middle of the space under the ribbons rather than on the table's bottom edge
  const w = Math.max(200, .97 * Math.min(h.left + .055 * h.width - 6, (picBottom - topMin) / .94 * AUX_R)), ht = w / AUX_R;   // AUX_R = the panel picture's shape, read off its canvas
  const left = Math.max(4, h.left + .06 * h.width + .06 * w - 30 - w), top = Math.max(topMin, topMin + (picBottom - topMin - ht) * .38);
  aux.style.left = left + 'px'; aux.style.top = top + 'px'; aux.style.width = w + 'px'; aux.style.height = ht + 'px';
  // TAPER (12-23, Eric: "curving a bit too wickedly"): a tube bends hardest far from its middle, and the panel is far
  // out, so it is treated as if it sat this share of its real distance from the table's centre. 1 = true to the glass, 0 = its own gentle bulge
  const TAPER = .42;
  if (crt2) crt2.setFrame([TAPER * (left + w / 2 - (h.left + h.width / 2)) / (h.width / 2), -TAPER * (top + ht / 2 - (h.top + h.height / 2)) / (h.height / 2)], [w / h.width, ht / h.height]);
}
addEventListener('resize', placeAux);
function setCrt(on) { crtOn = !!on; if (crt) crt.setCurve(crtOn); if (crt2) crt2.setCurve(crtOn); host.classList.toggle('raw', !crt); try { localStorage.setItem('tl:crt', crtOn ? '1' : '0'); } catch (e) { /* ignore */ } }

document.querySelectorAll('[data-site]').forEach(e => { e.textContent = SITE; });

/* ------------------------------------------------------------------ the table */

async function open(m, byHand) {                    // byHand = someone pressed for it (a ribbon, the Practice button): play the mode's sound
  if (!m.file || (mode && mode.id === m.id)) return;
  close();
  mode = m;
  host.innerHTML = '<div class="arc-msg">Warming up…</div>';
  paintModes();
  try {
    const mod = await import(m.file);
    if (mode !== m) return;
    host.innerHTML = ''; game = mod;
    const aux = $('aux'); aux.hidden = !(m.opts.infinite || m.opts.royale || m.opts.campaign);
    mod.start(host, { ...m.opts, aux, sound: byHand ? (m.id === 'vices' ? 'daily' : 'practice') : null, crt: crtOn, onCrt: setCrt, onStat: paintModes, onSay: (ev, x) => dealer && dealer.on(ev, x), onFoe: (c, old) => dealer && dealer.face && dealer.face(c, old), onNeedName: needName, onShare: share, onPractice: () => open(MODES[1], true), fresh: /[?&]fresh/.test(location.search), debug: /[?&]debug/.test(location.search) });
    const src = host.querySelector('canvas'); if (!src) return;
    src.classList.add('arc-src'); crt = makeCrt(src);
    if (crt) host.appendChild(crt.cv);
    const side = m.opts.infinite || m.opts.royale || m.opts.campaign ? aux.querySelector('canvas') : null;     // Infinite's side panel is its own small picture, shown through its own tube
    if (side) { side.classList.add('arc-src'); crt2 = makeCrt(side, [side.width, side.height]); if (crt2) aux.appendChild(crt2.cv); aux.classList.toggle('raw', !crt2); }
    placeAux();
    setCrt(crtOn);                                      // no WebGL = the plain picture, whatever the button says
    const loop = t => { if (mode !== m) return; if (crt) crt.draw(t / 1000); if (crt2) crt2.draw(t / 1000); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  } catch (e) {
    console.warn('mode', e);
    if (mode === m) host.innerHTML = '<div class="arc-msg">OUT OF ORDER<br><span style="font-weight:400;font-size:14px;opacity:.7">the house is closed</span></div>';
  }
  paintModes();
}
function close() {
  if (dealer && dealer.face) dealer.face(null);   // a campaign foe gives the seat back to the dealer
  cancelAnimationFrame(raf);
  try { if (game) game.stop(); } catch (e) { /* ignore */ }
  game = null; if (crt) { crt.kill(); crt = null; } if (crt2) { crt2.kill(); crt2 = null; } $('aux').hidden = true;
  host.innerHTML = ''; mode = null;
}

/* ------------------------------------------------------------------ upper left */

// the list of games; a game you have played today shows today's best beside its name
// the name box: saved as you type (the game reads tl:name each time it draws it). Empty = no name: the box shows
// "Username" as its hint. Names are kept in capitals; the box shows them as a capital and small letters, because
// blackletter in all capitals cannot be read.
{ const who = $('sWho'), KEY = 'tl:name', show = v => v.charAt(0) + v.slice(1).toLowerCase();
  let v = ''; try { v = clean(localStorage.getItem(KEY)); } catch (e) { /* private mode */ }
  who.value = show(v);
  who.addEventListener('input', () => { const c = clean(who.value), at = who.selectionStart; who.value = show(c); try { who.setSelectionRange(at, at); } catch (e) { /* not focused */ }
    try { if (c) localStorage.setItem(KEY, c); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } });
  who.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') who.blur(); }); }
// 12-22 (Eric): the daily reset beside DAILY on its ribbon: "20 hr 42 min", no seconds
function fillReset() { const r = $('sReset'); if (!r) return; const m = Math.floor(Daily.msToMidnight() / 60000); r.textContent = Math.floor(m / 60) + ' hr ' + (m % 60) + ' min'; }
// Royale without a username: the "Required for Royale" note swells and goes red for a second (and the box takes the keys)
let reqT = 0;
function needName() { const r = $('sReq'); if (!r) return; r.classList.add('flash'); clearTimeout(reqT); reqT = setTimeout(() => r.classList.remove('flash'), 1000); try { $('sWho').focus(); } catch (e) { /* ignore */ } }
function paintModes() {
  $('sModes').innerHTML = MODES.map(m => {
    let best = m.id === 'vices' ? Daily.get(m.id).best : 0;                   // today's best rides on the Daily ribbon once you have played
    if (m.id === 'infinite') try { best = (JSON.parse(localStorage.getItem('tl:infinite') || 'null') || {}).stash || 0; } catch (e) { best = 0; }   // and your stash on the Infinite one
    if (m.id === 'royale') { let r = 1000; try { r = (JSON.parse(localStorage.getItem('tl:elo') || 'null') || {}).r || 1000; } catch (e) { /* ignore */ } return `<button class="s-mode${mode && mode.id === m.id ? ' on' : ''}" type="button" data-mode="${m.id}"><span>${m.name}</span><small class="crown" title="Your Royale rating">${Math.round(r)}</small></button>`; }   // your ranked rating, a crown before it
    return `<button class="s-mode${mode && mode.id === m.id ? ' on' : ''}" type="button" data-mode="${m.id}"><span>${m.name}</span>${m.id === 'vices' ? '<i class="s-reset" id="sReset" title="New daily cards in"></i>' : ''}${best ? '<small class="coin" title="Your daily best">' + m.fmt(best) + '</small>' : ''}</button>`;
  }).join('');
  fillReset();
}
$('sModes').addEventListener('click', e => {
  const b = e.target.closest('[data-mode]'); if (!b) return;
  const m = MODES.find(x => x.id === b.dataset.mode); if (m) open(m, true);
});

function clock() {
  const ms = Daily.msToMidnight(), s = Math.floor(ms / 1000), p = n => String(n).padStart(2, '0');
  $('sNext').textContent = p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60);
  fillReset();
  const day = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  if ($('sDate').textContent !== day) {
    const first = !$('sDate').textContent; $('sDate').textContent = day; paintModes();
    if (!first && mode && mode.id === 'vices') { const m = mode; close(); open(m); }   // midnight with the Daily open: yesterday's end card gives way to today's cards
  }
}


let toastT = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
// the game's Share button: a few lines to paste anywhere. One square a hand: won, lost, pushed, blackjack
async function share(r) {
  if (!mode) return false;
  const day = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), sq = { W: '\u{1F7E9}', L: '\u{1F7E5}', P: '\u2B1C', B: '\u{1F7E8}' };
  const rows = []; for (let i = 0; i < r.marks.length; i += 10) rows.push([...r.marks.slice(i, i + 10)].map(c => sq[c] || '').join(''));
  const text = `${SITE} · ${mode.name} · ${day}\n${coins(r.score)} coins in ${r.hands} ${r.hands === 1 ? 'hand' : 'hands'}` + (r.real ? ` · beat ${r.beat}% of the hall` : '') + (r.attempt > 1 ? ` · attempt ${r.attempt}` : '') + (rows.length ? '\n' + rows.slice(0, 4).join('\n') : '') + `\n${location.origin}${location.pathname}`;
  try { await navigator.clipboard.writeText(text); return true; } catch (e) { return false; }   // the game says which, on its ribbon
}

// the background: the 3D hall (three.js from a CDN); if that cannot load or start, the flat pixel scene instead
import('./hall3d.js').then(m => m.startHall($('bg'))).catch(e => { console.warn('3D hall unavailable, using the flat scene', e); const old = $('bg'), cv = old.cloneNode(false); old.replaceWith(cv); startBg(cv); });
paintModes(); clock(); setInterval(clock, 1000);
open(MODES[0]);
