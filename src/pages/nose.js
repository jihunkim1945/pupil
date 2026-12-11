// Nose — first just her nose: a photograph given depth, breathing, the nostrils flaring now and then.
// Click it and you're drawn in through a nostril; from there the air is full of smells, drawn as
// smoke, each its own colour. Your pointer is her nose: bring it into a plume and she sniffs, and
// what it is comes up. Switch to "Human" and almost all of it is gone.
//  · a cat's nose has ~200 million scent receptors against our ~5 million
//  · press and hold: the flehmen response — mouth a little open, air drawn over the vomeronasal
//    organ in the roof of the mouth, and a layer we have no sense for at all appears: pheromones.
import * as song from '../organs/song.js';
import { careNote } from '../features/care.js';

const PHOTO = { src: 'assets/nose/nose.jpg', w: 600, h: 400 };
// In the photo (fractions of the image): the nose leather, the two nostrils.
const PAD = [0.5, 0.33], NL = [0.375, 0.44], NR = [0.655, 0.43];

const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;

// The nose photo with a depth guess (the leather nearest, nostrils falling in, the muzzle around
// it), filling the screen and shifting as you move. uBreath flares the nostrils.
const NOSE_FS = `precision highp float; varying vec2 vUv;
uniform sampler2D uImg; uniform vec2 uRes, uTilt, uFocus, uPad, uNL, uNR; uniform float uAspect, uZoom, uFade, uBreath;
float depth(vec2 u){
  vec2 a = vec2(uAspect, 1.0);
  float pad = exp(-dot((u - uPad) * a * vec2(1.0, 1.3), (u - uPad) * a * vec2(1.0, 1.3)) / 0.05);
  float bridge = exp(-pow((u.x - 0.5) * uAspect / 0.08, 2.0)) * smoothstep(0.95, 0.4, u.y) * 0.5;
  float holes = exp(-dot((u - uNL) * a, (u - uNL) * a) / 0.004) + exp(-dot((u - uNR) * a, (u - uNR) * a) / 0.004);
  return 0.3 + 0.55 * max(pad, bridge) - 0.35 * holes;
}
vec2 flare(vec2 u, vec2 n){
  vec2 d = (u - n) * vec2(uAspect, 1.0);
  return n + (u - n) * (1.0 - uBreath * 0.16 * exp(-dot(d, d) / 0.012));
}
void main(){
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  float sa = uRes.x / uRes.y;
  vec2 sp = (p - 0.5) * vec2(sa, 1.0);
  float cover = max(1.0, sa / uAspect) * 1.07;
  vec2 c = mix(vec2(0.5, 0.45), uFocus, 1.0 - 1.0 / uZoom);
  vec2 u = c + sp / cover * vec2(1.0 / uAspect, 1.0) / uZoom;
  u = flare(flare(u, uNL), uNR);
  vec2 u1 = u - uTilt * (depth(u) - 0.5) * 0.04;
  u1 = u - uTilt * (depth(u1) - 0.5) * 0.04;
  vec3 col = texture2D(uImg, clamp(u1, 0.001, 0.999)).rgb;
  float e = 0.004, gx = depth(u1 + vec2(e, 0.0)) - depth(u1 - vec2(e, 0.0)), gy = depth(u1 + vec2(0.0, e)) - depth(u1 - vec2(0.0, e));
  col *= 1.0 + clamp(dot(vec2(-gx, -gy) * 4.0, uTilt), -0.08, 0.1);
  vec3 paper = vec3(0.89, 0.85, 0.79);
  gl_FragColor = vec4(mix(col, paper, uFade), 1.0);
}`;

