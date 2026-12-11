// Ear — first just her ear: a photograph given depth, so it tilts and shifts in 3D as you move, and
// twitches now and then. The lullaby plays as you'd hear it. Click it and you go down into it; from
// there the same lullaby is heard the way she would (switch back to "Human" to compare):
//  · range: we hear about 20 Hz – 20 kHz; a cat about 48 Hz – 85 kHz, so the deepest bass thins out
//    and a whole band above ours opens up (the top strip, "Ultrasound")
//  · far keener in the highs, where prey squeaks and rustles live
//  · ears that turn: each swivels on its own and aims like a dish. Move your pointer to turn her ear;
//    what falls inside the beam gets louder and clearer.
// Somewhere a mouse is squeaking, up in the ultrasound where we hear nothing. It's played here an
// octave-and-a-half down so you can hear it, and only through her ears. Turn the ear to find it.
import * as song from '../organs/song.js';
import { careNote } from '../features/care.js';

const PHOTO = { src: 'assets/ear/hair.jpg', w: 736, h: 1102 };
// The ear in the photo (as fractions of the image): tip, base left, base right; and the ear canal.
const TIP = [0.448, 0.082], BL = [0.054, 0.817], BR = [0.951, 0.771], CANAL = [0.2, 0.66];

const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;
// The photo with a depth guess: the rim of the ear near you, the cup falling away inside it, the
// bright hairs standing a little proud. Shifting the picture by depth as you move gives it volume.
const EAR_FS = `precision highp float; varying vec2 vUv;
uniform sampler2D uImg; uniform vec2 uRes, uTilt, uFocus; uniform float uAspect, uZoom, uFade;
uniform vec2 uT, uL, uR;
float sdTri(vec2 p, vec2 a, vec2 b, vec2 c){
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float depth(vec2 u){
  float sd = sdTri(u * vec2(uAspect, 1.0), uT * vec2(uAspect, 1.0), uL * vec2(uAspect, 1.0), uR * vec2(uAspect, 1.0));
  float inside = smoothstep(0.08, -0.1, sd);
  float rim = 1.0 - smoothstep(-0.05, 0.3, -sd);                  // the edge of the ear comes towards you
  float d = mix(0.15, 0.35 + 0.65 * rim, inside);
  d = mix(d, 0.85, smoothstep(0.78, 0.95, u.y));                  // the head's fur at the bottom, near
  vec3 c = texture2D(uImg, u).rgb;
  return d + dot(c, vec3(0.33)) * 0.18;                           // bright hairs a touch nearer
}
void main(){
  vec2 p = vec2(vUv.x, 1.0 - vUv.y);
  vec2 sp = (p - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  vec2 c = mix(vec2(0.5, 0.47), uFocus, 1.0 - 1.0 / uZoom);
  vec2 u = c + sp / 0.94 * vec2(1.0 / uAspect, 1.0) / uZoom;
  // parallax, two steps
  vec2 u1 = u - uTilt * (depth(u) - 0.5) * 0.045;
  u1 = u - uTilt * (depth(u1) - 0.5) * 0.045;
  vec3 col = texture2D(uImg, u1).rgb;
  // light that slides over the relief as it tilts
  float e = 0.004, gx = depth(u1 + vec2(e, 0.0)) - depth(u1 - vec2(e, 0.0)), gy = depth(u1 + vec2(0.0, e)) - depth(u1 - vec2(0.0, e));
  col *= 1.0 + clamp(dot(vec2(-gx, -gy) * 5.0, uTilt), -0.1, 0.12);
  float inb = step(0.0, u1.x) * step(u1.x, 1.0) * step(0.0, u1.y) * step(u1.y, 1.0);
  float vig = smoothstep(0.0, 0.08, u1.x) * smoothstep(0.0, 0.08, 1.0 - u1.x) * smoothstep(0.0, 0.05, u1.y) * smoothstep(0.0, 0.1, 1.0 - u1.y);
  gl_FragColor = vec4(col * inb * vig * (1.0 - uFade), 1.0);
}`;

