// A purr: a looping recording (busukbangak, freesound.org #866343).
// makePurr() → { enable(on), set(on), level(0..1), close() }. Nothing plays until enable(true) after a user gesture.
// It plays into the open page's sound channel, so leaving the page cuts it.
import * as song from './song.js';
import { sample } from './sample.js';

const URL = 'assets/audio/purr.m4a';
export function makePurr() {
  let ac = null, master = null, src = null, on = false, enabled = false, lvl = 0.9, dead = false;
  const build = () => {
    ac = song.context();
    master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
    sample(URL).then((buf) => {
      if (dead) return;
      src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
      src.loopStart = 0.06; src.loopEnd = buf.duration - 0.06;   // skip the encoder's silent edges so the loop doesn't click
      src.connect(master); src.start(0, 0.06);
    }).catch(() => {});
  };
  const apply = () => { if (master) master.gain.setTargetAtTime(enabled && on ? lvl : 0, ac.currentTime, 0.25); };
  return {
    enable(v) { enabled = v; if (v && !ac) build(); if (ac && ac.state === 'suspended') ac.resume(); apply(); },
    set(v) { on = v; apply(); },
    level(v) { if (Math.abs(v - lvl) < 0.02) return; lvl = v; apply(); },
    close() { dead = true; try { src?.stop(); } catch {} try { master?.disconnect(); } catch {} ac = master = src = null; },
  };
}
