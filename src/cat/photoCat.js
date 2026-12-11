// Riso renderer for the resident cat. The behaviour engine decides *what* the cat is doing;
// this picks the matching sprite, steps animation frames, adds body motion and a shadow.
//
// Still poses (watch, sit, sleep) are drawn as a pointillist dot cloud that tilts towards the
// cursor like a 3D scan. The run cycle is a flat spot silhouette; the leap is a riso photo print.

import { DotCloud } from './dotCloud.js';

// face: which way the cat in the source faces (1 = right, -1 = left, 0 = toward camera).
// height: displayed height in px on desktop. Sheets: frames laid out cols × rows.
export const SPRITES = {
  watch: { dots: true, src: 'assets/cat/loaf-awake.png', w: 294, h: 213, face: 1, height: 120, ink: true },
  sleep: { dots: true, src: 'assets/cat/loaf-sleep.png', w: 550, h: 456, face: 1, height: 120, ink: true },
  sit: { dots: true, src: 'assets/cat/sit-tabby.png', w: 584, h: 619, face: 0, height: 168, ink: true },
  run: { src: 'assets/cat/run-sheet.png', w: 300, h: 111, face: -1, height: 96, ink: false, sheet: { cols: 10, rows: 6, frames: 59, fps: 20 } },
  leap: { src: 'assets/cat/gallop-sheet.png', w: 260, h: 214, face: -1, height: 150, ink: true, sheet: { cols: 9, rows: 1, frames: 9, use: [0, 3, 4, 5, 8] } },
};

const STATE_SPRITE = {
  idle: 'watch', watching: 'watch', walking: 'run', chasing: 'run', stalking: 'watch',
  jumping: 'leap', landing: 'watch', grooming: 'sit', curling: 'sleep', sleeping: 'sleep', waking: 'watch',
};

/** Position a mask/background on frame `f` of a sprite sheet. */
function frameStyle(s, f) {
  if (!s.sheet) return { size: '100% 100%', pos: '0 0' };
  const { cols, rows } = s.sheet;
  const c = f % cols, r = Math.floor(f / cols);
  return {
    size: `${cols * 100}% ${rows * 100}%`,
    pos: `${cols > 1 ? (c / (cols - 1)) * 100 : 0}% ${rows > 1 ? (r / (rows - 1)) * 100 : 0}%`,
  };
}

export class PhotoCat {
  constructor(layer) {
    this.root = document.createElement('div');
    this.root.className = 'cat-photo';
    this.shadow = document.createElement('div');
    this.shadow.className = 'cat-shadow';
    this.root.appendChild(this.shadow);
    this.els = {};
    for (const [k, s] of Object.entries(SPRITES)) {
      const el = document.createElement('div');
      if (s.dots) {
        el.className = `cs cs-${k} cs-dotted`;
        el.innerHTML = '<canvas class="cs-dots"></canvas>';
        this.root.appendChild(el);
        this.els[k] = { el, canvas: el.firstElementChild, cloud: new DotCloud(s.src), yaw: 0, pitch: 0, frame: -1 };
        continue;
      }
      el.className = `cs cs-${k}${s.ink ? ' has-ink' : ''}`;
      el.innerHTML = `<div class="cs-plate"></div>${s.ink ? '<div class="cs-ink"></div>' : ''}`;
      const plate = el.firstElementChild, ink = el.querySelector('.cs-ink');
      plate.style.webkitMaskImage = plate.style.maskImage = `url(${s.src})`;
      if (ink) ink.style.backgroundImage = `url(${s.src})`;
      const fs = frameStyle(s, 0);
      [plate, ink].forEach((n) => { if (n) { n.style.webkitMaskSize = n.style.maskSize = n.style.backgroundSize = fs.size; } });
      this.root.appendChild(el);
      this.els[k] = { el, plate, ink, frame: -1 };
    }
    layer.appendChild(this.root);
    this.active = null;
    this.runAcc = 0;
    this.lastT = 0;
  }

  get scale() { return innerWidth < 560 ? 0.62 : innerWidth < 920 ? 0.8 : 1; }

  size(k) { const s = SPRITES[k]; const h = s.height * this.scale; return [h * (s.w / s.h), h]; }

  setFrame(k, f) {
    const e = this.els[k];
    if (!e.plate || e.frame === f) return;
    e.frame = f;
    const { pos } = frameStyle(SPRITES[k], f);
    e.plate.style.webkitMaskPosition = e.plate.style.maskPosition = pos;
    if (e.ink) e.ink.style.backgroundPosition = pos;
  }

