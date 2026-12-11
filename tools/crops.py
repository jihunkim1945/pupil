#!/usr/bin/env python3
"""Cut rectangular close-up crops of cat parts from the supplied photos (no dependencies).
Transparent areas are flattened onto white. Also writes a contact sheet for checking.

Usage: python3 tools/crops.py           (run from pupil-web/)
"""
import os, subprocess
from cutout import read_png, write_png

A = 'assets/'
os.makedirs(A + 'crops', exist_ok=True)
# Convert the JPEG eye sources to PNG once (sips ships with macOS).
for j in ('eye/src/slit-day', 'eye/src/dilated-night', 'eye/src/slit-macro'):
    if not os.path.exists(A + j + '.png'):
        subprocess.run(['sips', '-s', 'format', 'png', A + j + '.jpg', '--out', A + j + '.png'], capture_output=True)

# name: (source, x, y, w, h)  — source pixel coordinates
CROPS = {
    'eye-slit':     ('eye/src/slit-day.png',      60,  60, 600, 600),
    'eye-wide':     ('eye/src/dilated-night.png', 200, 110, 320, 280),
    'iris':         ('eye/src/slit-macro.png',    120, 330, 500, 500),
    'tabby-eyes':   ('cat/src/sit-tabby.png',     205, 360, 190,  95),
    'tabby-nose':   ('cat/src/sit-tabby.png',     250, 410, 100,  90),
    'tabby-paw':    ('cat/src/sit-tabby.png',      10, 620, 150, 110),
    'tabby-tail':   ('cat/src/sit-tabby.png',     185, 770, 150, 100),
    'sleep-face':   ('cat/src/loaf-sleep.png',    410, 240, 240, 200),
    'sleep-ear':    ('cat/src/loaf-sleep.png',    580, 110, 150, 140),
    'sleep-fur':    ('cat/src/loaf-sleep.png',    250, 200, 220, 170),
    'sleep-paws':   ('cat/src/loaf-sleep.png',    380, 440, 260, 130),
    'leap-pads':    ('cat/src/leap.png',          290, 510, 150, 130),
    'leap-face':    ('cat/src/leap.png',          380, 240, 180, 180),
    'leap-hind':    ('cat/src/leap.png',          960, 880, 130, 120),
    'coon-tail':    ('cat/src/run.png',           380,  70, 150, 220),
    'awake-face':   ('cat/src/loaf-awake.png',    225,  50, 120, 110),
}

cache = {}
out = {}
for name, (src, x, y, w, h) in CROPS.items():
    if src not in cache: cache[src] = read_png(A + src)
    W, H, px = cache[src]
    buf = bytearray(w * h * 4)
    for yy in range(h):
        for xx in range(w):
            sx, sy = min(W - 1, x + xx), min(H - 1, y + yy)
            o = (sy * W + sx) * 4; d = (yy * w + xx) * 4
            a = px[o + 3] / 255
            for k in range(3): buf[d + k] = int(px[o + k] * a + 255 * (1 - a))
            buf[d + 3] = 255
    write_png(A + f'crops/{name}.png', w, h, buf)
    out[name] = (w, h, buf)

# Contact sheet: 4 columns, each crop scaled to 180 px wide
cols, cw = 4, 180
items = list(out.items())
rows = (len(items) + cols - 1) // cols
cells = [(n, w, h, b, int(h * cw / w)) for n, (w, h, b) in items]
rowh = [max(c[4] for c in cells[r * cols:(r + 1) * cols]) + 8 for r in range(rows)]
SW, SH = cols * (cw + 8), sum(rowh)
sheet = bytearray(b'\xff' * SW * SH * 4)
oy = 0
for r in range(rows):
    for c, (n, w, h, b, th) in enumerate(cells[r * cols:(r + 1) * cols]):
        ox = c * (cw + 8)
        for yy in range(th):
            for xx in range(cw):
                sx, sy = int(xx * w / cw), int(yy * h / th)
                so = (sy * w + sx) * 4; d = ((oy + yy) * SW + ox + xx) * 4
                sheet[d:d + 4] = b[so:so + 4]
    oy += rowh[r]
write_png(A + 'crops/_contact.png', SW, SH, sheet)
print('crops:', ', '.join(out))