// The air, full of smells, in depth: a room of linen running off into a haze, and each smell a
// plume of smoke that starts far away and comes curling toward you, folding as it goes. Drawn as
// many thin slices through the air, back to front, so the smoke has real perspective.
const N_SRC = 6, K = 40, ZMIN = 1.1, ZMAX = 19, FOC = 1.5, ZN = 2.2;
const sliceZ = (k) => ZMIN * Math.pow(ZMAX / ZMIN, 1 - k / (K - 1));
const SMOKE_FS = `precision highp float;
uniform vec2 uRes, uNose; uniform float uT, uFle, uIntro;
uniform vec4 uS[${N_SRC}];     // start x, y, z, seed
uniform vec4 uE[${N_SRC}];     // end x, y (at the near plane), strength, pull toward her nose
uniform vec3 uCol[${N_SRC}];
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  vec2 fc = gl_FragCoord.xy;
  vec2 s = (fc - 0.5 * uRes) / uRes.y;                 // screen, y up, height units
  float t = uT * (1.0 - uFle * 0.55);
  // the room: a linen floor running away to a haze
  vec3 haze = vec3(0.93, 0.9, 0.85);
  vec3 col = mix(haze, vec3(0.9, 0.86, 0.8), smoothstep(0.0, 0.5, s.y));
  float floorZ = s.y < -0.001 ? -FLOORH * ${FOC.toFixed(2)} / s.y : 1e5;
  if (s.y < -0.001) {
    vec2 w = vec2(s.x * floorZ / ${FOC.toFixed(2)}, floorZ);
    float fade = exp(-floorZ * 0.25);
    float weave = (sin(w.x * 70.0) * sin(w.y * 70.0)) * 0.025 * fade + (n(w * vec2(3.0, 40.0)) - 0.5) * 0.04 * fade + (n(w * 2.0) - 0.5) * 0.04;
    // boards running off to the vanishing point, seams across them
    float pw = floorZ / ${FOC.toFixed(2)} / uRes.y, pz = floorZ * floorZ / (${FOC.toFixed(2)} * uRes.y);
    float seam = 1.0 - smoothstep(0.0, pw * 1.6, abs(fract(w.x * 1.4 + 0.5) - 0.5) / 1.4);
    float cross = (1.0 - smoothstep(0.0, pz * 1.6, abs(fract(w.y * 0.7 + 0.5) - 0.5) / 0.7)) * (1.0 - smoothstep(4.0, 12.0, floorZ));
    vec3 fl = vec3(0.86, 0.81, 0.74) + weave - (seam * 0.09 + cross * 0.05) * exp(-floorZ * 0.06);
    col = mix(fl, haze, smoothstep(2.0, 24.0, floorZ));
  }
  col = mix(col, col * vec3(1.0, 0.96, 0.98) + vec3(0.04, 0.0, 0.03), uFle * 0.6);
  gl_FragColor = vec4(col, 1.0);
}`.replace(/FLOORH/g, '1.0');

