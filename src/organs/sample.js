// Loads a sound file once into the shared audio context and keeps the decoded buffer.
import * as song from './song.js';
const cache = {};
export function sample(url) {
  if (!cache[url]) cache[url] = fetch(url).then((r) => r.arrayBuffer()).then((b) => song.context().decodeAudioData(b));
  return cache[url];
}
