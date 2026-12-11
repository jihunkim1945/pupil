// Eye — a cat's eyeball in 3D. It looks back at you, following your hand, and its slit pupil opens
// when you move. Click it and you go in through the pupil, and see through it: your own camera,
// as a cat would see it. Drag across the screen to compare: left of the line is you, right is her.
//
// What the cat view does (simplified, illustrative):
//  · two cone types, not three: reds and greens fall together, blues and yellows stay (dichromat)
//  · softer focus: a cat sees fine detail about 1/6 as sharply as we do
//  · a wider field of view (about 200° against our 180°): more of the room, bent at the edges
//  · much better in dim light: shadows lifted, with the grain of night vision
//  · motion jumps out: whatever moves is picked out, even small and far
import { env } from '../state.js';
import { careNote } from '../features/care.js';

const IRIS = 'assets/crops/iris.png';
const QUAD_VS = `attribute vec2 aP; varying vec2 vUv; void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;

const EYE_FS = `precision highp float; varying vec2 vUv;
uniform vec2 uRes; uniform float uYaw, uPitch, uDist, uPupil, uTime, uR; uniform sampler2D uIris;
mat3 rotY(float a){ float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }
mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }
void main(){
  vec2 p = (vUv * 2.0 - 1.0) * vec2(uRes.x / uRes.y, 1.0);
  vec3 ro = vec3(0.0, 0.0, uDist), rd = normalize(vec3(p * uR, -1.0));
  float b = dot(ro, rd), c = dot(ro, ro) - 1.0, h = b * b - c;
  if (h < 0.0) { gl_FragColor = vec4(0.0); return; }
  float t = -b - sqrt(h);
  vec3 pos = ro + rd * t, n = normalize(pos);
  vec3 loc = rotX(-uPitch) * rotY(-uYaw) * n;                 // the eye's own frame: +z is where it looks
  const float IA = 0.92;                                       // iris half-angle: a cat's iris is huge
  float sIA = sin(IA);
  vec2 q = loc.xy / sIA;                                       // -1..1 across the iris
  float r = length(q);
  vec3 L = normalize(vec3(-0.45, 0.6, 0.75));
  float dif = max(dot(n, L), 0.0);
  vec3 col;
  if (loc.z > cos(IA) - 0.02) {
    vec2 uv = vec2(0.5 + q.x * 0.49, 0.5 - q.y * 0.49);
    vec3 iris = texture2D(uIris, uv).rgb;
    // The slit opens into an ellipse; inside it, the faint green-gold of the tapetum shining back.
    float e = pow(q.x / max(uPupil, 0.02), 2.0) + pow(q.y / 0.8, 2.0);
    float pm = 1.0 - smoothstep(0.82, 1.0, e);
    vec3 tap = vec3(0.10, 0.17, 0.07) * smoothstep(0.15, 0.7, uPupil) * (1.0 - e * 0.7);
    iris = mix(iris, vec3(0.012) + tap, pm);
    iris *= mix(1.0, 0.35, smoothstep(0.78, 1.0, r));         // dark limbal ring
    col = iris * (0.55 + 0.5 * dif);
    float edge = smoothstep(cos(IA) - 0.02, cos(IA) + 0.015, loc.z);
    vec3 scl = vec3(0.92, 0.86, 0.80) * (0.45 + 0.6 * dif);
    col = mix(scl, col, edge);
  } else {
    // Sclera: warm white, pinker and with faint vessels towards the back.
    float back = smoothstep(0.4, -0.6, loc.z);
    float vein = smoothstep(0.75, 1.0, sin(atan(loc.y, loc.x) * 23.0 + loc.z * 9.0) * 0.5 + 0.5) * back * 0.35;
    col = mix(vec3(0.93, 0.88, 0.82), vec3(0.86, 0.62, 0.60), back * 0.6 + vein) * (0.45 + 0.6 * dif);
  }
  // Wet cornea: a window-shaped highlight and a glassy rim.
  vec3 rf = reflect(rd, n);
  float spec = pow(max(dot(rf, L), 0.0), 90.0) * 1.3 + pow(max(dot(rf, L), 0.0), 9.0) * 0.08;
  float fres = pow(1.0 - max(dot(-rd, n), 0.0), 3.0) * 0.3;
  col += vec3(spec + fres);
  float a = clamp(h * 60.0, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}`;

const SEE_FS = `precision mediump float; varying vec2 vUv;
uniform sampler2D uCur, uPrev; uniform vec2 uRes, uVid; uniform float uSplit, uTime, uOpen, uMirror;
vec2 toVid(vec2 uv, float zoom, float bend){
  float sa = uRes.x / uRes.y, va = uVid.x / uVid.y;
  vec2 s = sa > va ? vec2(1.0, va / sa) : vec2(sa / va, 1.0);
  vec2 d = (uv - 0.5) * s;
  d *= 1.0 + bend * dot(d, d);                                 // wide-angle bend at the edges
  vec2 c = d / zoom + 0.5;
  if (uMirror > 0.5) c.x = 1.0 - c.x;
  c.y = 1.0 - c.y;
  return clamp(c, 0.001, 0.999);
}
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime * 3.1) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  vec3 col;
  if (uv.x < uSplit) {
    col = texture2D(uCur, toVid(uv, 1.28, 0.0)).rgb;            // you: narrower view, sharp, full colour
  } else {
    vec2 c = toVid(uv, 1.0, -0.22);                            // her: wider, bent at the edges
    float br = 0.0045 + 0.004 * length(uv - 0.5);
    vec3 s = texture2D(uCur, c).rgb * 0.2;
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      s += texture2D(uCur, c + vec2(cos(a), sin(a)) * br * vec2(uRes.y / uRes.x, 1.0)).rgb * 0.06;
      s += texture2D(uCur, c + vec2(cos(a + 0.39), sin(a + 0.39)) * br * 2.0 * vec2(uRes.y / uRes.x, 1.0)).rgb * 0.04;
    }
    // Two cones: reds and greens collapse together (Machado et al. 2009, deuteranope, as a stand-in).
    vec3 d = vec3(dot(s, vec3(0.367, 0.861, -0.228)), dot(s, vec3(0.280, 0.673, 0.047)), dot(s, vec3(-0.012, 0.043, 0.969)));
    d = clamp(d, 0.0, 1.0);
    d = mix(vec3(dot(d, vec3(0.3, 0.59, 0.11))), d, 0.85);
    float lum = dot(d, vec3(0.3, 0.59, 0.11));
    d = mix(d, (1.0 - exp(-d * 2.2)) / (1.0 - exp(-2.2)), 1.0 - smoothstep(0.2, 0.6, lum));   // dim parts lifted, bright parts left
    d += (rnd(uv * uRes) - 0.5) * 0.05;                          // night-vision grain
    // Movement jumps out.
    float mv = length(texture2D(uCur, c).rgb - texture2D(uPrev, c).rgb);
    float m = smoothstep(0.07, 0.25, mv);
    d = mix(d, vec3(0.66, 0.88, 0.25), m * 0.75);
    col = d;
  }
  float line = 1.0 - smoothstep(0.0, 1.5 / uRes.x, abs(uv.x - uSplit));
  col = mix(col, vec3(1.0), line * 0.9);
  // Coming in through the pupil: a vertical slit that opens up.
  vec2 p = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float w = mix(0.001, 1.6, uOpen * uOpen), hgt = mix(0.35, 1.6, uOpen);
  float e = pow(p.x / w, 2.0) + pow(p.y / hgt, 2.0);
  col *= 1.0 - smoothstep(0.85, 1.0, e);
  gl_FragColor = vec4(col, 1.0);
}`;

function program(gl, fs) {
  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, QUAD_VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  return p;
}
function texture(gl) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  return t;
}

// If there's no camera (or it's refused): a small still life with all four inks, and a toy mouse
// that scurries about, so colour and movement can still be compared.
function stillLife() {
  const c = document.createElement('canvas'); c.width = 960; c.height = 640;
  const x = c.getContext('2d');
  const draw = (t) => {
    const g = x.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, '#d9d2c4'); g.addColorStop(1, '#8a7d6a');
    x.fillStyle = g; x.fillRect(0, 0, 960, 640);
    x.fillStyle = '#6b4e35'; x.fillRect(0, 430, 960, 210);                      // table
    const ball = (cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(cx - r * .35, cy - r * .35, r * .25, 0, 7); x.fill(); };
    ball(180, 380, 70, '#d8262b');                                                 // red apple
    x.fillStyle = '#2f9a3a'; x.beginPath(); x.ellipse(205, 300, 34, 14, -0.5, 0, 7); x.fill();   // green leaf
    ball(380, 395, 55, '#1f63c6');                                                 // blue ball
    ball(560, 385, 65, '#f4cf2a');                                                 // yellow ball
    x.fillStyle = '#e46c9a'; x.fillRect(680, 300, 150, 130);                       // pink box
    x.fillStyle = '#2a2a2a'; x.font = '20px monospace'; x.fillText('the quick brown fox', 640, 150);
    x.font = '12px monospace'; x.fillText('jumps over the lazy dog', 640, 175);
    const mx = 480 + Math.sin(t * 1.3) * 380 + Math.sin(t * 3.7) * 40, my = 520 + Math.sin(t * 2.1) * 30;
    x.fillStyle = '#8d8d8d'; x.beginPath(); x.ellipse(mx, my, 26, 15, 0, 0, 7); x.fill();
    x.strokeStyle = '#8d8d8d'; x.lineWidth = 3; x.beginPath(); x.moveTo(mx - 24, my); x.quadraticCurveTo(mx - 60, my - 20, mx - 80, my + 5); x.stroke();
  };
  return { canvas: c, draw };
}

export function render(main) {
  document.documentElement.classList.add('organ-on');
  main.innerHTML = `
  <section class="organ organ-eye" aria-label="A cat's eye in 3D. It follows your pointer. Click it to see through it, with your camera.">
    <a class="pet-back" href="#/" aria-label="Back to the cat"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></a>
    <canvas class="organ-canvas"></canvas>
    <p class="organ-hud organ-hud-l" aria-hidden="true"><span>02 Eyes</span><span class="organ-step">Felis catus · eyeball</span></p>
    <p class="organ-side organ-side-l" aria-hidden="true" hidden>Human</p>
    <p class="organ-side organ-side-r" aria-hidden="true" hidden>Cat</p>
  </section>`;
  const care = careNote(main, 'eye');
  const sec = main.querySelector('.organ-eye'), canvas = main.querySelector('.organ-canvas');
  const stepEl = main.querySelector('.organ-step'), sideL = main.querySelector('.organ-side-l'), sideR = main.querySelector('.organ-side-r');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) { stepEl.textContent = 'WebGL is off in this browser.'; return () => document.documentElement.classList.remove('organ-on'); }

  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const eyeP = program(gl, EYE_FS), seeP = program(gl, SEE_FS);
  const bindQuad = (p) => { gl.useProgram(p); const a = gl.getAttribLocation(p, 'aP'); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); };
  const U = (p, n) => gl.getUniformLocation(p, n);

  const irisT = texture(gl);
  const img = new Image(); img.src = IRIS;
  img.onload = () => { gl.bindTexture(gl.TEXTURE_2D, irisT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); };
  const curT = texture(gl), prevT = texture(gl);

  let W = 0, H = 0, dpr = 1;
  const resize = () => {
    dpr = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  };
  resize(); addEventListener('resize', resize);

  // ---- The eyeball looks at you.
  let mx = 0.5, my = 0.5, yaw = 0, pitch = 0, pupil = 0.1, excite = 0, lastX = 0, lastY = 0;
  let mode = 'eye', dive = 0, open = 0, split = 0.5, tSplit = 0.5;
  const R = 0.5;                                               // view scale: eyeball ≈ 60% of the height
  const overEye = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    const px = ((cx - r.left) / W * 2 - 1) * (W / H), py = -((cy - r.top) / H * 2 - 1);
    return Math.hypot(px, py) < 1 / (3.4 * R) * 1.02;
  };
  const onMove = (e) => {
    const r = canvas.getBoundingClientRect();
    mx = (e.clientX - r.left) / W; my = (e.clientY - r.top) / H;
    excite = Math.min(1, excite + Math.hypot(e.clientX - lastX, e.clientY - lastY) / 400);
    lastX = e.clientX; lastY = e.clientY;
    if (mode === 'see') tSplit = Math.max(0, Math.min(1, mx));
    sec.classList.toggle('over-eye', mode === 'eye' && overEye(e.clientX, e.clientY));
  };
  addEventListener('pointermove', onMove, { passive: true });

  // ---- Going in.
  let stream = null, video = null, scene = null;
  const startCamera = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false });
      video = document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = stream;
      await video.play();
      stepEl.textContent = 'Your camera, through her eye';
    } catch {
      scene = stillLife();
      stepEl.textContent = 'No camera — a still life instead';
    }
  };
  const onClick = (e) => {
    if (mode !== 'eye' || !overEye(e.clientX, e.clientY)) return;
    mode = 'dive'; sec.classList.remove('over-eye');
    startCamera();
  };
  canvas.addEventListener('click', onClick);

  let raf = 0, prev = performance.now(), frameN = 0;
  const frame = (now) => {
    const dt = Math.min(0.05, (now - prev) / 1000); prev = now; frameN++;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    excite *= Math.exp(-dt * 1.2);

    if (mode !== 'see') {
      // Eyeball
      const tYaw = mode === 'dive' ? 0 : (mx - 0.5) * 1.0, tPitch = mode === 'dive' ? 0 : (my - 0.5) * 0.75;
      yaw += (tYaw - yaw) * Math.min(1, dt * 7); pitch += (tPitch - pitch) * Math.min(1, dt * 7);
      if (mode === 'dive') dive = Math.min(1, dive + dt / 1.6);
      const want = mode === 'dive' ? 0.95 : 0.09 + excite * 0.4 + (env.reducedMotion ? 0 : Math.sin(now / 2300) * 0.02);
      pupil += (want - pupil) * Math.min(1, dt * (mode === 'dive' ? 3 : 4));
      const k = dive * dive * (3 - 2 * dive);
      const dist = 3.4 - k * 2.33;                                 // to just in front of the cornea
      bindQuad(eyeP);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, irisT); gl.uniform1i(U(eyeP, 'uIris'), 0);
      gl.uniform2f(U(eyeP, 'uRes'), canvas.width, canvas.height);
      gl.uniform1f(U(eyeP, 'uYaw'), yaw); gl.uniform1f(U(eyeP, 'uPitch'), pitch);
      gl.uniform1f(U(eyeP, 'uDist'), dist); gl.uniform1f(U(eyeP, 'uR'), R * (1 - k * 0.35));
      gl.uniform1f(U(eyeP, 'uPupil'), pupil); gl.uniform1f(U(eyeP, 'uTime'), now / 1000);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      sec.style.setProperty('--dark', (Math.max(0, k - 0.6) / 0.4).toFixed(3));
      if (dive >= 1 && (video || scene)) { mode = 'see'; open = 0; sideL.hidden = sideR.hidden = false; care.hidden = false; sec.classList.add('seeing'); }
    } else {
      // Through her eye
      const src = video || scene.canvas;
      if (scene) scene.draw(now / 1000);
      if (video && video.readyState < 2) { raf = requestAnimationFrame(frame); return; }
      // keep the previous frame a few frames back, so movement shows
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, prevT);
      if (frameN % 4 === 0) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, curT);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      open = Math.min(1, open + dt / 1.4);
      split += (tSplit - split) * Math.min(1, dt * 10);
      bindQuad(seeP);
      gl.uniform1i(U(seeP, 'uCur'), 0); gl.uniform1i(U(seeP, 'uPrev'), 1);
      gl.uniform2f(U(seeP, 'uRes'), canvas.width, canvas.height);
      gl.uniform2f(U(seeP, 'uVid'), video ? video.videoWidth || 16 : 960, video ? video.videoHeight || 9 : 640);
      gl.uniform1f(U(seeP, 'uSplit'), split * Math.min(1, open * 1.5)); gl.uniform1f(U(seeP, 'uTime'), now / 1000);
      gl.uniform1f(U(seeP, 'uOpen'), open); gl.uniform1f(U(seeP, 'uMirror'), video ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      sideL.style.right = `${(100 - split * 100).toFixed(2)}%`; sideR.style.left = `${(split * 100).toFixed(2)}%`;
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize); removeEventListener('pointermove', onMove);
    stream?.getTracks().forEach((t) => t.stop());
    document.documentElement.classList.remove('organ-on');
  };
}
