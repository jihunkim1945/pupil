import { ROUTES, BRAND } from './config.js';
import { settings, setSetting, onSettings, applyRootClasses, env } from './state.js';
import { esc, $, $$, announce, logo, observeReveals } from './ui.js';
import { CatEngine } from './cat/engine.js';
import { Cursor } from './cursor.js';
import { shouldShowIntro, showIntro } from './intro.js';
import * as song from './organs/song.js';
import * as catbg from './organs/catbg.js';
import { hush } from './organs/meow.js';

const pages = {
  '/': () => import('./pages/home.js'),   // the 3D cat
  '/pet': () => import('./pages/pet.js'), // petting
  '/eye': () => import('./pages/eye.js'), // inside her eye: cat vision
  '/ear': () => import('./pages/ear.js'), // inside her ear: cat hearing
  '/nose': () => import('./pages/nose.js'), // inside her nose: cat smell
  '/whiskers': () => import('./pages/whiskers.js'), // feeling the dark with her whiskers
  '/leap': () => import('./pages/leap.js'), // her hind legs: the jump
  '/paw': () => import('./pages/paw.js'), // her paw: the claws
  '/insurance': () => import('./pages/insurance.js'), // 보험 해석기: reads a policy, pulls out what matters
};

applyRootClasses();
document.documentElement.classList.add('bare'); // interactions only: no header, roaming cat or paws

/* ---------- Header ---------- */
function renderHeader() {
  $('#site-header').innerHTML = `
  <div class="wrap">
    <a class="brand-link" href="#/" aria-label="PUPIL — back to the intro">${logo({ variant: 'black', cls: 'header-logo', eager: true, alt: '' })}</a>
    <div class="head-right">
      <button class="night-toggle" id="night-toggle" type="button" aria-pressed="${settings.mode === 'night'}">${settings.mode === 'night' ? 'Day' : 'Night'}</button>
      <button class="mode-toggle" id="mode-toggle" type="button" title="Insurance Reader">
        <span class="eye" aria-hidden="true"></span>
        <span class="visually-hidden">Insurance Reader</span>
      </button>
    </div>
  </div>`;
  // Hover: the pupil opens. Press: straight to the Insurance Reader.
  $('#mode-toggle').addEventListener('click', () => { location.hash = '#/insurance'; });
  // Night mode: the new mode opens through a cat's pupil (toggleMode)
  $('#night-toggle').addEventListener('click', (e) => toggleMode(e.currentTarget));
  // The header logo goes back to the intro (with the index underneath).
  $('.brand-link').addEventListener('click', (e) => {
    e.preventDefault();
    if (document.querySelector('.intro')) return;
    if (parseHash().path !== '/') location.hash = '#/';
    showIntro();
  });
}
function updateModeButton() {
  const b = $('#night-toggle');
  if (b) { b.setAttribute('aria-pressed', String(settings.mode === 'night')); b.textContent = settings.mode === 'night' ? 'Day' : 'Night'; }
}

