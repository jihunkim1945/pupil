// Procedural side-view cat silhouette. One geometry function drives both the live
// resident cat (updated every frame) and the static field-guide diagrams.
// Coordinates: facing right, ground at y = 0, viewBox "-65 -70 130 80".

export const VIEWBOX = '-65 -70 130 80';

export const DEFAULT_POSE = {
  sit: 0, crouch: 0, groom: 0, curl: 0, air: 0, bow: 0, arch: 0,
  gait: 0, swing: 0,
  headLift: 0, headDrop: 0,
  tailUp: 0.55, tailWave: 0, tailPuff: 0, tailTwitch: 0,
  earFlat: 0, earForward: 0,
  eyeOpen: 1, pupil: 0.3,
  breath: 0,
};

const lerp = (a, b, t) => a + (b - a) * t;
const lp = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const rad = (d) => (d * Math.PI) / 180;
const f = (n) => Math.round(n * 10) / 10;

export function computeCat(pose) {
  const p = { ...DEFAULT_POSE, ...pose };
  // Hip (H) and shoulder (S) positions for each base posture, blended.
  let H = [-17, -23], S = [15, -25];
  H = lp(H, [-12, -9], p.sit); S = lp(S, [9, -31], p.sit);
  H = lp(H, [-21, -25], p.air); S = lp(S, [20, -27], p.air);
  H = lp(H, [-17, -27], p.bow); S = lp(S, [13, -13], p.bow);
  const cr = p.crouch * 7;
  H = [H[0], H[1] + cr]; S = [S[0] + p.crouch * 2, S[1] + cr * 1.1];
  const breath = Math.sin(p.breath) * 0.6;

  // Body: a thick quadratic stroke from hip to shoulder; arch raises the middle.
  const mid = lp(H, S, 0.5);
  const C = [mid[0], mid[1] - 2 - p.arch * 16 - p.air * 1 + breath];
  const bodyW = 19 + p.sit * 2 + p.arch * 1;

  // Head
  let Hd = add(S, [9, -10]);
  Hd = add(Hd, [p.headLift * 2, -p.headLift * 4]);
  Hd = lp(Hd, add(S, [7, 3]), p.groom * 0.85);
  Hd = lp(Hd, add(S, [10, 4]), p.headDrop);
  Hd = lp(Hd, add(S, [8, -3]), p.bow * 0.6);
  const headRot = -p.headLift * 18 + p.groom * 38 + p.headDrop * 22;

  // Legs: attach points
  const att = {
    fn: add(S, [3, 5]), ff: add(S, [-3, 5]),
    rn: add(H, [3, 6]), rf: add(H, [-3, 6]),
  };
  const sw = p.swing;
  const gaitFoot = (a, off) => {
    const ph = p.gait + off;
    return [a[0] + 1 + Math.sin(ph) * 10 * sw, -Math.max(0, Math.cos(ph)) * 5 * sw];
  };
  let feet = {
    fn: gaitFoot(att.fn, 0), ff: gaitFoot(att.ff, Math.PI),
    rn: gaitFoot(att.rn, Math.PI), rf: gaitFoot(att.rf, 0),
  };
  // Sitting: front legs vertical, hind feet tucked forward under the haunch.
  const sitFeet = { fn: [S[0] + 3, 0], ff: [S[0] - 1, 0], rn: [H[0] + 13, 0], rf: [H[0] + 10, 0] };
  const airFeet = { fn: add(S, [15, 7]), ff: add(S, [11, 9]), rn: add(H, [-15, 7]), rf: add(H, [-11, 9]) };
  const bowFeet = { fn: [S[0] + 16, 0], ff: [S[0] + 12, 0], rn: [H[0] + 1, 0], rf: [H[0] - 3, 0] };
  for (const k of Object.keys(feet)) {
    feet[k] = lp(feet[k], sitFeet[k], p.sit);
    feet[k] = lp(feet[k], airFeet[k], p.air);
    feet[k] = lp(feet[k], bowFeet[k], p.bow);
  }
  // Grooming: near forepaw lifts to the mouth.
  feet.fn = lp(feet.fn, add(Hd, [4, 6]), p.groom);

  // Tail: three segments, angles in degrees (y down). tailUp: 0 = low, 1 = high.
  const T0 = add(H, [-9, -3]);
  const u = p.tailUp;
  const wave = p.tailWave;
  const a1 = lerp(165, 252, u) + wave * 6;
  const a2 = a1 + lerp(-8, 22, u) + wave * 16;
  const a3 = a2 + lerp(6, 34, u) + wave * 26 + p.tailTwitch * 40;
  const seg = 9 + p.tailPuff * 1;
  const P1 = add(T0, [Math.cos(rad(a1)) * seg, Math.sin(rad(a1)) * seg]);
  const P2 = add(P1, [Math.cos(rad(a2)) * seg, Math.sin(rad(a2)) * seg]);
  const P3 = add(P2, [Math.cos(rad(a3)) * (seg - 1), Math.sin(rad(a3)) * (seg - 1)]);
  // Sitting cats wrap the tail along the ground.
  const sitTail = [add(H, [-10, 4]), add(H, [-6, 9]), add(H, [10, 9]), add(H, [20, 8])];
  const t = Math.min(1, p.sit * (1 - Math.max(0, u - 0.6) * 2.5));
  const tail = [lp(T0, sitTail[0], t), lp(P1, sitTail[1], t), lp(P2, sitTail[2], t), lp(P3, sitTail[3], t)];
  const tailW = 4.6 + p.tailPuff * 6;

  // Ears (relative to head centre, before head rotation)
  const ef = p.earFlat, ew = p.earForward;
  const ear1 = [[-7, -5], [lerp(-6, -12, ef) + ew * 2, lerp(-17, -11, ef)], [-1, -9]];
  const ear2 = [[0, -9], [lerp(5, -2, ef) + ew * 2, lerp(-17, -12, ef)], [6, -6]];

  return { H, S, C, bodyW, Hd, headRot, att, feet, tail, tailW, ear1, ear2, p, breath };
}

