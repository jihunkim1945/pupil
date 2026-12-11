// The resident cat: a small behavioural state machine.
// States: idle · watching · walking · chasing · stalking · jumping · landing ·
//         grooming · curling · sleeping · waking
// It never captures pointer events, keeps its distance from links/buttons/inputs,
// and settles down on reading-heavy pages (setCalm).
import { DEFAULT_POSE } from './geometry.js';
import { PhotoCat } from './photoCat.js';
import { settings, env } from '../state.js';

const NS = 'http://www.w3.org/2000/svg';
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const INTERACTIVE = 'a, button, input, select, textarea, label, summary, [role="button"], [role="slider"], [data-cat-avoid]';

// Behaviour parameters: day is slow and contemplative, night is quick and playful.
const MODES = {
  day: { walk: 52, run: 210, react: [0.7, 1.6], chaseP: 0.35, pounceP: 0.25, distract: 0.07, exploreP: 0.45, groomAfter: 6, sleepAfter: 13, jumpDur: 0.62, wake: 1.1 },
  night: { walk: 95, run: 400, react: [0.18, 0.5], chaseP: 0.82, pounceP: 0.6, distract: 0.025, exploreP: 0.3, groomAfter: 15, sleepAfter: 28, jumpDur: 0.46, wake: 0.35 },
};

export class CatEngine {
  constructor(layer, pawCanvas) {
    this.layer = layer;
    this.paws = new PawTrail(pawCanvas);
    this.view = new PhotoCat(layer);
    this.x = innerWidth * 0.82; this.y = innerHeight - 26;
    this.vx = 0; this.vy = 0;
    this.facing = -1; this.faceScale = -1;
    this.pose = { ...DEFAULT_POSE };
    this.st = 'sleeping'; this.stT = 0; this.stDur = 0;
    this.pose.curl = 1;
    this.target = null;
    this.jump = null;
    this.calm = false;
    this.nextBlink = rand(2, 5); this.blinkT = 0;
    this.decideIn = 1;
    this.stepAcc = 0; this.stepSide = 1;
    this.ptr = { x: innerWidth / 2, y: innerHeight / 2, t: -99, overUI: false, seen: false, speed: 0 };
    this.time = 0;
    this.running = false;
  }

  get P() { return MODES[settings.mode] || MODES.day; }

