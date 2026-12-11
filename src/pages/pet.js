// Plate II·c — Petting. One cat, cut out of two photographs (still / happy), drawn on a WebGL grid that
// dents and drags under your hand and springs back. A photographed arm reaches in from below.
// Where and how long you stroke changes her reaction — a hands-on lesson in cat body language.
import { esc } from '../ui.js';
import { careNote } from '../features/care.js';
import { meow } from '../organs/meow.js';
import { makePurr } from '../organs/purr.js';

const CUT = 'assets/pet/cut/';
const PHOTOS = {
  still: { src: 'orange-still.png', w: 736, h: 981, anchor: [366, 615], label: 'Still', text: 'Sitting still, eyes open, watching you.' },
  happy: { src: 'orange-happy.png', w: 735, h: 946, anchor: [285, 365], label: 'Happy', text: 'Eyes closed, chin up, a soft smile: she likes this.' },
};
const HAND = { src: CUT + 'hand.png', w: 371, h: 806, pivot: [0.5, 0.33] }; // pivot ≈ centre of the palm

/* ---------- WebGL warp renderer ---------- */
const VS = `attribute vec2 aBase; attribute vec2 aOff; uniform vec2 uSize; varying vec2 vBase;
void main(){ vBase = aBase; vec2 p = aBase * uSize + aOff; vec2 c = p / uSize * 2.0 - 1.0; gl_Position = vec4(c.x, -c.y, 0.0, 1.0); }`;
const FS = `precision mediump float; varying vec2 vBase;
uniform sampler2D uA; uniform sampler2D uB; uniform vec4 uRA; uniform vec4 uRB; uniform float uMix; uniform float uRiso; uniform vec3 uSpot;
vec4 samp(sampler2D t, vec4 r){ vec2 uv = (vBase - r.xy) / r.zw; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec4(0.0);
  // Feather wherever the cat ran off the edge of the original photo, so no straight frame line remains.
  float e = smoothstep(0.0, 0.09, uv.x) * smoothstep(0.0, 0.09, 1.0 - uv.x) * smoothstep(0.0, 0.05, uv.y) * smoothstep(0.0, 0.16, 1.0 - uv.y);
  return texture2D(t, uv) * e; }
void main(){ vec4 c = mix(samp(uB, uRB), samp(uA, uRA), uMix);
  if (uRiso > 0.5 && c.a > 0.0) { vec3 col = c.rgb / c.a; float g = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(uSpot, vec3(1.0), smoothstep(0.12, 0.95, g)); c = vec4(col * c.a, c.a); }
  gl_FragColor = c; }`;