const pts = (arr) => arr.map((q) => `${f(q[0])},${f(q[1])}`).join(' ');

export function geoAttrs(g) {
  const { H, S, C, Hd, headRot, att, feet, tail, p } = g;
  return {
    body: `M${f(H[0])},${f(H[1])} Q${f(C[0])},${f(C[1])} ${f(S[0])},${f(S[1])}`,
    haunch: [f(H[0]), f(H[1] + 1), f(11 + p.sit * 2)],
    chest: [f(S[0] + 1), f(S[1] + 1), 10],
    head: `translate(${f(Hd[0])} ${f(Hd[1])}) rotate(${f(headRot)})`,
    legs: ['rf', 'ff', 'rn', 'fn'].map((k) => [f(att[k][0]), f(att[k][1]), f(feet[k][0]), f(feet[k][1])]),
    tail: `M${f(tail[0][0])},${f(tail[0][1])} C${f(tail[1][0])},${f(tail[1][1])} ${f(tail[2][0])},${f(tail[2][1])} ${f(tail[3][0])},${f(tail[3][1])}`,
    ear1: pts(g.ear1), ear2: pts(g.ear2),
    eyeRy: f(Math.max(0.15, 2.3 * p.eyeOpen)),
    pupilRx: f(0.45 + 1.55 * p.pupil),
    pupilRy: f(Math.max(0.1, 2.1 * p.eyeOpen)),
  };
}

/** Static SVG string for diagrams. */
const rotP = (q, deg) => { const r = rad(deg); return [q[0] * Math.cos(r) - q[1] * Math.sin(r), q[0] * Math.sin(r) + q[1] * Math.cos(r)]; };
const escT = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Named anatomical points for annotation leaders. */
export function catPoints(g) {
  const mid = [0.25 * g.H[0] + 0.5 * g.C[0] + 0.25 * g.S[0], 0.25 * g.H[1] + 0.5 * g.C[1] + 0.25 * g.S[1]];
  return {
    tail: g.tail[3],
    ear: add(g.Hd, rotP(g.ear2[1], g.headRot)),
    eye: add(g.Hd, rotP([3.4, -2], g.headRot)),
    back: [mid[0], mid[1] - g.bodyW / 2 + 1],
    belly: [mid[0], mid[1] + g.bodyW / 2 - 1],
    paw: g.feet.fn,
    haunch: g.H,
  };
}

