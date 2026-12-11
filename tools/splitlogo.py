#!/usr/bin/env python3
"""Split the colour PUPIL lockup into its parts, pixel-exact, for the intro animation.

Five largest shapes above the wordmark = the letter-cats P, U, P, I, L (left to right).
Everything else is grouped into text lines (wordmark, tagline) by vertical position.
Each piece keeps its original pixels; positions are printed as JSON so the pieces can
be re-assembled exactly where they were.

Usage: python3 tools/splitlogo.py in.png outdir
"""
import json, os, sys
from collections import deque
from cutout import read_png, write_png

src, outdir = sys.argv[1], sys.argv[2]
os.makedirs(outdir, exist_ok=True)
W, H, px = read_png(src)
n = W * H
on = bytearray(1 if px[i * 4 + 3] > 30 else 0 for i in range(n))
lab = [0] * n
comps = []
for s in range(n):
    if not on[s] or lab[s]: continue
    cid = len(comps) + 1; lab[s] = cid; q = deque([s])
    x0 = x1 = s % W; y0 = y1 = s // W; cnt = 0
    while q:
        i = q.popleft(); x, y = i % W, i // W; cnt += 1
        x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                xx, yy = x + dx, y + dy
                if 0 <= xx < W and 0 <= yy < H:
                    j = yy * W + xx
                    if on[j] and not lab[j]: lab[j] = cid; q.append(j)
    comps.append({'id': cid, 'n': cnt, 'box': (x0, y0, x1, y1)})

cats = sorted(sorted(comps, key=lambda c: -c['n'])[:5], key=lambda c: c['box'][0])
cat_ids = {c['id'] for c in cats}
rest = []
# Fragments that sit inside a cat's box belong to that cat (silhouettes break into pieces).
for c in comps:
    if c['id'] in cat_ids: continue
    cx, cy = (c['box'][0] + c['box'][2]) / 2, (c['box'][1] + c['box'][3]) / 2
    owner = next((k for k in cats if k['box'][0] - 8 <= cx <= k['box'][2] + 8 and k['box'][1] - 8 <= cy <= k['box'][3] + 8), None)
    if owner: owner.setdefault('extra', set()).add(c['id'])
    else: rest.append(c)
# Group remaining shapes into lines by their vertical centre.
lines = []
for c in sorted(rest, key=lambda c: c['box'][1]):
    cy = (c['box'][1] + c['box'][3]) / 2
    for L in lines:
        if abs(L['cy'] - cy) < 14: L['ids'].append(c['id']); break
    else: lines.append({'cy': cy, 'ids': [c['id']]})
groups = [(name, {c['id']} | c.get('extra', set())) for name, c in zip(['p1', 'u', 'p2', 'i', 'l'], cats)]
names = ['word', 'tag'] + [f'line{k}' for k in range(10)]
groups += [(names[k], set(L['ids'])) for k, L in enumerate(lines)]

pieces = []
for name, ids in groups:
    xs = [i % W for i in range(n) if lab[i] in ids]; ys = [i // W for i in range(n) if lab[i] in ids]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    w, h = x1 - x0 + 1, y1 - y0 + 1
    buf = bytearray(w * h * 4)
    for y in range(h):
        for x in range(w):
            i = (y0 + y) * W + x0 + x
            if lab[i] in ids or (px[i * 4 + 3] and not on[i]):  # keep faint anti-aliased edge pixels too
                buf[(y * w + x) * 4:(y * w + x) * 4 + 4] = px[i * 4:i * 4 + 4]
    write_png(os.path.join(outdir, f'{name}.png'), w, h, buf)
    pieces.append({'name': name, 'x': x0, 'y': y0, 'w': w, 'h': h})
print(json.dumps({'W': W, 'H': H, 'pieces': pieces}))