function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const NX = 44, NY = 60;
  const base = new Float32Array((NX + 1) * (NY + 1) * 2);
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const k = (j * (NX + 1) + i) * 2; base[k] = i / NX; base[k + 1] = j / NY; }
  const idx = [];
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
  const off = new Float32Array(base.length), vel = new Float32Array(base.length);
  const bBase = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bBase); gl.bufferData(gl.ARRAY_BUFFER, base, gl.STATIC_DRAW);
  const aBase = gl.getAttribLocation(prog, 'aBase'); gl.enableVertexAttribArray(aBase); gl.vertexAttribPointer(aBase, 2, gl.FLOAT, false, 0, 0);
  const bOff = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bOff); gl.bufferData(gl.ARRAY_BUFFER, off, gl.DYNAMIC_DRAW);
  const aOff = gl.getAttribLocation(prog, 'aOff'); gl.enableVertexAttribArray(aOff); gl.vertexAttribPointer(aOff, 2, gl.FLOAT, false, 0, 0);
  const bIdx = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bIdx); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const U = (n) => gl.getUniformLocation(prog, n);
  gl.uniform1i(U('uA'), 0); gl.uniform1i(U('uB'), 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const tex = {}, rects = {};
  const load = (key, url) => new Promise((res) => {
    const img = new Image(); img.onload = () => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      tex[key] = t; res();
    }; img.src = url;
  });
  // Fit each photo inside the stage (contain, bottom-aligned), in stage-normalised units.
  const fit = (w, h, W, H) => { const s = Math.min(W * 0.96 / w, H * 0.97 / h); const rw = w * s / W, rh = h * s / H; return [(1 - rw) / 2, 1 - rh, rw, rh]; };

  let W = 1, H = 1, cur = null, prev = null, mixT = 1, manual = false;
  return {
    load, rects,
    resize() {
      const dpr = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(U('uSize'), W, H);
      const base = PHOTOS.still, r0 = fit(base.w, base.h, W, H), sc = r0[2] * W / base.w;
      for (const [k, p] of Object.entries(PHOTOS)) {
        rects[k] = k === 'still' ? r0 : [r0[0] + (base.anchor[0] - p.anchor[0]) * sc / W, r0[1] + (base.anchor[1] - p.anchor[1]) * sc / H, p.w * sc / W, p.h * sc / H];
      }
    },
    show(key) { if (key === cur) return; prev = cur; cur = key; mixT = prev ? 0 : 1; manual = false; },
    // Hold a fixed blend: m = 0 shows b, m = 1 shows a.
    blend(a, b, m) { cur = a; prev = b; mixT = m; manual = true; },
    // hand: {x, y, vx, vy, on} in stage px. Springy dents under the palm.
    step(dt, hand, riso, spot) {
      const R = Math.max(70, W * 0.17);
      for (let k = 0; k < base.length; k += 2) {
        let tx = 0, ty = 0;
        if (hand.on) {
          const px = base[k] * W, py = base[k + 1] * H, dx = px - hand.x, dy = py - hand.y, d = Math.hypot(dx, dy);
          if (d < R) {
            const f = (1 - d / R) ** 2;
            tx = -dx * 0.22 * f + Math.max(-40, Math.min(40, hand.vx * 0.05)) * f;   // press in + drag the fur along the stroke
            ty = -dy * 0.22 * f + Math.max(-40, Math.min(40, hand.vy * 0.05)) * f + 6 * f;
          }
        }
        vel[k] = vel[k] * 0.78 + (tx - off[k]) * 0.16; off[k] += vel[k];
        vel[k + 1] = vel[k + 1] * 0.78 + (ty - off[k + 1]) * 0.16; off[k + 1] += vel[k + 1];
      }
      if (!manual) mixT = Math.min(1, mixT + dt / 0.3);
      gl.bindBuffer(gl.ARRAY_BUFFER, bOff); gl.bufferSubData(gl.ARRAY_BUFFER, 0, off);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (!cur || !tex[cur]) return;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[cur]);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[prev] || tex[cur]);
      gl.uniform4fv(U('uRA'), rects[cur]); gl.uniform4fv(U('uRB'), rects[prev] || rects[cur]);
      gl.uniform1f(U('uMix'), prev ? mixT : 1); gl.uniform1f(U('uRiso'), riso ? 1 : 0); gl.uniform3fv(U('uSpot'), spot);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    },
  };
}

