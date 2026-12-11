#!/usr/bin/env python3
"""Split the black PUPIL lockup (whose cats touch each other) into letter pieces.

Cats are separated at the emptiest column inside each search window; the wordmark and
tagline are separated by position. Prints the same JSON format as splitlogo.py.

Usage: python3 tools/splitmono.py in.png outdir
"""
import json, os, sys
from cutout import read_png, write_png

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
W, H, px = read_png(src)
A = lambda x, y: px[(y * W + x) * 4 + 3]

CAT_BOTTOM = 372                                   # below this: type
WORD = (335, CAT_BOTTOM, 672, 465)                 # x0, y0, x1, y1 of "PUPIL"
TAG_TOP = 465                                      # tagline below this
WINDOWS = [(180, 265), (435, 500), (640, 685), (735, 785)]  # where to cut between cats

def ink_col(x): return sum(1 for y in range(CAT_BOTTOM) if A(x, y) > 40)
cuts = [min(range(a, b), key=ink_col) for a, b in WINDOWS]
bounds = [0] + cuts + [W]

def owner(x, y):
    if y >= TAG_TOP: return 'tag'
    if WORD[0] <= x <= WORD[2] and WORD[1] <= y < WORD[3]: return 'word'
    for k, name in enumerate(['p1', 'u', 'p2', 'i', 'l']):
        if bounds[k] <= x < bounds[k + 1]: return name

groups = {}
for y in range(H):
    for x in range(W):
        if A(x, y) > 8:
            groups.setdefault(owner(x, y), []).append((x, y))

pieces = []
for name in ['p1', 'u', 'p2', 'i', 'l', 'word', 'tag']:
    pts = groups.get(name, [])
    if not pts: continue
    x0 = min(p[0] for p in pts); x1 = max(p[0] for p in pts)
    y0 = min(p[1] for p in pts); y1 = max(p[1] for p in pts)
    w, h = x1 - x0 + 1, y1 - y0 + 1
    buf = bytearray(w * h * 4)
    for x, y in pts:
        o = (y * W + x) * 4; d = ((y - y0) * w + (x - x0)) * 4
        buf[d:d + 4] = px[o:o + 4]
    write_png(os.path.join(outdir, f'{name}.png'), w, h, buf)
    pieces.append({'name': name, 'x': x0, 'y': y0, 'w': w, 'h': h})
print(json.dumps({'W': W, 'H': H, 'cuts': cuts, 'pieces': pieces}))
