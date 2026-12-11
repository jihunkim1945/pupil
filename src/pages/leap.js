// Hind leg — first her in mid-leap, turning as you move. Click and you're taken down to her hind
// legs; from there you jump as she does:
//  · press and hold: she crouches, folding the long Z of her hind leg (hip, knee, hock — she stands on
//    her toes, so the "backwards knee" is really her ankle). Let go: it unfolds in a tenth of a second.
//  · a cat can clear about 1.5–1.8 m from standing: five to six times her own height.
//  · a shelf waits on the wall; reach it and the next one is higher. Switch to "Human" and try again:
//    a person managing half a metre is doing well — about a third of their height.
import * as song from '../organs/song.js';
import { careNote } from '../features/care.js';

const LEAP = { src: 'assets/cat/leap.png', w: 778, h: 898 };
const SHEET = { src: 'assets/cat/gallop-sheet.png', w: 2340, h: 214, n: 9 };
// The anatomy plate of her hind leg (legend cropped off the top), and its muscles (source pixels).
const LEG = { src: 'assets/leap/leg-anatomy.jpg', w: 463, h: 796, top: 112 };
const MUSCLES = [
  { name: 'GLUTEUS MAXIMUS', at: [372, 128], r: 55 },
  { name: 'BICEPS FEMORIS', at: [272, 240], r: 95 },
  { name: 'GASTROCNEMIUS', at: [236, 395], r: 45 },
];
const HOCK = [285, 528];
// People, in silhouette: feet and scale (source pixels; 1.7 m tall).
const MAN = {
  stand: { src: 'assets/leap/human-stand.jpg', foot: [200, 712], head: 32 },
  jump: { src: 'assets/leap/human-jump.jpg', foot: [300, 815] },
};
const G = 9.81;
const BODY = { cat: 0.3, human: 1.7 };          // standing height, m
const MAXH = { cat: 1.8, human: 0.55 };         // best standing jump, m (cat: to the paws; human: feet off the ground)

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-leap" aria-label="A cat mid-leap. Click to go in: press and hold to crouch, let go to jump; reach the shelf.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <div class="leap-hero"><img src="${LEAP.src}" alt="" draggable="false"></div>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>06 Hind leg</span><span class="organ-step">Felis catus · hind leg</span></p>
    <div class="organ-switch" role="group" aria-label="Whose legs" hidden>
      <button type="button" data-m="human">Human</button><button type="button" data-m="cat" aria-pressed="true">Cat</button>
    </div>
    <p class="organ-found" aria-live="polite"></p>
  </section>`;
  const care = careNote(main, 'leap');
  const sec = main.querySelector('.organ-leap'), canvas = main.querySelector('.organ-canvas'), x = canvas.getContext('2d');
  const hero = main.querySelector('.leap-hero'), heroImg = hero.querySelector('img');
  const found = main.querySelector('.organ-found'), stepEl = main.querySelector('.organ-step'), sw = main.querySelector('.organ-switch');
  const css = getComputedStyle(document.documentElement);
  const INK = css.getPropertyValue('--ink').trim() || '#121316';
  const SOFT = css.getPropertyValue('--ink-soft').trim() || 'rgba(18,19,22,.7)';
  const RULE = css.getPropertyValue('--rule').trim() || 'rgba(18,19,22,.14)';
  const PINK = css.getPropertyValue('--pink').trim() || '#FF48A8';
  const LIME = css.getPropertyValue('--lime').trim() || '#A8E040';

  const leapImg = new Image(); leapImg.src = LEAP.src;
  const sheet = new Image(); sheet.src = SHEET.src;
  // the plate, cleaned once: its paper lifted to white so it sits on the page
  const legImg = document.createElement('canvas'); let legReady = false;
  { const im = new Image(); im.src = LEG.src; im.onload = () => {
    legImg.width = LEG.w; legImg.height = LEG.h - LEG.top; const c = legImg.getContext('2d');
    c.drawImage(im, 0, LEG.top, LEG.w, LEG.h - LEG.top, 0, 0, LEG.w, LEG.h - LEG.top);
    const d = c.getImageData(0, 0, legImg.width, legImg.height), a = d.data;
    for (let i = 0; i < a.length; i += 4) for (let k = 0; k < 3; k++) a[i + k] = Math.min(255, Math.max(0, (a[i + k] - 20) * 255 / 200));
    c.putImageData(d, 0, 0); legReady = true;
  }; }
  const warp = document.createElement('canvas'), wx = warp.getContext('2d');
  const manStand = new Image(); manStand.src = MAN.stand.src;
  const manJump = new Image(); manJump.src = MAN.jump.src;
  let flash = 0;
  // the page colour, painted under everything so the photos' white paper multiplies away
  const paper = (() => { for (const el of [sec, main, document.body, document.documentElement]) { const c = getComputedStyle(el).backgroundColor; if (c && c !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(c)) return c; } return '#fff'; })();

  let who = 'cat';
  const setMode = (m) => {
    who = m; best = 0; lastPeak = 0; state = 'ground'; h = 0; charge = 0; xOff = 0; onShelf = false; pose = 0; holding = false; for (const b of sw.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.m === m));
  };
  sw.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); setMode(b.dataset.m); }));

  let W = 0, H = 0, dpr = 1;
  const resize = () => { dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); };
  resize(); addEventListener('resize', resize);

  // ---- Sound: a soft whoosh off the ground, a thump on landing.
  const ac = song.context();
  const noise = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate);
  { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const whoosh = (k) => {
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.7;
    f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(1800 + k * 1500, t0 + 0.3);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.12 + k * 0.1, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
    s.connect(f); f.connect(g); g.connect(ac.destination); s.start(t0); s.stop(t0 + 0.45);
  };
  const thump = (k) => {
    if (ac.state !== 'running') return;
    const t0 = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(140, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.12);
    g.gain.setValueAtTime(0.25 * k, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + 0.2);
  };

  // ---- Stage 1: her, mid-leap, turning with the pointer. Click: down to her hind legs.
  let stage = 'hero', heroT = 0, mx = 0.5, my = 0.5;
  const onHeroClick = () => {
    if (stage !== 'hero') return;
    stage = 'dive'; heroT = performance.now(); hero.classList.add('diving'); ac.resume?.();
  };
  hero.addEventListener('click', onHeroClick);

  // ---- Stage 2: the wall. state: ground (hold to crouch) → air → (shelf | ground).
  let holdAt = 0, state = 'ground', charge = 0, holding = false, tAir = 0, v0 = 0, peak = 0, h = 0, best = 0, landed = 0;
  let shelfH = 0.7, onShelf = false, shelfT = 0, pose = 0, xOff = 0, lastPeak = 0, lastV = 0;
  const onDown = (e) => {
    ac.resume?.();
    if (stage !== 'room' || e.target.closest?.('button, a')) return;
    if (state === 'ground') { holding = true; holdAt = performance.now(); }
  };
  const onUp = () => {
    if (!holding) return;
    holding = false; if (state === 'ground') charge = Math.min(1, (performance.now() - holdAt) / 600);
    if (state !== 'ground' || charge < 0.05) { charge = 0; return; }
    peak = MAXH[who] * (0.2 + 0.8 * charge);
    v0 = Math.sqrt(2 * G * peak); tAir = 0; state = 'air'; lastPeak = peak; lastV = v0;
    whoosh(charge);
  };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect(); mx = (e.clientX - r.left) / W; my = (e.clientY - r.top) / H;
  };
  addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
  addEventListener('pointermove', onMove, { passive: true });
  const onKey = (e) => { if (e.code === 'Space' && !e.repeat && stage === 'room') { e.preventDefault(); onDown({ target: document.body }); } };
  const onKeyUp = (e) => { if (e.code === 'Space') onUp(); };
  addEventListener('keydown', onKey); addEventListener('keyup', onKeyUp);



  let t0 = performance.now(), raf = 0, prev = t0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now;

    if (stage === 'hero' || stage === 'dive') {
      const k = stage === 'dive' ? Math.min(1, (now - heroT) / 1100) : 0;
      const e = k * k * (3 - 2 * k);
      const ry = (mx - 0.5) * 36, rx = -(my - 0.5) * 24, bob = Math.sin(now / 700) * 8;
      heroImg.style.transform = `translateY(${bob * (1 - e)}px) rotateY(${ry * (1 - e)}deg) rotateX(${rx * (1 - e)}deg) scale(${1 + e * 5})`;
      heroImg.style.opacity = String(1 - Math.max(0, e - 0.5) * 2);
      if (k >= 1) { stage = 'room'; t0 = now; hero.hidden = true; sw.hidden = false; care.hidden = false; stepEl.textContent = 'Felis catus · leap · hold, then let go'; }
      raf = requestAnimationFrame(frame);
      return;
    }

    const intro = Math.min(1, (now - t0) / 900);
    // ---- physics, in slow motion so you can watch it
    const slow = 0.55;
    if (state === 'ground') {
      if (holding) charge = Math.min(1, (now - holdAt) / 600);
      pose += ((holding ? charge : 0) - pose) * Math.min(1, dt * 14);
      h = 0;
    } else if (state === 'air') {
      tAir += dt * slow;
      h = v0 * tAir - 0.5 * G * tAir * tAir;
      pose += ((tAir < 0.08 ? -1 : 0.25) - pose) * Math.min(1, dt * (tAir < 0.08 ? 40 : 6));
      const goingDown = v0 - G * tAir < 0;
      xOff = Math.min(1, tAir / (v0 / G * 1.2));
      if (goingDown && peak >= shelfH && h <= shelfH) {
        h = shelfH; state = 'shelf'; onShelf = true; shelfT = now; landed++; thump(0.8);
        found.textContent = `${landed}`; sec.classList.remove('flash'); void sec.offsetWidth; sec.classList.add('flash');
      } else if (h <= 0 && tAir > 0.05) { h = 0; state = 'ground'; charge = 0; thump(1); xOff = 0; }
      best = Math.max(best, h);
    } else if (state === 'shelf') {
      pose += (0.15 - pose) * Math.min(1, dt * 8);
      h = shelfH;
      if (now - shelfT > 1300) {
        state = 'ground'; charge = 0; onShelf = false; xOff = 0; h = 0;
        shelfH = Math.min(1.8, shelfH + 0.25 + Math.random() * 0.1);
        if (shelfH >= 1.8 && landed > 5) shelfH = 0.7;
      }
    }

    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.fillStyle = paper; x.fillRect(0, 0, W, H);
    x.globalAlpha = intro;

    // ---- the wall: a metre scale up the left
    const gy = H * 0.86, top = H * 0.12, M = (gy - top) / 2.0;   // px per metre
    const wallX = Math.max(56, W * 0.1), catX = W * 0.32, shelfX = W * 0.46;
    x.strokeStyle = INK; x.lineWidth = 1;
    x.beginPath(); x.moveTo(wallX - 20, gy); x.lineTo(W * 0.62, gy); x.stroke();
    x.beginPath(); x.moveTo(wallX, gy); x.lineTo(wallX, top - 10); x.stroke();
    x.font = '10px "IBM Plex Mono", monospace'; x.textAlign = 'right'; x.fillStyle = SOFT;
    for (let cm = 0; cm <= 200; cm += 10) {
      const y = gy - cm / 100 * M, major = cm % 50 === 0;
      x.fillStyle = INK; x.fillRect(wallX, y, major ? 10 : 5, 1);
      if (major) { x.fillStyle = SOFT; x.fillText(`${(cm / 100).toFixed(1)} m`, wallX - 8, y + 3); }
    }
    // her own height, and the best so far
    const bodyH = BODY[who];
    x.fillStyle = RULE; x.fillRect(wallX + 14, gy - bodyH * M, 4, bodyH * M);
    if (best > 0) {
      x.strokeStyle = PINK; x.fillStyle = PINK; x.lineWidth = 1;
      const by = gy - best * M;
      x.setLineDash([3, 4]); x.beginPath(); x.moveTo(wallX, by); x.lineTo(W * 0.6, by); x.stroke(); x.setLineDash([]);
      x.textAlign = 'left'; x.fillText(`${best.toFixed(2)} m`, W * 0.6 + 6, by + 3);
    }
    // the shelf
    const sy = gy - shelfH * M;
    x.fillStyle = INK; x.fillRect(shelfX - 4, sy, W * 0.6 - shelfX, 3);
    x.fillRect(W * 0.6 - 6, sy, 2, 18);
    x.fillStyle = SOFT; x.textAlign = 'left'; x.fillText(`SHELF  ${shelfH.toFixed(2)} m`, shelfX, sy - 8);

    // ---- her (or you)
    const fx = catX + (state === 'shelf' ? 1 : (peak >= shelfH ? xOff : xOff * 0.25 * (1 - xOff) * 4)) * (shelfX + (W * 0.6 - shelfX) * 0.4 - catX);
    const footY = gy - h * M;
    if (who === 'cat') {
      if (state === 'air' && tAir > 0.04) {
        // mid-air: the leaping photo, stretched out
        const dh = 0.6 * M, dw = dh * LEAP.w / LEAP.h;
        x.save(); x.translate(fx, footY - dh * 0.5); x.rotate(-0.15 + Math.min(0.3, tAir));
        if (leapImg.complete) x.drawImage(leapImg, -dw / 2, -dh / 2, dw, dh);
        x.restore();
      } else {
        // on a surface: a frame from the gallop sheet — bunched when crouching
        const f = pose > 0.4 ? 0 : 3, fw = SHEET.w / SHEET.n;
        const dh = 0.42 * M * (1 - pose * 0.12), dw = dh * fw / SHEET.h;
        if (sheet.complete) x.drawImage(sheet, f * fw, 0, fw, SHEET.h, fx - dw / 2, footY - dh, dw, dh);
      }
    } else {
      // a person, in silhouette: standing (squatting a little as you hold), then the jump
      const k = 1.7 * M / (MAN.stand.foot[1] - MAN.stand.head);   // px per source pixel
      x.save(); x.globalCompositeOperation = 'multiply';
      if (state === 'air' && tAir > 0.03 && manJump.complete) {
        x.drawImage(manJump, fx - MAN.jump.foot[0] * k, footY - MAN.jump.foot[1] * k, manJump.naturalWidth * k, manJump.naturalHeight * k);
      } else if (manStand.complete) {
        const sq = 1 - Math.max(0, pose) * 0.12;
        x.translate(fx, footY); x.scale(1, sq);
        x.drawImage(manStand, -MAN.stand.foot[0] * k, -MAN.stand.foot[1] * k, manStand.naturalWidth * k, manStand.naturalHeight * k);
      }
      x.restore();
    }
    // charge: a ring that fills as she gathers herself
    if (state === 'ground' && charge > 0) {
      x.strokeStyle = LIME; x.lineWidth = 2.5;
      x.beginPath(); x.arc(fx, gy + 22, 9, -Math.PI / 2, -Math.PI / 2 + charge * Math.PI * 2); x.stroke();
    }

    // ---- her hind leg, the anatomy plate: it folds as she crouches (the thigh and the long foot
    // closing like a Z), and the jumping muscles darken as they load, then fire.
    if (state === 'air' && tAir < 0.05) flash = 1;
    flash *= Math.exp(-dt * 3);
    if (who === 'cat' && legReady) {
      const sh = LEG.h - LEG.top, dH = H * 0.58, sc = dH / sh, dW = LEG.w * sc;
      const lx = W * 0.74 - dW / 2, ly = H * 0.1;
      const p = Math.max(-1, Math.min(1, pose)), cr = Math.max(0, p), ex = Math.max(0, -p);
      const squash = 1 - cr * 0.14 + ex * 0.05;
      const sstep = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const bend = (v) => (cr - ex * 0.4) * dW * (sstep(0.2, 0.5, v) * 0.16 - sstep(0.55, 0.95, v) * 0.2);
      // fold it on a scratch canvas (strips overlap there harmlessly), then lay it on the page
      const pad = dW * 0.3, cw = Math.ceil((dW + pad * 2) * dpr), chh = Math.ceil(dH * 1.1 * dpr);
      if (warp.width !== cw || warp.height !== chh) { warp.width = cw; warp.height = chh; }
      wx.setTransform(dpr, 0, 0, dpr, 0, 0); wx.fillStyle = '#fff'; wx.fillRect(0, 0, cw, chh);
      const N = 90;
      for (let i = 0; i < N; i++) {
        const v0 = i / N;
        wx.drawImage(legImg, 0, v0 * sh, LEG.w, sh / N + 0.5, pad + bend(v0), v0 * dH * squash, dW, dH * squash / N + 1);
      }
      x.save(); x.globalCompositeOperation = 'multiply';
      x.drawImage(warp, lx - pad, ly, cw / dpr, chh / dpr);
      const at = (sx, sy) => { const v = (sy - LEG.top) / sh; return [lx + sx * sc + bend(v), ly + v * dH * squash]; };
      // muscles: riso pink, loading with the crouch, bright as they fire
      for (const m of MUSCLES) {
        const [mx2, my2] = at(...m.at), r = m.r * sc * (1 + cr * 0.12);
        const g = x.createRadialGradient(mx2, my2, 0, mx2, my2, r);
        const a = Math.min(0.85, 0.12 + cr * 0.5 + flash * 0.6);
        g.addColorStop(0, `rgba(255,72,168,${a})`); g.addColorStop(1, 'rgba(255,72,168,0)');
        x.fillStyle = g; x.beginPath(); x.arc(mx2, my2, r, 0, 7); x.fill();
      }
      x.restore();
      // labels to the right, with leader lines
      x.font = '10px "IBM Plex Mono", monospace'; x.textAlign = 'left'; x.lineWidth = 1;
      const labs = [...MUSCLES.map((m) => [m.name, m.at]), ['HOCK · her ankle', HOCK]];
      labs.forEach(([t, src], i) => {
        const [px2, py2] = at(...src), tx = lx + dW + 18;
        const ty = Math.max(ly + 14 + i * 16, py2);
        x.strokeStyle = RULE; x.beginPath(); x.moveTo(px2, py2); x.lineTo(tx - 4, ty - 3); x.stroke();
        x.fillStyle = INK; x.beginPath(); x.arc(px2, py2, 2.2, 0, 7); x.fill();
        x.fillStyle = i < 3 && (cr > 0.2 || flash > 0.2) ? PINK : SOFT; x.fillText(t, tx, ty);
      });
    }

    // ---- the numbers
    const rx = W * 0.7, ry0 = H * 0.8;
    x.font = '10.5px "IBM Plex Mono", monospace'; x.textAlign = 'left'; x.fillStyle = INK;
    if (lastPeak > 0) {
      x.fillText(`TAKE-OFF   ${lastV.toFixed(1)} m/s`, rx, ry0);
      x.fillText(`PEAK       ${lastPeak.toFixed(2)} m`, rx, ry0 + 18);
      x.fillStyle = who === 'cat' ? PINK : INK;
      x.fillText(`= ${(lastPeak / bodyH).toFixed(1)} × ${who === 'cat' ? 'her' : 'your'} height`, rx, ry0 + 36);
    }

    x.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp); removeEventListener('pointermove', onMove);
    removeEventListener('keydown', onKey); removeEventListener('keyup', onKeyUp);
    document.documentElement.classList.remove('organ-on');
  };
}
