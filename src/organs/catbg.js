// Background for the organ pages: she purrs softly the whole time. (She only meows when you touch her.)
import { makePurr } from './purr.js';

let purr = null;
export function start() {
  stop();
  purr = makePurr(); purr.level(0.22); purr.set(true); purr.enable(true);
}
export function stop() {
  if (purr) { purr.close(); purr = null; }
}
