// Home: one big cat on a patch of her bed — a real 3D point cloud. The cat was filmed walking around her
// (IMG_4991), rebuilt in 3D with Apple's Object Capture (tools/capture.swift), and dotted over with
// fur-coloured points (tools/meshpoints.swift). The dots fly in and gather; drag to turn her.
// Brush the mouse over her: the dots you touch lift off a little and settle back (most visible on her
// outline), and a few fine hairs come loose and float away.
import { env } from '../state.js';
import * as song from '../organs/song.js';
import { meow } from '../organs/meow.js';
import { makePurr } from '../organs/purr.js';

const SRC = 'assets/cat/cat3d.bin';   // float32 x,y,z + uint8 r,g,b,a per dot
const EYE = 2.6;                      // perspective distance used by the shader
const FRONT = 2.44;                   // yaw where she looks straight at you
const TILT = -0.45;                   // look down on her a little, like the video

const VS = `attribute vec3 aPos; attribute vec3 aFrom; attribute vec3 aCol; attribute float aSize; attribute vec4 aRnd;
uniform float uT, uYaw, uPitch, uScale, uPt, uTime, uFill, uTouchMax, uHiR, uHiAmt; uniform vec3 uHi, uSpot, uFocus, uInkA; uniform vec2 uRes; uniform sampler2D uTouch; varying vec3 vCol;
void main(){
  float e = uT * uT * (3.0 - 2.0 * uT);
  vec3 p = mix(aFrom, aPos, e);
  // Each dot drifts on its own slow orbit (aRnd: phase, speed, radius); dust dots wander wider.
  float ph = aRnd.x, spd = aRnd.y, rad = aRnd.z;
  p += vec3(sin(uTime * spd + ph), cos(uTime * spd * 0.8 + ph * 1.3), sin(uTime * spd * 0.6 + ph * 0.7)) * rad * e;
  p -= uFocus;                                                     // zoom centres on a part
  float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
  vec3 r = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  r = vec3(r.x, r.y * cp - r.z * sp, r.y * sp + r.z * cp);
  float persp = 2.6 / (2.6 - r.z);
  vec2 s = r.xy * uScale * persp;
  // Ruffle: where the mouse just passed (uTouch: rg = direction, b = strength) the dots lift off a
  // little — along the stroke, plus each in its own direction — then settle back as the touch fades.
  // Inside the body it's a shimmer; on the outline the dots visibly leave the edge and return.
  vec4 tw = texture2D(uTouch, (s + uRes * 0.5) / uRes);
  vec2 tv = (tw.rg * 2.0 - 1.0) * uTouchMax;
  float ts = tw.b;
  vec2 own = vec2(cos(aRnd.w), sin(aRnd.w));
  s += (tv * 0.3 + own * length(tv) * 0.8) * (0.2 + aRnd.y * 1.3);   // mostly each its own way: light, airy
  s += vec2(sin(uTime * 7.0 + aRnd.x * 9.0), cos(uTime * 6.0 + aRnd.x * 7.0)) * 2.0 * ts * uTouchMax / 18.0;
  gl_Position = vec4(s.x / (uRes.x * 0.5), -s.y / (uRes.y * 0.5), -r.z * 0.2, 1.0);
  gl_Position.z += uFill * 0.02;                                   // fill pass sits just behind
  // Lifted dots shrink to specks (and the dark underlay pulls in), so what flies off looks fine and light.
  gl_PointSize = uPt * aSize * persp * (1.0 + uFill * 1.4 * (1.0 - ts)) * mix(1.0, 0.5, ts);
  vCol = aCol * (1.0 - uFill * 0.18);
  // The part you point at takes on the spot colour like a stain soaking into the fur: tinted, not
  // painted over, so the stripes and shading stay; strongest at the centre, fading out softly.
  float hk = (1.0 - smoothstep(uHiR * 0.15, uHiR * 1.25, distance(aPos, uHi))) * uHiAmt;
  // One riso ink laid down as grain: each dot takes the ink or not, more often towards the middle
  // (threshold always above zero, so nothing is inked when nothing is pointed at). The ink keeps a
  // little of the fur's light and dark, so it reads as printed on her, bright even on dark fur.
  float gt = 0.04 + aRnd.x * 0.127;                                   // this dot's threshold, 0.04–0.84
  float ga = smoothstep(gt, gt + 0.12, hk);
  float lum = dot(vCol, vec3(0.299, 0.587, 0.114));
  vec3 inked = mix(uInkA, vec3(1.0), 0.28) * (0.84 + 0.24 * lum);    // a lighter, paler ink
  vCol = mix(vCol, inked, ga * 0.72 * (1.0 - uFill * 0.3));
}`;
const FS = `precision mediump float; varying vec3 vCol;
void main(){ vec2 d = gl_PointCoord - 0.5; if (dot(d, d) > 0.25) discard; gl_FragColor = vec4(vCol, 1.0); }`;

