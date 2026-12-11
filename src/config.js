// Brand assets — the two official PUPIL lockups (mark + wordmark + tagline), nothing else.
// Files are transparent cutouts of the designer's originals (tools/cutout.py); colours untouched.
export const BRAND = {
  logoColor: { src: 'assets/brand/pupil-lockup-posterized-cut.png', w: 619, h: 352 },
  logoBlack: { src: 'assets/brand/pupil-lockup-silhouette-cut.png', w: 1002, h: 502 },
  tagline: 'Look Closer. Better Cat Healthcare.',
};

export const ROUTES = [
  { path: '/', n: '00', label: 'Cat', title: 'PUPIL' },
  { path: '/pet', n: '01', label: 'Petting', title: 'Petting — PUPIL' },
  { path: '/eye', n: '02', label: 'Eyes', title: 'Eyes — PUPIL' },
  { path: '/ear', n: '03', label: 'Ears', title: 'Ears — PUPIL' },
  { path: '/nose', n: '04', label: 'Nose', title: 'Nose — PUPIL' },
  { path: '/whiskers', n: '05', label: 'Whiskers', title: 'Whiskers — PUPIL' },
  { path: '/leap', n: '06', label: 'Hind leg', title: 'Hind leg — PUPIL' },
  { path: '/paw', n: '07', label: 'Paw', title: 'Paw — PUPIL' },
  { path: '/insurance', n: '08', label: 'Insurance', title: 'Insurance Reader — PUPIL' },
];
