// The dealer, kept 2D (Eric, 12-21): a flat pixel figure over the 3D hall in the page's lower left.
// 12-23: the SAME man (moustache, tuft of beard, half-closed eyes, red and green), redrawn at a finer grain with shading
// because Eric asked for more fidelity: one sprite pixel is now S = 2 screen pixels (it was 4), so he has four times
// the pixels in the same space. He is in COURT DRESS: a soft red bonnet with a gold band and a white plume, a ruff, a
// green doublet with gold buttons, big red puffed and slashed shoulders. His RIGHT hand is an iron HOOK, resting on
// the table; he deals with his LEFT, a card in it. His table is carved oak (arcaded front, studs, a moulding) and laid
// like a medieval counting table: a gilt goblet, dice, a deck and dealt cards, stacks of silver, a brass candlestick.
// Every shape is shaded as a round thing lit from the candle side and given a dark outline; then the whole figure is
// lit by the candle flame, with NO dither (Eric: no dither over the dealer). Three faces: sly (usual), smug, sour.
// He calls the game like a croupier: blackjack.js say() -> on(ev, x) here -> a line in the speech bubble (#say).
// (The earlier small sprite, bg.js DEALER at 36 x 54, is what the flat fallback background still draws.)
const S = 2, W = 150, H = 150;
const RED = [176, 34, 30], RED_D = [112, 20, 22], GRN = [44, 96, 46], GOLD = [226, 182, 70], SKIN = [233, 196, 154], SHADE = [196, 150, 110], HAIR = [74, 44, 18], WHITE = [241, 232, 208];
const STEEL = [196, 202, 210], STEEL_D = [112, 118, 130], LEATHER = [112, 70, 34], OAK = [128, 82, 40], OAK_D = [78, 46, 20], OAK_L = [168, 116, 62], BRASS = [206, 160, 62], WAX = [239, 226, 191], SILVER = [201, 206, 212], BAIZE = [34, 104, 62], INK = [22, 17, 13], WINE = [96, 16, 24], IVORY = [236, 226, 196];
const pick = a => a[Math.random() * a.length | 0];
// what he says. [text, face, seconds it stays before the standing call comes back (0 = it IS the standing call)]
const LINES = {
  first: [['Sit. Place your wager.', 'sly', 0], ['Fresh cards. Place your wager.', 'sly', 0]],
  bet: [['Place your wagers.', 'sly', 0], ['Wagers, please.', 'sly', 0], ['Silver on the table.', 'sly', 0]],
  again: [['Found more, did you? Bets.', 'smug', 0]],
  draft: [['Pick your poison.', 'sly', 0], ['One for the road?', 'sly', 0], ['Take one. Or do not.', 'sly', 0], ['Choose. I have not all night.', 'smug', 0]],
  deal: [['No more bets. Cards are out.', 'sly', 0]],
  turn: [['Hit or stand?', 'sly', 0], ['Your call. Hit or stand?', 'sly', 0]],
  hit: [['Another. Hit or stand?', 'sly', 0], ['Card. Hit or stand?', 'sly', 0], ['Brave. Again?', 'smug', 0]],
  dealer: [['Dealer draws.', 'sly', 0], ['House is drawing.', 'sly', 0], ['Dealer drawing...', 'sly', 0]],
  forced: [['You would make ME draw?', 'sour', 3]], forcedBust: [['Bah! A dirty trick.', 'sour', 4]],
  win: [["Beginner's luck.", 'sour', 0], ['Enjoy it while it lasts.', 'sour', 0], ['Hmph. It all comes back.', 'sour', 0], ['Lucky. Nothing more.', 'sour', 0]],
  houseBust: [['Bah! House busts.', 'sour', 0], ['Curse these cards! Bust.', 'sour', 0], ['Rotten deck. Bust.', 'sour', 0]],
  blackjack: [['Twenty-one. Do not gloat.', 'sour', 0], ['A natural. I am watching you.', 'sour', 0]],
  lose: [['House wins.', 'smug', 0], ['As ever. House wins.', 'smug', 0], ['Mine, I think.', 'smug', 0]],
  bust: [['Too greedy. Bust.', 'smug', 0], ['Over. That is a bust.', 'smug', 0]],
  push: [['A push. Nobody is happy.', 'sly', 0], ['Even. Take it back.', 'sly', 0]],
  stakes: [['The stakes rise. No more small coin.', 'smug', 0], ['Hand fifteen. A quarter or more, now.', 'sly', 0]],
  last: [['Last hand. All of it, or nothing.', 'smug', 0], ['The twenty-first. Double or nothing.', 'smug', 0]],
  end: [['Twenty-one hands. Count your silver.', 'sour', 0], ['You walk away with coin. Unusual.', 'sour', 0]],
  done: [['Your daily is played. Come back tomorrow.', 'smug', 0], ['Done for today. Practice, if you must.', 'sly', 0]],
  broke: [['Out of silver? Pity.', 'smug', 0], ['Empty purse. Off you go.', 'smug', 0]],
  // CAMPAIGN (12-22): he still deals; {foe} is the one sitting with you ("The rat")
  cIntro: [['{foe} sits down. Three hands.', 'sly', 0], ['{foe} is next. Mind the purse.', 'sly', 0]],
  cTurn: [["{foe}'s turn.", 'sly', 0], ['{foe} plays now.', 'sly', 0]],
  trick: [['Ha! {foe} has a trick.', 'smug', 3], ['{foe} plays dirty.', 'smug', 3]],
  cWon: [['{foe} is beaten. Onward.', 'sly', 0]],
  cOver: [['{foe} wins the fight. Your run is over.', 'smug', 0]],
  cActDone: [['{foe} falls. The act is yours.', 'sour', 0]],
};
const FLAME = { x: 133, y: 71 };                       // where the candle burns: the light everything is shaded and lit from

