// A small "Care" note on every organ page: what someone living with a cat should watch for.
// Shown once you're inside the page (after the dive); opens from a pill next to the back button; clicks inside never reach the page's own handlers.

const TIPS = {
  eye: ['Watch for eye infections.', 'Lots of tears? See a vet.'],
  ear: ['Clean her ears regularly.'],
  nose: ['Sensitive. Keep it moist.', 'Cracked or dry is a warning sign.'],
  leap: ['Flexible, but the joints are weak. Lift her with care.', 'Check that she isn’t limping.'],
  whiskers: ['Very sensitive. Never pull or trim them.'],
  paw: ['Keep the pads from drying out.', 'Wipe between the toes.', 'Trim the claws.'],
  pet: ['Look after her anal glands.', 'Brush her coat.', 'She grooms herself, so skip frequent baths.'],
};

// hidden until the page is entered (the room after the dive); show it with `el.hidden = false`
export function careNote(main, key, shown = false) {
  const tips = TIPS[key]; if (!tips) return { hidden: true };
  const el = document.createElement('details');
  el.className = 'care-note';
  el.innerHTML = `<summary>Care</summary><ul>${tips.map((t) => `<li>${t}</li>`).join('')}</ul>`;
  for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'click', 'touchstart', 'wheel']) el.addEventListener(ev, (e) => e.stopPropagation());
  el.hidden = !shown;
  main.appendChild(el);
  return el;
}
