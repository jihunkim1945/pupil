// A cat's meow: a recording (tuberatanka, freesound.org #110011), a little higher or lower each time.
// It plays into the open page's sound channel, so leaving the page cuts it.
import * as song from './song.js';
import { sample } from './sample.js';

const URL = 'assets/audio/meow.m4a';
let last = 0, current = null;
sample(URL).catch(() => {});
// One meow at a time, anywhere on the site, and at most one every 10 s; a new page stops the one playing.
export function hush() { try { current?.stop(); } catch {} current = null; }
export function meow(vol = 0.22) {
  const ac = song.context();
  if (ac.state === 'suspended') ac.resume().catch(() => {});
  const now = performance.now();
  if (now - last < 10000) return;   // she won't meow again for 10 s, however much you touch her
  last = now;
  const bus = ac.destination, page = location.hash;
  sample(URL).then((buf) => {
    if (ac.destination !== bus || location.hash !== page) return;   // the page changed while it loaded: stay quiet
    hush();
    const src = ac.createBufferSource(), g = ac.createGain();
    src.buffer = buf; src.playbackRate.value = 0.94 + Math.random() * 0.14;
    g.gain.value = Math.min(1, vol * 1.8);
    src.connect(g); g.connect(ac.destination); src.start();
    current = src; src.onended = () => { if (current === src) current = null; };
  }).catch(() => {});
}
