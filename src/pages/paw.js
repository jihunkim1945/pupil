// Paw — first her paw from below, the toe beans lit like soft jelly, turning as you move. Press a bean
// and it squashes and wobbles back. Click the fur and you go in: night, a dark room, at her height. Every step makes a sound,
// and the sound is what you see — a ripple out from your foot over the floor. Her padded feet barely
// make one; switch to "Human" and every footfall lights the room. Somewhere a mouse is asleep.
//  · the beans are thick, fatty, springy pads: they soak up the footfall
//  · she walks on her toes (digitigrade) and puts each hind foot where the front one was
import * as song from '../organs/song.js';
import { careNote } from '../features/care.js';

const PADS = 'assets/paw/cut-pads.png';          // a white cat's paw from below (Pexels), cut out
// the composite the first screen lights: the paw at half size (504 wide), with room round it for claws
const PW = 504, PH = 857, CROP = 0.82, ML = 90, MT = 110;
const CW = PW + ML * 2, CH = Math.round(PH * CROP) + MT;
// the toe beans (fractions of the paw): centre x, y, the way the claw comes out, distance to the fur's edge (px)
const TOES = [[0.357, 0.123, -0.22, -0.97, 87], [0.605, 0.14, 0.13, -0.99, 95], [0.169, 0.327, -0.71, -0.71, 78], [0.863, 0.35, 0.75, -0.66, 67]];
// the big pad, for squishing too
const BEANS = [...TOES.map(([bx, by]) => [bx, by, 0.095]), [0.516, 0.54, 0.2]];
const DIVE_TO = [(ML + 0.516 * PW) / CW, (MT + 0.531 * PH) / CH];   // the big pad