// The smoke itself: thousands of soft grains, each riding its smell's plume from far away toward
// her, scattered around the plume's core and swirling as they come. Sized and faded by distance.
const N_PER = 7000;
const PART_VS = `precision highp float;
attribute vec4 aA;   // plume, phase, r1, r2
attribute vec4 aB;   // r3, r4, r5, r6
uniform vec4 uS[${N_SRC}], uE[${N_SRC}]; uniform vec3 uCol[${N_SRC}];
uniform vec2 uRes, uNose; uniform float uT, uIntro, uFle;
varying vec4 vC;
void main(){
  int i = int(aA.x + 0.5);
  vec4 S = uS[i], E = uE[i]; vec3 C = uCol[i];
  float t = uT * (1.0 - uFle * 0.55);
  float total = S.z - ${ZN.toFixed(2)}, span = total + 0.9;
  float along = mod(t * 0.5 * (0.75 + aB.x * 0.5) + aA.y * span, span);
  float z = S.z - along;
  vec2 c = mix(S.xy, E.xy, along / total);
  float amp = 0.1 + along * 0.05;
  c += amp * vec2(sin(along * 0.9 - t * 0.7 + S.w) * 0.6 + sin(along * 2.3 - t * 1.3 + S.w * 1.7) * 0.3,
                  sin(along * 0.7 - t * 0.6 + S.w * 2.3) * 0.5 + sin(along * 1.9 - t * 1.1 + S.w * 0.7) * 0.3);
  c = mix(c, uNose, E.w * smoothstep(${(ZN + 3).toFixed(1)}, ${ZN.toFixed(1)}, z));
  float wd = 0.05 + along * 0.014;
  float rr = sqrt(-2.0 * log(max(aA.z, 0.002))) * 0.6 * (aB.w < 0.3 ? 2.6 : 1.0);   // a core, and strays drifting off
  float th = aA.w * 6.2832 + along * (aB.y - 0.5) * 3.0 + t * 0.3 * (aB.z - 0.5);
  vec2 off = vec2(cos(th), sin(th)) * rr * wd;
  off += vec2(sin(along * 3.1 + aB.w * 6.2832 - t), cos(along * 2.7 + aB.z * 6.2832 - t * 0.8)) * wd * (0.5 + along * 0.06);
  vec3 P = vec3(c + off, z);
  P.y = max(P.y, -0.99);
  vec2 sc = P.xy * ${FOC.toFixed(2)} / P.z;
  gl_Position = vec4(sc.x / (0.5 * uRes.x / uRes.y), sc.y / 0.5, 0.0, 1.0);
  float big = step(0.72, aB.y);
  gl_PointSize = clamp(mix(0.010, 0.05, big) * ${FOC.toFixed(2)} / z * uRes.y, 1.2, 80.0);
  float fog = smoothstep(3.0, ${ZMAX.toFixed(1)}, z);
  float front = uIntro * (total + 3.0);
  float env = smoothstep(0.0, 0.6, along) * smoothstep(front, front - 1.5, along) * smoothstep(${ZMIN.toFixed(2)}, ${(ZN + 0.3).toFixed(2)}, z) * smoothstep(span, span - 0.9, along) * E.z;
  float a = env * mix(0.85, 0.16, big) * (1.0 - fog * 0.4);
  vC = vec4(mix(mix(C * 0.88, vec3(1.0), 0.15 * aB.z), vec3(0.93, 0.9, 0.85), fog * 0.3), a);
  if (a < 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const PART_FS = `precision mediump float; varying vec4 vC;
