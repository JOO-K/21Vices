// The idle background (round 3, 12-21): the tavern's DINING HALL, with the "2D people in a deep room" trick the
// HD-2D games use. A one-point-perspective hall (rafters, a back wall with windows and a hearth, floorboards running
// to the vanishing point) and four rows of long tables at different depths. Each row has its own scale, its own haze
// (far rows sink into the dark) and its own parallax: the whole hall sways a few pixels, slowly, far rows least and
// near rows most, which is what makes flat sprites read as deep. Tiny court-card people (kings, queens, jacks, red
// suits and black) sit at the tables and walk the aisles. In the lower left stands THE DEALER at his own small table.
// Still the game's look: hard pixels (one picture pixel = S screen pixels), every tone cut through a 4x4 Bayer matrix,
// candles the only light. About ten frames a second. Original drawings; no card maker's artwork is copied.
//
// THE DEALER: there was no such trade in the Middle Ages. Cards reach Europe in the 1370s and are played in taverns
// from the start, but the man dealing is whoever "holds the bank": the taverner or his man. So he is drawn as that:
// a tavern banker in a chaperon hood with its long tail, a belted tunic, a purse at the belt, a fan of cards in hand.
const S = 3;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RED = '#c8281e', BLU = '#27459a', YEL = '#e8c23a', BLK = '#16110d', WHT = '#f1e6c8', SKIN = '#e9c49a', SHADE = '#c99a70', GRN = '#2f5a2a';
const PAL = { k: hex(BLK), s: hex(SKIN), y: hex(YEL), r: hex(RED), b: hex(BLU), w: hex(WHT), h: hex('#8a5a22'), o: hex('#d9a83a') };
const DARK = hex('#2c2c3a'), HAZE = [26, 17, 13];
const SPR = {
  king: ['..y.y.y..', '..yyyyy..', '..wsssw..', '..wkskw..', '..wwwww..', '.wwwwwww.', '.rrryrrr.', 'brrryrrrb', 'brrryrrrb', 'srrryrrrs', '.rrryrrr.', '.rrryrrr.', '.rrryrrr.', 'rrrryrrrr', 'rrrryrrrr', 'wwwwwwwww'],
  queen: ['...y.y...', '...yyy...', '..hsssh..', '..hkskh..', '..hsssh..', '.h.yyy.h.', '.rbbybbr.', '.rbbybbr.', '.sbbybbs.', '..yyyyy..', '..rryrr..', '.rrryrrr.', '.rrryrrr.', 'rrrryrrrr', 'rrrryrrrr', 'wwwwwwwww'],
  jack: ['......w..', '..rrrrw..', '.kkkkkkk.', '..ossso..', '..oksko..', '...sss...', '..wwwww..', '.byyryyb.', '.byyryyb.', '.syyryys.', '..kkkkk..', '..yyryy..', '..rr.bb..', '..rr.bb..', '..rr.bb..', '.kk..kk..'],
  jack2: ['......w..', '..rrrrw..', '.kkkkkkk.', '..ossso..', '..oksko..', '...sss...', '..wwwww..', '.byyryyb.', '.byyryyb.', '.syyryys.', '..kkkkk..', '..yyryy..', '..rr.bb..', '...rbb...', '...rbb...', '..kkkk...'],
};
const KINDS = ['king', 'queen', 'jack', 'jack', 'queen'];

