"""Level a scanned scene on its bed and cut a rectangular box around the cat.

Usage: python3 tools/boxcrop.py <in.bin> <out.bin> [box=1.0] [lift=1.25] [cat-radius=0.6]
  in/out: float32 x,y,z + uint8 r,g,b,a per point (tools/meshpoints.swift output)
  box:  half-width of the box, in cat-lengths
  lift: how high above the bed to keep, in cat-heights

1. Find the cat by colour (warm brown fur), take the dense middle of it.
2. Fit a plane to the bed around her (PCA on non-cat points nearby): that is the floor.
3. Rotate so the bed is flat (y up), centre on the cat, keep a box around her.
Pure Python, no numpy.
"""
import math
import struct
import sys

src, dst = sys.argv[1], sys.argv[2]
BOX = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
LIFT = float(sys.argv[4]) if len(sys.argv) > 4 else 1.25

d = open(src, 'rb').read()
n = len(d) // 16
P = [struct.unpack_from('<3f', d, i * 16) for i in range(n)]
C = [d[i * 16 + 12:i * 16 + 16] for i in range(n)]


def furry(c):
    r, g, b = c[0], c[1], c[2]
    lum = 0.299 * r + 0.587 * g + 0.114 * b
    return r >= g >= b and g - b > 12 and r - b > 30 and 25 < lum < 150


def median(v):
    v = sorted(v)
    return v[len(v) // 2]


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def norm(a):
    l = math.sqrt(dot(a, a)) or 1
    return (a[0] / l, a[1] / l, a[2] / l)


# 1. The cat: fur-coloured points, trimmed to the dense core around their median.
fur = [P[i] for i in range(n) if furry(C[i])]
# Mean-shift with a fixed window about her size: walk to the densest lump of fur (not the wood floor).
RCAT = float(sys.argv[5]) if len(sys.argv) > 5 else 0.6
cc = tuple(median([p[k] for p in fur]) for k in range(3))
for _ in range(12):
    near = [p for p in fur if math.dist(p, cc) < RCAT]
    cc = tuple(sum(p[k] for p in near) / len(near) for k in range(3))
dist = sorted(math.dist(p, cc) for p in near)
r80 = dist[int(len(dist) * 0.8)]
cat = [p for p in fur if math.dist(p, cc) < r80 * 1.15]
print(f'fur points {len(fur)}, cat core {len(cat)}, radius {r80:.3f}')


# 2. The bed: non-fur points in a ring around her; fit a plane with PCA (smallest eigenvector).
def pca(pts):
    m = tuple(sum(p[k] for p in pts) / len(pts) for k in range(3))
    cov = [[0.0] * 3 for _ in range(3)]
    for p in pts:
        q = sub(p, m)
        for a in range(3):
            for b in range(3):
                cov[a][b] += q[a] * q[b]
    vecs = []
    M = [row[:] for row in cov]
    for _ in range(3):                      # power iteration + deflation: largest first
        v = (0.577, 0.577, 0.577)
        for _ in range(200):
            w = tuple(sum(M[a][b] * v[b] for b in range(3)) for a in range(3))
            v = norm(w)
        lam = dot(v, tuple(sum(M[a][b] * v[b] for b in range(3)) for a in range(3)))
        vecs.append(v)
        for a in range(3):
            for b in range(3):
                M[a][b] -= lam * v[a] * v[b]
    return m, vecs


def sheet(c):                                # the white bed sheet: light and nearly colourless
    r, g, b = c[0], c[1], c[2]
    return 0.299 * r + 0.587 * g + 0.114 * b > 150 and max(r, g, b) - min(r, g, b) < 35


ring = [P[i] for i in range(n) if sheet(C[i]) and RCAT * 0.9 < math.dist(P[i], cc) < RCAT * 2.0]
for it in range(3):                         # refit, dropping points far off the plane (clothes, wall)
    m, (e1, e2, up) = pca(ring)
    off = sorted(abs(dot(sub(p, m), up)) for p in ring)
    cut = off[int(len(off) * 0.6)] * 2 + 1e-4
    ring = [p for p in ring if abs(dot(sub(p, m), up)) < cut]
if dot(sub(cc, m), up) < 0:
    up = (-up[0], -up[1], -up[2])
print(f'bed points {len(ring)}, up {tuple(round(x, 3) for x in up)}')

# 3. Frame: y = up, x/z along the cat's long axis on the bed.
flat = [sub(p, cc) for p in cat]
flat = [sub(q, tuple(dot(q, up) * u for u in up)) for q in flat]
_, (ax, _, _) = pca([sub(cc, q) for q in flat])
X = norm(sub(ax, tuple(dot(ax, up) * u for u in up)))
Z = cross(X, up)
base = cc
bed_y = dot(sub(m, base), up)               # bed surface height relative to the cat centre
xs = [dot(sub(p, base), X) for p in cat]
zs = [dot(sub(p, base), Z) for p in cat]
ys = [dot(sub(p, base), up) for p in cat]
pc = lambda v, q: sorted(v)[int(len(v) * q)]
L = max(pc(xs, .98) - pc(xs, .02), pc(zs, .98) - pc(zs, .02))
xc, zc = (pc(xs, .98) + pc(xs, .02)) / 2, (pc(zs, .98) + pc(zs, .02)) / 2   # centre the box on her body
top = sorted(ys)[int(len(ys) * 0.98)]
hx, hz = L * BOX, L * BOX * 0.8             # a slightly longer-than-deep box, like a print
y_lo, y_hi = bed_y - 0.03, bed_y + (top - bed_y) * LIFT
print(f'cat length {L:.3f}, bed at {bed_y:.3f}, top {top:.3f}')

out = bytearray()
kept = 0
for i in range(n):
    q = sub(P[i], base)
    x, y, z = dot(q, X), dot(q, up), dot(q, Z)
    if abs(x - xc) <= hx and abs(z - zc) <= hz and y_lo <= y <= y_hi:
        out += struct.pack('<3f', x - xc, y - bed_y, z - zc) + C[i]
        kept += 1
open(dst, 'wb').write(out)
print(f'kept {kept} of {n}')