// Loose hairs: very thin short lines in canvas pixels, drawn over the cat and fading out.
const HAIR_VS = `attribute vec2 aP; attribute vec4 aC; uniform vec2 uRes; varying vec4 vC;
void main(){ gl_Position = vec4(aP.x / uRes.x * 2.0 - 1.0, 1.0 - aP.y / uRes.y * 2.0, 0.0, 1.0); vC = aC; }`;
const HAIR_FS = `precision mediump float; varying vec4 vC;
void main(){ gl_FragColor = vec4(vC.rgb * vC.a, vC.a); }`;
const HAIR_MAX = 2400;
const SEG_MAX = 4;                    // line segments per loose bit (a bent, sometimes doubled hair)

// Fur, not bed: warm brown, not too light or dark.
const isFur = (r, g, b) => {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return r >= g && g >= b && g - b > 0.045 && r - b > 0.11 && lum > 0.1 && lum < 0.6;
};

// Parts of her, picked on the model (same units as the cloud after buildCloud). Labels sit in fixed
// columns at the sides of the screen, numbered like a specimen plate; only the line moves, bending
// from the part (wherever she has turned) to its label and ending level under the name.
// slot: 0..1 down the column. r: how far the part reaches, for the hover tint (model units).
const PARTS = [
  { id: 'ears', go: '#/ear', ink: 'yellow', n: '01', label: 'Ears', at: [-0.1762, -0.0967, -0.1973], side: 1, slot: 0.16, r: 0.07 },
  { id: 'eyes', go: '#/eye', ink: 'blue', n: '02', label: 'Eyes', at: [-0.2277, 0.0304, -0.3048], side: 1, slot: 0.40, r: 0.05 },
  { id: 'nose', go: '#/nose', ink: 'pink', n: '03', label: 'Nose', at: [-0.1749, 0.0756, -0.296], side: 1, slot: 0.64, r: 0.04 },
  { id: 'paw', go: '#/paw', ink: 'lime', n: '04', label: 'Paw', at: [-0.2989, 0.0907, -0.3269], side: 1, slot: 0.88, r: 0.06 },
  { id: 'coat', go: '#/pet', ink: 'pink', n: '05', label: 'Coat', at: [-0.0789, -0.1123, -0.0031], side: -1, slot: 0.22, r: 0.16 },
  { id: 'hind', go: '#/leap', ink: 'green', n: '06', label: 'Hind leg', at: [0.1104, -0.005, -0.2316], side: -1, slot: 0.56, r: 0.12 },
  { id: 'whiskers', go: '#/whiskers', ink: 'yellow', n: '07', label: 'Whiskers', at: [-0.16, 0.085, -0.27], side: -1, slot: 0.88, r: 0.04 },
];
const FACE = ['eyes', 'nose'];        // click here to pet her

function buildCloud(buf) {
  const dv = new DataView(buf), n = Math.floor(buf.byteLength / 16);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const v = dv.getFloat32(i * 16 + k * 4, true); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v);
  }
  const c = lo.map((v, k) => (v + hi[k]) / 2);
  const span = Math.max(hi[0] - lo[0], hi[2] - lo[2]);           // her length, whichever way she lies
  const pos = [], from = [], col = [], size = [], rnd = [];
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    // Model is y-up in metres; the shader wants y-down, about 1 unit long.
    pos.push((dv.getFloat32(o, true) - c[0]) / span, -(dv.getFloat32(o + 4, true) - c[1]) / span, (dv.getFloat32(o + 8, true) - c[2]) / span);
    col.push(dv.getUint8(o + 12) / 255, dv.getUint8(o + 13) / 255, dv.getUint8(o + 14) / 255);
    const a = Math.random() * 6.283, e = Math.acos(2 * Math.random() - 1), R = 1.4 + Math.random() * 1.6;
    from.push(Math.cos(a) * Math.sin(e) * R, Math.sin(a) * Math.sin(e) * R, Math.cos(e) * R * 0.5);
    rnd.push(Math.random() * 6.283, 0.25 + Math.random() * 0.6, 0.001 + Math.random() * 0.0015, Math.random() * 6.283);
    size.push(0.8 + Math.random() * 0.5);
  }
  const fur = [];
  for (let i = 0; i < n; i++) if (isFur(col[i * 3], col[i * 3 + 1], col[i * 3 + 2])) fur.push(i);
  return { pos, from, col, size, rnd, fur, count: n, aspect: (hi[1] - lo[1]) / span };
}