void main(){ vec2 d = gl_PointCoord - 0.5; float r2 = dot(d, d) * 4.0; if (r2 > 1.0) discard; gl_FragColor = vec4(vC.rgb, vC.a * exp(-r2 * 3.0)); }`;

// The smells. S: where it starts, far off (x, y, depth; the floor is y = -1). E: where it reaches,
// near her (x, y). human: how much of it we'd notice. Colours: muted riso inks, smoke-pale.
const SMELLS = [
  { id: 'tuna', name: 'TUNA', chem: 'trimethylamine', S: [-3.2, -0.95, 15], E: [-0.75, -0.45], col: [0.96, 0.58, 0.2], human: 0.6 },
  { id: 'catnip', name: 'CATNIP', chem: 'nepetalactone', S: [3.4, -0.95, 12], E: [0.8, -0.4], col: [0.42, 0.74, 0.22], human: 0.04 },
  { id: 'mouse', name: 'MOUSE · passed an hour ago', chem: 'urinary proteins', S: [-1.2, -0.97, 18], E: [-0.15, -0.72], col: [0.32, 0.48, 0.92], human: 0 },
  { id: 'cat', name: 'ANOTHER CAT', chem: 'felinine', S: [4.5, 0.4, 10], E: [0.75, 0.25], col: [0.93, 0.32, 0.58], human: 0.03 },
  { id: 'you', name: 'YOU', chem: 'your hand, your soap', S: [-2.4, 2.2, 9], E: [-0.6, 0.38], col: [1.0, 0.99, 0.96], human: 0.45 },
  { id: 'phero', name: 'FACIAL PHEROMONE', chem: 'F3 · vomeronasal', S: [0.6, -0.9, 17], E: [0.05, -0.15], col: [0.58, 0.32, 0.9], human: 0, fle: true },
];

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-nose" aria-label="A cat's nose. Click it to go in and smell as she does; move your pointer to sniff; press and hold for the flehmen response.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <canvas class="organ-ear3d"></canvas>
    <canvas class="organ-smoke" hidden></canvas>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>03 Nose</span><span class="organ-step">Felis catus · nose</span></p>
    <div class="organ-switch" role="group" aria-label="Whose nose" hidden>
      <button type="button" data-m="human">Human</button><button type="button" data-m="cat" aria-pressed="true">Cat</button>
    </div>
    <p class="organ-found" aria-live="polite"></p>
  </section>`;
  const care = careNote(main, 'nose');
  const sec = main.querySelector('.organ-nose'), canvas = main.querySelector('.organ-canvas'), x = canvas.getContext('2d');
  const photoC = main.querySelector('.organ-ear3d'), smokeC = main.querySelector('.organ-smoke');
  const found = main.querySelector('.organ-found'), stepEl = main.querySelector('.organ-step'), sw = main.querySelector('.organ-switch');
  const INK = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#121316';

  let cat = 0, tCat = 1;
  const setMode = (m) => { tCat = m === 'cat' ? 1 : 0; for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === m)); };
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setMode(b.dataset.m); }));

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    photoC.width = Math.round(W * dpr); photoC.height = Math.round(H * dpr);
    smokeC.width = Math.round(W * Math.min(1.5, dpr)); smokeC.height = Math.round(H * Math.min(1.5, dpr));   // smoke is soft: render it smaller
  };
  resize(); addEventListener('resize', resize);

  // ---- WebGL: the photo, then the smoke.
  const mk = (cv, fs) => {
    const gl = cv.getContext('webgl', { antialias: false });
    if (!gl) return null;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, QUAD_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
    const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = {}; const u = (nm) => (loc[nm] ??= gl.getUniformLocation(pr, nm));
    const draw = () => {
      gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
      const a = gl.getAttribLocation(pr, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    return { gl, pr, u, draw };
  };
  const ph = mk(photoC, NOSE_FS), sm = mk(smokeC, SMOKE_FS);
  let pt = null;
  if (sm) {
    const { gl } = sm;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, PART_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, PART_FS)); gl.linkProgram(pr);
    const n = N_SRC * N_PER, A = new Float32Array(n * 4), B = new Float32Array(n * 4);
    for (let j = 0; j < n; j++) {
      A[j * 4] = Math.floor(j / N_PER); A[j * 4 + 1] = Math.random(); A[j * 4 + 2] = Math.random(); A[j * 4 + 3] = Math.random();
      for (let q = 0; q < 4; q++) B[j * 4 + q] = Math.random();
    }
    const ba = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ba); gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW);
    const bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferData(gl.ARRAY_BUFFER, B, gl.STATIC_DRAW);
    const loc = {}; const u = (nm) => (loc[nm] ??= gl.getUniformLocation(pr, nm));
    const la = gl.getAttribLocation(pr, 'aA'), lb = gl.getAttribLocation(pr, 'aB');
    pt = { pr, u, draw: () => {
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, ba); gl.enableVertexAttribArray(la); gl.vertexAttribPointer(la, 4, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.enableVertexAttribArray(lb); gl.vertexAttribPointer(lb, 4, gl.FLOAT, false, 0, 0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.disable(gl.BLEND); gl.disableVertexAttribArray(lb);
    } };
  }
  if (ph) {
    const { gl } = ph, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([236, 229, 219, 255]));
    const im = new Image(); im.src = PHOTO.src;
    im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); };
  }

  // ---- Sound: a sniff is two quick breaths of filtered noise.
  const ac = song.context();
  const noise = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const sniff = (n = 2, vol = 0.22) => {
    if (ac.state !== 'running') return;
    for (let i = 0; i < n; i++) {
      const t0 = ac.currentTime + i * 0.13, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noise; f.type = 'bandpass'; f.frequency.value = 1900 + Math.random() * 500; f.Q.value = 0.9;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 0.12);
    }
  };

  // ---- Stage: 'nose' (the photo) → 'dive' (in through a nostril) → 'air' (smelling).
  let stage = 'nose', dive = 0, mx = 0.5, my = 0.5, breath = 0, nextBreath = performance.now() + 1400;
  const tilt = [0, 0];
  const overNose = (cx, cy) => {
    const r = canvas.getBoundingClientRect(), px = (cx - r.left) / W, py = (cy - r.top) / H;
    return Math.abs(px - 0.5) < 0.3 && py > 0.1 && py < 0.85;
  };
  const onClick = (e) => {
    if (stage !== 'nose' || !overNose(e.clientX, e.clientY)) return;
    stage = 'dive'; sec.classList.remove('over-ear'); sniff(3, 0.3);
  };
  canvas.addEventListener('click', onClick);

  // Her nose in the air = your pointer. Held down = flehmen.
  const nose = [0.5, 0.5], noseT = [0.5, 0.5];
  let moved = 0, held = false, heldT = 0, fle = 0;
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) / W; my = (e.clientY - r.top) / H;
    noseT[0] = (e.clientX - r.left) / H; noseT[1] = (e.clientY - r.top) / H;
    moved = 1;
    sec.classList.toggle('over-ear', stage === 'nose' && overNose(e.clientX, e.clientY));
  };
  addEventListener('pointermove', onMove, { passive: true });
  const onDown = (e) => { if (stage === 'air' && !e.target.closest?.('button, a')) { held = true; heldT = 0; } song.context().resume?.(); };
  const onUp = () => { held = false; };
  addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);

  // Where a plume is as it reaches her (the near plane), and how strongly she'd smell it at the
  // nose — the same path the shader draws, without the fine folds.
  const endAt = (sm, i, t) => [sm.E[0] + Math.sin(t * 0.17 + i * 2.1) * 0.12, sm.E[1] + Math.sin(t * 0.13 + i * 1.3) * 0.06];
  const nearAt = (sm, i, t) => {
    const along = sm.S[2] - ZN, e = endAt(sm, i, t), amp = 0.1 + along * 0.05, sw = sm.S[2] * 0 + i * 13.7 + 2.1;
    return [e[0] + amp * (Math.sin(along * 0.9 - t * 0.7 + sw) * 0.6 + Math.sin(along * 2.3 - t * 1.3 + sw * 1.7) * 0.3),
            e[1] + amp * (Math.sin(along * 0.7 - t * 0.6 + sw * 2.3) * 0.5 + Math.sin(along * 1.9 - t * 1.1 + sw * 0.7) * 0.3), 0.06 + along * 0.012];
  };
  // the pointer, as a point in the air at the near plane
  const noseWorld = () => [(nose[0] - W / H / 2) * ZN / FOC, (0.5 - nose[1]) * ZN / FOC];
  const caught = new Set();
  let showing = null, showT = 0, sniffing = null, sniffT = 0, nextSniff = 0;
  const label = { a: 0 };

  let t0 = performance.now(), raf = 0, prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;

    // ---- The photo; then in through the nostril.
    if (stage !== 'air') {
      if (now > nextBreath) { breath = 1; nextBreath = now + 1800 + Math.random() * 2600; if (stage === 'nose' && moved) sniff(2, 0.08); }
      breath *= Math.exp(-dt * 5);
      const tx = stage === 'dive' ? 0 : (mx - 0.5) * 2, ty = stage === 'dive' ? 0 : (my - 0.5) * 2;
      tilt[0] += (tx - tilt[0]) * Math.min(1, dt * 5); tilt[1] += (ty - tilt[1]) * Math.min(1, dt * 5);
      if (stage === 'dive') dive = Math.min(1, dive + dt / 1.5);
      const k = dive * dive * (3 - 2 * dive);
      if (ph) {
        const { gl, u } = ph; gl.useProgram(ph.pr);
        gl.uniform1i(u('uImg'), 0);
        gl.uniform2f(u('uRes'), photoC.width, photoC.height); gl.uniform2f(u('uTilt'), tilt[0], tilt[1]);
        gl.uniform1f(u('uAspect'), PHOTO.w / PHOTO.h); gl.uniform1f(u('uZoom'), 1 + k * 4.5); gl.uniform2f(u('uFocus'), NL[0], NL[1]);
        gl.uniform2f(u('uPad'), PAD[0], PAD[1]); gl.uniform2f(u('uNL'), NL[0], NL[1]); gl.uniform2f(u('uNR'), NR[0], NR[1]);
        gl.uniform1f(u('uBreath'), Math.max(breath, k));
        gl.uniform1f(u('uFade'), Math.max(0, k - 0.4) / 0.6);
        ph.draw();
      }
      if (dive >= 1) {
        stage = 'air'; t0 = now; photoC.hidden = true; smokeC.hidden = false; sw.hidden = false; care.hidden = false;
        stepEl.textContent = 'Felis catus · smell';
        nose[0] = noseT[0] = W / H / 2; nose[1] = noseT[1] = 0.55;
      }
      raf = requestAnimationFrame(frame);
      return;
    }

    // ---- The air.
    const intro = Math.min(1, (now - t0) / 3200);
    cat += (tCat - cat) * Math.min(1, dt * 4);
    nose[0] += (noseT[0] - nose[0]) * Math.min(1, dt * 10); nose[1] += (noseT[1] - nose[1]) * Math.min(1, dt * 10);
    if (held) heldT += dt;
    const tFle = held && heldT > 0.45 && cat > 0.5 ? 1 : 0;
    fle += (tFle - fle) * Math.min(1, dt * (tFle ? 1.6 : 3));
    if (now - t0 > 5000 && stepEl.dataset.hint !== '1') { stepEl.dataset.hint = '1'; stepEl.textContent = 'Felis catus · smell · press and hold'; }

    const ft = (now - t0) / 1000 + 20;
    // which smell is she in?
    let best = null, bestV = 0;
    for (const s of SMELLS) {
      const vis = s.fle ? fle : (s.human + (1 - s.human) * cat);
      const i = SMELLS.indexOf(s), c = nearAt(s, i, ft), nw = noseWorld();
      const v = Math.exp(-((c[0] - nw[0]) ** 2 + (c[1] - nw[1]) ** 2) / (c[2] * c[2] * 2.2)) * vis;
      if (v > bestV) { bestV = v; best = s; }
    }
    const inPlume = bestV > 0.22 ? best : null;
    if (inPlume && inPlume === sniffing) sniffT += dt; else { sniffing = inPlume; sniffT = 0; }
    if (sniffing && now > nextSniff) { sniff(2, 0.06 + 0.12 * bestV); nextSniff = now + 650; }
    if (sniffing && sniffT > 0.5) {
      if (!caught.has(sniffing.id)) { caught.add(sniffing.id); found.textContent = `${caught.size} / ${SMELLS.length}`; sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash'); }
      showing = sniffing; showT = now;
    }
    label.a += ((showing && now - showT < 1400 ? 1 : 0) - label.a) * Math.min(1, dt * 6);
    const pull = 0.25 + (sniffing ? 0.75 : 0) + Math.sin(now / 420) * 0.15;

    if (sm) {
      const { gl, u } = sm; gl.useProgram(sm.pr);
      const S = [], E = [], col = [], nw = noseWorld();
      SMELLS.forEach((s, i) => {
        const vis = s.fle ? fle : (s.human + (1 - s.human) * cat);
        const e = endAt(s, i, ft), c = nearAt(s, i, ft);
        const prox = Math.exp(-((c[0] - nw[0]) ** 2 + (c[1] - nw[1]) ** 2) / 0.35);
        S.push(s.S[0], s.S[1], s.S[2], i * 13.7 + 2.1);
        E.push(e[0], e[1], vis * (s.fle ? 1.3 : 1), Math.min(0.85, prox * pull));
        col.push(...s.col);
      });
      gl.uniform4fv(u('uS'), S); gl.uniform4fv(u('uE'), E); gl.uniform3fv(u('uCol'), col);
      gl.uniform2f(u('uRes'), smokeC.width, smokeC.height); gl.uniform2f(u('uNose'), nw[0], nw[1]);
      gl.uniform1f(u('uT'), ft); gl.uniform1f(u('uFle'), fle); gl.uniform1f(u('uIntro'), intro);
      sm.draw();
      if (pt) {
        const v = pt.u; gl.useProgram(pt.pr);
        gl.uniform4fv(v('uS'), S); gl.uniform4fv(v('uE'), E); gl.uniform3fv(v('uCol'), col);
        gl.uniform2f(v('uRes'), smokeC.width, smokeC.height); gl.uniform2f(v('uNose'), nw[0], nw[1]);
        gl.uniform1f(v('uT'), ft); gl.uniform1f(v('uFle'), fle); gl.uniform1f(v('uIntro'), intro);
        pt.draw();
      }
    }

    // overlay: her nose, and what she's smelling
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    const nx = nose[0] * H, ny = nose[1] * H;
    x.globalAlpha = intro; x.fillStyle = INK; x.strokeStyle = INK;
    const sniffK = sniffing ? 1 + Math.max(0, Math.sin(now / 65)) * 0.12 : 1;
    x.save(); x.translate(nx, ny); x.scale(sniffK, sniffK);
    x.beginPath(); x.moveTo(-9, -5); x.quadraticCurveTo(0, -9, 9, -5); x.quadraticCurveTo(7, 1, 0, 6); x.quadraticCurveTo(-7, 1, -9, -5); x.closePath(); x.fill();
    x.restore();
    if (showing && label.a > 0.01) {
      x.globalAlpha = label.a * intro; x.textAlign = 'left';
      x.fillStyle = `rgb(${showing.col.map((c) => Math.round(c * 200)).join(',')})`;
      x.beginPath(); x.arc(nx + 22, ny - 18, 4, 0, 7); x.fill();
      x.fillStyle = INK; x.font = '11px "IBM Plex Mono", monospace';
      x.fillText(showing.name, nx + 32, ny - 14);
      x.globalAlpha *= 0.6; x.fillText(showing.chem, nx + 32, ny + 1);
    }
    if (fle > 0.05) {
      x.globalAlpha = fle * intro; x.fillStyle = INK; x.font = '10.5px "IBM Plex Mono", monospace'; x.textAlign = 'center';
      x.fillText('FLEHMEN · vomeronasal organ', W / 2, 46);
    }
    // the way in: the inside of the nose, folding away as you arrive (the turbinates)
    if (intro < 1) {
      x.globalAlpha = (1 - intro) * 0.7; x.strokeStyle = 'rgb(200,120,130)'; x.lineWidth = 1;
      const cx = W / 2, cy = H / 2;
      for (let l = 0; l < 14; l++) {
        const s = (0.05 + l * 0.07) * Math.max(W, H) * (0.4 + intro * 1.6);
        x.beginPath();
        for (let th = 0; th <= Math.PI * 2 + 0.05; th += 0.05) {
          const wob = 1 + 0.12 * Math.sin(th * 5 + l + intro * 4) + 0.05 * Math.sin(th * 11 - l);
          const px = cx + Math.cos(th) * s * wob * 1.3, py = cy + Math.sin(th) * s * wob;
          th === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
        }
        x.stroke();
      }
    }
    x.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    document.documentElement.classList.remove('organ-on');
  };
}