  render(cat) {
    const dt = Math.max(0, Math.min(0.1, cat.time - this.lastT));
    this.lastT = cat.time;
    const k = STATE_SPRITE[cat.st] || 'watch';
    if (k !== this.active) {
      if (this.active) this.els[this.active].el.classList.remove('on');
      this.els[k].el.classList.add('on');
      this.active = k;
    }
    const p = cat.pose, t = cat.time;
    const speed = Math.hypot(cat.vx, cat.vy);
    let bob = 0, rot = 0, sx = 1, sy = 1, wig = 0;

    // Animation frames
    if (k === 'run') {
      const s = SPRITES.run.sheet;
      // The stride follows real speed: slow amble when walking, full gallop when chasing.
      this.runAcc += dt * s.fps * Math.max(0.3, Math.min(1.7, speed / 190));
      this.setFrame('run', Math.floor(this.runAcc) % s.frames);
    } else if (k === 'leap') {
      const use = SPRITES.leap.sheet.use;
      const u = Math.min(0.999, cat.stT / Math.max(0.01, cat.stDur));
      this.setFrame('leap', use[Math.floor(u * use.length)]);
    }

    switch (cat.st) {
      case 'stalking': sy = 0.92; sx = 1.04; wig = Math.sin(t * 22) * 2.2; break;   // rear-end wiggle before the pounce
      case 'landing': sy = 0.9; sx = 1.07; break;
      case 'waking': sx = 1 + Math.sin(Math.min(1, cat.stT / cat.stDur) * Math.PI) * 0.08; break;
      case 'jumping': {
        const u = Math.min(1, cat.stT / cat.stDur);
        rot = (u - 0.5) * 18 * (cat.jump && cat.jump.x1 >= cat.jump.x0 ? 1 : -1);
        break;
      }
      case 'grooming': rot = Math.sin(t * 1.3) * 1.2; break;
      case 'walking': case 'chasing': bob = -Math.abs(Math.sin(this.runAcc * 0.33)) * 1.5; break;
      default: sy = 1 + Math.sin(p.breath) * (cat.st === 'sleeping' ? 0.018 : 0.008); // breathing
    }

    const face = SPRITES[k].face;
    let flip = face === 0 ? 1 : cat.faceScale * face;
    if (Math.abs(flip) < 0.15) flip = Math.sign(flip || 1) * 0.15;

    for (const [key, e] of Object.entries(this.els)) {
      const [w, h] = this.size(key);
      const fl = SPRITES[key].face === 0 ? 1 : flip;
      e.el.style.width = `${w}px`; e.el.style.height = `${h}px`;
      e.el.style.transform = `translate3d(${(cat.x - w / 2 + wig).toFixed(1)}px, ${(cat.y - h + bob).toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${(fl * sx).toFixed(3)}, ${sy.toFixed(3)})`;
    }

    // Dot cloud: turn towards the cursor (smoothed), as if she's watching it.
    const d = this.els[k];
    if (d.cloud) {
      const [w, h] = this.size(k);
      const dpr = Math.min(2, devicePixelRatio || 1);
      const cw = Math.round(w * 1.3), ch = Math.round(h * 1.3);
      if (d.canvas.width !== cw * dpr) { d.canvas.width = cw * dpr; d.canvas.height = ch * dpr; d.ctx = d.canvas.getContext('2d'); }
      const ptr = cat.ptr || { x: cat.x, y: cat.y - h / 2 };
      const sign = (SPRITES[k].face === 0 ? 1 : Math.sign(flip)) || 1;
      const tyaw = Math.max(-1, Math.min(1, (ptr.x - cat.x) / 480)) * 0.36 * sign;
      const tpitch = Math.max(-1, Math.min(1, (ptr.y - (cat.y - h / 2)) / 480)) * 0.16;
      d.yaw += (tyaw - d.yaw) * Math.min(1, dt * 4); d.pitch += (tpitch - d.pitch) * Math.min(1, dt * 4);
      if (!this.spotT || t - this.spotT > 0.5) { this.spot = getComputedStyle(document.documentElement).getPropertyValue('--cat-spot').trim() || '#FF48A8'; this.spotT = t; }
      d.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      d.cloud.draw(d.ctx, cw, ch, w, d.yaw, d.pitch, this.spot, t);
    }

    // Ground shadow: stays on the ground during a leap and shrinks with height.
    let gy = cat.y, lift = 0;
    if (cat.st === 'jumping' && cat.jump) {
      const u = Math.min(1, cat.stT / cat.stDur);
      gy = cat.jump.y0 + (cat.jump.y1 - cat.jump.y0) * u;
      lift = Math.max(0, gy - cat.y);
    }
    const [w] = this.size(k);
    const sw = w * 0.7 * Math.max(0.45, 1 - lift / 260);
    this.shadow.style.width = `${sw}px`;
    this.shadow.style.transform = `translate3d(${(cat.x - sw / 2).toFixed(1)}px, ${(gy - 8).toFixed(1)}px, 0)`;
    this.shadow.style.opacity = (0.2 * Math.max(0.3, 1 - lift / 220)).toFixed(2);
  }
}
