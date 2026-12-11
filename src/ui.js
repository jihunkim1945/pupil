import { BRAND } from './config.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function announce(msg) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  requestAnimationFrame(() => { live.textContent = msg; });
}

/**
 * PUPIL logo. variant:
 *  'auto'  — colour lockup by day, black lockup (shown white) at night. For large placements.
 *  'black' — black lockup, shown white at night. For header/footer.
 *  'color-fixed' / 'black-fixed' — never swapped or inverted (e.g. on a white card).
 */
export function logo({ variant = 'auto', cls = '', eager = false, alt = `PUPIL — ${BRAND.tagline}` } = {}) {
  const img = (d, c, a) => `<img class="logo-img ${c}" src="${d.src}" width="${d.w}" height="${d.h}" alt="${esc(a)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} />`;
  if (variant === 'auto') return `<span class="logo ${cls}">${img(BRAND.logoColor, 'day-only', alt)}${img(BRAND.logoBlack, 'night-only invert-night', alt)}</span>`;
  if (variant === 'black') return `<span class="logo ${cls}">${img(BRAND.logoBlack, 'invert-night', alt)}</span>`;
  if (variant === 'black-fixed') return `<span class="logo ${cls}">${img(BRAND.logoBlack, '', alt)}</span>`;
  return `<span class="logo ${cls}">${img(BRAND.logoColor, '', alt)}</span>`;
}

/** Clearly labelled slot for photography the brand will supply. */
export function placeholder(label, { ratio = '4 / 3', cls = '' } = {}) {
  return `<figure class="placeholder ${cls}" style="aspect-ratio:${ratio}" role="img" aria-label="Image placeholder: ${esc(label)}"><span>PHOTO PLACEHOLDER<br>${esc(label)}</span></figure>`;
}

export function sources(items, title = 'Sources & further reading') {
  return `<div class="sources"><span class="label">${esc(title)}</span><ol>${items.map((s) => `<li>${s}</li>`).join('')}</ol></div>`;
}

export function kicker(num, label, extra = '') {
  return `<div class="kicker"><span class="label">${esc(num)}</span><span class="label" style="color:var(--ink)">${esc(label)}</span>${extra ? `<span class="label" style="margin-left:auto">${esc(extra)}</span>` : ''}</div>`;
}

/** Fade-in on scroll for elements with .reveal. Returns a cleanup fn. */
export function observeReveals(root) {
  const els = $$('.reveal', root);
  if (!('IntersectionObserver' in window)) { els.forEach((e) => e.classList.add('in')); return () => {}; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
  els.forEach((e) => io.observe(e));
  return () => io.disconnect();
}

export function download(filename, text, type = 'text/plain') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Riso / scientific components ---------- */
const pct = (n) => `${Math.round(n * 100) / 100}%`;

/**
 * Encyclopaedia entry head: headword (sans), pronunciation + part of speech,
 * a small metadata table, and a standfirst.
 */
export function entryHead({ word, pron = '', pos = 'n.', meta = [], standfirst = '' }) {
  return `<header class="entry-head wrap">
    <div class="eh-word"><h1 class="headword">${esc(word)}</h1>${pron ? `<p class="pron">${esc(pron)} <i>${esc(pos)}</i></p>` : ''}</div>
    <dl class="eh-meta">${meta.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${standfirst ? `<p class="standfirst">${esc(standfirst)}</p>` : ''}
  </header>`;
}

/** Two-column (one on small screens) serif entry text. html is trusted, authored copy. */
export function entryBody(html, { cols = 2, overlay = null } = {}) {
  return `<section class="wrap entry-body-wrap"><div class="entry-body cols-${cols}">${html}</div>${overlay ? overlayCat(overlay) : ''}</section>`;
}

/** A riso-printed cut-out cat laid over the text, as in a scrapbooked field guide. */
export function overlayCat({ src, plate = src, left = 60, top = 10, width = 30, rotate = 0 }) {
  return `<div class="overlay-cat riso-cut${src.includes('/plates/') ? ' is-ink' : ''}" aria-hidden="true" style="left:${left}%;top:${top}%;width:${width}%;transform:rotate(${rotate}deg)">
    <div class="plate" style="-webkit-mask-image:url(${plate});mask-image:url(${plate})"></div><img src="${src}" alt="" /></div>`;
}

/**
 * Annotated specimen plate: a cut-out photo printed as two riso layers
 * (spot-colour plate, slightly off-register, + black) with leader-line callouts.
 * notes: { x, y } point on the photo (0–1), { lx, ly } label position in % of the figure,
 *        side: 'r' (text runs right of lx) or 'l' (text ends at lx), label, value.
 */
export function specimen({ src, w, h, ratio = [4, 3], box = [16, 14, 68], notes = [], caption = '', alt = '' }) {
  const [bl, bt, bw] = box;
  const bh = bw * (ratio[0] / ratio[1]) / (w / h);
  const lines = [], dots = [], labels = [];
  notes.forEach((n, i) => {
    const tx = bl + n.x * bw, ty = bt + n.y * bh;
    const ex = n.side === 'l' ? n.lx + 3 : n.lx - 3;
    lines.push(`<polyline points="${tx},${ty} ${ex},${n.ly} ${n.lx},${n.ly}"/>`);
    dots.push(`<span class="anno-dot" style="left:${pct(tx)};top:${pct(ty)}"></span>`);
    labels.push(`<span class="anno-label ${n.side === 'l' ? 'is-l' : ''}" style="left:${pct(n.lx)};top:${pct(n.ly)}"><b>${String(i + 1).padStart(2, '0')} ${esc(n.label)}</b>${n.value ? `<span>${esc(n.value)}</span>` : ''}</span>`);
  });
  return `<figure class="specimen" style="aspect-ratio:${ratio[0]} / ${ratio[1]}">
    <div class="riso-cut" style="left:${pct(bl)};top:${pct(bt)};width:${pct(bw)};height:${pct(bh)}">
      <div class="plate" style="-webkit-mask-image:url(${src});mask-image:url(${src})"></div>
      <img src="${src}" alt="${esc(alt)}" width="${w}" height="${h}" />
    </div>
    <svg class="anno-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>
    ${dots.join('')}${labels.join('')}
    ${caption ? `<figcaption class="fig-cap">${caption}</figcaption>` : ''}
  </figure>`;
}