const RANGE = { lo: 10, hi: 100000 };
const HUMAN = [20, 20000], CAT = [48, 85000];
const lx = (f) => Math.log10(f / RANGE.lo) / Math.log10(RANGE.hi / RANGE.lo);
const BANDS = [
  { id: 'ultra', label: 'Ultrasound  20 – 85 kHz' },
  { id: 'high', label: 'High  4 – 20 kHz' },
  { id: 'mid', label: 'Mid  500 Hz – 4 kHz' },
  { id: 'low', label: 'Low  20 – 500 Hz' },
];

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-ear organ-dark" aria-label="A cat's ear. A lullaby plays. Click the ear to go in and hear as she does; move your pointer to turn her ear; somewhere a mouse squeaks in the ultrasound.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <canvas class="organ-ear3d"></canvas>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>01 Ears</span><span class="organ-step">Felis catus · ear</span></p>
    <div class="organ-switch" role="group" aria-label="Whose hearing" hidden>
      <button type="button" data-m="human">Human</button><button type="button" data-m="cat" aria-pressed="true">Cat</button>
    </div>
    <p class="organ-found" aria-live="polite"></p>
  </section>`;
  const care = careNote(main, 'ear');
  const sec = main.querySelector('.organ-ear'), canvas = main.querySelector('.organ-canvas'), x = canvas.getContext('2d');
  const ear3d = main.querySelector('.organ-ear3d');
  const found = main.querySelector('.organ-found'), stepEl = main.querySelector('.organ-step'), sw = main.querySelector('.organ-switch');
  const css = getComputedStyle(document.documentElement);
  const PINK = css.getPropertyValue('--pink').trim() || '#FF48A8';
  const INK = css.getPropertyValue('--ink').trim() || '#121316';
  const SOFT = css.getPropertyValue('--ink-soft').trim() || 'rgba(18,19,22,.7)';
  const RULE = css.getPropertyValue('--rule').trim() || 'rgba(18,19,22,.14)';
  const LIME = css.getPropertyValue('--lime').trim() || '#A8E040';

  // ---- Sound: the song through a hearing chain whose settings slide between human and cat.
  const ac = song.context();
  const inSong = ac.createGain();
  const panSong = ac.createStereoPanner();
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 20;
  const shelf = ac.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 2500;
  const peak = ac.createBiquadFilter(); peak.type = 'peaking'; peak.frequency.value = 8000; peak.Q.value = 0.9;
  const comp = ac.createDynamicsCompressor();
  const master = ac.createGain(); master.gain.value = 0.9;
  const an = ac.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0.78;
  inSong.connect(panSong); panSong.connect(hp); hp.connect(shelf); shelf.connect(peak); peak.connect(comp); comp.connect(master);
  comp.connect(an); master.connect(ac.destination);   // the strips show the song (as heard), not the squeaks
  const sqGain = ac.createGain(); sqGain.gain.value = 0; const sqPan = ac.createStereoPanner();
  sqGain.connect(sqPan); sqPan.connect(master);
  song.route(inSong); song.start(); song.fade(0.9, 0.8);

  let cat = 0, tCat = 0;
  const setMode = (m) => {
    tCat = m === 'cat' ? 1 : 0;
    for (const b of sec.querySelectorAll('.organ-switch button')) b.setAttribute('aria-pressed', String(b.dataset.m === m));
    const t = ac.currentTime, k = tCat;
    hp.frequency.setTargetAtTime(k ? 110 : 20, t, 0.15);
    shelf.gain.setTargetAtTime(k ? 9 : 0, t, 0.15);
    peak.gain.setTargetAtTime(k ? 7 : 0, t, 0.15);
    comp.threshold.setTargetAtTime(k ? -34 : 0, t, 0.15); comp.ratio.setTargetAtTime(k ? 5 : 1, t, 0.15);
    master.gain.setTargetAtTime(k ? 1.25 : 0.9, t, 0.15);
  };
  sec.querySelectorAll('.organ-switch button').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.m)));
  setMode('human');

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ear3d.width = Math.round(W * dpr); ear3d.height = Math.round(H * dpr);
  };
  resize(); addEventListener('resize', resize);

  // ---- Stage: 'ear' (the photo) → 'dive' (going in) → 'room' (hearing as she does).
  let stage = 'ear', dive = 0, mx = 0.5, my = 0.5, twitch = 0, nextTwitch = performance.now() + 2200;
  const tilt = [0, 0];
  const gl = ear3d.getContext('webgl', { antialias: false });
  let earP = null, quad = null;
  if (gl) {
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    earP = gl.createProgram(); gl.attachShader(earP, sh(gl.VERTEX_SHADER, QUAD_VS)); gl.attachShader(earP, sh(gl.FRAGMENT_SHADER, EAR_FS)); gl.linkProgram(earP);
    quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    const im = new Image(); im.src = PHOTO.src;
    im.onload = () => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); };
  }
  const overEar = (cx, cy) => {
    const r = canvas.getBoundingClientRect(), px = (cx - r.left) / W, py = (cy - r.top) / H;
    return Math.abs(px - 0.5) * W < H * 0.32 && py > 0.05 && py < 0.85;
  };
  const onEarClick = (e) => {
    if (stage !== 'ear' || !overEar(e.clientX, e.clientY)) return;
    stage = 'dive'; sec.classList.remove('over-ear');
  };
  canvas.addEventListener('click', onEarClick);

  // ---- The room. Her head at the bottom; the ear's beam follows the pointer.
  const head = () => [W / 2, H * 0.86];
  const radius = () => Math.min(W * 0.42, H * 0.56);
  let aim = 0, tAim = 0;
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect(), [hx, hy] = head();
    mx = (e.clientX - r.left) / W; my = (e.clientY - r.top) / H;
    sec.classList.toggle('over-ear', stage === 'ear' && overEar(e.clientX, e.clientY));
    tAim = Math.max(-1.45, Math.min(1.45, Math.atan2(e.clientX - r.left - hx, hy - (e.clientY - r.top))));
  };
  addEventListener('pointermove', onMove, { passive: true });

  const SONG_AZ = 0;
  let mouseAz = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 0.7), lock = 0, finds = 0;
  const marks = [];                                            // ultrasonic squeaks drawn on the scale
  const squeaks = [];                                          // recent squeaks: for the ripples and the ultrasound strip
  let nextSq = ac.currentTime + 1;
  const squeak = (t) => {
    // 2–4 rising chirps. Heard: ~6–10 kHz. Real: ~40–70 kHz.
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const o = ac.createOscillator(), g = ac.createGain(), t0 = t + i * 0.11, f0 = 5800 + Math.random() * 1500;
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t0 + 0.06);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.075);
      o.connect(g); g.connect(sqGain); o.start(t0); o.stop(t0 + 0.1);
      squeaks.push(t0); marks.push({ t: t0, f: f0 * 7 + Math.random() * 4000 });
    }
  };
  const halfW = () => 0.78 + (0.24 - 0.78) * cat;
  const dirGain = (src) => { const d = Math.abs(src - aim), w = halfW(); return 1 - Math.min(1, Math.max(0, (d - w * 0.55) / (w * 0.9))); };

  // Band energies from the analyser, and a scrolling history per band (for the blocky strips).
  const bins = new Uint8Array(an.frequencyBinCount), wave = new Uint8Array(an.fftSize);
  const COLS = 150, hist = BANDS.map(() => new Float32Array(COLS));
  let head0 = 0, colT = 0;
  const bandLevel = (lo, hi) => {
    const hzPer = ac.sampleRate / an.fftSize;
    const a = Math.max(1, Math.floor(lo / hzPer)), b = Math.min(bins.length - 1, Math.ceil(hi / hzPer));
    if (b <= a) return 0;
    let s = 0, m = 0; for (let i = a; i <= b; i++) { s += bins[i]; m = Math.max(m, bins[i]); }
    return Math.min(1, Math.pow((s / (b - a + 1) * 0.5 + m * 0.5) / 255, 1.6) * 1.6);
  };

  let t0 = performance.now(), raf = 0, prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
    cat += (tCat - cat) * Math.min(1, dt * 6);
    aim += (tAim - aim) * Math.min(1, dt * 8);
    const at = ac.currentTime;

    // ---- Stage 1–2: the photo, tilting; then down into the ear canal.
    if (stage !== 'room') {
      x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
      if (now > nextTwitch) { twitch = 1; nextTwitch = now + 2200 + Math.random() * 4000; }
      twitch *= Math.exp(-dt * 8);
      const tx = stage === 'dive' ? 0 : (mx - 0.5) * 2 + Math.sin(now / 35) * twitch * 0.5;
      const ty = stage === 'dive' ? 0 : (my - 0.5) * 2 - twitch * 0.3;
      tilt[0] += (tx - tilt[0]) * Math.min(1, dt * 5); tilt[1] += (ty - tilt[1]) * Math.min(1, dt * 5);
      if (stage === 'dive') dive = Math.min(1, dive + dt / 1.5);
      const k = dive * dive * (3 - 2 * dive);
      if (gl) {
        gl.viewport(0, 0, ear3d.width, ear3d.height);
        gl.useProgram(earP); gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        const a = gl.getAttribLocation(earP, 'aP'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
        const u = (nm) => gl.getUniformLocation(earP, nm);
        gl.uniform1i(u('uImg'), 0);
        gl.uniform2f(u('uRes'), ear3d.width, ear3d.height); gl.uniform2f(u('uTilt'), tilt[0], tilt[1]);
        gl.uniform1f(u('uAspect'), PHOTO.w / PHOTO.h); gl.uniform1f(u('uZoom'), 1 + k * 7); gl.uniform2f(u('uFocus'), CANAL[0], CANAL[1]);
        gl.uniform1f(u('uFade'), Math.max(0, k - 0.5) / 0.5);
        gl.uniform2f(u('uT'), TIP[0], TIP[1]); gl.uniform2f(u('uL'), BL[0], BL[1]); gl.uniform2f(u('uR'), BR[0], BR[1]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (dive >= 1) {
        stage = 'room'; t0 = now; setMode('cat'); sec.classList.remove('organ-dark'); sw.hidden = false; care.hidden = false; stepEl.textContent = 'Felis catus · hearing';
        ear3d.hidden = true;
      }
      raf = requestAnimationFrame(frame);
      return;
    }

    // ---- The room.
    const intro = Math.min(1, (now - t0) / 1600);
    const sSong = 0.35 + 0.65 * dirGain(SONG_AZ);
    inSong.gain.setTargetAtTime(sSong, at, 0.05); panSong.pan.setTargetAtTime(Math.sin(SONG_AZ - aim) * 0.8, at, 0.05);
    const sMouse = dirGain(mouseAz);
    sqGain.gain.setTargetAtTime(cat * (0.08 + 0.92 * sMouse), at, 0.05); sqPan.pan.setTargetAtTime(Math.sin(mouseAz - aim) * 0.9, at, 0.05);
    if (at > nextSq) { squeak(at + 0.02); nextSq = at + 1.4 + Math.random() * 1.6; }
    if (cat > 0.9 && Math.abs(mouseAz - aim) < halfW() * 0.5) lock += dt; else lock = Math.max(0, lock - dt * 2);
    if (lock > 1.3) {
      finds++; lock = 0; found.textContent = `Found ${finds}`;
      sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
      let n; do { n = (Math.random() * 2 - 1) * 1.35; } while (Math.abs(n - aim) < 0.6); mouseAz = n;
    }
    while (squeaks.length && at - squeaks[0] > 2.5) squeaks.shift();

    an.getByteFrequencyData(bins);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, W, H);
    x.globalAlpha = Math.min(1, intro * 1.4);

    // Frequency scale, 10 Hz – 100 kHz, log.
    const L = Math.max(24, W * 0.07), Rr = W - L, top = 92, sh = Math.min(140, H * 0.2);
    const fx = (f) => L + lx(f) * (Rr - L);
    const ny = ac.sampleRate / 2;
    x.fillStyle = INK;
    for (let px = 0; px < Rr - L; px += 3) {
      const f = RANGE.lo * Math.pow(RANGE.hi / RANGE.lo, px / (Rr - L));
      if (f > ny) break;
      const v = bins[Math.min(bins.length - 1, Math.round(f / ny * bins.length))] / 255;
      const hgt = v * sh;
      for (let y = 0; y < hgt; y += 3) x.fillRect(L + px, top + sh - y, 1.6, 1.6);
    }
    // ultrasonic squeaks: only she hears them
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], age = at - m.t;
      if (age > 1.2) { marks.splice(i, 1); continue; }
      if (age < 0) continue;
      const a = (1 - age / 1.2) * cat * (0.25 + 0.75 * sMouse);
      x.fillStyle = PINK; x.globalAlpha = a * intro;
      const h2 = sh * (0.5 + 0.5 * sMouse);
      for (let y = 0; y < h2; y += 3) x.fillRect(fx(m.f) - 1, top + sh - y, 2.4, 1.6);
    }
    x.globalAlpha = Math.min(1, intro * 1.4);
    // ranges
    const bracket = (r, y, label, col, on) => {
      x.strokeStyle = col; x.fillStyle = col; x.lineWidth = on ? 1.6 : 1; x.globalAlpha = (on ? 1 : 0.45) * intro;
      x.beginPath(); x.moveTo(fx(r[0]), y - 4); x.lineTo(fx(r[0]), y); x.lineTo(fx(r[1]), y); x.lineTo(fx(r[1]), y - 4); x.stroke();
      x.font = '10.5px "IBM Plex Mono", monospace'; x.textAlign = 'left';
      x.fillText(label, fx(r[0]), y + 14);
    };
    bracket(HUMAN, top + sh + 18, 'HUMAN  20 Hz – 20 kHz', INK, cat < 0.5);
    bracket(CAT, top + sh + 50, 'CAT  48 Hz – 85 kHz', INK, cat >= 0.5);
    x.globalAlpha = intro;
    x.fillStyle = SOFT; x.font = '10px "IBM Plex Mono", monospace'; x.textAlign = 'center';
    for (const f of [10, 100, 1000, 10000, 100000]) {
      x.fillRect(fx(f), top + sh + 2, 1, 5);
      x.fillText(f >= 1000 ? `${f / 1000} kHz` : `${f} Hz`, fx(f), top - 10);
    }
    // what we can't hear: shaded in human mode
    x.fillStyle = RULE; x.globalAlpha = (1 - cat) * intro;
    x.fillRect(fx(HUMAN[1]), top, Rr - fx(HUMAN[1]), sh);

    // The room from above.
    x.globalAlpha = intro;
    const [hx, hy] = head(), R = radius();
    // the ear's reach: ripples spreading out from her ear like rings on water — grooved, soft-edged,
    // strongest along where it points and fading to either side.
    {
      const w = halfW(), span = w * 2.0, N = 13, SEG = 30;
      x.strokeStyle = INK; x.fillStyle = INK;
      for (let i = 0; i < N; i++) {
        const ph = (now / 2600 + i / N) % 1, rr = 16 + (R - 16) * ph;
        const fade = Math.sin(ph * Math.PI) * (1 - ph * 0.35);
        for (let sg = 0; sg < SEG; sg++) {
          const d0 = -span + (2 * span) * sg / SEG, d1 = d0 + (2 * span) / SEG + 0.004;
          const g = Math.exp(-Math.pow((d0 + d1) / 2 / w, 2) * 1.4);
          if (g < 0.04) continue;
          const a0 = -Math.PI / 2 + aim + d0, a1 = -Math.PI / 2 + aim + d1;
          x.globalAlpha = intro * fade * g * 0.07; x.lineWidth = 7;
          x.beginPath(); x.arc(hx, hy, rr, a0, a1); x.stroke();
          x.globalAlpha = intro * fade * g * 0.6; x.lineWidth = 1.1;
          x.beginPath(); x.arc(hx, hy, rr - 2.5, a0, a1); x.stroke();
          x.globalAlpha = intro * fade * g * 0.22; x.lineWidth = 0.7;
          x.beginPath(); x.arc(hx, hy, rr + 2.5, a0, a1); x.stroke();
        }
      }
    }
    x.globalAlpha = intro;
    // sources
    const place = (az, d) => [hx + Math.sin(az) * R * d, hy - Math.cos(az) * R * d];
    const [sx, sy] = place(SONG_AZ, 0.82);
    const lvl = bins.slice(10, 200).reduce((a, b) => a + b, 0) / 190 / 255;
    x.strokeStyle = INK; x.lineWidth = 1;
    for (let i = 0; i < 3; i++) { x.globalAlpha = intro * (0.8 - i * 0.25); x.beginPath(); x.arc(sx, sy, 6 + i * 9 + lvl * 26 * sSong, 0, 7); x.stroke(); }
    x.globalAlpha = intro; x.fillStyle = INK; x.font = '10.5px "IBM Plex Mono", monospace'; x.textAlign = 'center';
    x.fillText('LULLABY', sx, sy + 46);
    const [mxp, myp] = place(mouseAz, 0.62);
    const recent = marks.length ? Math.max(0, 1 - (at - marks[marks.length - 1].t) / 0.5) : 0;
    const seen = cat * Math.max(0.12, sMouse) ;
    x.globalAlpha = intro * seen * (0.35 + 0.65 * recent);
    x.strokeStyle = PINK; x.lineWidth = 1.4;
    for (let i = 0; i < 2; i++) { x.beginPath(); x.arc(mxp, myp, 5 + i * 8 + recent * 10, 0, 7); x.stroke(); }
    if (sMouse > 0.5) { x.fillStyle = PINK; x.fillText('SQUEAK · ~50 kHz', mxp, myp + 34); }
    // lock-on ring
    if (lock > 0) { x.globalAlpha = intro; x.strokeStyle = LIME; x.lineWidth = 2; x.beginPath(); x.arc(mxp, myp, 30, -Math.PI / 2, -Math.PI / 2 + (lock / 1.3) * Math.PI * 2); x.stroke(); }
    // her head and the ear
    x.globalAlpha = intro; x.fillStyle = INK;
    x.beginPath(); x.arc(hx, hy, 10, 0, 7); x.fill();
    x.save(); x.translate(hx, hy); x.rotate(aim);
    x.beginPath(); x.moveTo(-9, -6); x.lineTo(0, -34); x.lineTo(9, -6); x.closePath(); x.fill();
    x.restore();

    // Coming in: the cochlea, unwinding as you arrive.
    if (intro < 1) {
      x.globalAlpha = 1 - intro; x.strokeStyle = INK; x.lineWidth = 1;
      const cx = W / 2, cy = H / 2;
      for (let l = 0; l < 4; l++) {
        const s = Math.max(W, H) * (0.06 + intro * 1.4) * (1 + l * 0.04);
        x.beginPath();
        for (let th = 0; th < Math.PI * 5; th += 0.04) {
          const r = s * Math.exp(-0.22 * th) * (1 + intro * th * 0.3);
          const px = cx + Math.cos(th + intro * 3 + l * 0.05) * r, py = cy + Math.sin(th + intro * 3 + l * 0.05) * r;
          th === 0 ? x.moveTo(px, py) : x.lineTo(px, py);
        }
        x.stroke();
      }
    }
    x.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  // Browsers only let sound start after a click or key: make sure the first one starts it.
  const wake = () => { song.start(); song.fade(0.9, 0.4); };
  addEventListener('pointerdown', wake);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove); removeEventListener('pointerdown', wake);
    song.fade(0, 0.5);
    setTimeout(() => { if (song.routedTo(inSong)) song.route(ac.destination); try { master.disconnect(); sqPan.disconnect(); } catch {} }, 600);
    document.documentElement.classList.remove('organ-on');
  };
}