// the whole picture for one face, as RGBA in a W x H buffer (alpha 0 = nothing there)
function portrait(mood) {
  const b = new Uint8ClampedArray(W * H * 4);
  const set = (x, y, c, m = 1) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 4; b[i] = c[0] * m; b[i + 1] = c[1] * m; b[i + 2] = c[2] * m; b[i + 3] = 255; };
  // a shape: every pixel that is "inside" gets the colour, lighter toward the candle (right, a little above), darker
  // away from it, and the pixels on its rim get a dark outline. k = how strong the roundness; ol = how dark the rim (0 = none)
  const shape = (x0, y0, x1, y1, inside, col, o = {}) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = Math.max(1, (x1 - x0) / 2), hh = Math.max(1, (y1 - y0) / 2), k = o.k == null ? .3 : o.k, ol = o.ol == null ? .36 : o.ol;
    for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
      if (!inside(x, y)) continue;
      const rim = ol && (!inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1));
      const t = Math.max(-1, Math.min(1, ((x - cx) / hw) * .8 - ((y - cy) / hh) * .35));
      set(x, y, col, rim ? ol : 1 + k * t);
    }
  };
  const ell = (cx, cy, rx, ry, col, o) => shape(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1, col, o);
  const box = (x, y, w, h, col, o) => shape(x, y, x + w - 1, y + h - 1, (px, py) => px >= x && px < x + w && py >= y && py < y + h, col, o);
  const dot = (x, y, w, h, col, m = 1) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) set(xx, yy, col, m); };
  const line = (pts, col, m = 1, th = 2) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], n = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) || 1; for (let s = 0; s <= n; s++) dot(Math.round(ax + (bx - ax) * s / n), Math.round(ay + (by - ay) * s / n), th, th, col, m); } };

  /* ---- the man */
  // the plume: a white ostrich feather pinned at the right of the cap, curling up and back over it
  for (let s = 0; s <= 1.001; s += .035) { const u = 1 - s, x = u * u * 82 + 2 * u * s * 90 + s * s * 50, y = u * u * 22 + 2 * u * s * -8 + s * s * 4, r = 2.2 + 4.6 * Math.sin(s * Math.PI * .9 + .25); ell(x, y, r * 1.15, r, WHITE, { k: .16, ol: .62 }); }
  for (let s = 0; s <= 1.001; s += .02) { const u = 1 - s; dot(Math.round(u * u * 82 + 2 * u * s * 90 + s * s * 50), Math.round(u * u * 22 + 2 * u * s * -8 + s * s * 4), 1, 1, [150, 140, 120]); }
  // the bonnet: soft crown, gold band, a brim; a jewelled pin where the feather sits
  ell(63, 20, 21, 10, RED); ell(63, 26, 22, 3.4, GOLD, { k: .35 }); ell(63, 29.5, 25, 4.2, RED_D);
  ell(81, 24, 3.4, 3.4, GOLD); dot(80, 23, 2, 2, [200, 30, 40]);
  // hair at the temples, then the face
  ell(50, 38, 4.5, 10, HAIR); ell(77, 38, 4.5, 10, HAIR);
  ell(63, 41, 12.5, 15, SKIN, { k: .22 });
  for (let x = 51; x < 76; x++) for (let y = 31; y < 35; y++) { const i = (y * W + x) * 4; if (b[i + 3] && b[i] > 150) { b[i] *= .78; b[i + 1] *= .76; b[i + 2] *= .74; } }   // the brim's shadow across his brow
  dot(52, 44, 3, 7, SHADE, .96); dot(72, 44, 2, 6, SHADE, 1.02);                                         // hollow cheeks
  dot(55, 39, 6, 3, WHITE); dot(66, 39, 6, 3, WHITE); dot(55, 39, 6, 1, SHADE, .9); dot(66, 39, 6, 1, SHADE, .9);   // eyes, half closed
  dot(56, 40, 2, 2, INK); dot(67, 40, 2, 2, INK); dot(55, 42, 6, 1, SHADE, .92); dot(66, 42, 6, 1, SHADE, .92);       // looking sidelong; bags under
  dot(62, 39, 3, 8, SHADE, .97); dot(61, 46, 5, 2, SHADE, .9); dot(61, 47, 1, 1, INK); dot(65, 47, 1, 1, INK);         // a long nose
  dot(55, 49, 16, 2, HAIR); dot(54, 50, 3, 5, HAIR); dot(69, 50, 3, 5, HAIR); dot(57, 48, 4, 1, HAIR); dot(65, 48, 4, 1, HAIR);   // the moustache
  ell(63, 57.5, 4.2, 5, HAIR, { k: .2 });                                                                 // the tuft of beard
  const brow = { sly: [[54, 35, 4, 2], [57, 36, 4, 2], [69, 35, 4, 2], [66, 36, 4, 2]], smug: [[54, 34, 7, 2], [69, 36, 4, 2], [66, 37, 4, 2]], sour: [[54, 34, 3, 2], [56, 36, 5, 2], [70, 34, 3, 2], [66, 36, 5, 2]] }[mood];
  for (const q of brow) dot(q[0], q[1], q[2], q[3], INK);
  if (mood === 'sly') { dot(59, 52, 8, 1, WINE); dot(67, 51, 2, 1, WINE); dot(64, 52, 2, 1, GOLD); }       // a thin smile, the gold tooth
  else if (mood === 'smug') { dot(58, 52, 10, 2, WINE); dot(57, 51, 2, 1, WINE); dot(68, 51, 2, 1, WINE); dot(60, 52, 6, 1, WHITE); dot(64, 52, 2, 1, GOLD); }
  else { dot(59, 52, 8, 1, WINE); dot(58, 53, 2, 1, WINE); dot(66, 53, 2, 1, WINE); dot(60, 51, 6, 1, WHITE); dot(62, 51, 1, 1, INK); dot(64, 51, 1, 1, INK); dot(79, 33, 2, 4, [154, 208, 232]); }
  // the doublet, belted; then the ruff over its neck
  box(45, 62, 37, 47, GRN, { k: .26 });
  for (let y = 66; y < 106; y += 7) { ell(63.5, y, 1.8, 1.8, GOLD, { k: .5, ol: .5 }); }
  dot(62, 64, 1, 42, GRN, .7); dot(65, 64, 1, 42, GRN, 1.15);
  for (const x of [50, 55, 72, 77]) for (let y = 68; y < 96; y += 9) { dot(x, y, 1, 5, RED, 1.05); dot(x + 1, y + 1, 1, 4, GRN, .62); }   // little slashes showing red
  box(45, 97, 37, 4, INK, { k: .1, ol: 0 }); box(60, 96, 7, 6, GOLD, { k: .4 }); dot(62, 98, 3, 2, INK);
  ell(63, 61.5, 18, 5.6, WHITE, { k: .2, ol: .5 });
  for (let x = 47; x < 80; x += 3) dot(x, 59 + (Math.abs(x - 63) > 12 ? 1 : 0), 1, 5, [176, 166, 140]);
  // the great puffed shoulders, red, paned with gold
  for (const cx of [37, 89]) { ell(cx, 72, 13, 13, RED, { k: .34 }); for (const k of [-8, -4, 0, 4, 8]) { const h = Math.sqrt(Math.max(0, 1 - (k / 13) ** 2)) * 11; dot(cx + k, Math.round(72 - h), 2, Math.round(h * 2), GOLD, .88 + (k + 8) / 60); dot(cx + k, Math.round(72 - h), 1, Math.round(h * 2), GOLD, .6); } ell(cx, 84.5, 9, 2.6, GOLD, { k: .3 }); }
  // his RIGHT arm (on our left): the forearm lies along the table, a leather cup on the stump, an iron hook
  box(25, 87, 9, 12, GRN, { k: .28 }); box(27, 95, 24, 9, GRN, { k: .26 }); box(49, 94, 4, 11, WHITE, { k: .2 });
  box(53, 95, 7, 9, LEATHER, { k: .32 }); dot(54, 97, 1, 1, BRASS); dot(54, 101, 1, 1, BRASS); dot(58, 97, 1, 1, BRASS); dot(58, 101, 1, 1, BRASS);
  line([[60, 99], [65, 99], [68, 96], [69, 91], [67, 87], [63, 86], [60, 88], [59, 91]], INK, 1, 4);
  line([[60, 100], [65, 100], [68, 97], [69, 92], [67, 88], [63, 87], [61, 89], [60, 92]], STEEL_D, 1, 2);
  line([[61, 100], [65, 100], [68, 97], [69, 92]], STEEL, 1, 1); dot(60, 91, 1, 2, [240, 244, 248]);
  // his LEFT arm (on our right): raised from the elbow, a card held out between finger and thumb, mid-deal
  box(88, 84, 9, 10, GRN, { k: .28 }); box(90, 90, 14, 9, GRN, { k: .28 }); box(102, 89, 4, 11, WHITE, { k: .2 });
  shape(103, 74, 118, 96, (x, y) => { const u = x - 104 - (96 - y) * .22, v = y - 75; return u >= 0 && u < 11 && v >= 0 && v < 20; }, WHITE, { k: .12, ol: .3 });   // the card, tilted
  dot(110, 80, 3, 3, RED); dot(109, 81, 5, 1, RED); dot(111, 83, 1, 2, RED); dot(107, 77, 1, 3, RED); dot(113, 91, 1, 3, RED);
  ell(108, 95, 5.5, 4.4, SKIN, { k: .25 }); dot(104, 91, 2, 4, SKIN, 1.05); dot(107, 90, 2, 4, SKIN, 1.08); dot(110, 91, 2, 3, SKIN, 1.05); dot(112, 96, 3, 2, SKIN, .9); dot(105, 96, 2, 2, GOLD);   // the hand; a ring

  /* ---- the table: carved oak, and what is laid on it */
  box(1, 106, 148, 7, OAK_L, { k: .12, ol: .34 }); dot(2, 107, 146, 1, OAK_L, 1.22); dot(2, 111, 146, 1, OAK_D, 1.1);   // the board's edge
  dot(34, 105, 82, 2, BAIZE, 1.05); dot(34, 105, 82, 1, BAIZE, 1.3);                                        // a strip of cloth to deal on
  box(5, 113, 140, 37, OAK, { k: .1, ol: .34 });
  for (let y = 116; y < 150; y += 5) dot(6, y, 138, 1, OAK, .9 + ((y * 7) % 5) * .012);                       // grain
  dot(6, 114, 138, 2, OAK_D); dot(6, 115, 138, 1, OAK_L, .9); dot(6, 145, 138, 2, OAK_D); dot(6, 144, 138, 1, OAK_L, .85);   // mouldings top and bottom
  for (let i = 0; i < 6; i++) {                                                                               // an arcade of six carved panels
    const x = 9 + i * 23, cx = x + 10;
    shape(x, 119, x + 20, 142, (px, py) => { if (px < x + 1 || px > x + 19 || py > 141) return false; if (py >= 130) return true; return ((px + .5 - cx) / 9.5) ** 2 + ((py + .5 - 130) / 11) ** 2 <= 1; }, OAK_D, { k: .22, ol: .55 });
    shape(x + 3, 123, x + 17, 139, (px, py) => { if (px < x + 4 || px > x + 16 || py > 138) return false; if (py >= 131) return true; return ((px + .5 - cx) / 6.5) ** 2 + ((py + .5 - 131) / 8) ** 2 <= 1; }, OAK, { k: .3, ol: .7 });
    for (const [dx, dy] of [[0, -3], [0, 3], [-3, 0], [3, 0]]) ell(cx + dx, 132 + dy, 2.2, 2.2, OAK_L, { k: .4, ol: .6 });   // a quatrefoil in each
    dot(cx, 132, 1, 1, BRASS, 1.1);
    if (i < 5) { dot(x + 21, 119, 1, 23, OAK_L, .95); ell(x + 21.5, 117.5, 1.3, 1.3, BRASS, { k: .5, ol: .5 }); ell(x + 21.5, 143, 1.3, 1.3, BRASS, { k: .5, ol: .5 }); }   // a rib and brass studs between
  }
  // a gilt goblet of wine
  ell(13, 104.5, 6, 2, GOLD, { k: .4 }); box(12, 96, 3, 8, GOLD, { k: .4 }); ell(13.5, 97.5, 2.6, 1.6, GOLD, { k: .5 }); ell(13.5, 90, 7, 6.5, GOLD, { k: .42 }); ell(13.5, 85.5, 6, 2, WINE, { k: .3, ol: .5 }); dot(9, 89, 1, 4, [255, 240, 190]); dot(12, 92, 4, 1, [150, 30, 40]);
  // a pair of dice
  box(24, 100, 6, 6, IVORY, { k: .25 }); dot(25, 101, 1, 1, INK); dot(28, 104, 1, 1, INK); box(31, 101, 5, 5, IVORY, { k: .25 }); dot(33, 103, 1, 1, INK);
  // dealt cards on the cloth, and the deck
  for (const [x, c] of [[66, RED], [76, INK], [86, RED]]) { box(x, 102, 8, 4, WHITE, { k: .1, ol: .45 }); dot(x + 3, 103, 2, 2, c); }
  box(40, 100, 11, 6, RED_D, { k: .2 }); dot(41, 101, 9, 1, GOLD, .9); dot(41, 104, 9, 1, GOLD, .7); dot(44, 102, 3, 2, GOLD);
  // the bank: stacks of silver
  for (const [x, h] of [[114, 11], [120, 7], [108, 5]]) { box(x, 106 - h, 6, h, SILVER, { k: .3 }); for (let y = 106 - h + 2; y < 105; y += 2) dot(x + 1, y, 4, 1, SILVER, .62); }
  ell(104, 104.5, 3, 1.6, SILVER, { k: .3 });
  // a brass candlestick, the candle guttering
  ell(133.5, 104.5, 8, 2.2, BRASS, { k: .4 }); box(132, 92, 4, 12, BRASS, { k: .45 }); ell(134, 97.5, 3.6, 2.2, BRASS, { k: .45 }); ell(134, 91, 6.5, 2.2, BRASS, { k: .4 });
  box(131, 76, 6, 15, WAX, { k: .22 }); dot(131, 79, 1, 5, WAX, 1.08); dot(136, 77, 1, 8, WAX, .8); dot(133, 74, 1, 3, INK);
  return b;
}

