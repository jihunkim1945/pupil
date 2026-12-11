// Pointillist "scan" of a cut-out photo: a few thousand dots, sized like a halftone
// (dark fur = big dots), each lifted off the page by how far it sits from the cat's outline.
// Tilting the cloud makes the centre move more than the edges, so it reads as a 3D specimen.

export class DotCloud {
  constructor(src, cols = 86) {
    this.dots = []; this.ready = false; this.cols = cols;
    const img = new Image();
    img.onload = () => this.build(img);
    img.src = src;
  }

  build(img) {
    const cols = this.cols, rows = Math.round(cols * img.height / img.width);
    const c = document.createElement('canvas'); c.width = cols; c.height = rows;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, cols, rows);
    const px = g.getImageData(0, 0, cols, rows).data;
    const n = cols * rows, inside = new Uint8Array(n), lum = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      inside[i] = px[i * 4 + 3] > 110 ? 1 : 0;
      lum[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
    }
    // Distance from the outline (two-pass chamfer): the body bulges towards its middle.
    const INF = 1e9, d = new Float32Array(n);
    for (let i = 0; i < n; i++) d[i] = inside[i] ? INF : 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x; if (!d[i]) continue;
      if (x > 0) d[i] = Math.min(d[i], d[i - 1] + 1);
      if (y > 0) d[i] = Math.min(d[i], d[i - cols] + 1);
      if (x > 0 && y > 0) d[i] = Math.min(d[i], d[i - cols - 1] + 1.414);
      if (x < cols - 1 && y > 0) d[i] = Math.min(d[i], d[i - cols + 1] + 1.414);
    }
    for (let y = rows - 1; y >= 0; y--) for (let x = cols - 1; x >= 0; x--) {
      const i = y * cols + x; if (!d[i]) continue;
      if (x < cols - 1) d[i] = Math.min(d[i], d[i + 1] + 1);
      if (y < rows - 1) d[i] = Math.min(d[i], d[i + cols] + 1);
      if (x < cols - 1 && y < rows - 1) d[i] = Math.min(d[i], d[i + cols + 1] + 1.414);
      if (x > 0 && y < rows - 1) d[i] = Math.min(d[i], d[i + cols - 1] + 1.414);
    }
    let maxD = 1; for (let i = 0; i < n; i++) if (inside[i]) maxD = Math.max(maxD, d[i]);
    // Stretch contrast per photo so the darkest features (eyes, stripes) get the biggest dots.
    let lo = 1, hi = 0;
    for (let i = 0; i < n; i++) if (inside[i]) { const k = 1 - lum[i]; lo = Math.min(lo, k); hi = Math.max(hi, k); }
    const span = Math.max(0.05, hi - lo);
    const dots = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x; if (!inside[i]) continue;
      const dark = (1 - lum[i] - lo) / span;
      const r = 0.12 + 0.95 * Math.pow(dark, 1.35);             // halftone size, in cell units
      if (r < 0.24 && (x + y) % 2) continue;                    // very light fur: thin the dots out
      dots.push({ x: (x + 0.5) / cols - 0.5, y: (y + 0.5 - rows / 2) / cols, z: Math.sqrt(d[i] / maxD), r, j: Math.random() * 6.28 });
    }
    this.dots = dots; this.aspect = rows / cols; this.ready = true;
  }

  /** Draw into a canvas whose CSS box is `scale` px wide per width-unit, centred. */
  draw(ctx, cw, ch, scale, yaw, pitch, color, t) {
    ctx.clearRect(0, 0, cw, ch);
    if (!this.ready) return;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const depth = 0.13, cell = scale / this.cols, ox = cw / 2, oy = ch / 2;
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const p of this.dots) {
      const z = p.z * depth + Math.sin(t * 2 + p.j) * 0.0025;     // a faint shimmer: it's alive
      const x = p.x * cy + z * sy;
      const y = p.y * cp + z * sp;
      const zr = -p.x * sy + z * cy;                               // depth after turning: nearer dots grow
      const rad = Math.max(0.3, p.r * cell * 0.66 * (1 + zr * 0.7));
      const X = ox + x * scale, Y = oy + y * scale;
      ctx.moveTo(X + rad, Y); ctx.arc(X, Y, rad, 0, 6.2832);
    }
    ctx.fill();
  }
}