// the dealer, 36 x 54, as [x, y, w, h, colour, noOutline]
export const DEALER = [
  [9, 50, 6, 4, '#3a3a44'], [19, 50, 6, 4, '#3a3a44'], [5, 43, 24, 8, GRN],
  [6, 20, 22, 24, GRN], [16, 22, 2, 12, YEL, 1], [6, 34, 22, 2, BLK, 1], [15, 33, 4, 4, YEL, 1], [22, 36, 5, 6, '#8a5a22'], [23, 35, 3, 1, BLK, 1],
  [1, 20, 6, 16, GRN], [1, 36, 5, 3, SKIN],
  [27, 20, 6, 8, GRN], [29, 13, 5, 8, GRN], [29, 10, 5, 4, SKIN],
  [25, 1, 5, 10, WHT], [29, 0, 5, 10, WHT], [33, 2, 3, 9, WHT], [26, 3, 2, 2, RED, 1], [30, 2, 2, 2, BLK, 1], [34, 4, 1, 2, RED, 1],
  [4, 14, 26, 6, RED], [5, 20, 3, 2, RED], [10, 20, 3, 2, RED], [15, 20, 3, 2, RED], [20, 20, 3, 2, RED], [25, 20, 3, 2, RED],
  [22, 6, 3, 13, RED], [22, 19, 3, 2, YEL],
  [9, 0, 14, 4, RED], [7, 2, 18, 12, RED], [10, 5, 12, 9, SKIN],
  [12, 7, 3, 1, BLK, 1], [17, 7, 3, 1, BLK, 1], [12, 9, 2, 2, BLK, 1], [18, 9, 2, 2, BLK, 1], [15, 9, 2, 3, SHADE, 1], [12, 12, 8, 1, '#4a2c10', 1], [14, 13, 4, 2, '#4a2c10', 1],
];
export function sprite(parts, w, h, pad = 1) {
  const c = document.createElement('canvas'); c.width = w + pad * 2; c.height = h + pad * 2; const g = c.getContext('2d');
  g.fillStyle = BLK; for (const p of parts) if (!p[5]) g.fillRect(pad + p[0] - 1, pad + p[1] - 1, p[2] + 2, p[3] + 2);
  for (const p of parts) { g.fillStyle = p[4]; g.fillRect(pad + p[0], pad + p[1], p[2], p[3]); }
  return { w: c.width, h: c.height, d: g.getImageData(0, 0, c.width, c.height).data };
}

// the still part of the hall: ceiling, back wall, floor
function hall(W, H, yB) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), R = (x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const vx = W / 2, cy = Math.round(H * .11), lights = [];
  R(0, 0, W, cy, '#2a180c');                                             // the roof, and rafters running to the far wall
  for (let k = -9; k <= 9; k++) for (let y = 0; y < cy; y++) R(vx + k * W * (.16 - .055 * y / cy), y, 2, 1, '#140b05');
  for (let y = 3; y < cy; y += 5) R(0, y, W, 1, '#1e1108');
  R(0, cy, W, yB - cy, '#7a6040');                                       // the far wall: plaster between posts
  for (let y = cy + 5; y < yB - 14; y += 6) for (let x = (y * 13) % 17; x < W; x += 17) R(x, y, 2, 1, '#6a5236');
  for (let x = 10, i = 0; x < W; x += 62, i++) {
    R(x, cy, 4, yB - cy, '#2e1a0c'); R(x, cy, 1, yB - cy, '#4a2e18');
    const bx = x + 20;
    if (i % 2 === 0) { R(bx, cy + 12, 22, yB - cy - 34, '#16110d'); R(bx + 1, cy + 13, 20, yB - cy - 36, '#1e2c4c'); for (let q = 4; q < 20; q += 5) R(bx + q, cy + 13, 1, yB - cy - 36, '#0e1626'); for (let y = cy + 18; y < yB - 24; y += 6) R(bx + 1, y, 20, 1, '#0e1626'); R(bx - 1, yB - 23, 24, 2, '#4a2e18'); }   // a leaded window, night outside
    else { R(bx - 2, cy + 26, 26, 1, '#2e1a0c'); for (let q = 0; q < 24; q += 4) R(bx - 1 + q, cy + 26 - 4 - (q % 3), 2, 4 + (q % 3), ['#2f6a30', '#8a5a22', '#b8b0a0', '#7a1616'][(q / 4) % 4]); lights.push({ x: bx + 10, y: cy + 38, r: 40, g: .85 }); R(bx + 8, cy + 42, 5, 1, '#1c1612'); R(bx + 10, cy + 39, 1, 3, '#efe2bf'); }   // a shelf of bottles, a sconce under it
  }
  R(0, cy, W, 3, '#2e1a0c');
  for (let x = 4; x < W; x += 9) { const col = [RED, WHT, '#2c2c3a', WHT][(x / 9 | 0) & 3]; for (let k = 0; k < 4; k++) R(x + k, cy + 3 + k, Math.max(1, 5 - 2 * k), 1, col); }   // pennants under the beam
  R(vx - 34, yB - 46, 68, 46, '#16110d'); R(vx - 33, yB - 45, 66, 45, '#4a4038'); R(vx - 22, yB - 30, 44, 30, '#0c0806'); R(vx - 36, yB - 50, 72, 5, '#2e1a0c');   // the hearth
  for (const [dx, h, col] of [[-12, 9, '#c8322c'], [-6, 15, '#e8964a'], [0, 19, '#ffd75a'], [6, 13, '#e8964a'], [11, 8, '#c8322c']]) R(vx + dx, yB - h - 2, 4, h, col);
  lights.push({ x: vx, y: yB - 14, r: 70, g: 1.1, big: 1 });
  R(0, yB - 12, W, 12, '#4a2e18'); for (let x = 3; x < W; x += 8) R(x, yB - 12, 1, 12, '#33200f'); R(0, yB - 13, W, 1, '#2a180b');   // wainscot
  R(0, yB, W, H - yB, '#5a3a1e');                                        // the floor: boards running away from us
  for (let k = -16; k <= 16; k++) for (let y = yB; y < H; y++) { const t = (y - yB) / (H - yB); R(vx + k * W / 15 * (.42 + .58 * t), y, 1, 1, '#3a2110'); }
  for (let i = 1, y = yB + 2; y < H; i++, y += Math.round(2 + i * 2.2)) R(0, y, W, 1, '#44280f');
  R(0, yB, W, 1, '#2a180b');
  return { d: g.getImageData(0, 0, W, H).data, lights };
}