export function startDealer(cv, bubble) {
  let over = null;                                    // a campaign foe's picture in his place (face() below)
  cv.width = W; cv.height = H; cv.style.width = W * S + 'px'; cv.style.height = H * S + 'px';
  const out = cv.getContext('2d'), img = out.createImageData(W, H), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (bubble) { bubble.style.left = 'auto'; bubble.style.right = 26 + (W - 66) * S + 'px'; bubble.style.bottom = (H - 1) * S + 'px'; }   // 12-23 he stands on the RIGHT of the page now: the bubble is above him, reaching left
  const bases = { sly: portrait('sly'), smug: portrait('smug'), sour: portrait('sour') };
  let mood = 'sly', standing = ['', 'sly'], revert = 0;
  function show(text, m, secs) { mood = m; if (bubble) { bubble.textContent = text; bubble.classList.toggle('on', !!text); bubble.dataset.mood = m; } clearTimeout(revert); if (secs) revert = setTimeout(() => show(standing[0], standing[1], 0), secs * 1000); else standing = [text, m]; }
  // the game reports; he calls it
  function on(ev, x = {}) {
    let key = ev;
    if (ev === 'bet') key = x.first ? 'first' : x.again ? 'again' : 'bet';
    else if (ev === 'forced') key = x.bust ? 'forcedBust' : 'forced';
    else if (ev === 'result') key = x.outcome === 'blackjack' ? 'blackjack' : x.outcome === 'win' ? (x.dealerBust ? 'houseBust' : 'win') : x.outcome;
    if (ev === 'foeTurn') key = 'cTurn';             // the campaign: the foe plays its hand before he turns his card
    const l = LINES[key]; if (!l) return;
    const [text, m, secs] = pick(l); show(text.replace('{foe}', x.foe || 'They'), m, secs);
  }
  function draw(ms) {
    const s = ms / 1000, d = img.data, base = over || bases[mood], f = still ? 1 : 1 + .07 * Math.sin(s * 5.7) + .045 * Math.sin(s * 13.1 + 1.2);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      if (!base[i + 3]) { d[i + 3] = 0; continue; }
      const dx = x - FLAME.x, dy = (y - FLAME.y) * 1.1, L = f / (1 + (dx * dx + dy * dy) / 4200);        // plain candle light, no dither
      d[i] = Math.min(255, base[i] * (.34 + .98 * L)); d[i + 1] = Math.min(255, base[i + 1] * (.32 + .84 * L)); d[i + 2] = Math.min(255, base[i + 2] * (.36 + .6 * L)); d[i + 3] = 255;
    }
    const tall = still ? 7 : 7 + (Math.floor(s * 7) & 1) * 2, lean = still ? 0 : [0, 1, 0, -1][Math.floor(s * 5) & 3];
    for (let j = 0; j < tall; j++) { const w = j < 2 ? 3 : j < tall - 3 ? 4 : j < tall - 1 ? 2 : 1; for (let q = 0; q < w; q++) { const X = FLAME.x - Math.floor(w / 2) + q + (j > 3 ? lean : 0), Y = FLAME.y + 2 - j; if (Y < 0 || X < 0 || X >= W) continue; const p = (Y * W + X) * 4, hot = j < 3 && q > 0 && q < w - 1; d[p] = 255; d[p + 1] = hot ? 246 : j < 5 ? 200 : 140; d[p + 2] = hot ? 206 : j < 5 ? 80 : 30; d[p + 3] = 255; } }
    out.putImageData(img, 0, 0);
  }
  let last = 0, raf = 0;
  const loop = ms => { raf = requestAnimationFrame(loop); if (ms - last < 100) return; last = ms; draw(ms); };
  draw(performance.now()); if (!still) raf = requestAnimationFrame(loop);
  // CAMPAIGN (12-22, Eric): while you play a foe, the foe sits here instead of him: its 24 x 24 face at four times,
  // behind the same table and candle, lit by the same flame. face(null) brings the dealer back
  function face(c, old) {                            // c = the foe's 48 x 48 portrait (a canvas), shown at twice; old = { rows, pal } of the little drawing, until the portrait loads
    if (!c && !old) { over = null; draw(performance.now()); return; }
    const b = new Uint8ClampedArray(bases.sly), K = c ? 2 : 4, X0 = c ? 27 : 22, Y0 = 8, put = (x, y, r, gg, bb) => { for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) { const px = X0 + x * K + i, py = Y0 + y * K + j; if (py >= 104) continue; const q = (py * W + px) * 4; b[q] = r; b[q + 1] = gg; b[q + 2] = bb; b[q + 3] = 255; } };
    for (let y = 0; y < 104; y++) for (let x = 0; x < 126; x++) b[(y * W + x) * 4 + 3] = 0;   // clear him away above the cloth (the candle stays)
    if (c) { const d = c.getContext('2d').getImageData(0, 0, 48, 48).data; for (let y = 0; y < 48; y++) for (let x = 0; x < 48; x++) { const q = (y * 48 + x) * 4; put(x, y, d[q], d[q + 1], d[q + 2]); } }
    else old.rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) { const col = old.pal[row[x]]; if (!col) continue; const n = parseInt(col.slice(1), 16); put(x, y, n >> 16, (n >> 8) & 255, n & 255); } });
    over = b; draw(performance.now());
  }
  return { on, face, stop: () => cancelAnimationFrame(raf) };
}
