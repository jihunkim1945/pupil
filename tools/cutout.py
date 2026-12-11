#!/usr/bin/env python3
"""Remove the white background from PUPIL logo PNGs (no dependencies).

Only white that is connected to the image border is removed (flood fill),
so white fur and highlights *inside* the cats stay opaque. Edge pixels get
a soft "colour-to-alpha" against white so outlines stay smooth. The output
is cropped to the artwork. Originals are never modified.

Usage: python3 tools/cutout.py input.png output.png [threshold=232]
       threshold 256 = crop only (image already transparent)
       --mono = black-and-white art: ink becomes alpha, every white area transparent
"""
import struct, sys, zlib
from collections import deque


def read_png(path):
    data = open(path, 'rb').read()
    assert data[:8] == b'\x89PNG\r\n\x1a\n', 'not a PNG'
    pos, idat, w = 8, b'', 0
    while pos < len(data):
        n = struct.unpack('>I', data[pos:pos + 4])[0]
        kind = data[pos + 4:pos + 8]
        body = data[pos + 8:pos + 8 + n]
        if kind == b'IHDR':
            w, h, bd, ct, _, _, il = struct.unpack('>IIBBBBB', body)
            assert bd == 8 and ct in (2, 6) and il == 0, 'need 8-bit RGB/RGBA, non-interlaced'
        elif kind == b'IDAT':
            idat += body
        pos += 12 + n
    bpp = 3 if ct == 2 else 4
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(w * h * 4)
    prev = bytearray(stride)
    i = 0
    for y in range(h):
        f = raw[i]; i += 1
        line = bytearray(raw[i:i + stride]); i += stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1: line[x] = (line[x] + a) & 255
            elif f == 2: line[x] = (line[x] + b) & 255
            elif f == 3: line[x] = (line[x] + ((a + b) >> 1)) & 255
            elif f == 4:
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        prev = line
        for x in range(w):
            o = (y * w + x) * 4
            out[o:o + 3] = line[x * bpp:x * bpp + 3]
            out[o + 3] = line[x * bpp + 3] if bpp == 4 else 255
    return w, h, out


def write_png(path, w, h, px):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw += px[y * w * 4:(y + 1) * w * 4]
    def chunk(k, b):
        return struct.pack('>I', len(b)) + k + b + struct.pack('>I', zlib.crc32(k + b) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(png)


def cutout(w, h, px, t=232):
    def is_bg(i):
        o = i * 4
        return px[o + 3] < 12 or min(px[o], px[o + 1], px[o + 2]) >= t
    bg = bytearray(w * h)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            i = y * w + x
            if not bg[i] and is_bg(i): bg[i] = 1; q.append(i)
    for y in range(h):
        for x in (0, w - 1):
            i = y * w + x
            if not bg[i] and is_bg(i): bg[i] = 1; q.append(i)
    while q:
        i = q.popleft(); x, y = i % w, i // w
        for j in ((i - 1) if x > 0 else -1, (i + 1) if x < w - 1 else -1, (i - w) if y > 0 else -1, (i + w) if y < h - 1 else -1):
            if j >= 0 and not bg[j] and is_bg(j):
                bg[j] = 1; q.append(j)
    # Enclosed holes (e.g. the counter of a "P"): large near-pure-white areas not
    # touching the border are background too. Small white areas (fur, eye glints) stay.
    hole_t, min_area = max(t, 244), max(250, (w * h) // 1500)
    seen = bytearray(w * h)
    for s in range(w * h):
        o = s * 4
        if bg[s] or seen[s] or min(px[o], px[o + 1], px[o + 2]) < hole_t:
            continue
        comp, q = [s], deque([s]); seen[s] = 1
        while q:
            i = q.popleft(); x, y = i % w, i // w
            for j in ((i - 1) if x > 0 else -1, (i + 1) if x < w - 1 else -1, (i - w) if y > 0 else -1, (i + w) if y < h - 1 else -1):
                if j >= 0 and not seen[j] and not bg[j] and min(px[j * 4], px[j * 4 + 1], px[j * 4 + 2]) >= hole_t:
                    seen[j] = 1; q.append(j); comp.append(j)
        if len(comp) >= min_area:
            for i in comp: bg[i] = 1
    out = bytearray(px)
    for i in range(w * h):
        if bg[i]: out[i * 4 + 3] = 0
    # Soften the one-pixel edge ring against white (skipped in crop-only mode, t >= 256).
    for i in range(w * h if t < 256 else 0):
        if bg[i]: continue
        x, y = i % w, i // w
        if not ((x > 0 and bg[i - 1]) or (x < w - 1 and bg[i + 1]) or (y > 0 and bg[i - w]) or (y < h - 1 and bg[i + w])):
            continue
        o = i * 4
        r, g, b = px[o], px[o + 1], px[o + 2]
        a = max(255 - r, 255 - g, 255 - b) / 255
        if a <= 0: out[o + 3] = 0; continue
        for k, c in enumerate((r, g, b)):
            out[o + k] = max(0, min(255, round(255 - (255 - c) / a)))
        out[o + 3] = round(a * px[o + 3])
    # Crop to artwork with a small margin.
    xs, ys = [], []
    for y in range(h):
        row = out[y * w * 4 + 3:(y + 1) * w * 4:4]
        if any(v > 8 for v in row):
            ys.append(y)
            xs.extend(x for x, v in enumerate(row) if v > 8)
    pad = 4
    x0, x1 = max(0, min(xs) - pad), min(w, max(xs) + pad + 1)
    y0, y1 = max(0, ys[0] - pad), min(h, ys[-1] + pad + 1)
    cw, ch = x1 - x0, y1 - y0
    crop = bytearray(cw * ch * 4)
    for y in range(ch):
        s = ((y + y0) * w + x0) * 4
        crop[y * cw * 4:(y + 1) * cw * 4] = out[s:s + cw * 4]
    return cw, ch, crop


def mono(w, h, px):
    """Black-and-white artwork -> black ink with alpha from darkness (all white becomes transparent)."""
    out = bytearray(len(px))
    for i in range(w * h):
        o = i * 4
        lum = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]
        a = max(0, min(255, round((255 - lum) * 1.08))) * px[o + 3] // 255
        out[o + 3] = a  # rgb stays 0 (black)
    return out


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--mono']
    src, dst = args[0], args[1]
    t = int(args[2]) if len(args) > 2 else 232
    w, h, px = read_png(src)
    if '--mono' in sys.argv:
        px = mono(w, h, px); t = 256  # already transparent: crop only
    cw, ch, crop = cutout(w, h, px, t)
    write_png(dst, cw, ch, crop)
    print(f'{dst}: {cw}x{ch}')