/* ---------- Mode transition: the new mode opens through a cat's pupil ---------- */
function toggleMode(origin) {
  const next = settings.mode === 'night' ? 'day' : 'night';
  const apply = () => { setSetting('mode', next); updateModeButton(); };
  if (!document.startViewTransition || env.reducedMotion) {
    apply(); announce(`${next === 'night' ? 'Night' : 'Day'} mode on`); return;
  }
  const r = origin.getBoundingClientRect();
  const x = r.left + 18, y = r.top + r.height / 2;
  const root = document.documentElement;
  root.classList.add('vt-mode');
  const vt = document.startViewTransition(apply);
  vt.ready.then(() => {
    const at = `at ${x}px ${y}px`;
    root.animate({
      clipPath: [
        `ellipse(0px 0px ${at})`,
        `ellipse(6px 60px ${at})`,      // a narrow slit pupil…
        `ellipse(30px 180px ${at})`,
        `ellipse(170vmax 170vmax ${at})`, // …dilating until it fills the view
      ],
      offset: [0, 0.22, 0.45, 1],
    }, { duration: 1150, easing: 'cubic-bezier(.7,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
  const guard = setTimeout(() => vt.skipTransition(), 1600);
  vt.updateCallbackDone.catch(() => {});
  vt.finished.finally(() => { clearTimeout(guard); root.classList.remove('vt-mode'); }).catch(() => {});
  announce(`${next === 'night' ? 'Night' : 'Day'} mode on`);
}

/* ---------- Footer ---------- */
function renderFooter() {
  const f = $('#site-footer');
  if (f) { f.hidden = true; f.innerHTML = ''; }
}

/* ---------- Router (hash-based so it runs on any static host) ---------- */
let cleanup = null;
let renderToken = 0;

// Phones get the Insurance Reader only: every route opens it, and the cat, cursor and intro stay off.
const PHONE = matchMedia('(max-width: 720px) and (pointer: coarse)').matches;
document.documentElement.classList.toggle('phone', PHONE);

function parseHash() {
  if (PHONE) return { path: '/insurance', query: new URLSearchParams() };
  const raw = location.hash.replace(/^#/, '') || '/';
  let [path, q = ''] = raw.split('?');
  const query = new URLSearchParams(q);
  if (path.startsWith('/entry/')) { query.set('id', decodeURIComponent(path.slice(7))); path = '/entry'; }
  return { path: pages[path] ? path : '/404', query };
}

async function renderRoute() {
  const token = ++renderToken;
  const { path, query } = parseHash();
  const main = $('#main');
  let mod;
  try { mod = path === '/404' ? null : await pages[path](); } catch (err) { console.error(err); mod = null; }
  if (token !== renderToken) return;
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  song.pageBus();   // the old page's sounds stop here; the new page gets a fresh channel
  catbg.stop(); hush();
  if (['/eye', '/ear', '/nose', '/whiskers', '/leap', '/paw'].includes(path)) catbg.start();   // she purrs (and sometimes meows) behind every organ page
  cat?.setCalm(false);
  document.documentElement.classList.toggle('home-head', path === '/');   // the top line (logo · pupil) shows on the home page only

  const route = ROUTES.find((r) => r.path === path);
  document.title = route ? route.title : 'Not found — PUPIL';

  document.documentElement.dataset.spot = main.dataset.spot = { '/': 'pink', '/eyes': 'blue', '/language': 'pink', '/health': 'green', '/document': 'yellow', '/resources': 'blue', '/about': 'green', '/pet': 'pink', '/eye': 'blue', '/ear': 'yellow', '/nose': 'pink', '/whiskers': 'yellow', '/leap': 'green', '/paw': 'lime', '/insurance': 'blue' }[path] || 'pink';
  main.classList.remove('page-enter');
  if (!mod) {
    location.replace('#/'); return; // the site is interactions only: unknown pages go to the cat
  } else {
    const result = mod.render(main, { query, cat, settings });
    const disconnect = observeReveals(main);
    cleanup = () => { disconnect(); if (typeof result === 'function') result(); };
  }
  if (!document.startViewTransition || env.reducedMotion) { void main.offsetWidth; main.classList.add('page-enter'); }

  const target = query.get('s') && document.getElementById(query.get('s'));
  if (target) target.scrollIntoView({ behavior: 'auto', block: 'start' });
  else window.scrollTo(0, 0);
  const h1 = main.querySelector('h1');
  if (navigatedOnce) { (h1 || main).setAttribute('tabindex', '-1'); (h1 || main).focus({ preventScroll: true }); announce(document.title); }
  navigatedOnce = true;
}
let navigatedOnce = false;

function onHashChange() {
  if (document.startViewTransition && !env.reducedMotion) {
    const root = document.documentElement;
    root.classList.add('vt-route');
    const vt = document.startViewTransition(() => renderRoute());
    const guard = setTimeout(() => vt.skipTransition(), 700); // never let a stalled transition block content
    vt.ready.catch(() => {}); vt.updateCallbackDone.catch(() => {});
    vt.finished.finally(() => { clearTimeout(guard); root.classList.remove('vt-route'); }).catch(() => {});
  } else renderRoute();
}

/* ---------- Boot ---------- */
renderHeader();
renderFooter();
const cat = new CatEngine(document.getElementById('cat-layer'), document.getElementById('paw-layer'));
const cursor = new Cursor(document.getElementById('cursor'));
if (!PHONE) { cat.start(); cursor.start(); }

onSettings((key) => {
  if (key === 'mode') { cat.onModeChange(settings.mode); cursor.refresh(); }
  if (key === 'cat' || key === 'reduceMotion') cat.refresh();
  if (key === 'customCursor' || key === 'pointer' || key === 'mode') cursor.refresh();
});

window.addEventListener('hashchange', onHashChange);
renderRoute();
if (!PHONE && shouldShowIntro()) showIntro();

// Expose for debugging in the console.
window.PUPIL = { cat, cursor, settings };
