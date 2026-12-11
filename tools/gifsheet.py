#!/usr/bin/env python3
"""Turn an animated GIF into a transparent sprite sheet (no dependencies).

Modes:
  --silhouette  dark figure on a light background: alpha from darkness, shadows dropped
  --photo       photo on white: flood-fill the white from the edges, drop small specks

Every frame is cropped to the same union box so the animal stays registered,
scaled to --width px, and laid out in a grid of --cols columns.

Usage: python3 tools/gifsheet.py in.gif out.png --silhouette|--photo [--width 300] [--cols 10] [--step 1]
Prints a JSON line with frames, cols, rows, frame width/height and frame delays.
"""
import json, struct, sys
from collections import deque
from cutout import write_png


def lzw_decode(data, min_size, npix):
    clear, end = 1 << min_size, (1 << min_size) + 1
    size = min_size + 1
    table = [bytes([i]) for i in range(clear)] + [b'', b'']
    out = bytearray(); prev = None
    bitpos, n = 0, len(data) * 8
    while bitpos + size <= n:
        code = 0
        for k in range(size):
            if data[(bitpos + k) >> 3] >> ((bitpos + k) & 7) & 1: code |= 1 << k
        bitpos += size
        if code == clear:
            table = table[:clear + 2]; size = min_size + 1; prev = None; continue
        if code == end: break
        if prev is None:
            entry = table[code]; out += entry; prev = entry; continue
        if code < len(table): entry = table[code]; table.append(prev + entry[:1])
        else: entry = prev + prev[:1]; table.append(entry)
        out += entry; prev = entry
        if len(table) == (1 << size) and size < 12: size += 1
        if len(out) >= npix: break
    return out


def frames(path):
    d = open(path, 'rb').read()
    W, H, flags = struct.unpack('<HHB', d[6:11]); i = 13
    gct = None
    if flags & 0x80:
        n = 2 ** ((flags & 7) + 1); gct = d[i:i + 3 * n]; i += 3 * n
    canvas = bytearray(W * H * 4)
    gce = {'delay': 10, 'disp': 0, 'trans': None}
    while i < len(d):
        b = d[i]
        if b == 0x21:
            label = d[i + 1]; j = i + 2
            if label == 0xF9:
                pk = d[j + 1]; delay = struct.unpack('<H', d[j + 2:j + 4])[0]
                gce = {'delay': delay or 10, 'disp': (pk >> 2) & 7, 'trans': d[j + 4] if pk & 1 else None}
            while d[j]: j += d[j] + 1
            i = j + 1
        elif b == 0x2C:
            x0, y0, fw, fh, lf = struct.unpack('<HHHHB', d[i + 1:i + 10]); i += 10
            ct = gct
            if lf & 0x80:
                n = 2 ** ((lf & 7) + 1); ct = d[i:i + 3 * n]; i += 3 * n
            interlaced = lf & 0x40
            min_size = d[i]; i += 1
            data = bytearray()
            while d[i]: data += d[i + 1:i + 1 + d[i]]; i += d[i] + 1
            i += 1
            idx = lzw_decode(bytes(data), min_size, fw * fh)
            rows = list(range(fh))
            if interlaced:
                rows = list(range(0, fh, 8)) + list(range(4, fh, 8)) + list(range(2, fh, 4)) + list(range(1, fh, 2))
            before = bytearray(canvas)
            for r, y in enumerate(rows):
                for x in range(fw):
                    k = r * fw + x
                    if k >= len(idx): break
                    c = idx[k]
                    if c == gce['trans']: continue
                    o = ((y0 + y) * W + x0 + x) * 4
                    canvas[o:o + 3] = ct[c * 3:c * 3 + 3]; canvas[o + 3] = 255
            yield bytes(canvas), gce['delay']
            if gce['disp'] == 2:
                for y in range(fh):
                    for x in range(fw):
                        o = ((y0 + y) * W + x0 + x) * 4; canvas[o:o + 4] = b'\x00\x00\x00\x00'
            elif gce['disp'] == 3:
                canvas = before
            gce = {'delay': 10, 'disp': 0, 'trans': None}
        else:
            break
    frames.size = (W, H)


