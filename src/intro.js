// Opening screen: only the colour logo. Small close-ups of cats trail the cursor.
// Clicking the logo throws the five letter-cats (and the type) around the screen —
// gravity, spin, a couple of bounces — and the site appears underneath.
import { BRAND } from './config.js';
import { env } from './state.js';
import { esc } from './ui.js';


// The colour lockup, split pixel-exact by tools/splitlogo.py (positions in source px).
const LOGO = {
  W: 619, H: 352, dir: 'assets/brand/pieces/',
  pieces: [
    { name: 'p1', x: 4, y: 43, w: 131, h: 205 }, { name: 'u', x: 137, y: 134, w: 142, h: 114 },
    { name: 'p2', x: 279, y: 86, w: 106, h: 156 }, { name: 'i', x: 388, y: 68, w: 62, h: 177 },
    { name: 'l', x: 444, y: 4, w: 171, h: 251 }, { name: 'word', x: 218, y: 264, w: 218, h: 44 },
    { name: 'tag', x: 110, y: 333, w: 424, h: 15 },
  ],
};
// The black lockup, split by tools/splitmono.py — shown (as white) at night.
const LOGO_MONO = {
  W: 1002, H: 502, dir: 'assets/brand/pieces-mono/',
  pieces: [
    { name: 'p1', x: 4, y: 4, w: 227, h: 357 }, { name: 'u', x: 231, y: 143, w: 250, h: 213 },
    { name: 'p2', x: 481, y: 80, w: 180, h: 278 }, { name: 'i', x: 661, y: 67, w: 95, h: 332 },
    { name: 'l', x: 756, y: 25, w: 242, h: 372 }, { name: 'word', x: 345, y: 372, w: 328, h: 69 },
    { name: 'tag', x: 192, y: 476, w: 619, h: 22 },
  ],
};
const logoHTML = (L, cls) => `<span class="intro-logo ${cls}" style="aspect-ratio:${L.W} / ${L.H}">
  ${L.pieces.map((p) => `<img class="piece piece-${p.name}" src="${L.dir}${p.name}.png" alt="" draggable="false"
    style="left:${pct(p.x, L.W)};top:${pct(p.y, L.H)};width:${pct(p.w, L.W)}" />`).join('')}
</span>`;

// Which way each letter-cat faces in the logo (1 = right, -1 = left); they run that way.
const FACING = { p1: 1, u: 1, p2: -1, i: 1, l: 1 };

export const CROPS = ['eye-slit', 'tabby-nose', 'leap-pads', 'sleep-ear', 'iris', 'coon-tail', 'tabby-eyes', 'sleep-fur',
  'eye-wide', 'leap-face', 'tabby-paw', 'sleep-face', 'leap-hind', 'awake-face', 'sleep-paws', 'tabby-tail'];

// Shown on every page load, whatever page was opened.
export function shouldShowIntro() { return true; }

const pct = (v, of) => `${(v / of * 100).toFixed(3)}%`;
const rand = (a, b) => a + Math.random() * (b - a);

