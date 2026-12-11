// An original music-box lullaby, synthesised live with Web Audio (no recording, nothing borrowed).
// One shared player, so the song keeps going when you move from the cat's ear into the hearing room:
// the home page plays it plainly; the ear page re-routes the same song through a cat's hearing.

let ac = null, out = null, timer = null, stopTimer = null, nextT = 0, step = 0, dest = null;

// [midi note, length in eighths] — 3/4, two phrases.
const MELODY = [
  [76, 2], [79, 1], [81, 1], [79, 2], [76, 2], [74, 2], [72, 2], [74, 2], [76, 1], [79, 1], [76, 2], [74, 6],
  [76, 2], [79, 1], [81, 1], [84, 2], [81, 2], [79, 2], [76, 2], [74, 2], [76, 2], [74, 1], [72, 1], [72, 6],
];
const BASS = [48, 45, 48, 43, 48, 45, 43, 48];    // one per bar
const EIGHTH = 0.3;                                 // seconds
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function context() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    realDest = ac.destination;
    out = ac.createGain(); out.gain.value = 0;
    route(realDest);
    pageBus();
  }
  return ac;
}

// Every page's sounds go to `ac.destination`; that name points at a bus of its own for the page that
// is open. Leaving a page cuts its bus, so nothing it left ringing (or still scheduling) is heard on the
// next page. The lullaby isn't on a page bus: the pages that want it route it themselves.
let realDest = null, bus = null;
export function pageBus() {
  if (!ac) return;
  const old = bus;
  bus = ac.createGain(); bus.connect(realDest);
  Object.defineProperty(ac, 'destination', { value: bus, configurable: true });
  if (old) { old.gain.setTargetAtTime(0, ac.currentTime, 0.04); setTimeout(() => { try { old.disconnect(); } catch {} }, 400); }
}
export function output() { context(); return out; }

// Send the song somewhere else (the ear page's cat-hearing chain), or back to the speakers.
export function route(node) {
  context();
  if (dest === node) return;
  try { out.disconnect(); } catch {}
  out.connect(node); dest = node;
}

// A small music-box tine: a fundamental, its octave, and a faint high partial that rings off quickly
// (the partial sits around 8–11 kHz, where a cat hears far better than we do).
function tine(t, f, v) {
  const parts = [[1, 1, 1.9], [2, 0.32, 0.9], [5.4, 0.07, 0.25]];
  for (const [k, a, d] of parts) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = f * k;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * a, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05);
  }
}
function bass(t, f, v) {
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'triangle'; o.frequency.value = f;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.7);
}

function schedule() {
  while (nextT < ac.currentTime + 0.25) {
    const [m, len] = MELODY[step % MELODY.length];
    // which eighth of the loop this note starts on (for bars)
    let pos = 0; for (let i = 0; i < step % MELODY.length; i++) pos += MELODY[i][1];
    if (pos % 6 === 0) {
      const bar = (pos / 6) % BASS.length;
      bass(nextT, hz(BASS[bar]), 0.09);
      bass(nextT + EIGHTH * 2, hz(BASS[bar] + 7), 0.04);
      if (bar % 2 === 1) tine(nextT + EIGHTH * 3, hz(m + 24), 0.025);   // a high sparkle
    }
    tine(nextT, hz(m), 0.11);
    nextT += len * EIGHTH; step++;
  }
}

export function start() {
  context();
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  clearTimeout(stopTimer); stopTimer = null;
  if (!timer) { nextT = ac.currentTime + 0.05; timer = setInterval(schedule, 60); schedule(); }
}

// Fade the song to a level (0 = silent) over some seconds; silence stops the clock after the fade.
export function fade(level, sec = 0.6) {
  if (!ac) return;
  const g = out.gain, t = ac.currentTime;
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(level, t + sec);
  clearTimeout(stopTimer);
  if (level === 0) stopTimer = setTimeout(() => { clearInterval(timer); timer = null; }, sec * 1000 + 100);
}

export function playing() { return !!timer; }
export function routedTo(node) { return dest === node; }
