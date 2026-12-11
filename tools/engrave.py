#!/usr/bin/env python3
"""Split a line engraving into two riso layers (no dependencies).

  ink   — the black line work, paper made transparent (alpha from darkness, with levels)
  plate — a solid silhouette of the drawing, used as the spot-colour layer

Usage: python3 tools/engrave.py in.png x0 y0 x1 y1 out-ink.png out-plate.png [scale=2]
The crop is upscaled (nearest-neighbour-free bilinear) by `scale` before processing.
"""
import sys
from collections import deque
from cutout import read_png, write_png


def crop_scale(w, h, px, x0, y0, x1, y1, s):
    cw, ch = (x1 - x0) * s, (y1 - y0) * s
    out = bytearray(cw * ch * 4)
    for y in range(ch):
        fy = y0 + (y + 0.5) / s - 0.5
        iy = max(y0, min(int(fy), y1 - 2)); ty = min(1, max(0, fy - iy))
        for x in range(cw):
            fx = x0 + (x + 0.5) / s - 0.5
            ix = max(x0, min(int(fx), x1 - 2)); tx = min(1, max(0, fx - ix))
            o = (y * cw + x) * 4
            for k in range(3):
                a = px[(iy * w + ix) * 4 + k]; b = px[(iy * w + ix + 1) * 4 + k]
                c = px[((iy + 1) * w + ix) * 4 + k]; d = px[((iy + 1) * w + ix + 1) * 4 + k]
                out[o + k] = int((a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty)
            out[o + 3] = 255
    return cw, ch, out


def lum(px, i):
    o = i * 4
    return 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]


def main():
    src, x0, y0, x1, y1, ink_out, plate_out = sys.argv[1], *map(int, sys.argv[2:6]), sys.argv[6], sys.argv[7]
    s = int(sys.argv[8]) if len(sys.argv) > 8 else 2
    w, h, px = read_png(src)
    w, h, px = crop_scale(w, h, px, x0, y0, x1, y1, s)
    n = w * h
    L = [lum(px, i) for i in range(n)]

    # Ink: levels so paper -> 0 alpha, strokes -> solid black.
    ink = bytearray(n * 4)
    for i in range(n):
        a = (212 - L[i]) / 140
        ink[i * 4 + 3] = max(0, min(255, int(a * 255)))

    # Plate: close gaps in the line work, flood the paper from the border, keep the inside.
    line = bytearray(1 if L[i] < 175 else 0 for i in range(n))
    r = 2 * s
    def dilate(m, r):
        out = bytearray(m)
        tmp = bytearray(n)
        for y in range(h):  # horizontal pass
            run = 0
            row = y * w
            for x in range(w):
                if any(m[row + xx] for xx in range(max(0, x - r), min(w, x + r + 1))): tmp[row + x] = 1
        for x in range(w):  # vertical pass
            for y in range(h):
                if any(tmp[yy * w + x] for yy in range(max(0, y - r), min(h, y + r + 1))): out[y * w + x] = 1
                else: out[y * w + x] = 0
        return out
    closed = dilate(line, r)
    bg = bytearray(n); q = deque()
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if not closed[i] and not bg[i]: bg[i] = 1; q.append(i)
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if not closed[i] and not bg[i]: bg[i] = 1; q.append(i)
    while q:
        i = q.popleft(); x, y = i % w, i // w
        for j in ((i - 1) if x else -1, (i + 1) if x < w - 1 else -1, (i - w) if y else -1, (i + w) if y < h - 1 else -1):
            if j >= 0 and not bg[j] and not closed[j]: bg[j] = 1; q.append(j)
    inside = bytearray(0 if bg[i] else 1 for i in range(n))
    # Erode back by r so the plate sits inside the drawn contour.
    outside = bytearray(1 - v for v in inside)
    grown = dilate(outside, max(1, r - s))
    plate = bytearray(n * 4)
    for i in range(n):
        if inside[i] and not grown[i]: plate[i * 4 + 3] = 255

    write_png(ink_out, w, h, ink)
    write_png(plate_out, w, h, plate)
    print(f'{ink_out}, {plate_out}: {w}x{h}')


if __name__ == '__main__':
    main()
