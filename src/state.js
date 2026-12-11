// Tiny settings store shared by the shell, cat, cursor and pages.
const KEY = 'pupil:settings';
const listeners = new Set();

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
}

const saved = load();
const osReduce = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

export const settings = {
  mode: document.documentElement.dataset.mode === 'night' ? 'night' : 'day',
  cat: saved.cat !== false,
  customCursor: saved.customCursor !== false,
  reduceMotion: saved.reduceMotion ?? null, // null = follow OS
};

export const env = {
  get reducedMotion() { return settings.reduceMotion ?? osReduce.matches; },
  get finePointer() { return finePointer.matches; },
};

export function setSetting(key, value) {
  settings[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify({ mode: settings.mode, cat: settings.cat, customCursor: settings.customCursor, reduceMotion: settings.reduceMotion }));
  } catch { /* storage unavailable: settings still work for this visit */ }
  applyRootClasses();
  listeners.forEach((fn) => fn(key, value));
}

export function onSettings(fn) { listeners.add(fn); return () => listeners.delete(fn); }

export function applyRootClasses() {
  const root = document.documentElement;
  root.dataset.mode = settings.mode;
  root.classList.toggle('reduce-motion', env.reducedMotion);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = settings.mode === 'night' ? '#0C0D10' : '#FFFFFF';
}

osReduce.addEventListener?.('change', () => { applyRootClasses(); listeners.forEach((fn) => fn('reduceMotion', env.reducedMotion)); });
finePointer.addEventListener?.('change', () => listeners.forEach((fn) => fn('pointer', finePointer.matches)));
