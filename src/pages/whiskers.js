// Whiskers — first her face in the dark, whiskers catching the light, twitching as you move. Click
// and you go in: now it's pitch dark, and your pointer is her face. You can't see a thing, but her
// whiskers can:
//  · each whisker sits in a follicle packed with nerve endings — a touch at the tip is felt at the root
//  · they reach about as wide as her body, so she knows what she'll fit through
//  · they feel moving air too: a mouse moving nearby stirs them before they ever touch it
//  · up close (closer than her eyes can focus) they swing forward around her prey
// Everything a whisker brushes leaves a mark, so a map of the dark room builds up as you feel your
// way around. Switch to "Human": no whiskers, nothing.
import * as song from '../organs/song.js';
import { careNote } from '../features/care.js';

const PHOTO = { src: 'assets/whisker/whisker-side.jpg', w: 426, h: 757 };
const ROOTS = [0.6, 0.56];   // where the whiskers grow, in the photo

const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
// The photo on black: bright whiskers and fur a touch nearer than the dark; the whiskers on the
// left sway in a wave that runs out along them.
const PHOTO_FS = `precision highp float; varying vec2 vUv;
uniform sampler2D uImg; uniform vec2 uRes, uTilt, uFocus; uniform float uAspect, uZoom, uFade, uT, uTwitch;
float lum(vec2 u){ vec3 c = texture2D(uImg, u).rgb; return dot(c, vec3(0.33)); }
void main(){
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 sp = (p - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  vec2 c = mix(vec2(0.5, 0.5), uFocus, 1.0 - 1.0 / uZoom);
  vec2 u = c + sp * 1.02 * vec2(1.0 / uAspect, 1.0) / uZoom;
  // whisker sway: strongest out at the tips (left), none at the face
  float wo = smoothstep(0.62, 0.0, u.x) * smoothstep(0.35, 0.6, u.y);
  u.y += wo * (sin(u.x * 9.0 - uT * 2.2) * 0.006 + sin(uT * 31.0 + u.x * 20.0) * uTwitch * 0.01);
  vec2 u1 = u - uTilt * (lum(u) - 0.3) * 0.03;
  vec3 col = texture2D(uImg, u1).rgb;
  float inb = step(0.0, u1.x) * step(u1.x, 1.0) * step(0.0, u1.y) * step(u1.y, 1.0);
  float vig = smoothstep(0.0, 0.06, u1.x) * smoothstep(0.0, 0.06, 1.0 - u1.x) * smoothstep(0.0, 0.05, u1.y) * smoothstep(0.0, 0.05, 1.0 - u1.y);
  gl_FragColor = vec4(col * inb * vig * (1.0 - uFade), 1.0);
}`;

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-whiskers organ-dark" aria-label="A cat's whiskers. Click to go in: in the dark, move your pointer to feel your way around with her whiskers.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <canvas class="organ-ear3d"></canvas>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>07 Whiskers</span><span class="organ-step">Felis catus · vibrissae</span></p>
    <div class="organ-switch" role="group" aria-label="Whose face" hidden>
      <button type="button" data-m="human">Human</button><button type="button" data-m="cat" aria-pressed="true">Cat</button>
    </div>
    <p class="organ-found" aria-live="polite"></p>
  </section>`;
  const care = careNote(main, 'whiskers');
  const sec = main.querySelector('.organ-whiskers'), canvas = main.querySelector('.organ-canvas'), x = canvas.getContext('2d');
  const photoC = main.querySelector('.organ-ear3d');
  const found = main.querySelector('.organ-found'), stepEl = main.querySelector('.organ-step'), sw = main.querySelector('.organ-switch');

  let cat = 1, tCat = 1;
  const setMode = (m) => { tCat = m === 'cat' ? 1 : 0; for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === m)); };
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setMode(b.dataset.m); }));

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    photoC.width = Math.round(W * dpr); photoC.height = Math.round(H * dpr);
  };

  // ---- The photo.
  const gl = photoC.getContext('webgl', { antialias: false });
  let prog = null, qb = null; const loc = {};
  if (gl) {
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, QUAD_VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, PHOTO_FS)); gl.linkProgram(prog);
    qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    const im = new Image(); im.src = PHOTO.src;
    im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); };
  }
  const u = (nm) => (loc[nm] ??= gl.getUniformLocation(prog, nm));

  resize(); addEventListener('resize', resize);

  // ---- The dark room, first person, at cat height. Metres; x right, z ahead, y up.
  // Everything is a cloud of points on its surfaces, all invisible until something lights them: a
  // whisker touching sends a ripple out from the touch, over the thing and the floor around it, and
  // what it passes over stays faintly remembered for a while.
  const ROOM = { x0: -3, x1: 3, z0: -1, z1: 5, h: 2.4 };
  const DOOR = [0.55, 1.25];
  const rnd = Math.random;
  const OBJ = [
    { name: 'CHAIR LEG', circles: [[-1.0, 1.6, 0.03], [-0.55, 1.6, 0.03], [-1.0, 2.05, 0.03], [-0.55, 2.05, 0.03]], h: 0.45 },
    { name: 'BOX', box: [0.55, 1.1, 1.15, 1.6], h: 0.4 },
    { name: 'PLANT POT', circles: [[-1.9, 3.3, 0.2]], h: 0.36 },
    { name: 'SOFA', box: [1.5, 2.9, 2.6, 3.5], h: 0.45 },
    { name: 'WALL', segs: [[ROOM.x0, ROOM.z0, ROOM.x0, ROOM.z1], [ROOM.x1, ROOM.z0, ROOM.x1, ROOM.z1], [ROOM.x0, ROOM.z0, ROOM.x1, ROOM.z0], [ROOM.x0, ROOM.z1, DOOR[0], ROOM.z1], [DOOR[1], ROOM.z1, ROOM.x1, ROOM.z1]] },
    { name: 'DOORWAY · she fits', segs: [[DOOR[0], ROOM.z1, DOOR[0], ROOM.z1 + 0.3], [DOOR[1], ROOM.z1, DOOR[1], ROOM.z1 + 0.3]] },
    { name: 'MOUSE', circles: [[0.3, 3.0, 0.035]], mouse: true },
  ];
  for (const o of OBJ) { o.seen = 0; o.found = false; }
  const mouse = OBJ[OBJ.length - 1], mc = mouse.circles[0];

  // points on every surface
  const P = [];
  const add = (px, py, pz, kind = 0) => P.push(px, py, pz, kind);
  for (let i = 0; i < 30000; i++) add(ROOM.x0 + rnd() * (ROOM.x1 - ROOM.x0), 0, ROOM.z0 + rnd() * (ROOM.z1 - ROOM.z0 + 1));
  const wall = (ax, az, bx, bz, h, n) => { for (let i = 0; i < n; i++) { const t = rnd(); add(ax + (bx - ax) * t, rnd() * h, az + (bz - az) * t); } };
  for (const o of OBJ) {
    if (o.segs) for (const [ax, az, bx, bz] of o.segs) wall(ax, az, bx, bz, o.name === 'WALL' ? ROOM.h : ROOM.h, Math.round(Math.hypot(bx - ax, bz - az) * 700));
    if (o.circles && !o.mouse) for (const [cx, cz, r] of o.circles) {
      const n = Math.round(200 + r * 3000);
      for (let i = 0; i < n; i++) { const a = rnd() * 6.283; add(cx + Math.cos(a) * r, rnd() * o.h, cz + Math.sin(a) * r); }
      for (let i = 0; i < n * 0.4; i++) { const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * r; add(cx + Math.cos(a) * rr, o.h, cz + Math.sin(a) * rr); }
    }
    if (o.box) {
      const [a, b, c, d] = o.box, hh = o.h;
      const n = 2600;
      for (let i = 0; i < n; i++) {
        const f = rnd(), u = rnd(), v = rnd();
        if (f < 0.2) add(a + (b - a) * u, hh, c + (d - c) * v);
        else if (f < 0.4) add(a, hh * u, c + (d - c) * v);
        else if (f < 0.6) add(b, hh * u, c + (d - c) * v);
        else if (f < 0.8) add(a + (b - a) * u, hh * v, c);
        else add(a + (b - a) * u, hh * v, d);
      }
    }
  }
  // the chair seat, up above whisker height
  for (let i = 0; i < 1200; i++) add(-1.05 + rnd() * 0.55, 0.45, 1.55 + rnd() * 0.55);
  const NP = P.length / 4, PX = new Float32Array(NP), PY = new Float32Array(NP), PZ = new Float32Array(NP), MEM = new Float32Array(NP);
  for (let i = 0; i < NP; i++) { PX[i] = P[i * 4]; PY[i] = P[i * 4 + 1]; PZ[i] = P[i * 4 + 2]; }

  // nearest hit of a ray in the floor plane against everything: [t, tangent, obj]
  const cast = (px, pz, dx, dz, len, skipMouse) => {
    let best = len, tan = null, hit = null;
    const seg = (ax, az, bx, bz, o) => {
      const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-9) return;
      const t = ((ax - px) * ez - (az - pz) * ex) / den, s2 = ((ax - px) * dz - (az - pz) * dx) / den;
      if (t > 0 && t < best && s2 >= 0 && s2 <= 1) { best = t; const l = Math.hypot(ex, ez); tan = [ex / l, ez / l]; hit = o; }
    };
    for (const o of OBJ) {
      if (o.mouse && skipMouse) continue;
      if (o.circles) for (const [cx, cz, r] of o.circles) {
        const fx = px - cx, fz = pz - cz, b = fx * dx + fz * dz, cc = fx * fx + fz * fz - r * r, disc = b * b - cc;
        if (disc < 0) continue;
        const t = -b - Math.sqrt(disc);
        if (t > 0 && t < best) { best = t; const hx = px + dx * t - cx, hz = pz + dz * t - cz, l = Math.hypot(hx, hz); tan = [-hz / l, hx / l]; hit = o; }
      }
      if (o.box) { const [a, b, c, d] = o.box; seg(a, c, b, c, o); seg(b, c, b, d, o); seg(b, d, a, d, o); seg(a, d, a, c, o); }
      if (o.segs) for (const q of o.segs) seg(...q, o);
    }
    return [best, tan, hit];
  };

  // ---- Sound: a faint tick when a whisker meets something; a soft knock when you bump.
  const ac = song.context();
  let lastTick = 0;
  const tick = (vol, f = 3200) => {
    if (ac.state !== 'running' || ac.currentTime - lastTick < 0.05) return;
    lastTick = ac.currentTime;
    const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime;
    o.type = 'triangle'; o.frequency.value = f + Math.random() * 1800;
    g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.04);
  };

  // ---- Stage.
  let stage = 'photo', dive = 0, mx = 0.5, my = 0.5, twitch = 0, nextTwitch = performance.now() + 1500;
  const tilt = [0, 0];
  const onClick = () => { if (stage === 'photo') { stage = 'dive'; sec.classList.remove('over-ear'); } };
  canvas.addEventListener('click', onClick);
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) / W; my = (e.clientY - r.top) / H;
    sec.classList.toggle('over-ear', stage === 'photo');
    if (stage === 'photo' && Math.random() < 0.08) twitch = 1;
  };
  addEventListener('pointermove', onMove, { passive: true });
  // walking: hold the pointer (or ↑ / W); the pointer's side steers. ↓ / S backs up, ← → turn.
  let walk = 0, keys = {};
  const onDown = (e) => { ac.resume?.(); if (stage === 'room' && !e.target.closest?.('button, a')) walk = 1; };
  const onUp = () => { walk = 0; };
  addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  const onKey = (e) => { if (stage === 'room' && /Arrow|Key[WASD]/.test(e.code)) { keys[e.code] = e.type === 'keydown'; e.preventDefault(); } };
  addEventListener('keydown', onKey); addEventListener('keyup', onKey);

  const cam = { x: 0.8, z: 0.45, yaw: -0.1, bob: 0 };
  const waves = [];      // {x, y, z, t, pink}
  let finds = 0, nextAir = 0, bumpT = 0;
  const N = 9, WL = 0.16, WY = 0.205;    // whiskers per side, length, height (m)
  const lastHit = new Map();
  const labels = [];     // {name, x, y, z, t}
  const mv = [0.25, 0.1];

  let t0 = performance.now(), raf = 0, prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;

    if (stage !== 'room') {
      if (now > nextTwitch) { twitch = 1; nextTwitch = now + 1500 + Math.random() * 3000; }
      twitch *= Math.exp(-dt * 4);
      const tx = stage === 'dive' ? 0 : (mx - 0.5) * 2, ty = stage === 'dive' ? 0 : (my - 0.5) * 2;
      tilt[0] += (tx - tilt[0]) * Math.min(1, dt * 5); tilt[1] += (ty - tilt[1]) * Math.min(1, dt * 5);
      if (stage === 'dive') dive = Math.min(1, dive + dt / 1.4);
      const k = dive * dive * (3 - 2 * dive);
      if (gl) {
        gl.viewport(0, 0, photoC.width, photoC.height); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, qb);
        const a = gl.getAttribLocation(prog, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        gl.uniform1i(u('uImg'), 0); gl.uniform2f(u('uRes'), photoC.width, photoC.height); gl.uniform2f(u('uTilt'), tilt[0], tilt[1]);
        gl.uniform1f(u('uAspect'), PHOTO.w / PHOTO.h); gl.uniform1f(u('uZoom'), 1 + k * 5); gl.uniform2f(u('uFocus'), ROOTS[0], ROOTS[1]);
        gl.uniform1f(u('uFade'), Math.max(0, k - 0.45) / 0.55); gl.uniform1f(u('uT'), now / 1000); gl.uniform1f(u('uTwitch'), twitch + k);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (dive >= 1) { stage = 'room'; t0 = now; photoC.hidden = true; sw.hidden = false; care.hidden = false; stepEl.textContent = 'Felis catus · in the dark · hold to walk, steer with the pointer'; }
      raf = requestAnimationFrame(frame);
      return;
    }

    // ---- The room.
    const intro = Math.min(1, (now - t0) / 1400);
    cat += (tCat - cat) * Math.min(1, dt * 5);
    const eye = 0.24 + (1 - cat) * 1.36;                 // cat eye height ↔ yours
    // move
    const steer = Math.abs(mx - 0.5) > 0.06 ? (mx - 0.5) * 2 : 0;
    const turn = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0);
    cam.yaw += (steer * 1.4 + turn * 1.6) * dt;
    const fwd = (walk || keys.ArrowUp || keys.KeyW ? 1 : 0) - (keys.ArrowDown || keys.KeyS ? 0.6 : 0);
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw), rx = Math.cos(cam.yaw), rz = -Math.sin(cam.yaw);
    if (fwd) {
      const sp = 0.55 * fwd * dt, dirx = fx * Math.sign(fwd), dirz = fz * Math.sign(fwd);
      const [t] = cast(cam.x, cam.z, dirx, dirz, Math.abs(sp) + 0.11, false);
      if (t > Math.abs(sp) + 0.1) { cam.x += fx * sp; cam.z += fz * sp; cam.bob += dt * 9; }
      else if (now - bumpT > 600) {
        bumpT = now; tick(0.06, 300);
        if (cat < 0.5) waves.push({ x: cam.x + dirx * 0.12, y: 0.9, z: cam.z + dirz * 0.12, t: now, bump: true });
      }
    }
    // the mouse scurries, and stirs the air as it goes
    mv[0] += (rnd() - 0.5) * 2 * dt; mv[1] += (rnd() - 0.5) * 2 * dt;
    const ms = Math.hypot(mv[0], mv[1]); if (ms > 0.35) { mv[0] *= 0.35 / ms; mv[1] *= 0.35 / ms; }
    {
      const nx = mc[0] + mv[0] * dt, nz = mc[1] + mv[1] * dt;
      const [t] = cast(mc[0], mc[1], mv[0] / (ms || 1), mv[1] / (ms || 1), ms * dt + 0.06, true);
      if (t < ms * dt + 0.05 || Math.hypot(nx - cam.x, nz - cam.z) < 0.16) { mv[0] *= -1; mv[1] *= -1; } else { mc[0] = nx; mc[1] = nz; }
    }
    if (now > nextAir) { waves.push({ x: mc[0], y: 0.03, z: mc[1], t: now, pink: true }); nextAir = now + 900; }

    // whiskers: fan out from the muzzle, each a ray in the floor plane
    const mzx = cam.x + fx * 0.085, mzz = cam.z + fz * 0.085;
    const ws = [];
    let air = 0;
    for (const w of waves) if (w.pink) { const r = (now - w.t) / 1000 * 0.9, d = Math.hypot(w.x - cam.x, w.z - cam.z); air += Math.exp(-Math.abs(d - r) / 0.08) * Math.max(0, 1 - (now - w.t) / 2200); }
    if (cat > 0.5) {
      for (const side of [-1, 1]) for (let i = 0; i < N; i++) {
        const k = i / (N - 1);
        const quiver = Math.sin(now / 30 + i * 1.7 + side) * 0.05 * Math.min(1, air) + Math.sin(now / 700 + i) * 0.02;
        const ang = cam.yaw + side * (0.45 + k * 0.95 + quiver);
        const dx = Math.sin(ang), dz = Math.cos(ang), len = WL * (0.75 + 0.35 * Math.sin(k * Math.PI));
        const sx = mzx + rx * side * 0.012, sz = mzz + rz * side * 0.012;
        const [t, tan, hit] = cast(sx, sz, dx, dz, len, false);
        const wy = WY - 0.01 * k;
        ws.push({ sx, sz, dx, dz, len, t, tan, hit, wy, side, i });
        if (hit) {
          const cx = sx + dx * t, cz = sz + dz * t, key = side * 100 + i, lh = lastHit.get(key);
          if (!lh || Math.hypot(lh[0] - cx, lh[1] - cz) > 0.05 || now - lh[2] > 700) {
            lastHit.set(key, [cx, cz, now]);
            waves.push({ x: cx, y: wy, z: cz, t: now, mouse: !!hit.mouse });
            tick(0.015 + rnd() * 0.01);
            hit.seen = Math.min(1, hit.seen + 0.2);
            if (hit.seen >= 0.99 && !hit.found) { hit.found = true; finds++; found.textContent = `${finds} / ${OBJ.length}`; sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash'); }
            if (!labels.some((l) => l.name === hit.name && now - l.t < 1500)) labels.push({ name: hit.name, x: cx, y: wy + 0.06, z: cz, t: now, mouse: !!hit.mouse });
            if (hit.mouse) { mc[0] = ROOM.x0 + 0.5 + rnd() * 5; mc[1] = 0.5 + rnd() * 4; }
          }
        } else lastHit.delete(side * 100 + i);
      }
    }
    while (waves.length > 24) waves.shift();
    for (let i = waves.length - 1; i >= 0; i--) if (now - waves[i].t > 2400) waves.splice(i, 1);

    // ---- draw
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.fillStyle = '#060607'; x.fillRect(0, 0, W, H);
    const F = H * 0.95, cxs = W / 2, cys = H / 2 + Math.sin(cam.bob) * 3;
    const camY = eye;
    const proj = (px, py, pz) => {
      const dx = px - cam.x, dz = pz - cam.z;
      const zc = dx * fx + dz * fz; if (zc < 0.03) return null;
      const xc = dx * rx + dz * rz;
      return [cxs + xc / zc * F, cys - (py - camY) / zc * F, zc];
    };
    // the points the ripples light
    const live = waves.map((w) => ({ ...w, r: (now - w.t) / 1000 * (w.pink ? 0.9 : 1.3), f: Math.max(0, 1 - (now - w.t) / (w.pink ? 2200 : 2400)) }));
    const decay = Math.exp(-dt / 6);
    x.fillStyle = '#f3f1ea';
    const pinkPts = [];
    for (let i = 0; i < NP; i++) {
      let g = 0, gp = 0;
      const px = PX[i], py = PY[i], pz = PZ[i];
      for (const w of live) {
        const ddx = px - w.x, ddy = py - w.y, ddz = pz - w.z;
        const d2 = ddx * ddx + ddy * ddy + ddz * ddz;
        if (d2 > (w.r + 0.15) * (w.r + 0.15)) continue;
        const d = Math.sqrt(d2), band = w.pink ? 0.06 : 0.06;
        const v = Math.exp(-((d - w.r) * (d - w.r)) / (band * band)) * w.f * (w.pink ? 0.8 : 1.4) / (1 + w.r * 0.8);
        if (w.pink) gp += v; else g += v;
      }
      MEM[i] = Math.max(MEM[i] * decay, Math.min(1, g) * 0.7);
      const a = Math.min(1, g + MEM[i] * 0.5);
      if (a < 0.02 && gp < 0.03) continue;
      const q = proj(px, py, pz); if (!q || q[0] < -5 || q[0] > W + 5 || q[1] < -5 || q[1] > H + 5) continue;
      const sz = Math.max(1.3, Math.min(3.5, 0.014 * F / q[2]));
      if (a >= 0.02) { x.globalAlpha = a * intro * Math.min(1, 2.2 / q[2] + 0.25); x.fillRect(q[0], q[1], sz, sz); }
      if (gp >= 0.03 && cat > 0.5) pinkPts.push(q[0], q[1], sz, Math.min(1, gp));
    }
    x.fillStyle = '#FF48A8';
    for (let i = 0; i < pinkPts.length; i += 4) { x.globalAlpha = pinkPts[i + 3] * intro * 0.8; x.fillRect(pinkPts[i], pinkPts[i + 1], pinkPts[i + 2], pinkPts[i + 2]); }

    // the mouse itself, when a ripple passes over it
    {
      let g = 0; for (const w of live) { const d = Math.hypot(mc[0] - w.x, mc[1] - w.z); g += Math.exp(-((d - w.r) ** 2) / 0.004) * w.f; }
      const q = proj(mc[0], 0.03, mc[1]);
      if (q && g > 0.05) { x.globalAlpha = Math.min(1, g) * intro; x.fillStyle = '#FF48A8'; x.beginPath(); x.arc(q[0], q[1], Math.max(2, 0.03 * F / q[2]), 0, 7); x.fill(); }
    }

    // names, where they were felt
    x.font = '10.5px "IBM Plex Mono", monospace'; x.textAlign = 'center';
    for (let i = labels.length - 1; i >= 0; i--) {
      const l = labels[i], age = (now - l.t) / 1000;
      if (age > 2.2) { labels.splice(i, 1); continue; }
      const q = proj(l.x, l.y, l.z); if (!q) continue;
      x.globalAlpha = Math.min(1, (2.2 - age) * 1.5) * intro; x.fillStyle = l.mouse ? '#FF48A8' : '#f3f1ea';
      x.fillText(l.name, q[0], q[1] - 10);
    }

    // her whiskers, seen from just behind her nose: sweeping out from the bottom of the view
    if (cat > 0.5) {
      x.lineCap = 'round';
      for (const w of ws) {
        const pts = [];
        const reach = w.hit ? w.t : w.len;
        for (let k = 0; k <= 10; k++) {
          const s = reach * k / 10, sag = -0.012 * (s / w.len) ** 2;
          pts.push([w.sx + w.dx * s, w.wy + sag, w.sz + w.dz * s]);
        }
        if (w.hit && w.tan) {
          const sgn = Math.sign(w.tan[0] * w.dx + w.tan[1] * w.dz) || 1, rest = (w.len - w.t) * 0.7;
          const c = pts[pts.length - 1];
          for (let k = 1; k <= 4; k++) pts.push([c[0] + w.tan[0] * sgn * rest * k / 4, c[1], c[2] + w.tan[1] * sgn * rest * k / 4]);
        }
        x.strokeStyle = '#f3f1ea'; x.beginPath(); let started = false;
        for (let k = 0; k < pts.length; k++) {
          const q = proj(...pts[k]); if (!q) { started = false; continue; }
          x.lineWidth = Math.max(0.4, Math.min(1.8, 0.0007 * F / q[2]));
          x.globalAlpha = intro * (w.hit ? 0.95 : 0.6);
          if (!started) { x.beginPath(); x.moveTo(q[0], q[1]); started = true; } else { x.lineTo(q[0], q[1]); x.stroke(); x.beginPath(); x.moveTo(q[0], q[1]); }
        }
      }
    }
    // coming in: the dark closes round you
    if (intro < 1) { x.globalAlpha = 1 - intro; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); }
    x.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKey);
    document.documentElement.classList.remove('organ-on');
  };
}