def key_silhouette(W, H, px):
    out = bytearray(W * H * 4)
    for i in range(W * H):
        o = i * 4
        if not px[o + 3]: continue
        lum = 0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]
        a = (125 - lum) / 95          # black figure -> 1, grey ground & shadow -> 0
        out[o + 3] = max(0, min(255, int(a * 255)))
    return out


def key_photo(W, H, px, t=236, min_blob=60):
    n = W * H
    def white(i):
        o = i * 4
        return px[o + 3] < 12 or min(px[o], px[o + 1], px[o + 2]) >= t
    bg = bytearray(n); q = deque()
    for x in range(W):
        for y in (0, H - 1):
            i = y * W + x
            if white(i) and not bg[i]: bg[i] = 1; q.append(i)
    for y in range(H):
        for x in (0, W - 1):
            i = y * W + x
            if white(i) and not bg[i]: bg[i] = 1; q.append(i)
    while q:
        i = q.popleft(); x, y = i % W, i // W
        for j in ((i - 1) if x else -1, (i + 1) if x < W - 1 else -1, (i - W) if y else -1, (i + W) if y < H - 1 else -1):
            if j >= 0 and not bg[j] and white(j): bg[j] = 1; q.append(j)
    # drop small isolated specks
    seen = bytearray(n)
    for s in range(n):
        if bg[s] or seen[s]: continue
        comp = [s]; q = deque([s]); seen[s] = 1
        while q:
            i = q.popleft(); x, y = i % W, i // W
            for j in ((i - 1) if x else -1, (i + 1) if x < W - 1 else -1, (i - W) if y else -1, (i + W) if y < H - 1 else -1):
                if j >= 0 and not bg[j] and not seen[j]: seen[j] = 1; q.append(j); comp.append(j)
        if len(comp) < min_blob:
            for i in comp: bg[i] = 1
    out = bytearray(px)
    for i in range(n):
        if bg[i]: out[i * 4 + 3] = 0
    return out


def main():
    args = sys.argv[1:]
    src, dst = args[0], args[1]
    mode = 'silhouette' if '--silhouette' in args else 'photo'
    opt = lambda k, dv: int(args[args.index(k) + 1]) if k in args else dv
    width, cols, step = opt('--width', 300), opt('--cols', 10), opt('--step', 1)
    fr = list(frames(src))[::step]
    W, H = frames.size
    keyed = [(key_silhouette if mode == 'silhouette' else key_photo)(W, H, bytearray(p)) for p, _ in fr]
    delays = [dl for _, dl in fr]
    # union bounding box across frames
    x0, y0, x1, y1 = W, H, 0, 0
    for k in keyed:
        for y in range(H):
            row = k[y * W * 4 + 3:(y + 1) * W * 4:4]
            if any(v > 20 for v in row):
                y0 = min(y0, y); y1 = max(y1, y)
                xs = [x for x, v in enumerate(row) if v > 20]
                x0 = min(x0, xs[0]); x1 = max(x1, xs[-1])
    x0, y0 = max(0, x0 - 2), max(0, y0 - 2); x1, y1 = min(W - 1, x1 + 2), min(H - 1, y1 + 2)
    cw, ch = x1 - x0 + 1, y1 - y0 + 1
    s = width / cw
    fw, fh = width, max(1, round(ch * s))
    rows = (len(keyed) + cols - 1) // cols
    sheet = bytearray(fw * cols * fh * rows * 4)
    SW = fw * cols
    for f, k in enumerate(keyed):
        cx, cy = (f % cols) * fw, (f // cols) * fh
        for y in range(fh):
            sy = y0 + min(ch - 1, int((y + 0.5) / s))
            for x in range(fw):
                sx = x0 + min(cw - 1, int((x + 0.5) / s))
                so = (sy * W + sx) * 4; do = ((cy + y) * SW + cx + x) * 4
                sheet[do:do + 4] = k[so:so + 4]
    write_png(dst, SW, fh * rows, sheet)
    print(json.dumps({'frames': len(keyed), 'cols': cols, 'rows': rows, 'fw': fw, 'fh': fh, 'delays': delays}))


if __name__ == '__main__':
    main()
