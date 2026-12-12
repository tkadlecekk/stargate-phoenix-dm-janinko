# Original gate glyphs (our own design, no outside source): each is drawn on a 6x6 grid from a few
# angular parts - bent thick strokes, filled wedges/triangles, short bars, an occasional ring - so they
# read like cut metal pictograms. Seeded, so the set is reproducible.
#   python gen_glyphs.py <out-dir> <count> [seed]
import math
import os
import random
import sys

from PIL import Image, ImageDraw

out, count = sys.argv[1], int(sys.argv[2])
seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
os.makedirs(out, exist_ok=True)
S, G = 400, 6
cell = S * 0.8 / (G - 1)
off = S * 0.1


def P(i, j):
    return (off + i * cell, off + j * cell)


def stroke(d, pts, w):
    for a, b in zip(pts, pts[1:]):
        d.line([a, b], fill=255, width=w)
    for p in pts:
        r = w / 2
        d.polygon([(p[0] - r, p[1]), (p[0], p[1] - r), (p[0] + r, p[1]), (p[0], p[1] + r)], fill=255)


def walk(rng, n, start=None):
    i, j = start if start else (rng.randrange(1, G - 1), rng.randrange(1, G - 1))
    pts = [(i, j)]
    dirs = [(1, 0), (0, 1), (-1, 0), (0, -1), (1, 1), (-1, 1), (1, -1), (-1, -1)]
    last = None
    for _ in range(n):
        for _ in range(20):
            dx, dy = rng.choice(dirs)
            if last and (dx, dy) == (-last[0], -last[1]):
                continue
            L = rng.choice([1, 1, 2, 2, 3])
            ni, nj = i + dx * L, j + dy * L
            if 0 <= ni < G and 0 <= nj < G:
                i, j, last = ni, nj, (dx, dy)
                pts.append((i, j))
                break
    return pts


def glyph(rng, parts):
    # one connected figure: every part starts at a point the figure already has
    im = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(im)
    w = rng.choice([36, 40, 44])
    verts = []
    for k in range(parts):
        start = rng.choice(verts) if verts else None
        kind = "stroke" if k == 0 else rng.choices(["stroke", "spike", "block", "ring", "tri"], [5, 2, 2, 1, 2])[0]
        if kind in ("stroke", "spike"):
            pts = walk(rng, rng.choice([1, 2, 2, 3]), start)
            verts += pts
            pp = [P(*p) for p in pts]
            stroke(d, pp, w)
            if kind == "spike" and len(pp) > 1:  # the end cut to a point: a solid wedge
                (x0, y0), (x1, y1) = pp[-2], pp[-1]
                a = math.atan2(y1 - y0, x1 - x0)
                L = cell * 0.75
                tip = (x1 + L * math.cos(a), y1 + L * math.sin(a))
                n = (-math.sin(a) * w * 0.5, math.cos(a) * w * 0.5)
                d.polygon([(x1 + n[0], y1 + n[1]), tip, (x1 - n[0], y1 - n[1])], fill=255)
        elif kind == "block":  # a solid slab across a corner of the figure
            i, j = start
            di, dj = rng.choice([(1, 0), (0, 1), (-1, 0), (0, -1)])
            q = [P(i, j), P(i + di, j + dj), P(i + di + dj * 0.5, j + dj + di * 0.5), P(i + dj * 0.5, j + di * 0.5)]
            d.polygon(q, fill=255)
        elif kind == "ring":
            x, y = P(*start)
            r = cell * 0.6
            d.ellipse([x - r, y - r, x + r, y + r], fill=255)
            r2 = r - w * 0.6
            d.ellipse([x - r2, y - r2, x + r2, y + r2], fill=0)
        else:  # a solid triangle hung on the figure
            i, j = start
            di, dj = rng.choice([(1, 0), (0, 1), (-1, 0), (0, -1)])
            a, b = P(i, j), P(i + di * 1.4, j + dj * 1.4)
            c = P(i + di * 0.7 - dj * 0.9, j + dj * 0.7 + di * 0.9)
            d.polygon([a, b, c], fill=255)
    return im


rng = random.Random(seed)
made = 0
while made < count:
    parts = rng.choice([2, 2, 3, 3, 4])
    im = glyph(rng, parts)
    bb = im.getbbox()
    if not bb:
        continue
    bw, bh = bb[2] - bb[0], bb[3] - bb[1]
    px = sum(1 for v in im.get_flattened_data() if v > 128) / (bw * bh)
    if not (0.22 < px < 0.5 and 0.45 < bw / bh < 2.2 and max(bw, bh) > 180):  # too thin or a blob
        continue
    made += 1
    im.save(os.path.join(out, f"g{made:02d}.png"))
    # a complex one for the locking cell: more parts, more ink
print("made", made)