export function showIntro() {
  const el = document.createElement('section');
  el.className = 'intro';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'PUPIL');
  el.innerHTML = `
    <div class="intro-trail" aria-hidden="true"></div>
    <button class="intro-logo-btn" type="button" aria-label="PUPIL — ${esc(BRAND.tagline)} Enter the site">
      ${logoHTML(LOGO, 'logo-colour')}${logoHTML(LOGO_MONO, 'logo-mono')}
    </button>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('intro-open');
  const btn = el.querySelector('.intro-logo-btn');
  el.tabIndex = -1; el.focus({ preventScroll: true }); // keyboard users Tab to the logo; no ring on load

  /* ---- Cursor trail of small close-ups ---- */
  const trail = el.querySelector('.intro-trail');
  let last = null, acc = 0, k = Math.floor(Math.random() * CROPS.length), alive = 0;
  const onMove = (e) => {
    if (env.reducedMotion) return;
    if (last) acc += Math.hypot(e.clientX - last[0], e.clientY - last[1]);
    last = [e.clientX, e.clientY];
    if (acc < 64 || alive > 14) return;
    acc = 0; alive++;
    const img = new Image();
    img.src = `assets/crops/${CROPS[k++ % CROPS.length]}.png`;
    img.className = 'trail-img';
    const size = rand(54, 118);
    img.style.width = `${size}px`;
    img.style.left = `${e.clientX}px`; img.style.top = `${e.clientY}px`;
    img.style.setProperty('--r', `${rand(-8, 8).toFixed(1)}deg`);
    trail.appendChild(img);
    setTimeout(() => img.classList.add('out'), 520);
    setTimeout(() => { img.remove(); alive--; }, 1050);
  };
  el.addEventListener('pointermove', onMove, { passive: true });

  /* ---- Startle: the cats flinch, then bound away — bouncing, but always upright ---- */
  let done = false;
  const finish = (e) => {
    if (done) return; done = true;
    if (env.reducedMotion) { cleanup(); return; }
    el.classList.add('scattering');
    const visible = [...el.querySelectorAll('.piece')].filter((n) => n.offsetParent !== null);
    const lr = btn.getBoundingClientRect();
    const ox = e && e.clientX ? e.clientX : lr.left + lr.width / 2;
    const pieces = visible.map((node) => {
      const r = node.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const isType = /piece-(word|tag)/.test(node.className);
      const name = (node.className.match(/piece-(\w+)/) || [])[1];
      const dir = FACING[name] || (cx < ox ? -1 : 1); // run the way the cat is looking
      return {
        node, isType, r, dir, x: 0, y: 0,
        delay: isType ? 0 : rand(0.12, 0.24),
        vx: dir * rand(650, 1250), vy: rand(-1500, -900),
        floor: innerHeight - r.bottom - rand(0, 40), squash: 0, started: false,
      };
    });
    const G = 3400;
    const t0 = performance.now(); let prev = t0;
    const step = (now) => {
      const t = (now - t0) / 1000;
      const dt = Math.min(0.033, (now - prev) / 1000); prev = now;
      for (const p of pieces) {
        if (p.isType) {
          const j = t < 0.3 ? Math.sin(t * 90) * 3 * (1 - t / 0.3) : 0;
          p.node.style.transform = `translateX(${j.toFixed(1)}px)`;
          p.node.style.opacity = String(Math.max(0, 1 - Math.max(0, t - 0.25) / 0.35));
          continue;
        }
        let rot = 0, sx = 1, sy = 1;
        if (t < 0.12) {                                   // flinch: jump on the spot, stretch tall
          const u = t / 0.12;
          p.y = -Math.sin(u * Math.PI) * 28;
          sy = 1 + Math.sin(u * Math.PI) * 0.12; sx = 1 - Math.sin(u * Math.PI) * 0.06;
        } else if (t < p.delay) {                         // a frozen beat, crouched
          p.y = 0; sy = 0.9; sx = 1.05;
        } else {                                          // bound away: gravity + bounces on the floor
          p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.62; p.squash = 1; }
          p.squash = Math.max(0, p.squash - dt * 7);
          sy = 1 - p.squash * 0.16; sx = 1 + p.squash * 0.1;
          rot = Math.max(-10, Math.min(10, p.vy / 140)) * p.dir; // lean with the arc, never flip
        }
        p.node.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        p.node.style.transformOrigin = '50% 100%';
      }
      if (t < 1.6) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => el.classList.add('leaving'), 1150);
    setTimeout(cleanup, 1700);
  };
  const cleanup = () => {
    el.remove();
    document.documentElement.classList.remove('intro-open');
    removeEventListener('keydown', onKey);
    document.getElementById('main')?.focus({ preventScroll: true });
  };
  btn.addEventListener('click', finish);
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); finish(); } };
  addEventListener('keydown', onKey);
}