export function render(main) {
  document.documentElement.classList.add('bare', 'cat3d-on');
  main.innerHTML = `
  <h1 class="visually-hidden">PUPIL</h1>
  <section class="cat3d" aria-label="A cat asleep on a bed, made of dots and rebuilt in 3D from a video. Drag to turn her; click her face to pet her.">
    <canvas class="cat3d-canvas"></canvas>
    <svg class="cat3d-notes" aria-hidden="true">${PARTS.map((q) => `<g data-part="${q.id}"><polyline class="lead" pathLength="1" points=""/><circle class="pin" r="2.4"/><text class="nm"><tspan class="no">${q.n}</tspan>  ${q.label}${q.go ? '<tspan class="go">  → in</tspan>' : ''}</text><text class="xyz"></text><rect class="hit"/></g>`).join('')}</svg>
 <div class="cat3d-veil" aria-hidden="true"></div>
    <button class="cat3d-out" type="button" hidden>− Zoom out</button>
    <p class="cat3d-hud" aria-hidden="true"><span>Specimen 01 — Felis catus, asleep</span><span class="hud-live"></span></p>
  </section>`;
  const canvas = main.querySelector('.cat3d-canvas');
  const notes = PARTS.map((q) => {
    const g = main.querySelector(`[data-part="${q.id}"]`);
    return { ...q, g, lead: g.querySelector('.lead'), pin: g.querySelector('.pin'), nm: g.querySelector('.nm'), xyz: g.querySelector('.xyz'), hit: g.querySelector('.hit'), sx: 0, sy: 0, z: 0, vis: 1, seen: 1 };
  });
  const svg = main.querySelector('.cat3d-notes'), hud = main.querySelector('.hud-live');
  let pointed = null, labelled = null, hi = null, hiAmt = 0;           // which part is pointed at (cat or label)
  // Click a name: she turns to face you and the view closes in on that part. Click it again, or
  // anywhere off her face, to step back.
  let focusId = null, zoom = 1, tZoom = 1;
  const foc = [0, 0, 0], tFoc = [0, 0, 0];
  const focusOn = (id) => {
    focusId = id;
    const nt = notes.find((q) => q.id === id);
    if (nt) {
      tFoc[0] = nt.at[0]; tFoc[1] = nt.at[1]; tFoc[2] = nt.at[2];
      tZoom = Math.max(1.6, Math.min(2.1, 0.22 / nt.r));
      tYaw = FRONT + Math.round((tYaw - FRONT) / (2 * Math.PI)) * 2 * Math.PI; tPitch = TILT; spin = 0; touched = true;
    } else { tFoc[0] = tFoc[1] = tFoc[2] = 0; tZoom = 1; }
    for (const q of notes) q.g.classList.toggle('picked', q.id === focusId);
  };
  // Going inside an organ: dive right into the part, fade, and open its page.
  let entering = false, songOn = false;
  const veil = main.querySelector('.cat3d-veil');
  const enter = (nt) => {
    if (entering) return; entering = true;
    focusOn(nt.id); tZoom = 9;
    veil.classList.add('on');
    setTimeout(() => { location.hash = nt.go; }, 900);
  };
  // Zooming out: the button (shown whenever you're not at the normal view), Esc, or the scroll wheel.
  const outBtn = main.querySelector('.cat3d-out');
  outBtn.addEventListener('click', () => focusOn(null));
  const onKey = (e) => { if (e.key === 'Escape') focusOn(null); };
  addEventListener('keydown', onKey);
  const onWheel = (e) => {
    e.preventDefault();
    tZoom = Math.max(0.55, Math.min(3, tZoom * Math.exp(-e.deltaY * 0.0015)));
  };
  for (const nt of notes) {
    // First click on a name zooms in; on the eyes or ears, a second click goes inside.
    nt.hit.addEventListener('click', () => (focusId === nt.id && nt.go ? enter(nt) : focusOn(focusId === nt.id ? null : nt.id)));
    nt.hit.addEventListener('pointerenter', () => { labelled = nt.id; });
    nt.hit.addEventListener('pointerleave', () => { if (labelled === nt.id) labelled = null; });
  }
  // The spot colour (riso pink by default), for the tint.
  const ink = (name) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim();
    const m = v.match(/^#([0-9a-f]{6})$/i);
    return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255) : [1, 1, 1];
  };
  for (const nt of notes) { nt.inkA = ink(nt.ink); nt.g.style.setProperty('--part-ink', `var(--${nt.ink})`); }
  const spot = (() => {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--cat-spot').trim();
    const m = v.match(/^#([0-9a-f]{6})$/i);
    if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
    const r = v.match(/(\d+)\D+(\d+)\D+(\d+)/);
    return r ? [r[1] / 255, r[2] / 255, r[3] / 255] : [1, 0.29, 0.55];
  })();
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return;

  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog); gl.useProgram(prog);
  const U = (k) => gl.getUniformLocation(prog, k);
  gl.enable(gl.DEPTH_TEST);

  let cloud = null, raf = 0, W = 1, H = 1, dpr = 1;

  const mainAttrs = [];
  const attr = (name, data, n) => {
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    mainAttrs.push({ loc: gl.getAttribLocation(prog, name), b, n });
  };
  const bindMain = () => {
    gl.useProgram(prog);
    for (const a of mainAttrs) { gl.bindBuffer(gl.ARRAY_BUFFER, a.b); gl.enableVertexAttribArray(a.loc); gl.vertexAttribPointer(a.loc, a.n, gl.FLOAT, false, 0, 0); }
  };

  // ---- Touch field. The mouse paints its velocity into a coarse grid; it fades in about a second,
  // so the lifted dots drift home.
  const GX = 110;
  let GY = 70, fx = new Float32Array(GX * GY), fy = new Float32Array(GX * GY), gx2 = fx.slice(), gy2 = fy.slice(), fbytes = new Uint8Array(GX * GY * 4);
  const touchMax = () => 18 * dpr;                                  // furthest a dot lifts, canvas px (~18 CSS px)
  const vtf = gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0;
  const touchTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, touchTex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const sizeTouch = () => {
    GY = Math.max(8, Math.round(GX * canvas.height / Math.max(1, canvas.width)));
    fx = new Float32Array(GX * GY); fy = new Float32Array(GX * GY); gx2 = fx.slice(); gy2 = fy.slice(); fbytes = new Uint8Array(GX * GY * 4);
  };
  sizeTouch(); addEventListener('resize', sizeTouch);
  const touch = (x, y, dx, dy) => {                                  // canvas px; dx, dy = mouse step
    const cx = x / canvas.width * GX, cy = y / canvas.height * GY, rad = 3.2, M = touchMax();
    for (let j = Math.floor(cy - rad); j <= cy + rad; j++) for (let i = Math.floor(cx - rad); i <= cx + rad; i++) {
      if (i < 0 || j < 0 || i >= GX || j >= GY) continue;
      const d2 = ((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (rad * rad); if (d2 > 1) continue;
      const k = (1 - d2) ** 2, n = j * GX + i;
      fx[n] += dx * k * 1.1; fy[n] += dy * k * 1.1;
      const m = Math.hypot(fx[n], fy[n]); if (m > M) { fx[n] *= M / m; fy[n] *= M / m; }
    }
  };
  const stepTouch = (dt) => {
    const fade = Math.exp(-dt * 2.0), mix = Math.min(1, dt * 5), M = touchMax();   // ~1.2 s to settle
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) {
      const n = j * GX + i, l = i > 0 ? n - 1 : n, r = i < GX - 1 ? n + 1 : n, u = j > 0 ? n - GX : n, d = j < GY - 1 ? n + GX : n;
      gx2[n] = (fx[n] + (fx[l] + fx[r] + fx[u] + fx[d] - 4 * fx[n]) * 0.15 * mix) * fade;
      gy2[n] = (fy[n] + (fy[l] + fy[r] + fy[u] + fy[d] - 4 * fy[n]) * 0.15 * mix) * fade;
    }
    [fx, gx2] = [gx2, fx]; [fy, gy2] = [gy2, fy];
    for (let n = 0; n < GX * GY; n++) {
      fbytes[n * 4] = Math.round((fx[n] / M * 0.5 + 0.5) * 255);
      fbytes[n * 4 + 1] = Math.round((fy[n] / M * 0.5 + 0.5) * 255);
      fbytes[n * 4 + 2] = Math.min(255, Math.round(Math.hypot(fx[n], fy[n]) / M * 255));
      fbytes[n * 4 + 3] = 255;
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, touchTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GX, GY, 0, gl.RGBA, gl.UNSIGNED_BYTE, fbytes);
  };

  // ---- Loose hairs. Brushing over her shakes a few hairs off the fur near the mouse; the body stays put.
  const hprog = gl.createProgram();
  gl.attachShader(hprog, sh(gl.VERTEX_SHADER, HAIR_VS)); gl.attachShader(hprog, sh(gl.FRAGMENT_SHADER, HAIR_FS)); gl.linkProgram(hprog);
  const hP = gl.getAttribLocation(hprog, 'aP'), hC = gl.getAttribLocation(hprog, 'aC');
  const hbuf = gl.createBuffer(), hdata = new Float32Array(HAIR_MAX * SEG_MAX * 2 * 6);
  const hairs = [];
  let mx = -1e9, my = -1e9, mvx = 0, mvy = 0, lastMove = 0;
  const onHover = (e) => {
    const rc = canvas.getBoundingClientRect();
    const x = (e.clientX - rc.left) * dpr, y = (e.clientY - rc.top) * dpr, now = performance.now();
    if (mx > -1e8) {
      const k = 1000 / Math.max(8, now - lastMove); mvx = mvx * 0.5 + (x - mx) * k * 0.5; mvy = mvy * 0.5 + (y - my) * k * 0.5;
      if (!drag && cloud) {                                          // brush the touch field along the stroke
        const dx = x - mx, dy = y - my, steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (10 * dpr)));
        for (let k2 = 1; k2 <= steps; k2++) touch(mx + dx * k2 / steps, my + dy * k2 / steps, dx / steps, dy / steps);
      }
    }
    mx = x; my = y; lastMove = now;
    document.documentElement.classList.toggle('cat3d-face', !drag && overFace(e.clientX, e.clientY));
  };
  const onOut = () => { mx = my = -1e9; mvx = mvy = 0; };
  // Where a dot lands on the canvas (same maths as the vertex shader, without the drift).
  const project = (i, cy, sy, cp, sp, scale, out) => {
    const P = cloud.pos, x = P[i * 3] - foc[0], y = P[i * 3 + 1] - foc[1], z = P[i * 3 + 2] - foc[2];
    const rx = x * cy + z * sy, rz0 = -x * sy + z * cy;
    const ry = y * cp - rz0 * sp, rz = y * sp + rz0 * cp;
    const persp = EYE / (EYE - rz);
    out[0] = rx * scale * persp + canvas.width / 2; out[1] = ry * scale * persp + canvas.height / 2; out[2] = rz;
  };
  // Where a model point lands (canvas px) and its depth, with the current turn.
  const projectXYZ = (x, y, z, scale, out) => {
    x -= foc[0]; y -= foc[1]; z -= foc[2];
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rx = x * cy + z * sy, rz0 = -x * sy + z * cy, ry = y * cp - rz0 * sp, rz = y * sp + rz0 * cp;
    const persp = EYE / (EYE - rz);
    out[0] = rx * scale * persp + canvas.width / 2; out[1] = ry * scale * persp + canvas.height / 2; out[2] = rz;
  };
  // Is this part facing you, or hidden behind her? Sample dots around it on screen: if many sit
  // clearly in front of it, it's round the other side.
  const hidden = (nt, scale) => {
    const o = [0, 0, 0], R = 10 * dpr;
    let front = 0, near = 0;
    for (let k = 0; k < 1400; k++) {
      const i = (Math.random() * cloud.count) | 0;
      project(i, Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch), scale, o);
      if (Math.hypot(o[0] - nt.sx, o[1] - nt.sy) < R) { near++; if (o[2] > nt.z + 0.04) front++; }
    }
    return near > 0 && front / near > 0.3;
  };
  let noteTick = 0;
  const sgn = (v) => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
  const layoutNotes = (scale, T, dt) => {
    const o = [0, 0, 0];
    noteTick++;
    svg.style.opacity = T > 0.97 ? '1' : '0';
    const m = Math.max(22, Math.min(90, W * 0.06)), run = Math.max(90, Math.min(150, W * 0.11));
    const top = H * 0.5 - Math.min(H * 0.36, 260), span = Math.min(H * 0.72, 520);   // column height, centred
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    for (const [k, nt] of notes.entries()) {
      projectXYZ(nt.at[0], nt.at[1], nt.at[2], scale, o);
      nt.sx = o[0]; nt.sy = o[1]; nt.z = o[2];
      if ((noteTick + k) % 8 === 0) nt.seen = hidden(nt, scale) ? 0 : 1;   // a few parts per frame
      nt.vis += (nt.seen - nt.vis) * Math.min(1, dt * 6);
      const x = o[0] / dpr, y = o[1] / dpr;
      const ly = top + nt.slot * span, outer = nt.side > 0 ? W - m : m, inner = outer - nt.side * run;
      for (const t of [nt.nm, nt.xyz]) { t.setAttribute('x', outer.toFixed(1)); t.setAttribute('text-anchor', nt.side > 0 ? 'end' : 'start'); }
      nt.nm.setAttribute('y', (ly - 7).toFixed(1));
      // The clicked part gets its line: from the part, bending to the name, ending level under it.
      if (nt.id === focusId) {
        nt.lead.setAttribute('points', `${x.toFixed(1)},${y.toFixed(1)} ${inner.toFixed(1)},${ly.toFixed(1)} ${outer.toFixed(1)},${ly.toFixed(1)}`);
        nt.pin.setAttribute('cx', x.toFixed(1)); nt.pin.setAttribute('cy', y.toFixed(1));
      }
      nt.xyz.setAttribute('y', (ly + 14).toFixed(1));
      // Where the part is right now, in view space: x right, y up, z towards you.
      const [ax, ay, az] = nt.at, rx = ax * cy + az * sy, rz0 = -ax * sy + az * cy;
      nt.xyz.textContent = `${sgn(rx)} ${sgn(-(ay * cp - rz0 * sp))} ${sgn(ay * sp + rz0 * cp)}`;
      const hx = Math.min(inner, outer) - 6;
      nt.hit.setAttribute('x', hx.toFixed(1)); nt.hit.setAttribute('y', (ly - 24).toFixed(1));
      nt.hit.setAttribute('width', (run + 12).toFixed(1)); nt.hit.setAttribute('height', '44');
      nt.g.classList.toggle('behind', nt.vis < 0.5);
      nt.g.classList.toggle('on', hi === nt.id);
      nt.g.classList.toggle('off', !!hi && hi !== nt.id);
    }
    outBtn.hidden = !focusId && Math.abs(tZoom - 1) < 0.02;
    hud.textContent = `Yaw ${sgn(((yaw * 180 / Math.PI) % 360 + 540) % 360 - 180).replace('.00', '')}°  ·  Pitch ${sgn(pitch * 180 / Math.PI).replace('.00', '')}°  ·  ${cloud.count.toLocaleString('en')} pts`;
  };
  // Which part is the mouse near? (the closest part facing you, within reach on screen)
  const nearPart = () => {
    if (mx < -1e8 || drag) return null;
    let best = null, bd = 56 * dpr;
    for (const nt of notes) {
      if (nt.vis < 0.5) continue;
      const d = Math.hypot(nt.sx - mx, nt.sy - my);
      if (d < bd) { bd = d; best = nt.id; }
    }
    return best;
  };

  // Over her face? (screen distance to the face parts, and the face must be on this side)
  const overFace = (clientX, clientY) => {
    if (!cloud) return false;
    const rc = canvas.getBoundingClientRect(), x = (clientX - rc.left) * dpr, y = (clientY - rc.top) * dpr;
    const f = notes.filter((nt) => FACE.includes(nt.id));
    if (f.some((nt) => nt.vis < 0.5)) return false;
    const cx = f.reduce((a, nt) => a + nt.sx, 0) / f.length, cy = f.reduce((a, nt) => a + nt.sy, 0) / f.length;
    return Math.hypot(x - cx, y - cy) < 46 * dpr;
  };

  const shed = (dt, scale) => {
    const speed = Math.hypot(mvx, mvy) / dpr;                       // CSS px per second
    if (drag || performance.now() - lastMove > 120 || speed < 30 || !cloud.fur.length) return;
    let budget = Math.min(40, speed * dt * 0.45) + (Math.random() < 0.8 ? 1 : 0);
    const R = 24 * dpr, cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const near = [], o = [0, 0, 0];
    let zmax = -1e9;
    for (let k = 0; k < 3000; k++) {
      const i = cloud.fur[(Math.random() * cloud.fur.length) | 0];
      project(i, cyw, syw, cp, sp, scale, o);
      if (Math.hypot(o[0] - mx, o[1] - my) < R) { near.push([i, o[0], o[1], o[2]]); zmax = Math.max(zmax, o[2]); }
    }
    for (const [i, x, y, z] of near) {
      if (budget < 1 || hairs.length >= HAIR_MAX) break;
      if (z < zmax - 0.035) continue;                                 // only the surface facing you
      budget -= 1;
      const a = Math.random() * 6.283, kick = (30 + Math.random() * 70) * dpr, life = 1.4 + Math.random() * 1.8;
      const C = cloud.col, lift = -0.2 + Math.random() * 0.45;        // fur-coloured: some a shade darker, some lighter
      const tint = (c) => lift >= 0 ? c + (1 - c) * lift : c * (1 + lift);
      const speck = Math.random() < 0.4;                              // mixed: hairs and fine specks
      hairs.push({
        x, y, vx: mvx * (0.12 + Math.random() * 0.2) + Math.cos(a) * kick, vy: mvy * (0.12 + Math.random() * 0.2) + Math.sin(a) * kick - 30 * dpr,
        age: 0, life, ph: Math.random() * 6.283, speck,
        len: (speck ? 1.2 + Math.random() * 0.6 : 5 + Math.random() * 9) * dpr,
        bend: (Math.random() - 0.5) * 0.9, thick: !speck && Math.random() < 0.35,
        r: tint(C[i * 3]), g: tint(C[i * 3 + 1]), b: tint(C[i * 3 + 2]),
      });
    }
  };
  const drawHairs = (dt) => {
    let n = 0;
    for (let k = hairs.length - 1; k >= 0; k--) {
      const h = hairs[k];
      h.age += dt;
      if (h.age >= h.life) { hairs.splice(k, 1); continue; }
      const damp = Math.exp(-dt * 0.9);
      h.vx = h.vx * damp + Math.sin(h.age * 5 + h.ph) * 22 * dpr * dt;   // flutter
      h.vy = h.vy * damp - 22 * dpr * dt;                                 // float up, ever so slightly
      h.x += h.vx * dt; h.y += h.vy * dt;
      const t = h.age / h.life, al = Math.min(1, h.age / 0.08) * (1 - t) ** 1.3;
      const ang = Math.atan2(h.vy, h.vx) + Math.sin(h.age * 3 + h.ph) * 0.6;
      const line = (x0, y0, a0, x1, y1, a1) => { hdata.set([x0, y0, h.r, h.g, h.b, a0, x1, y1, h.r, h.g, h.b, a1], n * 12); n++; };
      if (h.speck) {                                                   // a speck: two tiny crossed strokes = a dot
        const d = h.len / 2, c = Math.cos(ang) * d, s2 = Math.sin(ang) * d;
        line(h.x - c, h.y - s2, al, h.x + c, h.y + s2, al);
        line(h.x + s2, h.y - c, al, h.x - s2, h.y + c, al);
      } else {                                                         // a hair: two segments with a gentle bend, tip fading
        const half = h.len / 2, a2 = ang + h.bend * (1 + Math.sin(h.age * 4 + h.ph) * 0.3);
        const mx2 = h.x - Math.cos(ang) * half, my2 = h.y - Math.sin(ang) * half;
        const tx = mx2 - Math.cos(a2) * half, ty = my2 - Math.sin(a2) * half;
        line(h.x, h.y, al, mx2, my2, al * 0.7);
        line(mx2, my2, al * 0.7, tx, ty, al * 0.1);
        if (h.thick) {                                                 // a thicker hair: the same, one pixel over
          const ox = -Math.sin(ang), oy = Math.cos(ang);
          line(h.x + ox, h.y + oy, al * 0.8, mx2 + ox, my2 + oy, al * 0.5);
          line(mx2 + ox, my2 + oy, al * 0.5, tx + ox, ty + oy, 0);
        }
      }
    }
    if (!n) return;
    gl.useProgram(hprog);
    gl.uniform2f(gl.getUniformLocation(hprog, 'uRes'), canvas.width, canvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, hbuf); gl.bufferData(gl.ARRAY_BUFFER, hdata.subarray(0, n * 12), gl.DYNAMIC_DRAW);   // n = line segments
    for (const a of mainAttrs) gl.disableVertexAttribArray(a.loc);
    gl.enableVertexAttribArray(hP); gl.vertexAttribPointer(hP, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(hC); gl.vertexAttribPointer(hC, 4, gl.FLOAT, false, 24, 8);
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.LINES, 0, n * 2);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(hP); gl.disableVertexAttribArray(hC);
  };
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize(); addEventListener('resize', resize);

  // Turning: grab and drag; a flick keeps her spinning for a moment.
  let tYaw = FRONT, tPitch = TILT, yaw = FRONT, pitch = TILT, drag = null, spin = 0, touched = false;
  const onMove = (e) => {
    if (drag) {
      const ny = drag.yaw + (e.clientX - drag.x) * 0.008;
      const now = performance.now(), dtm = Math.max(8, now - drag.lt);
      spin = spin * 0.6 + ((ny - tYaw) / dtm * 1000) * 0.4;           // remember how fast she was turning
      tYaw = ny; drag.lt = now;
      tPitch = Math.max(-1.25, Math.min(0.35, drag.pitch - (e.clientY - drag.y) * 0.006));
    }
  };
  const onDown = (e) => {
    drag = { x: e.clientX, y: e.clientY, t: performance.now(), lt: performance.now(), yaw: tYaw, pitch: tPitch };
    spin = 0; touched = true; document.documentElement.classList.add('cat3d-grabbing');
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onUp = (e) => {
    // A click (not a drag) on her face: go and pet her.
    if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6 && performance.now() - drag.t < 400) {
      const fp = focusId && notes.find((q) => q.id === focusId);
      const rc = canvas.getBoundingClientRect();
      if (fp && fp.go && Math.hypot((e.clientX - rc.left) * dpr - fp.sx, (e.clientY - rc.top) * dpr - fp.sy) < 70 * dpr) enter(fp);
      else if (overFace(e.clientX, e.clientY)) location.hash = '#/pet';
      else if (focusId) focusOn(null);
    }
    if (drag && performance.now() - drag.lt > 80) spin = 0;           // held still before letting go: no fling
    drag = null; document.documentElement.classList.remove('cat3d-grabbing');
  };
  // the night outside: a city square after dark (bitlab_coop, freesound.org #486875), looping.
  // Browsers only allow sound after a first click or key, so it starts then.
  const amb = new Audio('assets/audio/home-night.m4a'); amb.loop = true; amb.volume = 0.5;
  const purr = makePurr(); purr.level(0.9);
  const startAmb = () => { amb.play().catch(() => {}); purr.enable(true); };
  startAmb(); addEventListener('pointerdown', startAmb, { once: true }); addEventListener('keydown', startAmb, { once: true });   // plays now if the browser already allows sound
  // touch her: the 1st time she meows, the 2nd and 3rd she purrs, the 4th she meows again… (and round it goes)
  let touches = 0, purrOff = 0;
  canvas.addEventListener('pointerdown', () => {
    const k = touches++ % 3;
    if (k === 0) { purr.set(false); meow(0.25); }
    else { purr.enable(true); purr.set(true); clearTimeout(purrOff); purrOff = setTimeout(() => purr.set(false), 5000); }
  });
  addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointermove', onHover, { passive: true });
  canvas.addEventListener('pointerleave', onOut);
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  addEventListener('pointerup', onUp);

  let dead = false;
  fetch(SRC).then((r) => r.arrayBuffer()).then((buf) => {
    if (dead) return;
    cloud = buildCloud(buf);
    attr('aPos', cloud.pos, 3); attr('aFrom', cloud.from, 3); attr('aCol', cloud.col, 3); attr('aSize', cloud.size, 1); attr('aRnd', cloud.rnd, 4);
    t0 = performance.now();
  });

  let t0 = performance.now(), prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (cloud) {
      const T = env.reducedMotion ? 1 : Math.min(1, (now - t0) / 2200);
      // Let go with a flick and she keeps turning, slowing down. Before anyone grabs her, a slow sway.
      if (!drag && spin) { tYaw += spin * dt; spin *= Math.exp(-dt * 2.5); if (Math.abs(spin) < 0.01) spin = 0; }
      const idle = (touched || env.reducedMotion) ? 0 : Math.sin(now / 3200) * 0.12;
      yaw += (tYaw + idle - yaw) * Math.min(1, dt * 14);
      pitch += (tPitch - pitch) * Math.min(1, dt * 14);
      // The cat fills about 85% of the screen height.
      const zk = Math.min(1, dt * 4);
      zoom += (tZoom - zoom) * zk;
      for (let a = 0; a < 3; a++) foc[a] += (tFoc[a] - foc[a]) * zk;
      const scale = Math.min(W * 0.58, (H * 0.62) / cloud.aspect) * dpr * zoom;
      bindMain();
      pointed = nearPart(); hi = labelled || pointed || focusId || hi;
      const want = (labelled || pointed || focusId) ? 1 : 0;
      hiAmt += (want - hiAmt) * Math.min(1, dt * 8);
      if (!want && hiAmt < 0.02) hi = null;
      const hp = notes.find((nt) => nt.id === hi);
      gl.uniform3f(U('uHi'), ...(hp ? hp.at : [9, 9, 9])); gl.uniform1f(U('uHiR'), hp ? hp.r : 0.01);
      gl.uniform1f(U('uHiAmt'), hiAmt); gl.uniform3f(U('uSpot'), ...spot); gl.uniform3f(U('uInkA'), ...(hp ? hp.inkA : [1, 1, 1])); gl.uniform3f(U('uFocus'), ...foc);
      if (vtf) stepTouch(dt);
      gl.uniform1i(U('uTouch'), 0); gl.uniform1f(U('uTouchMax'), vtf ? touchMax() : 0);
      gl.uniform1f(U('uT'), T); gl.uniform1f(U('uYaw'), yaw); gl.uniform1f(U('uPitch'), pitch);
      gl.uniform1f(U('uScale'), scale); gl.uniform2f(U('uRes'), canvas.width, canvas.height);
      gl.uniform1f(U('uPt'), Math.max(1.2, scale / Math.sqrt(zoom) * 0.0045));   // closer: dots grow a little, not with the zoom gl.uniform1f(U('uTime'), now / 1000);
      gl.uniform1f(U('uFill'), 1); gl.drawArrays(gl.POINTS, 0, cloud.count);   // dark underlay closes the gaps
      gl.uniform1f(U('uFill'), 0); gl.drawArrays(gl.POINTS, 0, cloud.count);
      if (T > 0.95 && !env.reducedMotion) shed(dt, scale);
      drawHairs(dt);
      layoutNotes(scale, T, dt);
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    dead = true; cancelAnimationFrame(raf);
    amb.pause(); amb.src = ''; purr.close(); clearTimeout(purrOff); removeEventListener('pointerdown', startAmb); removeEventListener('keydown', startAmb);
    if (!entering || location.hash !== '#/ear') song.fade(0, 0.5);
    document.documentElement.classList.remove('cat3d-on', 'cat3d-grabbing', 'cat3d-face');
    removeEventListener('resize', resize); removeEventListener('resize', sizeTouch); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('keydown', onKey);
  };
}