const VS = 'attribute vec2 aP; void main(){ gl_Position = vec4(aP, 0.0, 1.0); }';
// the paw as a lit relief: a soft dome from its silhouette, the pink beans swelling out of it like
// jelly (and glossier); it shifts against the tilt and catches a light that follows the pointer
const FS = `precision mediump float;
uniform sampler2D uImg; uniform vec2 uRes, uTilt, uLight; uniform float uAsp;
float A(vec2 p){ return texture2D(uImg, p).a; }
float bean(vec2 p){ vec4 c = texture2D(uImg, p); return smoothstep(0.06, 0.2, c.r - c.g) * c.a; }
float B(vec2 p){
  float s = bean(p) * 2.0;
  for (int i = 0; i < 8; i++) { float an = float(i) * 0.785; vec2 o = vec2(cos(an), sin(an) * uAsp); s += bean(p + o * 0.012) + bean(p + o * 0.026); }
  return s / 18.0;
}
float Hh(vec2 p){
  float s = A(p) * 2.0;
  for (int i = 0; i < 12; i++) { float an = float(i) * 0.5236; vec2 o = vec2(cos(an), sin(an) * uAsp); s += A(p + o * 0.03) + A(p + o * 0.07); }
  return s / 26.0 * 0.75 + B(p) * 0.45;
}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes; uv.y = 1.0 - uv.y;
  vec2 p = (uv - 0.5) * 1.06 + 0.5;
  for (int i = 0; i < 3; i++) p = (uv - 0.5) * 1.06 + 0.5 - uTilt * (Hh(p) - 0.35) * 0.05;
  vec4 c = texture2D(uImg, p);
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) c = vec4(0.0);
  vec2 e = vec2(0.004, 0.004 * uAsp);
  float hx = Hh(p + vec2(e.x, 0.0)) - Hh(p - vec2(e.x, 0.0)), hy = Hh(p + vec2(0.0, e.y)) - Hh(p - vec2(0.0, e.y));
  vec3 n = normalize(vec3(-hx * 10.0, hy * 10.0, 1.0));
  vec3 L = normalize(vec3(uLight, 0.75));
  float diff = max(dot(n, L), 0.0), gloss = B(p);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), mix(14.0, 40.0, gloss));
  float rim = pow(1.0 - n.z, 2.0);
  vec3 col = c.rgb * (0.38 + 0.9 * diff) + vec3(1.0, 0.97, 0.95) * (spec * (0.1 + gloss * 0.9) + rim * 0.3 * max(0.0, dot(n.xy, normalize(uLight + 1e-4))));
  gl_FragColor = vec4(col * c.a, c.a);
}`;

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-paw organ-dark" aria-label="A cat's paw from below. Press the toe beans to squish them; click the fur to go in: up on a tall stool, hold and let go to jump down and land as quietly as she does.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <div class="leap-hero paw-hero"><div class="paw-crop"><canvas class="paw-gl"></canvas></div></div>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>04 Paw</span><span class="organ-step">Felis catus · squish a bean · click the fur to go in</span></p>
    <div class="organ-switch" role="group" aria-label="Whose feet" hidden>
      <button type="button" data-m="human">Human</button><button type="button" data-m="cat" aria-pressed="true">Cat</button>
    </div>
    <p class="organ-found" aria-live="polite"></p>
  </section>`;
  const care = careNote(main, 'paw');
  const sec = main.querySelector('.organ-paw'), canvas = main.querySelector('.organ-canvas'), x = canvas.getContext('2d');
  const hero = main.querySelector('.paw-hero'), crop = hero.querySelector('.paw-crop'), glc = hero.querySelector('.paw-gl');
  const found = main.querySelector('.organ-found'), stepEl = main.querySelector('.organ-step'), sw = main.querySelector('.organ-switch');
  crop.style.aspectRatio = `${CW / CH}`;
  canvas.style.display = 'none';

  let cat = 1, tCat = 1;
  const setMode = (m) => { tCat = m === 'cat' ? 1 : 0; for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === m)); };
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setMode(b.dataset.m); }));

  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); };
  resize(); addEventListener('resize', resize);

  // ---- Sound.
  const ac = song.context();
  const noise = ac.createBuffer(1, ac.sampleRate * 0.4, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const click = () => {      // a claw coming out
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = 2600 + Math.random() * 1400;
    g.gain.setValueAtTime(0.05, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.025);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.03);
  };
  const footfall = (loud) => {   // a soft pat for her, a thud for you
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = 300 + loud * 500;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.004 + loud * 0.22, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.08 + loud * 0.12);
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 0.25);
    if (loud > 0.4) {
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(90, t0); o.frequency.exponentialRampToValueAtTime(45, t0 + 0.12);
      og.gain.setValueAtTime(loud * 0.25, t0); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      o.connect(og); og.connect(ac.destination); o.start(t0); o.stop(t0 + 0.18);
    }
  };
  const squeak = () => {
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(3200, t0); o.frequency.exponentialRampToValueAtTime(4800, t0 + 0.09);
    g.gain.setValueAtTime(0.03, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.13);
  };

  // ================= Stage 1: the paw =================
  const comp = document.createElement('canvas'); comp.width = CW; comp.height = CH;
  const cx2 = comp.getContext('2d');
  let pads = null;
  { const im = new Image(); im.src = PADS; im.onload = () => {
    // the paw at half size, its leg fading out at the bottom
    const c = document.createElement('canvas'); c.width = PW; c.height = Math.round(PH * CROP);
    const g = c.getContext('2d'); g.drawImage(im, 0, 0, PW, PH);
    g.globalCompositeOperation = 'destination-in';
    const v = g.createLinearGradient(0, c.height, 0, c.height * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = v; g.fillRect(0, 0, c.width, c.height);
    pads = c;
  }; }
  const gl = glc.getContext('webgl', { premultipliedAlpha: true, alpha: true });
  let prog = null, tex = null; const ul = {};
  if (gl) {
    const sh = (t, src) => { const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const nm of ['uImg', 'uRes', 'uTilt', 'uLight', 'uAsp']) ul[nm] = gl.getUniformLocation(prog, nm);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  // each bean is a jelly on a spring: press and it squashes and spreads, let go and it wobbles back
  const js = BEANS.map(() => 0), jv = BEANS.map(() => 0);
  let pressed = -1, hover = -1, wantDive = false;
  // pointer → the composite's pixels (the CSS turn is small; the shader's 1.06 zoom is not)
  const toComp = (e) => { const r = glc.getBoundingClientRect(); return [(((e.clientX - r.left) / r.width - 0.5) * 1.06 + 0.5) * CW, (((e.clientY - r.top) / r.height - 0.5) * 1.06 + 0.5) * CH]; };
  const toeAt = ([qx, qy]) => { for (let i = 0; i < BEANS.length; i++) if (Math.hypot(qx - (ML + BEANS[i][0] * PW), qy - (MT + BEANS[i][1] * PH)) < PW * BEANS[i][2] * 1.05) return i; return -1; };
  const squish = (up) => {     // a soft, wet little pop
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(up ? 260 : 420, t0); o.frequency.exponentialRampToValueAtTime(up ? 520 : 180, t0 + 0.07);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.05, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.12);
  };

  const tmp = document.createElement('canvas');
  const drawComp = (dt) => {
    const g = cx2; g.clearRect(0, 0, CW, CH);
    g.drawImage(pads, ML, MT);
    for (let i = 0; i < BEANS.length; i++) {
      const tgt = pressed === i ? 1 : hover === i ? -0.12 : 0;
      jv[i] += ((tgt - js[i]) * 320 - jv[i] * 9) * dt; js[i] += jv[i] * dt;
      const s = js[i]; if (Math.abs(s) < 0.003 && Math.abs(jv[i]) < 0.01) continue;
      const cx = ML + BEANS[i][0] * PW, cy = MT + BEANS[i][1] * PH, rr = PW * BEANS[i][2];
      // the squashed copy, blended in through a soft round mask so there's no seam
      const R = Math.ceil(rr * 1.5), t = tmp; if (t.width !== R * 2) { t.width = t.height = R * 2; }
      const q = t.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, R * 2, R * 2);
      q.translate(R, R); q.scale(1 + 0.1 * s, 1 - 0.16 * s); q.translate(-cx, -cy); q.drawImage(pads, ML, MT);
      q.setTransform(1, 0, 0, 1, 0, 0);
      if (s > 0) { q.globalCompositeOperation = 'source-atop'; q.fillStyle = `rgba(150,40,70,${0.14 * Math.min(1, s)})`; q.beginPath(); q.arc(R, R, rr, 0, Math.PI * 2); q.fill(); }
      q.globalCompositeOperation = 'destination-in';
      const m = q.createRadialGradient(R, R, rr * 0.75, R, R, rr * 1.45); m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
      q.fillStyle = m; q.fillRect(0, 0, R * 2, R * 2);
      g.drawImage(t, cx - R, cy - R);
    }
  };

  let stage = 'hero', heroT = 0, mx = 0.5, my = 0.5;
  const tilt = [0, 0];
  const onHeroDown = (e) => { ac.resume?.(); if (stage !== 'hero') return; const t = toeAt(toComp(e)); if (t >= 0) { pressed = t; squish(false); } else wantDive = true; };
  const onHeroUp = () => { if (stage === 'hero' && wantDive && pressed < 0) { stage = 'dive'; heroT = performance.now(); } wantDive = false; };
  glc.addEventListener('pointerdown', onHeroDown); glc.addEventListener('pointerup', onHeroUp);

  // ================= Stage 2: a bright room, on top of a tall stool =================
  // First person, at her height, up on a bar stool. Hold to crouch, let go to jump down. She lands
  // with barely a pat: the toe beans are thick, springy fat, and her legs fold to take the drop.
  // Switch to "Human" and jump from the very same stool: THUD, the floor shakes, the glass rattles.
  const STOOL = 0.9, ROOM = { x0: -3, x1: 3, z0: -1.5, z1: 6, h: 3 };
  const objs = [];   // solid boxes: {b:[x0,x1,y0,y1,z0,z1], c:[r,g,b], name}
  const boxO = (b, c, name) => objs.push({ b, c, name });
  // the stool you stand on
  boxO([-0.22, 0.22, STOOL - 0.05, STOOL, -0.22, 0.22], [120, 80, 52]);
  for (const [lx, lz] of [[-0.17, -0.17], [0.15, -0.17], [-0.17, 0.15], [0.15, 0.15]]) boxO([lx, lx + 0.03, 0, STOOL - 0.05, lz, lz + 0.03], [60, 40, 28]);
  boxO([-0.17, 0.18, 0.32, 0.35, -0.17, 0.18], [60, 40, 28]);
  // a table with a glass on it, a sofa, a sideboard, a plant
  boxO([1.1, 2.3, 0.72, 0.76, 2.8, 3.8], [205, 180, 150]);
  for (const [lx, lz] of [[1.15, 2.85], [2.22, 2.85], [1.15, 3.72], [2.22, 3.72]]) boxO([lx, lx + 0.04, 0, 0.72, lz, lz + 0.04], [150, 120, 90]);
  const glass = { b: [1.55, 1.62, 0.76, 0.9, 3.1, 3.17], c: [200, 225, 235], name: 'glass', dy: 0, vy: 0 };
  objs.push(glass);
  boxO([-2.9, -1.6, 0, 0.42, 2.4, 4.6], [110, 140, 150]); boxO([-2.9, -2.65, 0.42, 0.85, 2.4, 4.6], [100, 128, 138]);
  boxO([0.2, 1.6, 0, 0.8, 5.55, 5.95], [175, 120, 80]);
  boxO([2.4, 2.75, 0, 0.35, 5.3, 5.65], [190, 120, 90]); boxO([2.42, 2.73, 0.35, 0.95, 5.32, 5.63], [90, 140, 90]);

  // where you are: on the stool, crouching, in the air, landed
  let jump = 'ready', charge = 0, held = false, body = { y: STOOL, z: 0.14, vy: 0, vz: 0 }, dip = 0, dipV = 0, shake = 0, landT = 0, fadeT = 0, meter = 0, lastLoud = 0;
  const rings = [];   // {z, t, loud}
  const onDown = (e) => { ac.resume?.(); if (stage === 'room' && !e.target.closest?.('button, a, details') && jump === 'ready') { held = true; jump = 'crouch'; charge = 0; } };
  const onUp = () => {
    if (pressed >= 0) squish(true); pressed = -1;
    if (held && jump === 'crouch') { jump = 'air'; body.vy = 1.6 + charge * 0.9; body.vz = 1.1 + charge * 1.3; }
    held = false;
  };
  const onMove = (e) => {
    mx = e.clientX / innerWidth; my = e.clientY / innerHeight;
    if (stage === 'hero') { const t = toeAt(toComp(e)); hover = t; glc.style.cursor = 'pointer'; }
  };
  addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  addEventListener('pointermove', onMove, { passive: true });
  const onKey = (e) => {
    if (stage !== 'room' || e.code !== 'Space') return; e.preventDefault();
    if (e.type === 'keydown' && !e.repeat && jump === 'ready') { held = true; jump = 'crouch'; charge = 0; }
    if (e.type === 'keyup') onUp();
  };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);
  const landSound = (human) => {
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'lowpass'; f.frequency.value = human ? 260 : 700;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(human ? 0.5 : 0.006, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (human ? 0.35 : 0.06));
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 0.4);
    if (!human) return;
    const o = ac.createOscillator(), og = ac.createGain(); o.frequency.setValueAtTime(75, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.25);
    og.gain.setValueAtTime(0.7, t0); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32); o.connect(og); og.connect(ac.destination); o.start(t0); o.stop(t0 + 0.34);
    for (let i = 0; i < 3; i++) {   // the glass rattles
      const tt = t0 + 0.05 + i * 0.07, c = ac.createOscillator(), cg = ac.createGain(); c.frequency.value = 2900 + i * 230;
      cg.gain.setValueAtTime(0.04 / (i + 1), tt); cg.gain.exponentialRampToValueAtTime(0.0001, tt + 0.08); c.connect(cg); cg.connect(ac.destination); c.start(tt); c.stop(tt + 0.09);
    }
  };

  // painter's 3D: clip each face to the near plane, project, sort far to near
  const shadeOf = [1, 0.66, 0.82, 0.74, 0.9, 0.6];   // top, bottom, -x, +x, -z (toward you), +z
  const faces = (b) => {
    const [x0, x1, y0, y1, z0, z1] = b;
    return [
      [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0]],
      [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]],
      [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]],
    ];
  };

  let t0 = performance.now(), raf = 0, prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;

    if (stage === 'hero' || stage === 'dive') {
      const k = stage === 'dive' ? Math.min(1, (now - heroT) / 1100) : 0;
      const e = k * k * (3 - 2 * k);
      const ry = (mx - 0.5) * 30, rx = -(my - 0.5) * 22, bob = Math.sin(now / 800) * 6;
      crop.style.transformOrigin = `${DIVE_TO[0] * 100}% ${DIVE_TO[1] * 100}%`;
      crop.style.transform = `translateY(${bob * (1 - e)}px) rotateY(${ry * 0.6 * (1 - e)}deg) rotateX(${rx * 0.6 * (1 - e)}deg) scale(${1 + e * 4})`;
      tilt[0] += ((mx - 0.5) * 2 - tilt[0]) * Math.min(1, dt * 5); tilt[1] += ((my - 0.5) * 2 - tilt[1]) * Math.min(1, dt * 5);
      if (gl && pads) {
        drawComp(dt);
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, comp);
        const cw = Math.round(glc.clientWidth * dpr), ch = Math.round(glc.clientHeight * dpr);
        if (glc.width !== cw || glc.height !== ch) { glc.width = cw; glc.height = ch; }
        gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(prog); const a = gl.getAttribLocation(prog, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1i(ul.uImg, 0); gl.uniform2f(ul.uRes, cw, ch);
        gl.uniform2f(ul.uTilt, tilt[0] * (1 - e), tilt[1] * (1 - e)); gl.uniform2f(ul.uLight, -tilt[0] * 1.2, -tilt[1] * 1.2 + 0.3); gl.uniform1f(ul.uAsp, CW / CH);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      crop.style.opacity = String(1 - Math.max(0, e - 0.55) / 0.45);
      if (k >= 1) {
        stage = 'room'; t0 = now; hero.hidden = true; canvas.style.display = ''; resize(); sw.hidden = false; sec.classList.remove('organ-dark'); sec.classList.add('paw-lit');
        stepEl.textContent = 'Felis catus · up on a stool · hold, then let go';
      }
      raf = requestAnimationFrame(frame);
      return;
    }

    // ---- The room.
    const intro = Math.min(1, (now - t0) / 900);
    cat += (tCat - cat) * Math.min(1, dt * 6);
    const isCat = tCat > 0.5, eyeH = 0.22 + (1 - cat) * 1.38;
    // the jump
    if (jump === 'crouch') charge = Math.min(1, charge + dt * 1.4);
    if (jump === 'air') {
      body.vy -= 9.8 * dt; body.y += body.vy * dt; body.z = Math.min(4.2, body.z + body.vz * dt);
      if (body.y <= 0) {
        body.y = 0; jump = 'land'; landT = now; const human = !isCat;
        lastLoud = human ? 1 : 0.06; meter = lastLoud;
        dipV = human ? -0.2 : -1.1;     // she folds smoothly into the drop; you just hit it
        if (human) { dip = 0.32; shake = 1; glass.vy = 1.1; }
        rings.push({ z: body.z, t: now, loud: lastLoud });
        landSound(human);
      }
    }
    // legs taking the landing: a soft spring for her, a jolt for you
    dipV += (-dip * (isCat ? 70 : 140) - dipV * (isCat ? 14 : 9)) * dt; dip += dipV * dt;
    if (jump === 'crouch') dip += ((isCat ? 0.06 : 0.12) * charge - dip) * Math.min(1, dt * 10);
    shake *= Math.exp(-dt * 6); meter *= Math.exp(-dt * 1.2);
    glass.vy -= 9.8 * dt; glass.dy = Math.max(0, glass.dy + glass.vy * dt); if (glass.dy === 0) glass.vy = Math.max(0, glass.vy) * 0;
    if (jump === 'land' && now - landT > 2200 && !held) { jump = 'fade'; fadeT = now; }
    let fade = 0;
    if (jump === 'fade') {
      const k = (now - fadeT) / 700; fade = k < 0.5 ? k * 2 : (1 - k) * 2;
      if (k >= 0.5 && body.y === 0) { body = { y: STOOL, z: 0.14, vy: 0, vz: 0 }; dip = 0; dipV = 0; }
      if (k >= 1) { jump = 'ready'; fade = 0; }
    }

    // camera
    const yaw = (mx - 0.5) * 0.7, onStool = body.y > 0.01 || jump === 'ready' || jump === 'crouch';
    const pitch = (onStool ? 0.42 : 0.12) + (1 - cat) * 0.25 + (my - 0.5) * 0.35;
    const ex = Math.sin(now * 0.09) * shake * 0.03, ey = body.y + eyeH - dip + Math.sin(now * 0.11) * shake * 0.025, ez = body.z - 0.05;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const F = H * 0.85, cxs = W / 2, cys = H / 2;
    const toCam = ([px, py, pz]) => {
      const dx = px - ex, dy = py - ey, dz = pz - ez;
      const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy;
      return [x1, dy * cp + z1 * sp, z1 * cp - dy * sp];
    };
    const NEAR = 0.04;
    const polyCam = (pts) => {
      const c = pts.map(toCam), out = [];
      for (let i = 0; i < c.length; i++) {
        const a = c[i], b = c[(i + 1) % c.length];
        if (a[2] >= NEAR) out.push(a);
        if ((a[2] >= NEAR) !== (b[2] >= NEAR)) { const t = (NEAR - a[2]) / (b[2] - a[2]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]); }
      }
      return out;
    };
    const scr = (c) => [cxs + c[0] / c[2] * F, cys - c[1] / c[2] * F];
    const fillPoly = (pts, col, al = 1) => {
      const c = polyCam(pts); if (c.length < 3) return;
      x.globalAlpha = al * intro; x.fillStyle = col; x.beginPath();
      c.forEach((q, i) => { const s = scr(q); i ? x.lineTo(s[0], s[1]) : x.moveTo(s[0], s[1]); }); x.closePath(); x.fill();
    };
    const line3 = (a, b, col, w, al = 1) => {
      let A = toCam(a), B = toCam(b); if (A[2] < NEAR && B[2] < NEAR) return;
      if (A[2] < NEAR) { const t = (NEAR - A[2]) / (B[2] - A[2]); A = A.map((v, i) => v + (B[i] - v) * t); }
      if (B[2] < NEAR) { const t = (NEAR - B[2]) / (A[2] - B[2]); B = B.map((v, i) => v + (A[i] - v) * t); }
      const s1 = scr(A), s2 = scr(B); x.globalAlpha = al * intro; x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(s1[0], s1[1]); x.lineTo(s2[0], s2[1]); x.stroke();
    };
    const rgb = (c, k) => `rgb(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)})`;

    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.globalAlpha = 1; x.fillStyle = '#efe8dc'; x.fillRect(0, 0, W, H);
    const { x0, x1, z0, z1, h } = ROOM;
    // walls, ceiling, floor
    fillPoly([[x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1]], '#ece4d6');
    fillPoly([[x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0]], '#e2d8c7');
    fillPoly([[x1, 0, z0], [x1, h, z0], [x1, h, z1], [x1, 0, z1]], '#ddd2bf');
    fillPoly([[x0, h, z0], [x0, h, z1], [x1, h, z1], [x1, h, z0]], '#f4efe6');
    fillPoly([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], '#c89f74');
    // the window and the sunlight it throws on the floor
    fillPoly([[-1.1, 1.0, z1 - 0.01], [0.9, 1.0, z1 - 0.01], [0.9, 2.3, z1 - 0.01], [-1.1, 2.3, z1 - 0.01]], '#fffbea');
    line3([-0.1, 1.0, z1 - 0.02], [-0.1, 2.3, z1 - 0.02], '#cfc3ad', 3); line3([-1.1, 1.65, z1 - 0.02], [0.9, 1.65, z1 - 0.02], '#cfc3ad', 3);
    fillPoly([[-1.4, 0.002, 2.2], [0.6, 0.002, 2.2], [0.9, 0.002, 4.6], [-1.1, 0.002, 4.6]], '#f6d9a8', 0.45);
    // floorboards
    for (let bx = x0; bx <= x1; bx += 0.2) line3([bx, 0.001, z0], [bx, 0.001, z1], 'rgba(120,80,45,1)', 1, 0.25);
    // a rug
    fillPoly([[-1.3, 0.003, 1.2], [1.0, 0.003, 1.2], [1.0, 0.003, 2.6], [-1.3, 0.003, 2.6]], '#b8645a', 0.85);
    // the sound of the landing, spreading over the floor
    for (let i = rings.length - 1; i >= 0; i--) {
      const r = rings[i], age = (now - r.t) / 1000, life = 0.5 + r.loud * 1.8;
      if (age > life) { rings.splice(i, 1); continue; }
      for (let k = 0; k < (r.loud > 0.5 ? 3 : 1); k++) {
        const rad = age * (r.loud > 0.5 ? 2.2 : 0.35) - k * 0.25; if (rad <= 0) continue;
        const pts = []; for (let a = 0; a <= 48; a++) { const an = a / 48 * Math.PI * 2; pts.push([Math.cos(an) * rad, 0.004, r.z + Math.sin(an) * rad]); }
        for (let a = 0; a < 48; a++) line3(pts[a], pts[a + 1], r.loud > 0.5 ? '#FF48A8' : '#8a6a52', r.loud > 0.5 ? 3 : 1.2, (1 - age / life) * (r.loud > 0.5 ? 0.9 : 0.6));
      }
    }
    // furniture, far to near
    const list = [];
    for (const o of objs) {
      const b = o === glass ? [glass.b[0], glass.b[1], glass.b[2] + glass.dy, glass.b[3] + glass.dy, glass.b[4], glass.b[5]] : o.b;
      const fs = faces(b);
      fs.forEach((f, i) => { const cz = f.reduce((s, p) => s + toCam(p)[2], 0) / 4; list.push({ f, cz, col: rgb(o.c, shadeOf[i]), al: o === glass ? 0.75 : 1 }); });
    }
    list.sort((a, b) => b.cz - a.cz);
    for (const q of list) fillPoly(q.f, q.col, q.al);

    // her front paws at the bottom of the view: they reach out in the air and squash softly on landing
    if (cat > 0.5) {
      const air = jump === 'air' ? 1 : 0, sq = Math.max(0, dip) * 6;
      for (const s of [-1, 1]) {
        const px = W / 2 + s * W * 0.11, py = H * (1.04 - air * 0.07), rw = W * 0.055, rh = rw * (0.75 - Math.min(0.25, sq * 0.2));
        x.globalAlpha = intro; x.fillStyle = '#f7f3ee'; x.beginPath(); x.ellipse(px, py, rw * (1 + Math.min(0.15, sq * 0.1)), rh, 0, 0, 7); x.fill();
        x.fillStyle = '#f0a6ae';
        for (const [u, v, r] of [[-0.55, -0.45, 0.17], [-0.2, -0.65, 0.17], [0.2, -0.65, 0.17], [0.55, -0.45, 0.17]]) { x.beginPath(); x.ellipse(px + u * rw, py + v * rh, r * rw, r * rh * 1.1, 0, 0, 7); x.fill(); }
      }
    }
    // the moment of landing: how loud it was
    x.textAlign = 'center';
    if (jump === 'land' || jump === 'fade') {
      const age = (now - landT) / 1000, al = Math.max(0, 1 - age / 2.2) * intro;
      x.globalAlpha = al; x.fillStyle = isCat ? '#6b5a4a' : '#FF48A8';
      x.font = `${isCat ? 22 : 64}px "IBM Plex Mono", monospace`;
      x.fillText(isCat ? '…pat' : 'THUD', W / 2, H * 0.42);
    }
    // top: why it's quiet; a meter; bottom: how to look after them
    x.globalAlpha = intro; x.fillStyle = '#2a2622'; x.font = '12px "IBM Plex Mono", monospace';
    x.fillText(isCat ? 'HER TOE BEANS ARE THICK, SPRINGY FAT · THEY SOAK UP THE LANDING · ALMOST NO SOUND' : 'YOUR HEELS HIT THE FLOOR · ALL OF IT GOES INTO THE SOUND', W / 2, 40);
    const mw = 180, m0 = W / 2 - mw / 2;
    x.globalAlpha = intro * 0.18; x.fillRect(m0, 54, mw, 4);
    x.globalAlpha = intro; x.fillStyle = meter > 0.5 ? '#FF48A8' : '#2a2622'; x.fillRect(m0, 54, mw * Math.min(1, meter), 4);
    x.font = '10px "IBM Plex Mono", monospace'; x.fillStyle = '#2a2622'; x.globalAlpha = intro * 0.7;
    if (jump === 'ready') x.fillText('HOLD TO CROUCH · LET GO TO JUMP', W / 2, H * 0.5);
    {
      const t = 'CARE · KEEP THE PADS FROM DRYING OUT · WIPE BETWEEN THE TOES · TRIM THE CLAWS';
      x.font = '10.5px "IBM Plex Mono", monospace'; const tw = x.measureText(t).width + 36, ty = H - 84;
      x.globalAlpha = intro * 0.92; x.fillStyle = '#f7f2ea'; x.beginPath(); if (x.roundRect) x.roundRect(W / 2 - tw / 2, ty - 17, tw, 28, 14); else x.rect(W / 2 - tw / 2, ty - 17, tw, 28); x.fill();
      x.globalAlpha = intro; x.fillStyle = '#2a2622'; x.fillText(t, W / 2, ty + 1);
    }
    if (fade > 0) { x.globalAlpha = fade; x.fillStyle = '#efe8dc'; x.fillRect(0, 0, W, H); }
    if (intro < 1) { x.globalAlpha = 1 - intro; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
    x.globalAlpha = 1; x.textAlign = 'left';
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp); removeEventListener('pointermove', onMove);
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
    document.documentElement.classList.remove('organ-on');
  };
}