function cssColor(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#FF48A8';
  const m = v.match(/^#([0-9a-f]{6})$/i);
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : [1, 0.28, 0.66];
}

export function render(main) {
  main.innerHTML = `
  <h1 class="visually-hidden">Petting — stroke the cat</h1>
  <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
  <section class="pet-only">
    <figure class="pet-stage" id="pet-stage" data-cat-avoid>
      <canvas class="pet-canvas" aria-label="An orange and white cat you can stroke with the cursor. Click to hear her purr."></canvas>
      <div class="pet-arm" aria-hidden="true"><img src="${HAND.src}" alt="" draggable="false" /></div>
    </figure>
    <p class="visually-hidden" id="pet-text" aria-live="polite">${esc(PHOTOS.still.text)}</p>
  </section>`;
  careNote(main, 'pet', true);

  const stage = main.querySelector('#pet-stage');
  const canvas = stage.querySelector('.pet-canvas');
  const arm = stage.querySelector('.pet-arm');
  const text = main.querySelector('#pet-text');
  const gl = makeRenderer(canvas);
  if (!gl) { text.textContent = 'This browser cannot draw the interactive cat (WebGL is off).'; return; }
  let loaded = 0;
  Object.entries(PHOTOS).forEach(([k, p]) => gl.load(k, CUT + p.src).then(() => { loaded++; if (k === 'still') gl.show('still'); }));
  const onResize = () => gl.resize();
  gl.resize(); addEventListener('resize', onResize);

  let good = 0, state = 'still';
  const hand = { x: 0, y: 0, vx: 0, vy: 0, on: false };
  let lastMove = 0, speed = 0, riso = false;

  const setState = (s) => {
    if (s === state) return;
    state = s;
    text.textContent = `${PHOTOS[s].label}. ${PHOTOS[s].text}`;
    purr.set(s === 'happy');
  };
  const placeArm = () => {
    const W = stage.clientWidth, H = stage.clientHeight;
    const aw = W * 0.3, ah = aw * HAND.h / HAND.w;
    // The shoulder sits below the frame; the arm swings to reach the hand.
    const ax = W * 0.5 + (hand.x - W * 0.5) * 0.45, ay = H + ah * 0.55;
    const ang = Math.atan2(hand.x - ax, ay - hand.y) * 180 / Math.PI;
    arm.style.width = `${aw}px`;
    arm.style.transformOrigin = `${HAND.pivot[0] * 100}% ${HAND.pivot[1] * 100}%`;
    arm.style.transform = `translate(${(hand.x - aw * HAND.pivot[0]).toFixed(1)}px, ${(hand.y - ah * HAND.pivot[1]).toFixed(1)}px) rotate(${ang.toFixed(1)}deg)`;
  };

  stage.addEventListener('pointerenter', () => { hand.on = true; document.documentElement.classList.add('petting'); });
  stage.addEventListener('pointerleave', () => { hand.on = false; document.documentElement.classList.remove('petting'); });
  stage.addEventListener('pointermove', (e) => {
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top, now = performance.now();
    const dt = Math.max(16, now - lastMove) / 1000;
    hand.vx = (x - hand.x) / dt; hand.vy = (y - hand.y) / dt; speed = Math.hypot(hand.vx, hand.vy);
    hand.x = x; hand.y = y; lastMove = now; hand.on = true;
    placeArm();
  }, { passive: true });

  let prevT = performance.now(), raf = 0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - prevT) / 1000); prevT = now;
    const stroking = hand.on && now - lastMove < 120 && speed > 60 && speed < 3000;
    if (!stroking) { hand.vx *= 0.8; hand.vy *= 0.8; }
    // Keep petting and she warms up over ~2.5 s; stop and she cools down slowly.
    if (stroking) good = Math.min(1, good + dt * 0.4); else good = Math.max(0, good - dt * 0.22);
    const m = Math.min(1, Math.max(0, (good - 0.2) / 0.6)), face = m * m * (3 - 2 * m);
    if (loaded >= 2) gl.blend('happy', 'still', face);
    if (state === 'still' && good > 0.65) setState('happy');
    else if (state === 'happy' && good < 0.3) setState('still');
    gl.step(dt, hand, riso, cssColor('--spot'));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);

  const purr = makePurr();   // shared with the home page (organs/purr.js)

  // No buttons: the first click on the cat lets the browser play her purr.
  stage.addEventListener('pointerdown', () => { purr.enable(true); meow(); });   // every touch can meow (at most once per 10 s)

  const onKey = (e) => { if (e.key === 'Escape') location.hash = '#/'; };
  addEventListener('keydown', onKey);

  return () => { removeEventListener('keydown', onKey); cancelAnimationFrame(raf); purr.close(); removeEventListener('resize', onResize); document.documentElement.classList.remove('petting'); };
}