export function catSVG(pose, { label = '', cls = '', showEye = true, curled = false, annos = [] } = {}) {
  const g = computeCat(pose);
  const a = geoAttrs(g);
  const legs = a.legs.map(([x1, y1, x2, y2], i) => `<line class="limb" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-width="5.2"/>`).join('');
  const body = curled ? curledGroup(0) : `
    <path class="limb" d="${a.tail}" stroke-width="${f(g.tailW)}"/>
    <path class="stripe" d="${a.tail}" stroke-width="${f(g.tailW - 0.6)}" stroke-dasharray="2.2 3.6"/>
    ${legs}
    <path class="limb" d="${a.body}" stroke-width="${f(g.bodyW)}"/>
    <circle class="fill" cx="${a.haunch[0]}" cy="${a.haunch[1]}" r="${a.haunch[2]}"/>
    <circle class="fill" cx="${a.chest[0]}" cy="${a.chest[1]}" r="${a.chest[2]}"/>
    <path class="stripe" d="${a.body}" stroke-width="${f(g.bodyW - 4)}" stroke-dasharray="2.4 4.6" stroke-dashoffset="-1"/>
    <g transform="${a.head}">
      <polygon class="fill" points="${a.ear1}"/><polygon class="fill" points="${a.ear2}"/>
<circle class="fill" r="9.5"/><ellipse class="fill" cx="7.5" cy="2.5" rx="5.2" ry="4.2"/>
      <path class="stripe" d="M-4,-8.6 l1.2,4.2 M-0.6,-9.4 l0.2,4.4 M2.8,-8.6 l-0.8,4" stroke-width="1.4"/>
      <path class="stripe" d="M-8.6,-1 l3.6,0.8 M-8.8,2.4 l3.4,-0.2" stroke-width="1.2"/>
      <ellipse class="nose" cx="12.4" cy="0.6" rx="1.3" ry="1"/>
      ${showEye ? `<ellipse class="eye" cx="3.2" cy="-2" rx="2.6" ry="${a.eyeRy}"/><ellipse class="pupil" cx="3.6" cy="-2" rx="${a.pupilRx}" ry="${a.pupilRy}"/>` : ''}
    </g>`;
  // Leader-line annotations: square marker on the body part, elbow line, mono label in the margin.
  const pts = catPoints(g);
  const notes = annos.map((n, i) => {
    const p = pts[n.at]; if (!p) return '';
    const right = n.side !== 'l';
    const lx = right ? 70 : -70, ly = p[1] + (n.dy || 0);
    const ex = right ? lx - 5 : lx + 5;
    const anchor = right ? 'start' : 'end';
    const tx = right ? lx + 1.5 : lx - 1.5;
    return `<g class="anno"><polyline points="${f(p[0])},${f(p[1])} ${ex},${f(ly)} ${lx},${f(ly)}"/><rect x="${f(p[0] - 1.3)}" y="${f(p[1] - 1.3)}" width="2.6" height="2.6"/>`
      + `<text x="${tx}" y="${f(ly - 0.8)}" text-anchor="${anchor}" class="anno-t">${String(i + 1).padStart(2, '0')} ${escT(n.label)}</text>`
      + (n.value ? `<text x="${tx}" y="${f(ly + 4)}" text-anchor="${anchor}" class="anno-v">${escT(n.value)}</text>` : '') + '</g>';
  }).join('');
  const vb = annos.length ? '-100 -78 200 92' : VIEWBOX;
  return `<svg class="cat-figure ${cls}" viewBox="${vb}" role="img" aria-label="${label}"><line x1="-64" y1="0.5" x2="64" y2="0.5" class="ground"/>${body}${notes}</svg>`;
}

export function curledGroup(breath) {
  const s = 1 + Math.sin(breath) * 0.03;
  return `<g class="curled-inner" transform="translate(0 0) scale(1 ${s.toFixed(3)})">
    <ellipse class="fill" cx="-2" cy="-11" rx="25" ry="11.5"/>
    <circle class="fill" cx="17" cy="-10" r="9"/>
    <polygon class="fill" points="11,-15 13,-25 18,-17"/><polygon class="fill" points="18,-17 24,-24 24,-13"/>
    <path class="limb" d="M-25,-6 C-26,6 4,7 26,1" stroke-width="5.5"/>
    <path class="eye-closed" d="M17,-10 q3,2 6,0" fill="none" stroke-width="1.2" stroke-linecap="round"/>
  </g>`;
}
