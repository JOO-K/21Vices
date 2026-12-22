// The idle background, round 4 (12-21): the dining hall as a REAL 3D room, built the way the HD-2D games do it.
// Architecture and furniture are boxes and planes standing in 3D space, wearing small hand-drawn pixel textures;
// people are flat sprites standing upright in that space, each with a soft shadow on the floor under it; the room is
// lit only by point lights (candles, chandeliers, the hearth) that fall off across walls, floor and sprites alike;
// and the light is "volumetric": pale shafts slant down from the high windows, warm cones hang under the chandeliers,
// halos sit round every flame and dust drifts through the shafts. A slow camera sway gives true parallax.
// RIGHT: the King and Queen on a carpeted dais, two jesters performing in front of them. LEFT: long tables, people
// drinking and dancing. (The dealer is NOT in this scene: he is a flat 2D figure over it, dealer2d.js.) The hall is big
// and seen from well back, so the people are small; the light is sparse; and the top of the picture sinks to black with
// no dither, so the page's title and scores read over it. The picture is rendered small (one picture pixel = S screen
// pixels) and cut to a few levels per channel through a 4x4 Bayer matrix, so it keeps the game's dithered look.
// MOOD (Eric, 12-21): a dark Viking hall. Walls are dark timber with a carved band, round painted shields hang between
// the banners, a long fire pit burns down the middle of the floor, and the tables are laid: banded tankards, drinking
// horns, a roast on a platter, bread, bowls.
// three.js comes from a CDN; if it cannot load, site.js falls back to the flat scene in bg.js.
import * as T from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const S = 3, NL = 10;
const RED = '#c8281e', BLU = '#27459a', YEL = '#e8c23a', BLK = '#16110d', WHT = '#f1e6c8', SKIN = '#e9c49a', SHADE = '#c99a70', GRN = '#2f5a2a', HAIRW = '#e8e0cc', HAIRB = '#a8702a';
const PAL = { k: BLK, s: SKIN, y: YEL, r: RED, b: BLU, w: WHT, h: '#8a5a22', o: '#d9a83a' };
const SPR = {
  king: ['..y.y.y..', '..yyyyy..', '..wsssw..', '..wkskw..', '..wwwww..', '.wwwwwww.', '.rrryrrr.', 'brrryrrrb', 'brrryrrrb', 'srrryrrrs', '.rrryrrr.', '.rrryrrr.', '.rrryrrr.', 'rrrryrrrr', 'rrrryrrrr', 'wwwwwwwww'],
  queen: ['...y.y...', '...yyy...', '..hsssh..', '..hkskh..', '..hsssh..', '.h.yyy.h.', '.rbbybbr.', '.rbbybbr.', '.sbbybbs.', '..yyyyy..', '..rryrr..', '.rrryrrr.', '.rrryrrr.', 'rrrryrrrr', 'rrrryrrrr', 'wwwwwwwww'],
  jack: ['......w..', '..rrrrw..', '.kkkkkkk.', '..ossso..', '..oksko..', '...sss...', '..wwwww..', '.byyryyb.', '.byyryyb.', '.syyryys.', '..kkkkk..', '..yyryy..', '..rr.bb..', '..rr.bb..', '..rr.bb..', '.kk..kk..'],
  jester: ['y..........y', 'rr........bb', '.rrr....bbb.', '..rrrrbbbb..', '...ssssss...', '...skssks...', '...ssrrss...', '..wwwwwwww..', '.rrrrrbbbbb.', 's.rrrrbbbb.s', '..rrrrbbbb..', '..bbbbrrrr..', '..bbbbrrrr..', '..bbb..rrr..', '..bbb..rrr..', '..bbb..rrr..', '.yyb....ryy.'],
  // the crowd: nobody but the King and Queen on the dais wears a crown (Eric, 12-23). A lord in a soft cap, a lady in a veil
  lord: ['.........', '..bbbbb..', '.bbbbbbw.', '..hsssh..', '..hkskh..', '...sss...', '.wwwwwww.', 'rrryyyrrr', 'rrryyyrrr', 'srryyyrrs', '.rryyyrr.', '.rrryrrr.', '.rrryrrr.', 'rrrryrrrr', 'rrrryrrrr', 'kkkkkkkkk'],
  lady: ['....w....', '...www...', '..wsssw..', '..wkskw..', '..wsssw..', '.w.yyy.w.', '.rbbybbr.', 'rrbbybbrr', '.sbbybbs.', '..yyyyy..', '..bbybb..', '.bbbybbb.', '.bbbybbb.', 'bbbbybbbb', 'bbbbybbbb', 'wwwwwwwww'],
  server: ['...www...', '..hsssh..', '..hkskh..', '...sss...', '..wwwww..', '.swwwwws.', '.swwwwws.', '..wwwww..', '..bbbbb..', '..bwwwb..', '..bwwwb..', '..bwwwb..', '.bbwwwbb.', '.bbwwwbb.', '.bbbbbbb.', '..k...k..'],
  jester2: ['y..........y', 'rr........bb', '.rrr....bbb.', 's.rrrrbbbb.s', 's..ssssss..s', 'r..skssks..b', 'r..ssrrss..b', '.rwwwwwwwwb.', '..rrrrbbbb..', '..rrrrbbbb..', '..rrrrbbbb..', '..bbbbrrrr..', '..bbbbrrrr..', '.bbb....rrr.', '.bb......rr.', 'bbb......rrr', 'yy........yy'],
};
// bigger figures, as [x, y, w, h, colour, noOutline]
const KING = [[3, 19, 18, 15, RED], [2, 25, 20, 4, RED], [3, 32, 18, 2, WHT], [10, 19, 4, 13, YEL], [11, 21, 2, 2, BLU, 1], [11, 26, 2, 2, BLU, 1], [1, 18, 4, 9, BLU], [19, 18, 4, 9, BLU], [1, 27, 3, 2, SKIN], [20, 27, 3, 2, SKIN], [21, 9, 1, 19, YEL], [20, 7, 3, 3, YEL], [4, 15, 16, 4, WHT], [6, 16, 1, 1, BLK, 1], [10, 17, 1, 1, BLK, 1], [14, 16, 1, 1, BLK, 1], [17, 17, 1, 1, BLK, 1], [6, 6, 3, 8, HAIRW], [15, 6, 3, 8, HAIRW], [8, 6, 8, 7, SKIN], [9, 8, 2, 1, BLK, 1], [13, 8, 2, 1, BLK, 1], [11, 9, 2, 2, SHADE, 1], [8, 12, 8, 4, HAIRW], [10, 16, 4, 2, HAIRW], [11, 13, 2, 1, RED, 1], [8, 3, 8, 3, YEL], [8, 1, 2, 2, YEL], [11, 0, 2, 3, YEL], [14, 1, 2, 2, YEL], [11, 4, 2, 1, RED, 1]];
const QUEEN = [[3, 25, 16, 7, RED], [3, 30, 16, 2, WHT], [9, 25, 4, 5, YEL], [5, 5, 3, 13, HAIRB], [14, 5, 3, 13, HAIRB], [5, 17, 12, 8, BLU], [10, 17, 2, 8, YEL, 1], [2, 15, 4, 8, RED], [16, 15, 4, 8, RED], [2, 23, 3, 2, SKIN], [17, 23, 3, 2, SKIN], [5, 14, 12, 3, YEL], [7, 15, 1, 1, RED, 1], [11, 15, 1, 1, RED, 1], [14, 15, 1, 1, RED, 1], [9, 12, 4, 2, SKIN], [7, 5, 8, 7, SKIN], [8, 7, 2, 1, BLK, 1], [12, 7, 2, 1, BLK, 1], [10, 8, 2, 2, SHADE, 1], [10, 10, 2, 1, RED, 1], [6, 4, 10, 2, WHT], [8, 2, 6, 2, YEL], [8, 0, 1, 2, YEL], [10, 0, 2, 2, YEL], [13, 0, 1, 2, YEL]];
const DEALER = [[9, 50, 6, 4, '#3a3a44'], [19, 50, 6, 4, '#3a3a44'], [5, 43, 24, 8, GRN], [6, 20, 22, 24, GRN], [16, 22, 2, 12, YEL, 1], [6, 34, 22, 2, BLK, 1], [15, 33, 4, 4, YEL, 1], [22, 36, 5, 6, '#8a5a22'], [1, 20, 6, 16, GRN], [1, 36, 5, 3, SKIN], [27, 20, 6, 8, GRN], [29, 13, 5, 8, GRN], [29, 10, 5, 4, SKIN], [25, 1, 5, 10, WHT], [29, 0, 5, 10, WHT], [33, 2, 3, 9, WHT], [26, 3, 2, 2, RED, 1], [30, 2, 2, 2, BLK, 1], [34, 4, 1, 2, RED, 1], [4, 14, 26, 6, RED], [5, 20, 3, 2, RED], [10, 20, 3, 2, RED], [15, 20, 3, 2, RED], [20, 20, 3, 2, RED], [25, 20, 3, 2, RED], [22, 6, 3, 13, RED], [22, 19, 3, 2, YEL], [9, 0, 14, 4, RED], [7, 2, 18, 12, RED], [10, 5, 12, 9, SKIN], [12, 7, 3, 1, BLK, 1], [17, 7, 3, 1, BLK, 1], [12, 9, 2, 2, BLK, 1], [18, 9, 2, 2, BLK, 1], [15, 9, 2, 3, SHADE, 1], [12, 12, 8, 1, '#4a2c10', 1], [14, 13, 4, 2, '#4a2c10', 1]];

