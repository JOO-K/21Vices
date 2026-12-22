// The CRT: a game's 320x240 canvas, redrawn every frame through a tube (bulge, scanlines, mask, vignette, glare).
// From the Slayyyter room's arcade (spindeck_website_proto/exp/slay3d/src/arcade.js), changed 12-21 for a screen
// with no cabinet round it: a flatter tube, and the picture dies away into the page (BG) at a soft rounded edge,
// the way an old set's picture never quite reaches the corners. The canvas is see-through there (premultiplied
// alpha), so the page can have any background.
// PIC: how much of the tube the game's picture fills, each way. The rest is dark glass, so the worn edge of the tube
// never reaches the game's buttons. site.css sizes the click canvas (.arc-src) to match: keep the two in step.
const PIC = '.88';
// THE CURVE (12-23, Eric: "a bit strong", and the two screens "on the same curve"). A and B are how far the glass
// bulges; they were .036 and .012. A tube can also be a PIECE of a bigger glass: frame() tells it where it sits on the
// main screen (off = its centre, scl = its size, both in the main screen's half-widths and half-heights), and it then
// bends the way that part of the big glass would, so the side panel leans like a continuation of the table's screen.
const A = .018, B = .006;
function frame(off, scl) {                            // -> the constants that keep the picture's four edges on the canvas's edges
  const at = (x, y) => { const gx = off[0] + x * scl[0], gy = off[1] + y * scl[1], r2 = gx * gx + gy * gy, F = 1 + A * r2 + B * r2 * r2; return [gx * F, gy * F]; };
  const L = at(-1, 0)[0], R = at(1, 0)[0], D = at(0, -1)[1], U = at(0, 1)[1];
  return { cen: [(L + R) / 2, (D + U) / 2], fit: [.997 * 2 * scl[0] / (R - L), .997 * 2 * scl[1] / (U - D)] };
}
const CRT_FRAG = `precision mediump float; uniform sampler2D t; uniform float time; uniform float curve; uniform vec2 res; uniform vec2 off; uniform vec2 scl; uniform vec2 cen; uniform vec2 fit; varying vec2 v;
  void main(){ vec2 c = v * 2. - 1.; vec2 cg = off + c * scl; float r2 = dot(cg, cg);
    vec2 d = mix(c * .98, (cg * (1. + ${A} * r2 + ${B} * r2 * r2) - cen) / scl * fit, curve);   // curve 1: the glass bulges a little (picture pulled in at the corners); curve 0: flat glass, everything else as it is
    //                        // the glass bulges a little: the picture is pulled in at the corners
    float e = length(max(abs(d) - vec2(.78), 0.)) / .22;                              // 0 across the middle, 1 on the picture's rounded edge
    float inside = 1. - smoothstep(.55, 1., e);                     // the worn edge: the beam fades out before it gets there
    vec2 uv = d / ${PIC} * .5 + .5; vec3 col = texture2D(t, uv).rgb;
    float pic = smoothstep(${PIC} + .006, ${PIC} - .006, max(abs(d.x), abs(d.y)));       // 1 on the picture, 0 on the bare glass round it
    col = col * .78 + (texture2D(t, uv + vec2(1. / res.x, 0.)).rgb + texture2D(t, uv - vec2(1. / res.x, 0.)).rgb) * .11;   // the beam smears sideways a little
    col = mix(vec3(.085, .045, .022), col, pic);                                      // bare glass: the game's own dark oak, a shade down
    col *= (.80 + .20 * cos(uv.y * res.y * 6.2832)) * 1.5;                             // scanlines: one dark gap per picture line
    col *= vec3(.94) + .06 * cos(gl_FragCoord.x * 2.0944 + vec3(0., 2.094, 4.189));   // the shadow mask's faint colour stripes
    col *= smoothstep(1.75, .45, length(d * vec2(.92, 1.)));                           // darker toward the corners
    col *= .985 + .015 * sin(time * 110. + uv.y * 9.);                                // a breath of flicker
    col *= mix(vec3(.8, .66, .5), vec3(1.), smoothstep(1., .3, e));                    // and goes dim and brown on the way
    // candle light: one candle up on the right wall, one lower on the left (the sconces in bg.js), each guttering on its own
    float f1 = 1. + .055 * sin(time * 6.1) + .035 * sin(time * 14.3 + 1.7) + .02 * sin(time * 31.);
    float f2 = 1. + .05 * sin(time * 5.3 + 2.) + .04 * sin(time * 11.9) + .02 * sin(time * 27. + .6);
    vec2 a = c - vec2(1.15, .5), b = c - vec2(-1.2, -.2);
    float lit = .5 + .56 * (f1 / (1. + 1.1 * dot(a, a)) + f2 / (1. + 1.1 * dot(b, b)));
    col *= lit * vec3(1.1, .97, .8);
    col += vec3(.018, .02, .024);
    col += vec3(.9, .95, 1.) * .04 * smoothstep(.75, 0., length(c - vec2(-.5, .62)));  // the room in the glass
    gl_FragColor = vec4(col * inside, inside); }`;
// SHARPER (12-21, Eric): the tube no longer reads the small picture straight. Each frame the 320 x 240 picture is first
// blown up UP times with hard, unsmoothed pixels, and the tube smooths only that big copy, so a game pixel stays a solid
// block and only a sliver at its edge is blended. The look (scanlines, smear, glow, curve) is exactly as before.
const UP = 4;
export function makeCrt(src, size = [320, 240]) {   // size = the source picture's width and height in its own pixels (scanlines follow it)
  const cv = document.createElement('canvas'); cv.className = 'arc-crt'; const gl = cv.getContext('webgl', { antialias: false, alpha: true, premultipliedAlpha: true }); if (!gl) return null;
  const sh = (type, s) => { const o = gl.createShader(type); gl.shaderSource(o, s); gl.compileShader(o); return o; }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 v; void main(){ v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, CRT_FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const big = document.createElement('canvas'); big.width = size[0] * UP; big.height = size[1] * UP; const bx = big.getContext('2d'); bx.imageSmoothingEnabled = false;
  const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const uT = gl.getUniformLocation(pr, 'time'), uC = gl.getUniformLocation(pr, 'curve'); let curve = 1;
  const U2 = n => gl.getUniformLocation(pr, n), setFrame = (off = [0, 0], scl = [1, 1]) => { const f = frame(off, scl); gl.uniform2f(U2('off'), off[0], off[1]); gl.uniform2f(U2('scl'), scl[0], scl[1]); gl.uniform2f(U2('cen'), f.cen[0], f.cen[1]); gl.uniform2f(U2('fit'), f.fit[0], f.fit[1]); };
  setFrame(); gl.uniform2f(gl.getUniformLocation(pr, 'res'), size[0], size[1]);
  return { cv, setFrame, setCurve(on) { curve = on ? 1 : 0; }, draw(time) { const w = Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2)), h = Math.round(cv.clientHeight * Math.min(devicePixelRatio || 1, 2)); if (w && (cv.width !== w || cv.height !== h)) { cv.width = w; cv.height = h; } gl.viewport(0, 0, cv.width, cv.height); bx.clearRect(0, 0, big.width, big.height); bx.drawImage(src, 0, 0, big.width, big.height); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, big); gl.uniform1f(uT, time); gl.uniform1f(uC, curve); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    kill() { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); cv.remove(); } };
}