  start() {
    const onMove = (e) => {
      const now = this.time;
      const dx = e.clientX - this.ptr.x, dy = e.clientY - this.ptr.y;
      const dtp = Math.max(0.016, now - this.ptr.t);
      this.ptr.speed = Math.hypot(dx, dy) / dtp;
      this.ptr.x = e.clientX; this.ptr.y = e.clientY; this.ptr.t = now; this.ptr.seen = true;
      this.ptr.overUI = !!(e.target instanceof Element && e.target.closest(INTERACTIVE));
    };
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerdown', onMove, { passive: true });
    // Typing means reading/working: the cat backs off.
    addEventListener('keydown', () => { this.ptr.overUI = true; }, { passive: true });
    addEventListener('resize', () => { this.paws.resize(); this.keepInBounds(); });
    document.addEventListener('visibilitychange', () => { this.last = performance.now(); });
    this.paws.resize();
    this.refresh();
    this.running = true;
    this.last = performance.now();
    const tick = (ts) => {
      const dt = Math.min(0.05, (ts - this.last) / 1000);
      this.last = ts;
      if (!document.hidden) this.update(dt);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /** Re-read settings (visibility, reduced motion). */
  refresh() {
    this.layer.dataset.hidden = String(!settings.cat);
    if (!settings.cat) this.paws.clear();
    if (env.reducedMotion) {
      // A still, sleeping cat in the corner — present, but motionless.
      this.x = innerWidth - 130; this.y = innerHeight - 18;
      this.set('sleeping'); Object.assign(this.pose, { curl: 1 });
      this.paws.clear();
      this.render(0);
    }
  }

  setCalm(on) {
    this.calm = on;
    if (on && !['sleeping', 'curling'].includes(this.st)) {
      this.target = { x: clamp(innerWidth - 80, 60, innerWidth - 60), y: innerHeight - 20 };
      this.set('walking');
    }
  }

  onModeChange(mode) {
    if (env.reducedMotion) return;
    if (mode === 'night') {
      if (this.st === 'sleeping' || this.st === 'curling') this.set('waking', 0.5);
      else this.set('watching', rand(0.3, 0.8));
    } else if (this.st !== 'sleeping') {
      this.set('grooming', rand(2.5, 4));
    }
  }

  set(st, dur = 0) { this.st = st; this.stT = 0; this.stDur = dur; }

  bounds() {
    const top = 64 + 190;
    return { x0: 90, x1: innerWidth - 90, y0: Math.min(top, innerHeight - 30), y1: innerHeight - 14 };
  }

  keepInBounds() {
    const b = this.bounds();
    this.x = clamp(this.x, b.x0, b.x1); this.y = clamp(this.y, b.y0, b.y1);
  }

  /** Steer toward a point with acceleration and arrival slow-down. Returns remaining distance. */
  steer(tx, ty, maxSpeed, dt, accel = 4) {
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy);
    const want = d < 1 ? 0 : Math.min(maxSpeed, d * 2.4);
    const vx = d < 1 ? 0 : (dx / d) * want, vy = d < 1 ? 0 : (dy / d) * want;
    const k = ease(accel, dt);
    this.vx += (vx - this.vx) * k; this.vy += (vy - this.vy) * k;
    return d;
  }

  brake(dt, rate = 7) { const k = ease(rate, dt); this.vx -= this.vx * k; this.vy -= this.vy * k; }

  update(dt) {
    this.time += dt;
    if (!settings.cat) return;
    if (env.reducedMotion) return;
    const P = this.P;
    const now = this.time;
    const idle = now - this.ptr.t;              // seconds since the pointer last moved
    const active = this.ptr.seen && idle < 1.2;
    const px = this.ptr.x, py = this.ptr.y;
    const dxp = px - this.x, dyp = py - (this.y - 70);
    const dist = Math.hypot(dxp, dyp);
    const b = this.bounds();
    this.stT += dt;
    this.decideIn -= dt;

    // Default pose target; states override below.
    const T = { ...DEFAULT_POSE, pupil: settings.mode === 'night' ? 0.85 : 0.15, tailUp: 0.55, breath: this.pose.breath + dt * 2.2 };
    T.tailWave = Math.sin(now * (settings.mode === 'night' ? 3.2 : 1.6)) * 0.6;
    let faceTo = null;

    switch (this.st) {
      case 'idle': {
        this.brake(dt);
        T.tailUp = 0.6;
        if (this.decideIn <= 0) {
          this.decideIn = rand(1.2, 2.8);
          if (this.calm) { if (idle > 2) this.set('curling', 1.4); }
          else if (active && dist > 140) this.set('watching', rand(...P.react) + 0.8);
          else if (idle > P.groomAfter) this.set('grooming', rand(3, 5));
          else if (Math.random() < P.exploreP) {
            this.target = { x: rand(b.x0, b.x1), y: rand(Math.max(b.y0, innerHeight * 0.45), b.y1) };
            this.set('walking');
          } else if (Math.random() < 0.3) this.set('watching', rand(1.5, 3));
        }
        break;
      }
      case 'watching': {
        this.brake(dt);
        T.sit = 1;
        T.headLift = clamp((this.y - 40 - py) / 260, -0.3, 1);
        T.earForward = active ? 1 : 0;
        T.tailWave *= 0.5;
        if (this.stT > 0.25) faceTo = px;   // the turn comes after a beat, not instantly
        if (this.stT > this.stDur) {
          if (!this.calm && active && !this.ptr.overUI && dist > 90 && Math.random() < P.chaseP) this.set('chasing');
          else if (idle > P.sleepAfter) this.set('curling', 1.4);
          else if (idle > P.groomAfter) this.set('grooming', rand(3, 5.5));
          else if (active) this.set('watching', rand(0.8, 2));
          else this.set('idle');
        }
        break;
      }
      case 'walking': {
        const t = this.target || { x: this.x, y: this.y };
        const d = this.steer(t.x, t.y, P.walk, dt, 3);
        T.tailUp = 0.65;
        if (d < 6) { this.target = null; this.set(this.calm ? 'curling' : 'idle', 1.4); this.decideIn = rand(0.6, 1.5); }
        else if (!this.calm && active && dist < 260 && Math.random() < dt * 0.8) this.set('watching', rand(...P.react));
        break;
      }
      case 'chasing': {
        // Aim to arrive just below and beside the pointer, never on top of it.
        const side = dxp >= 0 ? -1 : 1;
        let tx = px + side * 80, ty = py + 70;
        if (this.ptr.overUI) {             // keep a respectful distance from controls
          const k = 200 / Math.max(dist, 1);
          tx = px - dxp * k; ty = py + 40 - dyp * k;
        }
        tx = clamp(tx, b.x0, b.x1); ty = clamp(ty, b.y0, b.y1);
        const d = this.steer(tx, ty, P.run, dt, settings.mode === 'night' ? 6 : 3.5);
        T.crouch = 0.3; T.tailUp = 0.35; T.earForward = 1;
        T.pupil = Math.min(1, T.pupil + 0.3);
        if (this.ptr.overUI && d < 20) this.set('watching', rand(1, 2));
        else if (!this.ptr.overUI && dist < 190 && py < this.y - 40 && this.stT > 0.4 && Math.random() < P.pounceP * dt * 3) this.set('stalking', settings.mode === 'night' ? rand(0.25, 0.45) : rand(0.5, 0.9));
        else if (d < 12) this.set('watching', rand(0.4, 1.2));
        else if (idle > 1.4) this.set('watching', rand(0.8, 1.6));
        else if (Math.random() < P.distract * dt) this.set(Math.random() < 0.5 ? 'grooming' : 'watching', rand(1.4, 2.6)); // …got distracted
        break;
      }
      case 'stalking': {
        // Crouch, eyes wide, rear wiggle — then the pounce.
        this.brake(dt, 12);
        T.crouch = 1; T.tailUp = 0.15; T.tailTwitch = Math.sin(now * 22) * 0.6; T.pupil = 1; T.earForward = 1;
        T.swing = 0; T.breath = this.pose.breath + dt * 18;
        faceTo = px;
        if (this.stT > this.stDur) {
          const d = Math.min(Math.hypot(dxp, dyp), 280);
          const ang = Math.atan2(py + 70 - this.y, px - this.x);
          const tx = clamp(this.x + Math.cos(ang) * d, b.x0, b.x1);
          const ty = clamp(this.y + Math.sin(ang) * d, b.y0, b.y1);
          this.jump = { x0: this.x, y0: this.y, x1: tx, y1: ty, h: 50 + d * 0.28 + Math.max(0, this.y - ty) * 0.25 };
          this.vx = 0; this.vy = 0;
          this.set('jumping', P.jumpDur);
        }
        break;
      }
      case 'jumping': {
        const j = this.jump; const t = clamp(this.stT / this.stDur, 0, 1);
        const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.x = j.x0 + (j.x1 - j.x0) * e;
        this.y = j.y0 + (j.y1 - j.y0) * e - Math.sin(Math.PI * t) * j.h;
        T.air = Math.sin(Math.PI * Math.min(1, t * 1.15)); T.tailUp = 0.3; T.pupil = 1;
        faceTo = j.x1 > j.x0 ? this.x + 10 : this.x - 10;
        if (t >= 1) { this.y = j.y1; this.set('landing', 0.28); }
        break;
      }
      case 'landing': {
        T.crouch = 0.9; T.tailUp = 0.4;
        if (this.stT > this.stDur) this.set('watching', rand(...P.react) + 0.4);
        break;
      }
      case 'grooming': {
        this.brake(dt);
        T.sit = 1; T.groom = 1; T.headDrop = 0.4 + Math.sin(now * 7) * 0.35; T.eyeOpen = 0.35; T.tailWave *= 0.3;
        if (active && dist < 120 && settings.mode === 'night') this.set('watching', 0.3);
        else if (this.stT > this.stDur) {
          if (idle > P.sleepAfter || this.calm) this.set('curling', 1.4);
          else this.set('idle');
        }
        break;
      }
      case 'curling': {
        this.brake(dt, 10);
        T.sit = 1; T.curl = 1; T.eyeOpen = 0.2;
        if (this.stT > this.stDur) this.set('sleeping');
        break;
      }
      case 'sleeping': {
        this.vx = 0; this.vy = 0;
        T.curl = 1; T.eyeOpen = 0;
        const recentMove = idle < 0.25 && this.ptr.speed > 60;
        if (!this.calm && this.stT > 2 && recentMove) this.wakeTimer = (this.wakeTimer || 0) + dt;
        if (this.wakeTimer > P.wake) { this.wakeTimer = 0; this.set('waking', 0.95); }
        break;
      }
      case 'waking': {
        // Uncurl into a long stretch (play bow), then look around.
        T.curl = 0; T.bow = this.stT < 0.7 ? 1 : 0; T.eyeOpen = 0.6; T.tailUp = 0.9;
        if (this.stT > this.stDur) this.set('watching', rand(0.6, 1.2));
        break;
      }
    }

    // Integrate motion (jumps are positioned directly).
    if (this.st !== 'jumping') {
      this.x += this.vx * dt; this.y += this.vy * dt;
      this.keepInBounds();
    }
    const speed = Math.hypot(this.vx, this.vy);
    if (faceTo === null && speed > 14) faceTo = this.x + this.vx;
    if (faceTo !== null && Math.abs(faceTo - this.x) > 12) this.facing = faceTo > this.x ? 1 : -1;
    this.faceScale += (this.facing - this.faceScale) * ease(12, dt);

    // Gait
    T.swing = clamp(speed / 90, 0, 1);
    this.pose.gait += dt * (2 + speed * 0.075);

    // Paw prints follow the actual path, only while feet are on the ground.
    if (speed > 12 && this.st !== 'jumping') {
      this.stepAcc += speed * dt;
      const stride = clamp(10 + speed * 0.05, 12, 30);
      if (this.stepAcc > stride) {
        this.stepAcc = 0; this.stepSide *= -1;
        const ang = Math.atan2(this.vy, this.vx);
        const off = this.stepSide * 4;
        this.paws.add(this.x - Math.sin(ang) * off, this.y - 2 + Math.cos(ang) * off, ang);
      }
    }

    // Blinks
    this.nextBlink -= dt;
    if (this.nextBlink < 0) { this.blinkT = 0.13; this.nextBlink = rand(2.5, 6); }
    if (this.blinkT > 0) { this.blinkT -= dt; T.eyeOpen = Math.min(T.eyeOpen, 0.05); }

    // Ease every pose channel toward its target — this is what makes transitions feel continuous.
    for (const k in T) {
      if (k === 'breath' || k === 'gait') continue;
      const rate = k === 'curl' ? 3.2 : k === 'air' || k === 'crouch' ? 14 : k === 'eyeOpen' ? 22 : 7;
      this.pose[k] += (T[k] - this.pose[k]) * ease(rate, dt);
    }
    this.pose.breath = T.breath;
    this.render(dt);
    this.paws.draw(dt);
  }

  render() { this.view.render(this); }
}

/* Paw-print trail on one canvas: capped count, redrawn only while prints exist. */
class PawTrail {
  constructor(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.prints = []; this.life = 4.2; this.dirty = false;
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.dpr = dpr;
    this.c.width = innerWidth * dpr; this.c.height = innerHeight * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dirty = true;
  }
  add(x, y, ang) {
    this.prints.push({ x, y, ang, age: 0 });
    if (this.prints.length > 36) this.prints.shift();
  }
  clear() { this.prints = []; this.ctx.clearRect(0, 0, innerWidth, innerHeight); }
  draw(dt) {
    if (!this.prints.length) { if (this.dirty) { this.ctx.clearRect(0, 0, innerWidth, innerHeight); this.dirty = false; } return; }
    const ctx = this.ctx;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--paw').trim() || 'rgba(34,37,68,.2)';
    ctx.fillStyle = color;
    for (const p of this.prints) {
      p.age += dt;
      const a = 1 - p.age / this.life;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.ang);
      ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 3.1, 0, 0, Math.PI * 2); ctx.fill();
      for (const [tx, ty] of [[3.6, -2.6], [4.4, -0.8], [4.4, 1.0], [3.6, 2.8]]) { ctx.beginPath(); ctx.arc(tx, ty, 1.05, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    this.prints = this.prints.filter((p) => p.age < this.life);
    this.dirty = true;
  }
}
