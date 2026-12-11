// Custom cursor: a photo of a mouse (in its own colours) by day, a laser dot by night. Fine pointers only.
// The mouse's nose is the hotspot; it turns to face the direction of travel.
import { settings, env } from './state.js';

const MOUSE = { src: 'assets/cursor/mouse.png', w: 220, h: 108, nose: [5, 74] }; // nose in source px
const WIDTH = 64; // displayed width
const S = WIDTH / MOUSE.w;
const NX = MOUSE.nose[0] * S, NY = MOUSE.nose[1] * S;

const MOUSE_HTML = `<div class="mouse-wrap"><div class="mouse-photo" style="width:${WIDTH}px;height:${(MOUSE.h * S).toFixed(1)}px;left:${-NX}px;top:${-NY}px;transform-origin:${NX}px ${NY}px">
  <div class="mp-plate" style="-webkit-mask-image:url(${MOUSE.src});mask-image:url(${MOUSE.src})"></div>
  <div class="mp-ink" style="background-image:url(${MOUSE.src})"></div>
</div></div>`;

export class Cursor {
  constructor(el) { this.el = el; this.x = -80; this.y = -80; this.flip = 1; }
  start() {
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const dx = e.clientX - this.x;
      if (Math.abs(dx) > 2) this.flip = dx < 0 ? 1 : -1; // the photo faces left; mirror when heading right
      this.x = e.clientX; this.y = e.clientY;
      const t = e.target instanceof Element ? e.target : null;
      const overText = t && t.closest('input:not([type=checkbox]):not([type=range]):not([type=file]), textarea, select');
      this.el.classList.toggle('hide', !!overText);
      this.el.classList.toggle('over-link', !!(t && t.closest('a, button, [role=button], label')));
      this.place();
    }, { passive: true });
    document.addEventListener('mouseleave', () => this.el.classList.add('hide'));
    document.addEventListener('mouseenter', () => this.el.classList.remove('hide'));
    this.refresh();
  }
  place() {
    this.el.style.transform = `translate3d(${this.x}px, ${this.y}px, 0)`;
    const m = this.el.querySelector('.mouse-photo');
    if (m) m.style.transform = `scaleX(${this.flip})`;
  }
  refresh() {
    const on = settings.customCursor && env.finePointer;
    document.documentElement.classList.toggle('custom-cursor', on);
    this.el.innerHTML = settings.mode === 'night' ? '<div class="laser"></div>' : MOUSE_HTML;
    this.place();
  }
}
