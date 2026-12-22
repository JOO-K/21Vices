// NOT IN USE (12-22): Eric took these off 21 Vices and wants to keep them for another game. Nothing imports this file;
// to bring them back, call startWitch(host) after a game starts (site.js open()) and stop() it on close.
// A witch's fingers over the top edge of the picture, just left of the "21" on the sign (Eric, 12-22). Now and then four
// long grey fingers creep up from behind the top of the screen, one after another, hook over the edge and hang there:
// knuckles, wrinkles, long dark claws, a gold ring with a green stone on the third finger. They drum a little, then
// slide back out of sight. Drawn at a finer grain than the game (the canvas is about one picture pixel per screen
// pixel), with the tube's scanlines laid over so it sits in the same glass. It sits above the game and takes no clicks.
const W = 130, H = 80;
// per finger: centre x at the edge, width, full length to the fingertip, claw length, how far the tip drifts sideways
const FINGERS = [{ x: 24, w: 13, len: 42, claw: 12, lean: -3 }, { x: 46, w: 14, len: 49, claw: 13, lean: -1 }, { x: 68, w: 13, len: 45, claw: 12, lean: 1, ring: 1 }, { x: 89, w: 11, len: 33, claw: 10, lean: 3 }];
const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);

export function startWitch(host) {
  const cv = document.createElement('canvas'); cv.className = 'witch'; cv.width = W; cv.height = H; cv.setAttribute('aria-hidden', 'true');
  host.appendChild(cv);
  const g = cv.getContext('2d'), img = g.createImageData(W, H), d = img.data, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0, last = 0, phase = 'away', t0 = performance.now(), wait = still ? 0 : 2500 + Math.random() * 3000, hold = 5000;
  const put = (x, y, r, gg, b, a = 255) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4, k = a / 255; d[i] = d[i] * (1 - k) + r * k; d[i + 1] = d[i + 1] * (1 - k) + gg * k; d[i + 2] = d[i + 2] * (1 - k) + b * k; d[i + 3] = Math.max(d[i + 3], a); };
  // one finger, its tip L pixels below the edge (the rest of it is still behind the screen)
  function finger(f, L, lift) {
    if (L <= 0.5) return;
    const tipY = L - lift, k1 = f.len * .3, k2 = f.len * .62;          // the two knuckles, measured back from the tip
    for (let pass = 0; pass < 2; pass++) {                              // 0 = its shadow on the sign, 1 = the finger
      for (let y = 0; y <= tipY + f.claw; y++) {
        const u = tipY - y;                                             // how far back from the fingertip this row is (negative = claw)
        const cx = f.x + f.lean * (1 - Math.max(0, u) / f.len) + (pass ? 0 : 3);
        let hw;
        if (u < 0) hw = Math.max(0, (f.w * .26) * (1 + u / f.claw));                                              // the claw, narrowing to a point
        else { hw = f.w / 2 * (.74 + .26 * Math.min(1, u / f.len)); hw += 1.3 * Math.exp(-((u - k1) ** 2) / 9) + 1.5 * Math.exp(-((u - k2) ** 2) / 12); if (u < 4) hw *= .62 + .38 * Math.sqrt(u / 4); }   // knuckles swell; the tip is rounded
        const yy = y + (pass ? 0 : 2), curl = u < 0 ? (u * u) / f.claw * .18 * (f.lean >= 0 ? 1 : -1) : 0;         // the claw hooks a little
        for (let x = Math.floor(cx - hw + curl); x <= Math.ceil(cx + hw + curl); x++) {
          const s = (x - (cx + curl)) / Math.max(.6, hw); if (Math.abs(s) > 1) continue;
          if (!pass) { put(x, yy, 0, 0, 0, 80); continue; }
          let r, gg, b;
          if (u < 0) { const hi = s > -.5 && s < -.1 ? 46 : 0; r = 26 + hi; gg = 24 + hi * .8; b = 32 + hi * 1.3; }   // claw: near black, a violet gleam down one side
          else {
            const light = .62 + .34 * Math.cos((s + .35) * 1.9);          // round, lit from the upper left
            let v = 92 * light;
            v -= 26 * Math.exp(-((u - k1) ** 2) / 1.6) * (.5 + .5 * Math.cos(s * 2.6)) + 30 * Math.exp(-((u - k2) ** 2) / 1.8) * (.5 + .5 * Math.cos(s * 2.6));   // the creases across each knuckle
            v -= 12 * Math.exp(-((u - k1 - 3) ** 2) / 1.2) + 12 * Math.exp(-((u - k2 + 3.5) ** 2) / 1.2);
            if (((x * 7 + Math.round(u) * 13) % 23) === 0) v -= 14;                                                 // pores and blemishes
            if (y < 3) v += 34 - y * 9;                                                                              // where it bends over the edge, the skin catches the light
            if (Math.abs(s) > .82) v *= .62;
            r = v * .93; gg = v * .97; b = v * 1.06;                                                                 // cold grey, a little blue
          }
          put(x, yy, r, gg, b);
        }
      }
    }
    if (f.ring && L > f.len * .78) {                                    // the ring, up near the hand: a gold band and a green stone
      const ry = tipY - f.len * .8, cx = f.x + f.lean * .2, hw = f.w / 2 + 1.2;
      for (let y = 0; y < 5; y++) for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) { const s = (x - cx) / hw, v = .6 + .4 * Math.cos((s + .3) * 2.2); put(x, ry + y, 228 * v + (y === 1 ? 26 : 0), 176 * v + (y === 1 ? 26 : 0), 58 * v, 255); }
      for (let y = -2; y < 7; y++) for (let x = -4; x <= 4; x++) { const q = (x * x) / 16 + ((y - 2.5) * (y - 2.5)) / 20; if (q > 1) continue; const edge = q > .62; put(cx + x, ry + y, edge ? 150 : 28 + (x < 0 && y < 2 ? 80 : 0), edge ? 112 : 150 + (x < 0 && y < 2 ? 70 : 0), edge ? 40 : 84 + (x < 0 && y < 2 ? 60 : 0)); }
      put(cx - 2, ry, 235, 255, 240); put(cx - 1, ry + 1, 200, 255, 220);
    }
  }
  function draw(ms) {
    d.fill(0);
    const t = ms - t0;
    if (phase === 'away' && t > wait) { phase = 'up'; t0 = ms; }
    else if (phase === 'up' && t > 1500) { phase = 'hold'; t0 = ms; hold = 4200 + Math.random() * 5200; }
    else if (phase === 'hold' && t > hold && !still) { phase = 'down'; t0 = ms; }
    else if (phase === 'down' && t > 900) { phase = 'away'; t0 = ms; wait = 6000 + Math.random() * 9000; }
    const tt = ms - t0;
    FINGERS.forEach((f, i) => {
      let k = 0, lift = 0;
      if (still) k = 1;
      else if (phase === 'up') k = ease((tt - i * 190) / 620);                                   // one after another, feeling their way over
      else if (phase === 'hold') { k = 1; const beat = (tt / 170 - i * 1.1) % 14; if (beat > 0 && beat < 2) lift = 3.2 * Math.sin(beat / 2 * Math.PI); k += .02 * Math.sin(tt / 900 + i); }   // drumming, and the hand breathing
      else if (phase === 'down') k = 1 - ease((tt - (3 - i) * 90) / 420);
      finger(f, f.len * k, lift);
    });
    for (let y = 0, i = 0; y < H; y++) { const sl = .8 + .2 * Math.cos(y * 6.2832 / 3.33); for (let x = 0; x < W; x++, i += 4) if (d[i + 3]) { d[i] *= sl; d[i + 1] *= sl; d[i + 2] *= sl; } }   // the tube's scanlines over her too
    g.putImageData(img, 0, 0);
  }
  const loop = ms => { raf = requestAnimationFrame(loop); if (ms - last < 33) return; last = ms; draw(ms); };
  draw(performance.now()); if (!still) raf = requestAnimationFrame(loop);
  return { stop() { cancelAnimationFrame(raf); cv.remove(); } };
}