/* ---------------------------------------------------------------- textures: all drawn here, small, hard-edged */
function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  draw(g, (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(x, y, ww, hh); });
  const t = new T.CanvasTexture(c); t.magFilter = t.minFilter = T.NearestFilter; t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.userData = { w, h }; return t;
}
const fromRows = (rows, dark) => tex(rows[0].length, rows.length, (g, R) => rows.forEach((ln, y) => [...ln].forEach((ch, x) => { if (ch !== '.') R(x, y, 1, 1, ch === 'r' && dark ? '#2c2c3a' : PAL[ch]); })));
const fromParts = (parts, w, h) => tex(w + 2, h + 2, (g, R) => { for (const p of parts) if (!p[5]) R(p[0], p[1], p[2] + 2, p[3] + 2, BLK); for (const p of parts) R(p[0] + 1, p[1] + 1, p[2], p[3], p[4]); });
const radial = (w, h, stops) => tex(w, h, g => { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); stops.forEach(([o, c]) => gr.addColorStop(o, c)); g.save(); g.scale(1, h / w); g.fillStyle = gr; g.fillRect(0, 0, w, w); g.restore(); });

/* ---------------------------------------------------------------- materials */
const U = { Lp: { value: Array.from({ length: NL }, () => new T.Vector3(0, -99, 0)) }, Lc: { value: Array.from({ length: NL }, () => new T.Vector3()) }, amb: { value: new T.Vector3(.026, .024, .045) }, fogC: { value: new T.Vector3(.045, .03, .03) } };
const VERT = `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAG = `precision mediump float; uniform sampler2D map; uniform vec2 rep; uniform float flat1; uniform float emit; uniform vec3 Lp[${NL}]; uniform vec3 Lc[${NL}]; uniform vec3 amb; uniform vec3 fogC;
  varying vec2 vUv; varying vec3 vW; varying vec3 vN;
  void main(){ vec4 t = texture2D(map, vUv * rep); if (t.a < .5) discard;
    vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 l = amb;
    for (int i = 0; i < ${NL}; i++) { vec3 d = Lp[i] - vW; float d2 = dot(d, d); float nd = mix(max(dot(n, d * inversesqrt(d2)), 0.) * .85 + .15, 1., flat1); l += Lc[i] * nd / (1. + .8 * d2); }
    vec3 col = t.rgb * (l + emit);
    float fd = length(cameraPosition - vW); col = mix(col, fogC, smoothstep(13., 36., fd) * .92);
    gl_FragColor = vec4(col, 1.); }`;
const lit = (map, o = {}) => new T.ShaderMaterial({ uniforms: { map: { value: map }, rep: { value: new T.Vector2(o.rx || 1, o.ry || 1) }, flat1: { value: o.sprite ? 1 : 0 }, emit: { value: o.emit || 0 }, Lp: U.Lp, Lc: U.Lc, amb: U.amb, fogC: U.fogC }, vertexShader: VERT, fragmentShader: FRAG, side: T.DoubleSide });
const add = (map, col, op) => new T.MeshBasicMaterial({ map, color: col, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });

export function startHall(cv) {
  T.ColorManagement.enabled = false;
  const R3 = new T.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, powerPreference: 'low-power' });
  R3.outputColorSpace = T.LinearSRGBColorSpace; R3.setPixelRatio(1); R3.setClearColor(0x0c0806);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 2, .1, 90), anim = [], lights = [];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- textures */
  const tFloor = tex(64, 64, (g, R) => { R(0, 0, 64, 64, '#6e4826'); for (let y = 0; y < 64; y += 8) { R(0, y, 64, 1, '#3e2412'); R(0, y + 1, 64, 1, '#7c5430'); for (let x = (y * 5) % 23; x < 64; x += 23) R(x, y, 1, 8, '#3e2412'); R((y * 11) % 57, y + 4, 3, 1, '#573618'); } }, true);
  const tWall = tex(64, 64, (g, R) => { R(0, 0, 64, 64, '#4a2f18'); for (let x = 0; x < 64; x += 8) { R(x, 0, 1, 64, '#2a1709'); R(x + 1, 0, 1, 64, '#5a3a1e'); R(x + 3 + (x % 3), (x * 7) % 50, 1, 9, '#3a2412'); } R(0, 0, 6, 64, '#24130a'); R(0, 0, 1, 64, '#3a2110'); R(0, 0, 64, 4, '#24130a'); for (let k = 0; k < 9; k++) R(6, 4 + k, 9 - k, 1, '#24130a');
    R(0, 34, 64, 8, '#2a1709'); for (let x = 0; x < 64; x += 8) { R(x + 1, 36, 6, 1, '#8a6218'); R(x + 1, 39, 6, 1, '#8a6218'); R(x + 3, 35, 2, 6, '#8a6218'); R(x + 3, 37, 2, 2, '#2a1709'); }   // the carved, gilt knot band
    R(0, 52, 64, 12, '#33200f'); R(0, 51, 64, 1, '#1c1008'); }, true);
  const tWood = tex(16, 16, (g, R) => { R(0, 0, 16, 16, '#7a5028'); for (let y = 2; y < 16; y += 4) R(0, y, 16, 1, '#5e3c1c'); R(5, 0, 1, 16, '#4a2e14'); R(12, 6, 2, 1, '#4a2e14'); }, true);
  const tDark = tex(16, 16, (g, R) => { R(0, 0, 16, 16, '#3a2110'); for (let y = 3; y < 16; y += 5) R(0, y, 16, 1, '#2a1608'); }, true);
  const tStone = tex(16, 16, (g, R) => { R(0, 0, 16, 16, '#5a5048'); R(0, 0, 16, 1, '#3a342e'); R(0, 8, 16, 1, '#3a342e'); R(0, 0, 1, 8, '#3a342e'); R(8, 8, 1, 8, '#3a342e'); R(3, 3, 2, 1, '#6c6258'); R(11, 12, 2, 1, '#6c6258'); }, true);
  const tCarpet = tex(32, 32, (g, R) => { R(0, 0, 32, 32, '#8c1c1c'); R(0, 0, 32, 3, '#c9912a'); R(0, 29, 32, 3, '#c9912a'); for (let y = 6; y < 28; y += 8) for (let x = 4 + (y % 16 ? 0 : 4); x < 32; x += 8) { R(x, y, 1, 3, '#c9912a'); R(x - 1, y + 1, 3, 1, '#c9912a'); } }, true);
  const tWindow = tex(16, 24, (g, R) => { R(0, 0, 16, 24, '#16110d'); R(1, 3, 14, 20, '#3a5a9a'); R(2, 1, 12, 2, '#3a5a9a'); for (let x = 4; x < 16; x += 4) R(x, 1, 1, 22, '#12203c'); for (let y = 6; y < 24; y += 5) R(1, y, 14, 1, '#12203c'); });
  const tThrone = tex(18, 32, (g, R) => { R(2, 0, 14, 32, BLK); R(3, 1, 12, 30, '#c9912a'); R(5, 3, 8, 20, '#8c1c1c'); R(1, 2, 3, 3, '#e6c35a'); R(14, 2, 3, 3, '#e6c35a'); R(8, 0, 2, 2, '#e6c35a'); R(1, 20, 16, 4, '#c9912a'); R(0, 19, 18, 1, BLK); R(1, 24, 3, 8, '#8a6218'); R(14, 24, 3, 8, '#8a6218'); });
  const tBarrel = tex(14, 16, (g, R) => { R(1, 0, 12, 16, BLK); R(2, 1, 10, 14, '#6a4424'); R(0, 4, 14, 8, BLK); R(1, 5, 12, 6, '#7a5028'); R(1, 3, 12, 1, '#1c1612'); R(1, 12, 12, 1, '#1c1612'); for (let x = 4; x < 12; x += 3) R(x, 1, 1, 14, '#573618'); });
  const tChand = tex(40, 14, (g, R) => { R(19, 0, 2, 6, '#1c1612'); R(2, 8, 36, 3, '#1c1612'); R(2, 8, 36, 1, '#4a3a2a'); for (let x = 4; x < 38; x += 6) { R(x, 4, 2, 4, '#efe2bf'); R(x, 2, 2, 2, '#ffd75a'); R(x, 1, 1, 1, '#fff3c4'); } R(8, 11, 1, 3, '#1c1612'); R(31, 11, 1, 3, '#1c1612'); });
  const tStick = tex(6, 22, (g, R) => { R(2, 5, 2, 14, '#c9912a'); R(0, 19, 6, 3, '#8a6218'); R(1, 4, 4, 1, '#8a6218'); R(2, 1, 2, 3, '#efe2bf'); R(2, 0, 2, 1, '#ffd75a'); });
  const tMug = tex(6, 7, (g, R) => { R(0, 1, 5, 6, BLK); R(1, 2, 3, 4, '#9a6a2c'); R(1, 3, 3, 1, '#e6c35a'); R(1, 5, 3, 1, '#e6c35a'); R(2, 4, 1, 1, '#c8281e'); R(0, 0, 5, 2, '#fff8e0'); R(5, 2, 1, 3, '#e6c35a'); });   // a banded tankard with a jewel and a head on it
  const tHorn = tex(8, 7, (g, R) => { R(0, 0, 3, 3, '#fff8e0'); R(1, 1, 3, 3, '#e8dcc0'); R(2, 3, 3, 2, '#c9b890'); R(4, 4, 3, 2, '#8a7a5a'); R(6, 5, 2, 2, '#3a2a1a'); R(1, 2, 3, 1, '#e6c35a'); });   // a drinking horn, gilt rim
  const tRoast = tex(12, 7, (g, R) => { R(0, 5, 12, 2, '#b8b0a0'); R(1, 6, 10, 1, '#8a8478'); R(2, 1, 8, 5, BLK); R(3, 2, 6, 3, '#a8521c'); R(4, 2, 3, 1, '#d98a3a'); R(9, 1, 2, 2, '#f1e6c8'); R(1, 3, 2, 2, '#f1e6c8'); R(5, 5, 1, 1, '#2f6a30'); R(8, 5, 1, 1, '#c8281e'); });   // a roast on a pewter platter
  const tBread = tex(7, 4, (g, R) => { R(0, 1, 7, 3, BLK); R(1, 1, 5, 2, '#c99448'); R(1, 0, 5, 1, '#e0b060'); R(2, 1, 1, 1, '#8a5a22'); R(4, 1, 1, 1, '#8a5a22'); });
  const tBowl = tex(6, 4, (g, R) => { R(0, 1, 6, 2, '#6a4424'); R(1, 3, 4, 1, '#3a2110'); R(1, 0, 4, 1, '#c8281e'); R(2, 0, 1, 1, '#e8c23a'); });
  const tShield = k => tex(14, 14, (g, R) => { const a = [RED, BLU, YEL, '#2f5a2a'][k % 4], b = [WHT, YEL, BLK, WHT][k % 4]; for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { const d = Math.hypot(x - 6.5, y - 6.5); if (d > 7) continue; R(x, y, 1, 1, d > 6 ? '#8a6218' : d < 1.8 ? '#b8b0a0' : (k % 3 === 0 ? (x < 7) === (y < 7) : k % 3 === 1 ? ((Math.atan2(y - 6.5, x - 6.5) + 9) * 1.3 | 0) % 2 : y < 7) ? a : b); } });
  const tBall = tex(3, 3, (g, R) => { R(0, 0, 3, 3, '#ffd75a'); R(0, 0, 1, 1, '#fff3c4'); });
  const tBanner = s => tex(10, 18, (g, R) => { R(0, 0, 10, 13, s < 2 ? WHT : '#2c2c3a'); for (let k = 0; k < 5; k++) R(k, 13 + k, 10 - 2 * k, 1, s < 2 ? WHT : '#2c2c3a'); const c = s < 2 ? RED : WHT; R(4, 4, 2, 6, c); R(2, 6, 6, 2, c); if (s === 0) { R(2, 4, 2, 2, c); R(6, 4, 2, 2, c); } if (s === 3) R(3, 3, 4, 1, c); });
  const tShadow = radial(32, 14, [[0, 'rgba(0,0,0,.62)'], [.6, 'rgba(0,0,0,.34)'], [1, 'rgba(0,0,0,0)']]);
  const tGlow = radial(32, 32, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
  const tShaft = tex(32, 64, g => { const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.7, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 64); const m = g.createLinearGradient(0, 0, 32, 0); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(.3, 'rgba(0,0,0,0)'); m.addColorStop(.7, 'rgba(0,0,0,0)'); m.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = m; g.fillRect(0, 0, 32, 64); });
  const tCone = tex(32, 48, g => { const gr = g.createLinearGradient(0, 0, 0, 48); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(13, 0); g.lineTo(19, 0); g.lineTo(32, 48); g.lineTo(0, 48); g.fill(); });
  const tP = { lord: [fromRows(SPR.lord), fromRows(SPR.lord, 1)], lady: [fromRows(SPR.lady), fromRows(SPR.lady, 1)], jack: [fromRows(SPR.jack), fromRows(SPR.jack, 1)] };   // the crowd's three kinds, each in a red-suit and a dark-suit dress
  const tServer = fromRows(SPR.server), tJ = [fromRows(SPR.jester), fromRows(SPR.jester2)], tKing = fromParts(KING, 24, 34), tQueen = fromParts(QUEEN, 22, 32);

  /* ---- builders. OFF shifts everything built after it is set (meshes and lights), so a whole group can be placed at once */
  const mShadow = new T.MeshBasicMaterial({ map: tShadow, transparent: true, depthWrite: false }), OFF = { x: 0, z: 0 };
  const put = (m, x, y, z) => { m.position.set(x + OFF.x, y, z + OFF.z); scene.add(m); return m; };
  const box = (w, h, d, x, y, z, mat) => put(new T.Mesh(new T.BoxGeometry(w, h, d), mat), x, y, z);
  const plane = (w, h, x, y, z, mat, ry = 0, rx = 0) => { const m = put(new T.Mesh(new T.PlaneGeometry(w, h), mat), x, y, z); m.rotation.set(rx, ry, 0); return m; };
  const shadow = (x, y, z, w, d) => { const m = plane(w, d, x, y + .012, z, mShadow, 0, -Math.PI / 2); m.renderOrder = 1; return m; };
  // an upright sprite standing on (x, y0, z), h tall, with its shadow under it
  const stand = (t, h, x, z, y0 = 0, o = {}) => { const w = h * t.userData.w / t.userData.h, m = plane(w, h, x, y0 + h / 2, z, o.mat || lit(t, { sprite: 1, emit: o.emit }), 0, 0); if (o.flip) m.scale.x = -1; if (!o.noShadow) shadow(x, y0, z + .04, w * 1.25, w * .5); return m; };
  const halo = (x, y, z, size, col, op = .55) => { const m = plane(size, size, x, y, z, add(tGlow, col, op)); m.renderOrder = 3; return m; };
  const light = (x, y, z, r, g, b, k, fl = .1) => { const i = lights.length; if (i >= NL) return; U.Lp.value[i].set(x + OFF.x, y, z + OFF.z); lights.push({ i, c: [r * k, g * k, b * k], fl, ph: i * 1.7 }); };
  const candle = (x, y, z, k = 1.5, real = true) => { plane(.05, .16, x, y + .08, z, lit(tStick, { sprite: 1, emit: .7 })).scale.set(1.4, 1, 1); halo(x, y + .2, z + .02, real ? .6 : .42, 0xffb060, real ? .65 : .5); if (real) light(x, y + .25, z + .1, 1, .68, .36, k); };   // real = it also lights the room (10 lights in all; the rest are only a flame and a glow)
  const table = (x, z, len, mugs = true) => { box(len, .08, .7, x, .72, z, lit(tWood, { rx: len * 1.5, ry: 1 })); for (const dx of [-len / 2 + .12, len / 2 - .12]) box(.1, .7, .6, x + dx, .35, z, lit(tDark)); for (const dz of [-.62, .62]) { box(len * .92, .06, .26, x, .42, z + dz, lit(tWood, { rx: len, ry: 1 })); box(len * .8, .4, .06, x, .2, z + dz, lit(tDark)); } shadow(x, 0, z, len * 1.25, 1.9); if (mugs) { const on = (t, h, dx, dz) => plane(h * t.userData.w / t.userData.h, h, x + dx, .76 + h / 2, z + dz, lit(t, { sprite: 1 }));
      on(tRoast, .2, -len * .16, .02); on(tBread, .1, len * .2, .16); on(tBread, .1, -len * .36, -.14); on(tBowl, .1, len * .33, -.1); on(tBowl, .1, -len * .05, .2); on(tHorn, .17, len * .08, -.16); on(tHorn, .17, -len * .27, .17);
      for (let k = 0; k < 4; k++) on(tMug, .19, -len * .42 + k * len * .27, k % 2 ? .22 : -.2); } };

  /* ---- the room: a great hall, 32 wide (x), 22 deep (z from -10 at the far wall to 12), 8 high */
  plane(34, 24, 0, 0, 1, lit(tFloor, { rx: 17, ry: 12 }), 0, -Math.PI / 2);
  plane(34, 8, 0, 4, -10, lit(tWall, { rx: 9, ry: 1 }));
  plane(24, 8, -16, 4, 1, lit(tWall, { rx: 6, ry: 1 }), Math.PI / 2);
  plane(24, 8, 16, 4, 1, lit(tWall, { rx: 6, ry: 1 }), -Math.PI / 2);
  plane(34, 24, 0, 8, 1, lit(tDark, { rx: 16, ry: 12 }), 0, Math.PI / 2);
  for (let z = -8.5; z <= 7; z += 3.1) box(32, .4, .4, 0, 7.1, z, lit(tDark, { rx: 18, ry: 1 }));           // roof beams across the hall
  for (const [x, z] of [[-5.2, -5.6], [5.2, -5.6], [-15.4, -5.6], [15.4, -5.6], [-15.4, .6], [15.4, .6], [-5.2, .6], [5.2, .6]]) { box(.42, 7.1, .42, x, 3.55, z, lit(tDark, { rx: 1, ry: 11 })); shadow(x, 0, z, 1.3, .9); }   // posts: kept clear of the dais and the party
  const WINS = [-12.2, -4.2, 4.2, 12.2];
  for (const x of WINS) plane(1.5, 2.3, x, 5.6, -9.95, lit(tWindow, { emit: .34 }));                          // high windows, moonlight behind them
  for (let i = 0, x = -15; x <= 15; x += 1.7, i++) if (WINS.every(w => Math.abs(x - w) > 1.3)) plane(.55, 1.0, x, 6.3, -9.9, lit(tBanner(i % 4), { sprite: 1 }));   // suit banners along the far wall
  for (let i = 0, x = -14.1; x <= 14.2; x += 1.7, i++) if (WINS.every(w => Math.abs(x - w) > 1.3)) plane(.95, .95, x, 4.1, -9.9, lit(tShield(i), { sprite: 1 }));   // round shields under the banners
  for (let i = 0, z = -7; z <= 3; z += 2.5, i++) { plane(1.0, 1.0, -15.9, 3.6, z, lit(tShield(i + 1), { sprite: 1 }), Math.PI / 2); plane(1.0, 1.0, 15.9, 3.6, z, lit(tShield(i + 2), { sprite: 1 }), -Math.PI / 2); }
  // the long fire: a stone-kerbed pit down the middle of the hall (the tube hides most of it; its light does the work)
  box(1.5, .22, 6.4, 0, .11, -3.2, lit(tStone, { rx: 2, ry: 1 })); plane(1.1, 6.0, 0, .225, -3.2, new T.MeshBasicMaterial({ color: 0x140a06 }), 0, -Math.PI / 2);
  const fires = [-5.4, -3.9, -2.4, -.9].map(z => { const m = plane(1.2, 1.3, 0, .75, z, add(tGlow, 0xff8a2a, .9)); m.renderOrder = 3; return m; }), fire = fires[0];
  light(0, 1.1, -3.2, 1, .52, .2, 8.5, .2);

  /* ---- RIGHT: the dais, the thrones, the King and Queen; jesters before them */
  OFF.x = 4.9; OFF.z = -3.0;
  const DX = 6.5, DZ = -5.1;
  box(4.4, .5, 2.6, DX, .25, DZ, lit(tStone, { rx: 8, ry: 1 })); box(3.0, .12, 1.1, DX, .06, DZ + 1.75, lit(tStone, { rx: 6, ry: 1 }));   // dais and its step
  plane(3.6, 2.2, DX, .512, DZ, lit(tCarpet, { rx: 4, ry: 2 }), 0, -Math.PI / 2); plane(1.3, 3.4, DX, .014, DZ + 2.9, lit(tCarpet, { rx: 1, ry: 3 }), 0, -Math.PI / 2);
  plane(4.0, 3.4, DX, 2.5, -6.93, lit(tCarpet, { rx: 4, ry: 3, emit: .03 }));                               // a hanging behind the thrones
  stand(tThrone, 1.9, DX - .8, DZ - .35, .5); stand(tThrone, 1.9, DX + .8, DZ - .35, .5);
  const king = stand(tKing, 1.45, DX - .8, DZ - .1, .5, { noShadow: 1 }), queen = stand(tQueen, 1.35, DX + .8, DZ - .1, .5, { noShadow: 1 });
  candle(DX - 2.0, .5, DZ + .9, 3.2); candle(DX + 2.0, .5, DZ + .9, 0, false);
  const J1 = { m: stand(tJ[0], .95, 5.3, -2.0), x: 5.3 + OFF.x, z: -2.0 + OFF.z }, J2 = { m: stand(tJ[0], .95, 7.2, -1.4, 0, { flip: 1 }), x: 7.2 + OFF.x, z: -1.4 + OFF.z };
  candle(6.3, 0, -1.0, 1.9);                                                                               // a floor candle for the jesters to play to
  OFF.x = 0; OFF.z = 0;
  const balls = [0, 1, 2].map(() => plane(.1, .1, 0, 0, 0, lit(tBall, { sprite: 1, emit: .5 })));
  stand(tBarrel, .8, 14.6, -6.6); stand(tBarrel, .8, 15.1, -5.4);

  /* ---- the tables: an even grid either side of the long fire, front to back, as in a real hall. The far right corner
     is the dais's. Every table is laid and has people at it; four of them carry a real light. */
  const kinds = ['lord', 'lady', 'jack', 'jack'], pick = () => tP[kinds[Math.random() * kinds.length | 0]][Math.random() * 2 | 0];
  const ROWS = [-6.9, -4.1, -1.3, 1.5, 4.3], COLS = [-12.2, -7.8, -3.4, 3.4, 7.8, 12.2], LANES = [-5.5, -2.7, .1, 2.9];
  const LITS = ['-12.2,-4.1', '-7.8,1.5', '7.8,1.5', '12.2,4.3'];
  for (const z of ROWS) for (const x of COLS) {
    if (x > 6 && z < -2.5) continue;                                                     // the dais and the jesters' floor
    const len = 3.0;
    table(x, z, len); candle(x, .76, z, 2.0, LITS.includes(x + ',' + z));
    for (let k = 0; k < 4; k++) { const sx = x - len * .38 + k * len * .25; if (Math.random() < .8) { const m = stand(pick(), .92, sx, z - .62, .2, { flip: Math.random() < .5, noShadow: 1 }); if (Math.random() < .6) anim.push({ m, kind: 'drink', y: m.position.y, ph: Math.random() * 9, mug: plane(.15, .18, sx + .2, 0, z - .5, lit(tMug, { sprite: 1 })) }); } }
    for (let k = 0; k < 3; k++) { const sx = x - len * .3 + k * len * .3; if (Math.random() < .65) stand(pick(), .92, sx, z + .62, .2, { flip: Math.random() < .5, noShadow: 1 }); }
  }
  for (const [x, z] of [[-10.0, -2.7], [-5.6, .1], [-1.9, 2.6], [1.7, 3.4], [5.6, 2.9]]) { const m = stand(pick(), .95, x, z); anim.push({ m, kind: 'dance', y: m.position.y, ph: Math.random() * 9 }); }   // dancers in the aisles
  stand(tBarrel, .85, -15.0, -8.6); stand(tBarrel, .85, -14.2, -9.0); stand(tBarrel, .7, -14.6, -8.75, .85, { noShadow: 1 });
  // servers: now and then one comes down an aisle with a roast held high, and goes out the other side
  const servers = [0, 1, 2].map(i => { const m = stand(tServer, .95, 0, 0, 0, { noShadow: 1 }), tray = plane(.36, .21, 0, 0, 0, lit(tRoast, { sprite: 1 })), mug = plane(.13, .16, 0, 0, 0, lit(tMug, { sprite: 1 })), sh = shadow(0, 0, 0, .7, .3); return { m, tray, mug, sh, x: 99, z: 0, dir: 1, wait: 2 + i * 5 + Math.random() * 4 }; });

  /* ---- chandeliers, and the light you can see hanging in the air */
  for (const [x, z] of [[-10.4, -5.6], [11.2, -6.2], [0, -1]]) { stand(tChand, .55, x, z, 5.4, { noShadow: 1, emit: .8 }); box(.04, 1.5, .04, x, 6.5, z, lit(tDark)); halo(x, 5.7, z + .05, 2.6, 0xffa850, .5); light(x, 5.3, z, 1, .7, .4, 7.5, .07); const c = plane(5.2, 5.6, x, 2.85, z + .02, add(tCone, 0xff9a48, .09)); c.renderOrder = 2; anim.push({ m: c, kind: 'cone', ph: x }); }
  const shafts = [];
  for (const x of WINS) for (const k of [0, 1]) { const g = new T.PlaneGeometry(1.7 + k * 1.0, 9.6); g.translate(0, -4.8, 0); const m = put(new T.Mesh(g, add(tShaft, 0x86a8e0, k ? .08 : .14)), x + k * .15, 6.6, -9.8); m.rotation.x = .84 - k * .05; m.renderOrder = 2; shafts.push(m); }
  const dustN = 170, dust = new Float32Array(dustN * 3), dv = []; for (let i = 0; i < dustN; i++) { dust[i * 3] = (Math.random() - .5) * 28; dust[i * 3 + 1] = .3 + Math.random() * 6; dust[i * 3 + 2] = -9.5 + Math.random() * 12; dv.push(.03 + Math.random() * .06); }
  const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dust, 3)); const dpts = new T.Points(dg, new T.PointsMaterial({ color: 0xffe2b0, size: 1.4, sizeAttenuation: false, transparent: true, opacity: .4, blending: T.AdditiveBlending, depthWrite: false })); dpts.renderOrder = 4; scene.add(dpts);
  // people crossing the hall
  const walkers = Array.from({ length: 7 }, (_, i) => { const m = stand(pick(), .95, 0, 0, 0, { noShadow: 1 }), sh = shadow(0, 0, 0, .7, .3); return { m, sh, x: -14 + Math.random() * 28, z: LANES[i % 4] + .25, dir: Math.random() < .5 ? -1 : 1, v: .25 + Math.random() * .3, rest: Math.random() * 4 }; });

  /* ---- the last step: shrink, then dither */
  let rt = null, W = 0, H = 0;
  const post = new T.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }', depthTest: false,
    fragmentShader: `precision mediump float; uniform sampler2D t; varying vec2 v;
      float bayer(vec2 p){ vec2 q = floor(mod(p, 4.)); float i = q.x + q.y * 4.; float m = 0.;
        if (i < .5) m = 0.; else if (i < 1.5) m = 8.; else if (i < 2.5) m = 2.; else if (i < 3.5) m = 10.; else if (i < 4.5) m = 12.; else if (i < 5.5) m = 4.; else if (i < 6.5) m = 14.; else if (i < 7.5) m = 6.;
        else if (i < 8.5) m = 3.; else if (i < 9.5) m = 11.; else if (i < 10.5) m = 1.; else if (i < 11.5) m = 9.; else if (i < 12.5) m = 15.; else if (i < 13.5) m = 7.; else if (i < 14.5) m = 13.; else m = 5.; return (m + .5) / 16.; }
      void main(){ vec3 c = texture2D(t, v).rgb; c = c / (1. + c * .35); c = pow(c, vec3(.9)); float th = bayer(gl_FragCoord.xy);
        float top = smoothstep(.5, .93, v.y);                         // 0 across the lower half, 1 at the top edge
        c *= mix(1., .06, top);
        c *= mix(.07, 1., smoothstep(.02, .36, v.y));                   // and darker again toward the bottom edge
        vec3 d = floor(c * 5. + th) / 5.;
        gl_FragColor = vec4(mix(d, c, max(smoothstep(.45, .78, v.y), smoothstep(.3, .08, v.y))), 1.); }   // no dither at the head or the foot: there the picture is just dark` });
  const pscene = new T.Scene(), pcam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); pscene.add(new T.Mesh(new T.PlaneGeometry(2, 2), post));
  function size() { W = Math.max(200, Math.ceil(innerWidth / S)); H = Math.max(140, Math.ceil(innerHeight / S)); R3.setSize(W, H, false); if (rt) rt.dispose(); rt = new T.WebGLRenderTarget(W, H, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }); post.uniforms.t.value = rt.texture; cam.aspect = W / H; cam.updateProjectionMatrix(); }
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { size(); draw(performance.now(), 0); }, 150); });

  function draw(ms, dt) {
    const t = ms / 1000;
    cam.position.set(still ? 0 : .8 * Math.sin(t * .09) + .2 * Math.sin(t * .23), 3.3 + (still ? 0 : .08 * Math.sin(t * .07)), 13.5); cam.lookAt(cam.position.x * .35, 2.0, -4);
    for (const l of lights) { const f = still ? 1 : 1 + l.fl * Math.sin(t * (5.1 + l.i % 4) + l.ph) + l.fl * .6 * Math.sin(t * (12.3 + l.i % 5) + l.ph * 2); U.Lc.value[l.i].set(l.c[0] * f, l.c[1] * f, l.c[2] * f); }
    if (!still) {
      fires.forEach((m, i) => m.scale.set(1 + .1 * Math.sin(t * 9 + i * 2), 1 + .18 * Math.sin(t * 7.3 + i * 1.7), 1));
      for (const a of anim) {
        if (a.kind === 'drink') { const k = Math.max(0, Math.sin(t * .9 + a.ph)); a.m.position.y = a.y + .02 * Math.sin(t * 3 + a.ph); a.mug.position.y = .86 + k * .34; }
        else if (a.kind === 'dance') { a.m.position.y = a.y + .16 * Math.abs(Math.sin(t * 3.2 + a.ph)); a.m.scale.x = Math.sin(t * .8 + a.ph) > 0 ? 1 : -1; }
        else if (a.kind === 'cone') a.m.material.opacity = .1 + .025 * Math.sin(t * 5 + a.ph);
      }
      const jf = Math.floor(t * 2.2) & 1; J1.m.material.uniforms.map.value = tJ[jf]; J1.m.position.y = .475 + .1 * Math.abs(Math.sin(t * 2.2 * Math.PI / 2));
      balls.forEach((b, k) => { const a = t * 3.4 + k * 2.094; b.position.set(J1.x + .34 * Math.cos(a), 1.25 + .3 * Math.sin(a), J1.z + .05); });
      const hop = Math.abs(Math.sin(t * 2.6)); J2.m.position.set(J2.x + .5 * Math.sin(t * .7), .475 + .28 * hop, J2.z); J2.m.material.uniforms.map.value = tJ[hop > .5 ? 1 : 0]; J2.m.rotation.z = .5 * Math.sin(t * .7) * hop; J2.m.scale.x = Math.cos(t * .7) > 0 ? -1 : 1;
      king.position.y = .5 + .725 + .008 * Math.sin(t * 1.1); queen.position.y = .5 + .675 + .008 * Math.sin(t * 1.25 + 1);
      for (const w of walkers) { if (w.rest > 0) w.rest -= dt; else { w.x += w.dir * w.v * dt; if (Math.random() < dt * .08) w.rest = 1 + Math.random() * 5; if (Math.abs(w.x) > 14.6) w.dir = -Math.sign(w.x); } w.m.position.set(w.x, .475 + (w.rest > 0 ? 0 : .03 * Math.abs(Math.sin(t * 6 + w.z))), w.z); w.m.scale.x = w.dir; w.sh.position.set(w.x, .012, w.z + .04); }
      for (const v of servers) {
        if (v.wait > 0) { v.wait -= dt; if (v.wait <= 0) { v.dir = Math.random() < .5 ? -1 : 1; v.x = -15.6 * v.dir; v.z = LANES[Math.random() * LANES.length | 0] - .2; } }
        else { v.x += v.dir * 1.25 * dt; if (Math.abs(v.x) > 15.7) { v.wait = 5 + Math.random() * 11; v.x = 99; } }
        const bob = .03 * Math.abs(Math.sin(t * 7 + v.z));
        v.m.position.set(v.x, .475 + bob, v.z); v.m.scale.x = v.dir; v.tray.position.set(v.x + v.dir * .1, 1.08 + bob, v.z + .01); v.mug.position.set(v.x - v.dir * .22, .7 + bob, v.z + .02); v.sh.position.set(v.x, .012, v.z + .04);
      }
      const p = dg.attributes.position; for (let i = 0; i < dustN; i++) { let y = p.getY(i) - dv[i] * dt; if (y < .2) y = 6.2; p.setY(i, y); p.setX(i, p.getX(i) + .04 * dt * Math.sin(t * .5 + i)); } p.needsUpdate = true;
      shafts.forEach((m, i) => { m.material.opacity = (i & 1 ? .08 : .14) * (.8 + .2 * Math.sin(t * .4 + i)); });
    } else { balls.forEach((b, k) => b.position.set(J1.x - .3 + k * .3, 1.4, J1.z)); for (const w of walkers) { w.m.position.set(w.x, .475, w.z); w.sh.position.set(w.x, .012, w.z + .04); } }
    R3.setRenderTarget(rt); R3.render(scene, cam); R3.setRenderTarget(null); R3.render(pscene, pcam);
  }
  size();
  let last = 0, raf = 0;
  const loop = ms => { raf = requestAnimationFrame(loop); if (ms - last < 40) return; const dt = last ? Math.min(.2, (ms - last) / 1000) : 0; last = ms; draw(ms, dt); };
  draw(performance.now(), 0); if (!still) raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