export function startBg(cv) {
  const out = cv.getContext('2d'); let W = 0, H = 0, yB = 0, base = null, work = null, Lb = null, img = null, rows = [], wall = [], raf = 0, last = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches, K = {}, dealer = sprite(DEALER, 36, 54);
  const kern = r => K[r] || (K[r] = (() => { const n = 2 * r + 1, k = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d2 = ((x - r) * (x - r) + (y - r) * (y - r) * 1.3) / (r * r); k[y * n + x] = d2 >= 1 ? 0 : (1 / (1 + d2 * 3.5) - .2222) / .7778; } return k; })());
  const glow = (cx, cy, r, gain) => { const k = kern(r), n = 2 * r + 1; cx = Math.round(cx); cy = Math.round(cy); for (let y = Math.max(0, cy - r); y < Math.min(H, cy + r + 1); y++) { const ko = (y - cy + r) * n - cx + r, o = y * W; for (let x = Math.max(0, cx - r); x < Math.min(W, cx + r + 1); x++) Lb[o + x] += gain * k[ko + x]; } };
  // paint into the work buffer: a rectangle, a person, a ready-made sprite. hz = how far the colour sinks into the dark
  const rect = (x, y, w, h, col, hz) => { x = Math.round(x); y = Math.round(y); w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); const r = col[0] + (HAZE[0] - col[0]) * hz, g = col[1] + (HAZE[1] - col[1]) * hz, b = col[2] + (HAZE[2] - col[2]) * hz; for (let yy = Math.max(0, y); yy < Math.min(H, y + h); yy++) for (let xx = Math.max(0, x), i = (yy * W + xx) * 4; xx < Math.min(W, x + w); xx++, i += 4) { work[i] = r; work[i + 1] = g; work[i + 2] = b; } };
  const person = (rowsS, x, y, sc, flip, dark, hz, cut = 16) => { const w = Math.round(9 * sc), h = Math.round(cut * sc); x = Math.round(x); y = Math.round(y); for (let yy = 0; yy < h; yy++) { const Y = y + yy; if (Y < 0 || Y >= H) continue; const line = rowsS[Math.min(15, yy / sc | 0)]; for (let xx = 0; xx < w; xx++) { const X = x + xx; if (X < 0 || X >= W) continue; const q = Math.min(8, xx / sc | 0), ch = line[flip ? 8 - q : q]; if (ch === '.') continue; const col = ch === 'r' && dark ? DARK : PAL[ch], i = (Y * W + X) * 4; work[i] = col[0] + (HAZE[0] - col[0]) * hz; work[i + 1] = col[1] + (HAZE[1] - col[1]) * hz; work[i + 2] = col[2] + (HAZE[2] - col[2]) * hz; } } };
  const blit = (sp, x, y) => { for (let yy = 0; yy < sp.h; yy++) { const Y = y + yy; if (Y < 0 || Y >= H) continue; for (let xx = 0; xx < sp.w; xx++) { const X = x + xx, j = (yy * sp.w + xx) * 4; if (X < 0 || X >= W || sp.d[j + 3] < 128) continue; const i = (Y * W + X) * 4; work[i] = sp.d[j]; work[i + 1] = sp.d[j + 1]; work[i + 2] = sp.d[j + 2]; } } };
  const C = { top: hex('#8a5c30'), edge: hex('#5a3618'), leg: hex('#33200f'), mug: hex('#b8b0a0'), wax: hex('#efe2bf'), bottle: hex('#2f6a30'), baize: hex('#1f6a40'), dark: hex('#140b06'), card: hex(WHT), coin: hex('#c9ced4') };
  const walker = (p, row, anywhere) => { p.kind = KINDS[Math.random() * 5 | 0]; p.dark = Math.random() < .5; p.dir = Math.random() < .5 ? -1 : 1; p.v = (3 + Math.random() * 4) * row.s; p.x = anywhere ? Math.random() * W : p.dir > 0 ? -12 * row.s : W + 2; p.go = 3 + Math.random() * 12; p.rest = anywhere && Math.random() < .35 ? Math.random() * 6 : 0; return p; };

  function build() {
    W = Math.max(200, Math.ceil(innerWidth / S)); H = Math.max(140, Math.ceil(innerHeight / S));
    cv.width = W; cv.height = H; yB = Math.round(H * .45);
    const hl = hall(W, H, yB); base = hl.d; wall = hl.lights;
    work = new Uint8ClampedArray(base.length); Lb = new Float32Array(W * H); img = out.createImageData(W, H);
    const fh = H - yB;
    rows = [[.07, 1, .58, 1], [.2, 1.3, .4, 1.7], [.42, 1.7, .2, 2.7], [.74, 2.2, 0, 4.2]].map(([f, s, hz, par], ri) => {
      const row = { y: yB + Math.round(fh * f), s, hz, par, tables: [], folk: [] }, pitch = 46 * s;
      for (let x = -pitch + (ri * 19) % pitch; x < W + pitch; x += pitch) if (Math.random() > .16) row.tables.push({ x, ph: Math.random() * 9, seats: [4, 12, 20].filter(() => Math.random() < .7).map(dx => ({ dx, kind: KINDS[Math.random() * 5 | 0], dark: Math.random() < .5, flip: Math.random() < .5 })) });
      row.folk = Array.from({ length: Math.max(1, Math.round(W / (150 * s))) }, () => walker({}, row, true));
      return row;
    });
    last = 0; draw(performance.now(), 0);
  }
  function draw(t, dt) {
    const s = t / 1000, d = img.data, sway = still ? 0 : Math.sin(s * .11) + .35 * Math.sin(s * .29 + 1), flames = [];
    const fl = k => still ? 1 : 1 + .1 * Math.sin(s * (5.3 + k % 4) + k * 1.7) + .06 * Math.sin(s * (12.1 + k % 5) + k);
    work.set(base); Lb.fill(0);
    wall.forEach((l, k) => { glow(l.x, l.y, l.r, l.g * fl(k) * (l.big && !still ? 1 + .12 * Math.sin(s * 9.3) : 1)); if (!l.big) flames.push([l.x, l.y - 1, 1]); });
    rows.forEach((row, ri) => {
      const sc = row.s, hz = row.hz, ox = sway * row.par, y = row.y;
      row.tables.forEach((tb, ti) => {
        const x = tb.x + ox;
        if (x > W + 4 || x + 30 * sc < -4) return;
        for (const p of tb.seats) person(SPR[p.kind], x + p.dx * sc, y - 17 * sc, sc, p.flip, p.dark, hz, 11);          // sitting on the far bench
        rect(x, y - 7 * sc, 30 * sc, 2 * sc, C.top, hz); rect(x, y - 5 * sc, 30 * sc, sc, C.edge, hz);
        rect(x + sc, y - 4 * sc, sc, 4 * sc, C.leg, hz); rect(x + 28 * sc, y - 4 * sc, sc, 4 * sc, C.leg, hz);
        rect(x + 2 * sc, y - 3 * sc, 26 * sc, sc, C.edge, hz); rect(x + 4 * sc, y - 2 * sc, sc, 2 * sc, C.leg, hz); rect(x + 25 * sc, y - 2 * sc, sc, 2 * sc, C.leg, hz);   // the near bench
        rect(x + 6 * sc, y - 9 * sc, 2 * sc, 2 * sc, C.mug, hz); rect(x + 22 * sc, y - 9 * sc, 2 * sc, 2 * sc, C.mug, hz); rect(x + 11 * sc, y - 10 * sc, sc, 3 * sc, C.bottle, hz);
        rect(x + 15 * sc, y - 10 * sc, Math.max(1, sc * .8), 3 * sc, C.wax, hz * .5);
        glow(x + 15 * sc, y - 11 * sc, Math.round(18 * sc + 12), (.95 - hz * .35) * fl(ri * 7 + ti)); flames.push([Math.round(x + 15 * sc), Math.round(y - 11 * sc), sc > 1.5 ? 2 : 1]);
      });
      for (const p of row.folk) {
        if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0) { p.go = 4 + Math.random() * 14; if (Math.random() < .3) p.dir = -p.dir; } }
        else { p.x += p.dir * p.v * dt; p.go -= dt; if (p.go <= 0) p.rest = 1.5 + Math.random() * 7; if (p.x < -14 * sc || p.x > W + 4) walker(p, row, false); }
        const step = p.rest <= 0 && Math.floor(t / 280 + p.v) & 1;
        person(SPR[p.kind === 'jack' && step ? 'jack2' : p.kind], p.x + ox, y - 16 * sc + sc - (step && p.kind !== 'jack' ? 1 : 0), sc, p.dir < 0, p.dark, hz);
      }
    });
    // the near corner on the right: a table edge in the dark, a tankard and a candle on it
    const nx = W - 118 + sway * 6.5;
    rect(nx, H - 13, 140, 13, C.dark, 0); rect(nx, H - 13, 140, 1, C.edge, 0); rect(nx + 22, H - 27, 9, 14, C.edge, 0); rect(nx + 31, H - 24, 3, 7, C.leg, 0); rect(nx + 22, H - 29, 9, 2, C.mug, 0);
    rect(nx + 58, H - 23, 2, 10, C.wax, 0); glow(nx + 58, H - 25, 44, 1.05 * fl(41)); flames.push([Math.round(nx + 58), H - 25, 2]);
    // the dealer, lower left: the man, then his cloth-covered table over his legs, cards laid out, the bank in a stack
    const dx = 16, dy = H - 9 - dealer.h;
    blit(dealer, dx, dy);
    rect(dx - 10, H - 25, 66, 3, C.baize, 0); rect(dx - 10, H - 25, 66, 1, C.top, 0); rect(dx - 8, H - 22, 62, 22, C.dark, 0); rect(dx - 8, H - 22, 62, 1, C.edge, 0);
    for (let i = 0; i < 4; i++) rect(dx + i * 7, H - 28, 5, 3, C.card, 0);
    rect(dx + 34, H - 29, 4, 4, C.coin, 0); rect(dx + 34, H - 31, 4, 1, C.coin, 0);
    rect(dx + 46, H - 32, 2, 7, C.wax, 0); glow(dx + 46, H - 34, 64, 1.5 * fl(77)); flames.push([dx + 46, H - 34, 2]);

    for (let y = 0, i = 0, p = 0; y < H; y++) { const row = (y & 3) * 4; for (let x = 0; x < W; x++, i++, p += 4) {
      const L = Lb[i], th = (BAYER[row + (x & 3)] + .5) / 16;
      // warm where a candle reaches, a cold near-black where none does; 5 levels a channel, dithered. Kept dim: it is a background
      d[p] = Math.min(255, Math.floor(work[p] * (.32 + 1.0 * L) / 51 + th) * 51); d[p + 1] = Math.min(255, Math.floor(work[p + 1] * (.30 + .8 * L) / 51 + th) * 51); d[p + 2] = Math.min(255, Math.floor(work[p + 2] * (.38 + .5 * L) / 51 + th) * 51); d[p + 3] = 255;
    } }
    flames.forEach(([x, y, w], k) => {                  // the flames themselves: a few hot pixels
      const tall = still ? 2 : 2 + (Math.floor(s * (6 + k % 3) + k) & 1);
      for (let j = 0; j < tall * (w > 1 ? 1.5 : 1); j++) for (let q = 0; q < w; q++) { const Y = y - j, X = x + q; if (Y < 0 || Y >= H || X < 0 || X >= W) continue; const p = (Y * W + X) * 4; d[p] = 255; d[p + 1] = j ? 190 : 240; d[p + 2] = j ? 70 : 190; }
    });
    out.putImageData(img, 0, 0);
  }
  function loop(t) { raf = requestAnimationFrame(loop); if (t - last < 90) return; const dt = last ? Math.min(.5, (t - last) / 1000) : 0; last = t; draw(t, dt); }
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(build, 150); });
  build(); if (!still) raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
