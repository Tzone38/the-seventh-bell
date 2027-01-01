"""Tamsin, redrawn on Rowan's master drawings so both heroes share one hand: same linework, proportions and light.

Each Rowan frame is split into materials (coat, scarf, linen, leather, hair, skin, blade). The sword is lifted out and
the drawing behind it is closed up; then Tamsin's own pieces go on: ash hair with a tied tail, steel plate, her teal
coat, canvas scarf and the long lance with its crimson banner strip.

Usage: python3 scripts/redraw_tamsin.py [battle|field|faces]...
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = Path(__file__).parent.parent / "public/assets/sprites"
SRC = Path(__file__).parent / "masters"
INK = (30, 20, 44)


def hsv(a):
    c = a[..., :3].astype(float); mx, mn = c.max(-1), c.min(-1); d = np.maximum(mx - mn, 1e-6)
    r, g, b = c[..., 0], c[..., 1], c[..., 2]
    h = np.where(mx == r, (g - b) / d % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    return h, (mx - mn) / np.maximum(mx, 1), c @ (.3, .59, .11)


def classes(a):
    on = a[..., 3] > 127; h, s, l = hsv(a); r, g, b = (a[..., i].astype(int) for i in range(3))
    k = {"on": on, "lum": l}
    k["steel"] = on & (abs(r - g) < 26) & (b >= r - 4) & (b - r < 50) & (l > 92)
    k["coat"] = on & ~k["steel"] & (h > 180) & (h < 250) & (s > .2) & (l > 22)
    k["scarf"] = on & ((h < 14) | (h > 340)) & (s > .58) & (r > 85)
    k["skin"] = on & (h > 8) & (h < 36) & (r > 170) & (s > .28) & (s < .62) & (r - b > 58) & ~k["scarf"]
    k["linen"] = on & (h > 22) & (h < 60) & (s < .36) & (l > 100) & (r - b < 66) & ~k["skin"] & ~k["steel"]
    k["gold"] = on & (h > 24) & (h < 50) & (s > .5) & (r > 150)
    k["brown"] = on & ((h < 50) | (h > 350)) & (s > .18) & (l > 18) & (l < 150) & ~k["scarf"] & ~k["skin"] & ~k["linen"] & ~k["gold"]
    return k


def biggest(m, pick=None):
    lab, n = ndi.label(m, np.ones((3, 3)))
    if not n: return np.zeros_like(m)
    size = ndi.sum(m, lab, range(1, n + 1))
    return lab == 1 + int(np.argmax(size if pick is None else [pick(lab == i + 1, size[i]) for i in range(n)]))


def blade(k, least=60):
    """Axis of the drawn sword: (hilt end, tip end) or None."""
    m = biggest(k["steel"]); ys, xs = np.nonzero(m)
    if len(xs) < least: return None
    c = np.array([xs.mean(), ys.mean()]); p = np.stack([xs, ys], 1) - c
    v = np.linalg.svd(p, full_matrices=False)[2][0]; t = p @ v
    e0, e1 = c + v * t.min(), c + v * t.max()
    hy, hx = np.nonzero(k["skin"]); d = lambda e: np.hypot(hx - e[0], hy - e[1]).min()
    return (e0, e1) if d(e0) < d(e1) else (e1, e0)


def head(k, unit):
    """Hair mass: the highest large brown blob that touches the face."""
    m = ndi.binary_opening(k["brown"], iterations=max(1, round(unit / 90)))
    lab, n = ndi.label(m); best = None
    for i in range(1, n + 1):
        q = lab == i; c = q.sum()
        if c < unit * unit * .006: continue
        ys, xs = np.nonzero(q)
        if best is None or ys.mean() < best[0]: best = (ys.mean(), q)
    return best[1]


def frames(img, meta):
    im = np.array(Image.open(img).convert("RGBA")); im[im[..., 3] <= 127] = 0; im[im[..., 3] > 0, 3] = 255
    d = json.loads(Path(meta).read_text())
    return {n: (v["fps"], v["loop"], [im[f["y"]:f["y"] + f["h"], f["x"]:f["x"] + f["w"]].copy() for f in v["frames"]]) for n, v in d["animations"].items()}


# --- Tamsin's materials: dark to light -------------------------------------------------------------------------
HAIR = [(22, 19, 34), (37, 40, 58), (58, 66, 90), (94, 106, 134), (158, 172, 196)]
COAT = [(20, 23, 36), (30, 50, 58), (47, 76, 82), (82, 118, 118), (146, 172, 164)]
IVORY = [(58, 48, 58), (122, 108, 104), (176, 164, 148), (216, 206, 186), (240, 234, 218)]
STEEL = [(34, 32, 52), (74, 84, 108), (118, 132, 156), (170, 184, 202), (232, 240, 246)]
CLOTH = [(24, 20, 34), (42, 40, 58), (60, 60, 80), (84, 86, 106), (116, 120, 138)]
WOOD = [(44, 28, 34), (92, 60, 44), (140, 94, 60)]
CRIMSON = [(70, 24, 44), (132, 44, 62), (176, 64, 76), (214, 104, 100)]


def ramp(a, m, pal, lo, hi, l):
    if not m.any(): return
    t = np.clip((l[m] - lo) / (hi - lo), 0, 1) * (len(pal) - 1); p = np.array(pal, float)
    i = np.minimum(t.astype(int), len(pal) - 2); f = (t - i)[:, None]
    a[m, :3] = (p[i] * (1 - f) + p[i + 1] * f).astype(np.uint8)


def close_up(a, m, avoid=None):
    """Lift a prop out: every removed pixel takes its nearest neighbour, be it cloth or open air."""
    if m.any():
        i = ndi.distance_transform_edt(m if avoid is None else m | avoid, return_distances=False, return_indices=True); a[m] = a[i[0][m], i[1][m]]


def along(shape, p, v):
    yy, xx = np.mgrid[:shape[0], :shape[1]]; dx, dy = xx - p[0], yy - p[1]
    return dx * v[0] + dy * v[1], -dx * v[1] + dy * v[0]


def ink(a, m):
    """One-pixel dark line around a drawn piece, never over the piece itself."""
    e = ndi.binary_dilation(m) & ~m; a[e] = (*INK, 255)


def lance(a, grip, v, front, back, w=1.6, z=1., flow=0., bright=False):
    """Long lance through `grip` pointing along v. Light comes from the upper left, as on Rowan's blade."""
    v = np.array(v, float) / np.hypot(*v); t, s = along(a.shape, grip, v)
    if -v[1] * -1 + v[0] * -1 < 0: s = s     # s grows to the right-hand side of the lance
    lit = s * (1 if (-v[1]) * -1 + v[0] * -1 > 0 else -1)
    tip = front; neck = front - 27 * z
    # banner strip tied under the head
    n0 = np.array(grip) + v * (neck - 3 * z); rib = np.zeros(a.shape[:2], bool); shade = np.zeros(a.shape[:2])
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
    for j, (ln, off) in enumerate(((30 * z, 0), (20 * z, .5))):
        for u in np.linspace(0, 1, int(ln * 3)):
            px = n0[0] - u * ln * (.62 + .25 * flow) + math.sin(u * 5 + off * 4 + flow * 2) * 2.4 * z; py = n0[1] + u * ln * (.8 - .55 * flow) + math.cos(u * 6 + off * 5) * 1.6 * z
            r = (2.5 - .6 * u) * z; q = (abs(xx - px) + abs(yy - py) * .9) < r * 1.25
            rib |= q; shade[q] = 1.4 + math.sin(u * 9 + off * 3) * 1.1
    ink(a, rib); a[rib, :3] = np.array(CRIMSON)[np.clip(shade[rib].round().astype(int), 0, 3)]; a[rib, 3] = 255
    shaft = (abs(s) < w) & (t > -back) & (t < neck)
    half = np.where(t < neck + 7 * z, (t - neck) / (7 * z) * 5.2 * z, (tip - t) / max(1e-3, tip - neck - 7 * z) * 5.2 * z)
    blade_ = (abs(s) < half) & (t >= neck) & (t <= tip)
    collar = (abs(s) < w + 1.4 * z) & (abs(t - neck + 1) < 2.4 * z); bar = (abs(s) < 7.5 * z) & (abs(t - neck - 1.2) < 1.1 * z + .2)
    butt = (abs(s) < w + .6 * z) & (t > -back - 3 * z) & (t < -back + 3 * z)
    allm = shaft | blade_ | collar | bar | butt
    ink(a, allm); a[allm, 3] = 255
    a[shaft, :3] = WOOD[1]; a[shaft & (lit > w * .3), :3] = WOOD[2]; a[shaft & (lit < -w * .45), :3] = WOOD[0]
    wrap = shaft & (t > -16 * z) & (t < 20 * z); a[wrap, :3] = IVORY[2]; a[wrap & ((t / (1.9 * z)).astype(int) % 2 == 0), :3] = IVORY[1]
    st = STEEL if not bright else [(182, 90, 56), (224, 150, 56), (244, 200, 106), (250, 222, 150), (255, 244, 206)]
    a[blade_, :3] = st[2]; a[blade_ & (lit > .5), :3] = st[4]; a[blade_ & (lit < -2.4 * z), :3] = st[1]; a[blade_ & (abs(s) < .6), :3] = st[3]
    br = collar | bar | butt; a[br, :3] = (184, 122, 64); a[br & (lit > .4), :3] = (232, 184, 104)


def lock(a, pts, w0, w1, under=None, tie=False, seed=0, z=1.):
    """A lock of hair along a curve, painted in strands with the same broken highlights as Rowan's."""
    p = np.array(pts, float); n = 90; u = np.linspace(0, 1, n)[:, None]
    c = (1 - u) ** 3 * p[0] + 3 * (1 - u) ** 2 * u * p[1] + 3 * (1 - u) * u * u * p[2] + u ** 3 * p[3]
    tan = np.gradient(c, axis=0); tan /= np.hypot(tan[:, 0], tan[:, 1])[:, None] + 1e-9
    yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
    d = (xx[..., None] - c[:, 0]) ** 2 + (yy[..., None] - c[:, 1]) ** 2; i = d.argmin(-1); U = i / (n - 1)
    sd = (xx - c[i, 0]) * -tan[i, 1] + (yy - c[i, 1]) * tan[i, 0]
    belly = np.minimum(1, .5 + 2.2 * U) * np.clip(1 - U, 0, 1) ** .75
    W = w1 + (w0 - w1) * belly; W = W + np.sin(U * 13 + seed) * 1.1 * z * (U > .15) * (U < .93); m = (np.sqrt(d.min(-1)) <= W) & (abs(sd) <= W)
    lim = np.zeros(a.shape[:2], bool) if under is None else under
    g = a.copy(); ink(g, m); r = sd / np.maximum(W, 1)
    v = 1.5 - r * .9 * np.sign(tan[i, 0] * 0 + 1) + np.sin(r * 7 + U * 7 + seed) * .7
    v += 1.5 * np.exp(-((U - .3 - .05 * np.sin(r * 12)) / .09) ** 2) * (np.sin(r * 14 + seed) > -.4)
    v += .9 * np.exp(-((U - .66 - .06 * np.sin(r * 9 + 1)) / .06) ** 2) * (np.sin(r * 11 + seed + 2) > 0); v -= (U > .8) * .4
    g[m, :3] = np.array(HAIR)[np.clip(v[m].round().astype(int), 0, 4)]; g[m, 3] = 255
    if tie:
        q = m & (U > .035) & (U < .1); g[q, :3] = CRIMSON[2]; g[q & (r > .2), :3] = CRIMSON[1]
    g[lim] = a[lim]; a[:] = g


def dress(a, unit, kind="3q", hbox=None, sway=0., lift=0., bell=None, carry=None, weapon="axis", behind=False, front=None, back=None, flow=0., bright=False, sling=None, guard=False, tie=True, wipe=None):
    """Rowan frame in, Tamsin frame out. `unit` is the drawing scale (256 battle, 128 field)."""
    a = a.copy(); z = unit / 256; k = classes(a); b = blade(k, 60 if unit > 200 else 12)
    H, W = a.shape[:2]; yy, xx = np.mgrid[:H, :W]; L = k["lum"]
    # where the hair is, measured before anything moves
    if hbox is None:
        q = head(k, unit); ys, xs = np.nonzero(q); hx0, hx1, hy0, hy1 = xs.min(), xs.max(), ys.min(), ys.max()
    else: hx0, hx1, hy0, hy1 = hbox
    hw = hx1 - hx0
    zone = (yy >= hy0 - 8 * z) & (yy < hy0 + hw * (1.02 if kind != "up" else .98)) & (xx > hx0 - 12 * z) & (xx < hx1 + 12 * z)
    if kind == "up": zone &= yy < hy1 + 5 * z
    sc = np.nonzero(k["scarf"] & (abs(xx - (hx0 + hx1) / 2) < hw * .5) & (yy > hy0 + hw * .4))[0]
    neck = (np.percentile(sc, 4) if len(sc) else hy0 + hw)
    if b is not None and carry != "sling":
        e0, e1 = (np.array(e) for e in b); v = (e1 - e0) / np.hypot(*(e1 - e0)); t, s = along(a.shape, e0, v); ln = np.hypot(*(e1 - e0))
        core = ndi.binary_dilation(ndi.binary_opening(k["skin"], iterations=2 if unit > 200 else 1), iterations=2 if unit > 200 else 1) & k["skin"]
        skin = ndi.binary_dilation(core & (np.hypot(t, s) < 44 * z))
        m = (abs(s) < 7.5 * z) & (t > -3) & (t < ln + 4) & ((k["steel"] | (L < 70) | (L > 150)) & ~k["skin"] & ~k["scarf"] & ~k["linen"])
        m |= ndi.binary_dilation(k["steel"] & (abs(s) < 8 * z) & (t > -2), iterations=1) & (abs(s) < 8 * z) & ~skin
        m |= (t > -7 * z) & (t < 9 * z) & (abs(s) < 22 * z) & ~core & ~k["coat"] & (k["brown"] | k["gold"] | k["skin"] | (k["linen"] & (abs(s) < 9 * z)) | (L < 60) | k["steel"])
        k["skin"] = k["skin"] & ~m
        m |= (t < 0) & (t > -50 * z) & (abs(s) < 5.5 * z) & ~k["skin"] & ~k["coat"]
        m |= (t < -24 * z) & (t > -54 * z) & (abs(s) < 8 * z) & ~k["skin"] & ~k["coat"] & (k["gold"] | k["brown"] | k["scarf"] | (L < 50))
        loose = k["on"] & ~ndi.binary_opening(k["on"] & ~m, np.ones((3, 3)), iterations=2) & ~ndi.binary_dilation(core) & ~k["coat"]
        m |= loose & (np.hypot(t, s) < 56 * z) & (yy > hy0 + hw) & ~k["linen"] & ~(k["scarf"] & (np.hypot(t, s) > 50 * z))
        k["cut"] = m & k["on"]
    else: k["cut"] = np.zeros((H, W), bool)
    if bell is not None:
        x0, y0, x1, y1 = bell; q = (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1)
        gone = q & k["on"] & ~ndi.binary_opening(k["coat"], iterations=1); a[gone] = 0
        edge = ndi.binary_dilation(gone) & (a[..., 3] > 0); a[edge, :3] = INK; k["cut"] &= ~gone
    if carry == "sling":                      # the sword Rowan wears at the hip, tip plus whatever shows of the sheath
        tip, d_, ln, inner = weapon; c = np.argwhere(biggest(k["steel"] & tip(xx, yy)))
        if len(c):
            e0 = c.mean(0)[::-1]; v = np.array(d_, float) / np.hypot(*d_); t, s = along(a.shape, e0, v)
            near = (t > -14) & (t < ln) & (abs(s) < 5); thin = k["on"] & ~ndi.binary_opening(k["on"], np.ones((3, 3)), iterations=4)
            m = near & thin & ~k["skin"] & ~k["scarf"] & ~k["coat"]
            m = m | (near & (abs(s) < 4) & k["steel"])
            if inner: m |= near & (abs(s) < 3.6) & (k["brown"] | k["gold"] | k["steel"] | (L < 40)) & ~k["skin"]
            k["cut"] |= m
    if wipe is not None:                      # sheath, hilt and hand bell hanging clear of the body
        x0, y0, x1, y1 = wipe; q = (xx >= x0) & (xx < x1) & (yy >= y0) & (yy < y1) & k["on"] & ~ndi.binary_dilation(ndi.binary_opening(k["coat"]), iterations=1) & ~ndi.binary_dilation(ndi.binary_opening(k["skin"]))
        a[q] = 0; k["cut"] &= ~q
    close_up(a, k["cut"], ndi.binary_dilation(k["skin"], iterations=2) if carry == "sling" else None)
    a[..., 3] = np.where(a[..., 3] > 0, 255, 0)
    bits, n = ndi.label(a[..., 3] > 0, np.ones((3, 3)))
    if n > 1:
        size = ndi.sum(bits > 0, bits, range(1, n + 1))
        for i, c in enumerate(size):
            if c < 60 * z: a[bits == i + 1] = 0
    k2 = classes(a); L = k2["lum"]; src = a.copy()
    r, g, bl = (src[..., i].astype(int) for i in range(3))
    # specks of warm light on shirt and leather are not skin
    lab, n = ndi.label(k2["skin"] & ~zone)
    if n:
        small = np.isin(lab, 1 + np.nonzero(ndi.sum(lab > 0, lab, range(1, n + 1)) < (60 if unit > 200 else 10) * z)[0]); near = ndi.binary_dilation(k2["linen"], iterations=3)
        k2["skin"] &= ~small; k2["linen"] |= small & near; k2["brown"] |= small & ~near & ~ndi.binary_dilation(k2["skin"], iterations=3)
    k2["linen"] |= k2["gold"] & ndi.binary_dilation(k2["linen"], iterations=2) & (yy < neck + 70 * z)
    fringe = k2["on"] & (r - g > 40) & (bl - g > 30); a[fringe, :3] = INK
    cx = (hx0 + hx1) / 2; s_ = hw / 66
    hair = zone & (k2["brown"] | (k2["on"] & (L < 48) & ~k2["coat"])) & (yy < neck + 2 * z)
    waist = neck + 78 * z * (hw / (60 * z) if unit > 200 else 1)
    leather = k2["brown"] & ~hair
    it = max(1, round(5 * z * hw / (62 * z))) if unit > 200 else 2
    plate = ndi.binary_dilation(ndi.binary_opening(leather & (yy < neck + 52 * z), iterations=it), iterations=it + 1) & leather & (yy < neck + 52 * z)
    lab, n = ndi.label(plate, np.ones((3, 3)))         # shoulder plates only: the strap crosses the chest
    if kind != "up":
        plate &= (xx < cx - .10 * hw) if kind == "3q" else (xx < cx - .2 * hw) | (xx > cx + .45 * hw)
        strap = ndi.binary_dilation(k2["linen"], iterations=max(1, round(6 * z))); plate &= ~strap
        plate |= ndi.binary_closing(plate, iterations=3) & ~k2["coat"] & (a[..., 3] > 0) & ~strap & (yy > neck - 4 * z)
    legs = leather & (yy > waist)
    feet = np.nonzero(a[..., 3].any(1))[0].max()
    boot = legs & (yy > feet - 34 * z); cuff = legs & ~boot & (yy > feet - 62 * z) & (hsv(src)[1] > .42) & (L > 48)
    steelish = k2["steel"] & ~zone
    ramp(a, k2["coat"] | (steelish & ndi.binary_dilation(k2["coat"], iterations=2)), COAT, 20, 120, L)
    if unit > 200 and weapon != "none" and b is not None:      # plain breastplate where the sword hid the shirt
        at_, as_ = along(a.shape, e0, v); torso = ~k2["coat"] & ~k2["skin"] & ~k2["scarf"] & (a[..., 3] > 0) & (yy > neck + 9 * s_) & (yy < neck + 58 * s_) & (abs(xx - cx - 2 * s_) < 24 * s_)
        chest = torso & (abs(as_) < (30 if guard else 11) * s_) & (at_ > -6 * z) & (at_ < 70 * z)
        if guard: chest = ndi.binary_closing(chest, iterations=3) & (a[..., 3] > 0) & ~k2["skin"] & ~k2["scarf"]
        glow = 142 - 1.5 * (xx - cx + 4 * s_) - .7 * (yy - neck - 20 * s_); ramp(a, chest, STEEL, 60, 210, glow); k2["linen"] &= ~chest
    ramp(a, k2["scarf"], IVORY, 40, 128, L)
    ramp(a, k2["linen"], STEEL, 105, 214, L)
    ramp(a, plate, STEEL, 22, 112, L)
    ramp(a, legs & ~boot & ~cuff, CLOTH, 18, 92, L)
    ramp(a, cuff, STEEL, 24, 118, L)
    ramp(a, hair, HAIR, 22, 118, L)
    lab, n = ndi.label(ndi.binary_dilation(k2["gold"])); big = np.isin(lab, 1 + np.nonzero(ndi.sum(k2["gold"], lab, range(1, n + 1)) > 6)[0]) if n else k2["gold"]
    ramp(a, ndi.binary_dilation(big, iterations=2) & (k2["gold"] | (k2["brown"] & ~plate)) & (yy < waist) & ~zone, STEEL, 20, 190, L)
    # Rowan's cowlick goes
    top = ndi.binary_opening(ndi.binary_fill_holes(zone & (a[..., 3] > 0)), iterations=max(1, round(3.4 * z))); stray = zone & (a[..., 3] > 0) & ~ndi.binary_dilation(top) & (yy < hy0 + hw * .3); a[stray] = 0
    body = a.copy(); face = ndi.binary_dilation(zone & (k2["skin"] | hair)) & (yy < neck)
    # hands stay over the shaft
    hands = k2["skin"] & ~zone
    def over(g, rad):
        q = ndi.binary_dilation(hands & (np.hypot(xx - g[0], yy - g[1]) < rad * z)) & (body[..., 3] > 0) & (k2["skin"] | (L < 110)) & ~k["cut"]; a[q] = body[q]
    cx = (hx0 + hx1) / 2; s_ = hw / 66
    def tail():
        if kind == "up": P = [(cx, hy0 + 15 * s_), (cx + 2 * s_, hy0 + 46 * s_), (cx + (-4 + sway) * s_, hy0 + 78 * s_), (cx + (4 + sway * 1.7) * s_, hy0 + (126 - lift * .5) * s_)]; w = 9.5 * s_
        elif kind == "down": P = [(hx1 - 9 * s_, hy0 + 16 * s_), (hx1 + (17 + sway * .3) * s_, hy0 + 20 * s_), (hx1 + (12 + sway) * s_, hy0 + 64 * s_), (hx1 + (7 + sway * 1.6) * s_, hy0 + (106 - lift) * s_)]; w = 8 * s_
        else: P = [(hx0 + 8 * s_, hy0 + 19 * s_), (hx0 - (22 + lift * .3) * s_, hy0 + (8 - lift * .1) * s_), (hx0 - (16 + sway * .6 + lift * .6) * s_, hy0 + (66 - lift * .5) * s_), (hx0 - (31 + sway + lift * .8) * s_, hy0 + (108 - lift * .9) * s_)]; w = 9 * s_
        return P, w
    P, w = tail()
    if weapon == "axis" and b is not None: grip, v = e0 - v * 11 * z, v
    elif isinstance(carry, tuple): grip, v = carry
    else: grip = None
    if sling and kind == "3q":                # in hand: upright at rest, levelled on the move
        q = ndi.binary_opening(hands & (xx < cx + 4) & (yy > neck + 20)); ys, xs = np.nonzero(q if q.any() else hands & (xx < cx + 4)); grip = (xs.mean() + .5, ys.mean())
        v = {"idle": (-.2, -1), "walk": (.93, -.36), "run": (.95, -.3)}[sling]; front, back = {"idle": (64, 42), "walk": (54, 34), "run": (54, 32)}[sling]
    elif sling:                               # slung across her back, head over the shoulder
        d = 1 if kind == "down" else -1; grip = (cx, neck + 22); v = (d * .42, -1); front, back = 50, 46
    F, B = front or 104 * z, back or 74 * z; sw = max(1.05, 1.9 * z)
    if kind == "up" and grip is not None: lance(a, grip, v, F, B, sw, max(z, .55), flow, bright)
    if kind == "down":                        # lance and hair hang behind her
        back_ = np.zeros_like(a)
        if grip is not None: lance(back_, grip, v, F, B, sw, max(z, .55), flow, bright)
        lock(back_, P, w, 1.2 * s_, tie=True, z=s_); q = a[..., 3] == 0; a[q] = back_[q]
    else:
        lock(a, P, w, 1.2 * s_, under=(a[..., 3] > 0) if behind else face if kind != "up" else None, tie=tie, z=s_)
        if kind == "3q" and grip is not None:
            lance(a, grip, v, F, B, sw, max(z, .55), flow, bright); over(grip, 20)
    if kind != "up" and hbox is None:         # longer locks frame the face
        y = hy0 + hw * .62
        lock(a, [(hx0 + 13 * s_, y), (hx0 + 10 * s_, y + 12 * s_), (hx0 + 15 * s_, y + 22 * s_), (hx0 + 15 * s_, y + 36 * s_)], 4.2 * s_, .8, z=s_ * .5, seed=2)
        lock(a, [(hx1 - 4 * s_, y - 4 * s_), (hx1 + 1 * s_, y + 8 * s_), (hx1 - 5 * s_, y + 16 * s_), (hx1 - 6 * s_, y + 28 * s_)], 3.2 * s_, .7, z=s_ * .5, seed=4)
    return a


def pad(a, w, h, dx, dy):
    o = np.zeros((h, w, 4), np.uint8); o[dy:dy + a.shape[0], dx:dx + a.shape[1]] = a; return o


def sheet(path, atlas_id, cell, anchor, rows, extra=None):
    cw, ch = cell; im = Image.new("RGBA", (cw * max(len(r[3]) for r in rows), ch * len(rows)))
    meta = {"id": atlas_id, "sheet": f"/assets/sprites/{path}.png", "cellWidth": cw, "cellHeight": ch, "anchorX": anchor[0], "anchorY": anchor[1], **(extra or {}), "animations": {}}
    for y, (name, fps, loop, fs) in enumerate(rows):
        for x, f in enumerate(fs): im.paste(Image.fromarray(f), (x * cw, y * ch))
        meta["animations"][name] = {"fps": fps, "loop": loop, "frames": [{"x": x * cw, "y": y * ch, "w": cw, "h": ch, "durationMs": round(1000 / fps)} for x in range(len(fs))]}
    im.save(ROOT / f"{path}.png", optimize=True); (ROOT / f"{path}.json").write_text(json.dumps(meta, indent=2) + "\n")


GLOW = [(70, 128, 140), (124, 196, 196), (196, 240, 228), (244, 255, 246)]


def chime(a, c, radii, seed=0):
    im = Image.fromarray(a); d = ImageDraw.Draw(im); g = np.random.default_rng(seed)
    for i, r in enumerate(radii):
        for s in range(0, 360, 30): d.arc((c[0] - r, c[1] - r, c[0] + r, c[1] + r), s + i * 11, s + i * 11 + 18, fill=(*GLOW[3 - min(i, 2)], 255), width=2)
    for _ in range(4):
        t, r = g.uniform(0, math.pi), g.uniform(12, 34); x, y = c[0] + r * math.cos(t), c[1] + r * math.sin(t)
        d.line((x - 2, y, x + 2, y), fill=(*GLOW[2], 255)); d.line((x, y - 2, x, y + 2), fill=(*GLOW[3], 255))
    return np.array(im)


def sweep(a, c, r, a0, a1):
    """Crescent of light behind her, following the lance head."""
    under = Image.new("RGBA", (a.shape[1], a.shape[0])); d = ImageDraw.Draw(under)
    for i in range(9): d.arc((c[0] - r + i, c[1] - r + i, c[0] + r - i, c[1] + r - i), a0 + (a1 - a0) * i / 8 * .55, a1, fill=(*GLOW[3 - min(3, i // 2)], 255), width=2)
    under.alpha_composite(Image.fromarray(a)); return np.array(under)


CW, CH, DX, DY = 336, 304, 40, 24


def battle():
    from importlib.util import module_from_spec, spec_from_file_location
    sp = spec_from_file_location("poses", Path(__file__).parent / "derive-poses.py"); poses = module_from_spec(sp); sp.loader.exec_module(poses)
    M = frames(SRC / "rowan_battle.png", SRC / "rowan_battle.json")

    def one(n, i, flip=False, **kw):
        f = M[n][2][i]
        if flip:                               # a lance draws back butt-first: point the tip at the enemy
            e0, e1 = blade(classes(f)); v = (e0 - e1) / np.hypot(*(e1 - e0)); g = e0 + v * 11 + (DX, DY); kw["carry"] = ((g[0], g[1]), v); kw["weapon"] = "held"
        return dress(pad(f, CW, CH, DX, DY), 256, **kw)

    def planted(i, x, y, **kw):                # both bell poses: the raised hand grips the upright lance
        return one("cast", (1, 1, 2, 1)[i], wipe=(DX + 184, DY + 20, DX + 204, DY + 34), bell=(DX + 197, DY + 53, DX + 236, DY + 96), weapon="held", carry=((DX + x, DY + y), (.06, -1)), front=52, back=184, **kw)
    sw = (0, 3, 5, 2)
    idle = [one("idle", i, sway=sw[i], lift=sw[i], flow=sw[i] / 14) for i in range(4)]
    ready = [one("ready", i, sway=sw[i], lift=6 + sw[i] * 1.5, flow=.2 + sw[i] / 12) for i in range(4)]
    at = [one("attack_chain", 0, True, lift=6, flow=.2), one("attack_chain", 1, lift=34, flow=.9), one("attack_chain", 2, lift=44, flow=1, front=96), one("attack_chain", 3, True, lift=16, flow=.4),
          one("attack_chain", 4, lift=20, flow=.6), one("attack_chain", 5, True, hbox=(DX + 88, DX + 134, DY + 51, DY + 86), behind=True, tie=False, lift=6, flow=.7, front=92, back=86), one("attack_chain", 6, lift=46, flow=1, front=92), one("attack_chain", 7, lift=8, flow=.3)]
    grips = [(209, 36)] * 4
    cast = [planted(i, *grips[i], lift=(4, 18, 22, 6)[i], flow=(.1, .7, .9, .3)[i]) for i in range(4)]
    guard = [one("guard", i, guard=True, lift=sw[i], flow=sw[i] / 10) for i in range(4)]
    hurt = [one("hurt", i, lift=(-6, -4, 0)[i], flow=(.5, .4, .1)[i]) for i in range(3)]
    low = [one("low_health", i, sway=(0, 2, 1)[i], lift=-4) for i in range(3)]

    def lay(f, deg, dx, dy=0):
        r = np.array(poses.turn(Image.fromarray(f), deg, (128 + DX, 200 + DY), (dx, dy))); ys = np.nonzero(r[..., 3].any(1))[0]
        return np.roll(r, DY + 235 - ys[-1], 0)
    ko = [hurt[0], lay(hurt[0], 22, 20), lay(hurt[0], 52, 46), lay(low[0], 76, 62), lay(low[0], 88, 64)]
    head_ = lambda i: (DX + grips[i][0] + 3, DY + grips[i][1] - 37)
    win = [idle[0], cast[0], chime(cast[1].copy(), head_(1), [14], 1), chime(cast[2].copy(), head_(2), [13, 20], 2), cast[1], chime(cast[2].copy(), head_(2), [18], 4)]
    b = lambda n, i, flip=False, **kw: one(n, i, flip, bright=True, **kw)
    c_ = lambda *p: (p[0] + DX, p[1] + DY)
    special = [cast[0], chime(cast[1].copy(), head_(1), [14], 5), chime(cast[2].copy(), head_(2), [13, 20], 6), b("ready", 1, lift=10, flow=.5), b("attack_chain", 0, True, lift=10, flow=.4),
               sweep(b("attack_chain", 2, lift=44, flow=1, front=96), c_(118, 150), 112, -60, 20), b("attack_chain", 3, True, lift=16, flow=.5), sweep(b("attack_chain", 4, lift=20, flow=.7), c_(120, 130), 112, -120, -40),
               b("attack_chain", 5, True, hbox=(DX + 88, DX + 134, DY + 51, DY + 86), behind=True, tie=False, lift=6, flow=.8, front=92, back=86), sweep(b("attack_chain", 6, lift=46, flow=1, front=92), c_(118, 150), 118, -95, 36), sweep(b("attack_chain", 6, lift=34, flow=.6, front=92), c_(118, 150), 122, -30, 36), ready[0]]
    o = {n: M[n][:2] for n in M}
    rows = [(n, *o[n], fs) for n, fs in (("idle", idle), ("ready", ready), ("attack_chain", at), ("cast", cast), ("guard", guard), ("hurt", hurt), ("low_health", low))]
    rows += [("knocked_out", 9, False, ko), ("victory", 6, False, win), ("special", 12, False, special)]
    sheet("tamsin/battle", "tamsin_battle", (CW, CH), (128 + DX, 236 + DY), rows, {"unitHeight": 256})


FW, FH, FX = 128, 128, 16


def field():
    R = frames(SRC / "rowan_field.png", SRC / "rowan_field.json")
    rows = []
    for name, (fps, loop, fs) in R.items():
        act, way = name.split("_"); out = []
        if way == "left":                      # Rowan's left row is his right row mirrored
            out = [f[:, ::-1].copy() for f in next(r[3] for r in rows if r[0] == act + "_right")]
        for i, f in enumerate(fs if way != "left" else []):
            f = pad(f, FW, FH, FX, 0); ph = math.sin(i / len(fs) * math.tau); kw = dict(sway=ph * (9 if act in ("walk", "run") else 3), flow=.25 + .2 * ph)
            face_on = act == "interact" or way == "down"
            right = lambda x, y: x > 64 + 10
            left = lambda x, y: x < 64 - 8
            hip = {"idle": (left, (92, -80), 68, False), "interact": (left, (92, -80), 68, False), "walk": (right, (-38, -58), 40, True), "run": (right, (-50, -55), 42, True)}[act]
            if face_on:
                kw.update(kind="down", carry="sling", weapon=hip, lift=30 if act == "run" else 0)
                if act in ("idle", "interact"): kw["wipe"] = (FX + (64 if act == "interact" else 63), 49, FX + 96, 78)
            elif way == "up":
                kw.update(kind="up", carry="sling", weapon=(left, {"idle": (62, -80), "walk": (33, -75), "run": (27, -65)}[act], {"idle": 46, "walk": 42, "run": 37}[act], True), lift=26 if act == "run" else 0, wipe=(0, 70, FX + 32, 106))
            else:
                kw.update(kind="3q", lift={"idle": 0, "walk": 12, "run": 40}[act] + ph * 4)
                if act == "idle": kw.update(carry="sling", weapon=(left, (97, -81), 72, False))
            out.append(dress(f, 128, sling=act, **kw))
        rows.append((name, fps, loop, out))
    sheet("tamsin/field", "tamsin_field", (FW, FH), (48 + FX, 120), rows)


def faces():
    """Six portraits: Rowan's painted expressions carry over, then her hair, eyes, plate and collar."""
    for name in ("neutral", "happy", "determined", "hurt", "surprised", "worried"):
        a = np.array(Image.open(ROOT / f"rowan/portraits/{name}.png").convert("RGBA")); a[a[..., 3] <= 127] = 0; a[a[..., 3] > 0, 3] = 255
        yy, xx = np.mgrid[:256, :256]; k = classes(a); L = k["lum"]; on = k["on"]
        face = (xx > 111) & (xx < 172) & (yy > 62) & (yy < 122)
        hair = (k["brown"] | (on & (L < 52) & ~k["coat"])) & (yy < 112) & ~((yy > 104) & (xx > 112))
        eyes = face & hair & (yy > 75) & (yy < 90) & (((xx > 121) & (xx < 141)) | ((xx > 155) & (xx < 169)))
        mouthy = face & (yy > 92); hair &= ~mouthy
        ear = (xx > 93) & (xx < 112) & (yy > 74) & (yy < 99)
        hair |= ear & on & (L < 62)
        plate = k["brown"] & (yy > 126) & (xx < 112) & ((yy < 172) | (xx < 72)) & ~((xx > 98) & (yy > 168 - (112 - xx)))
        plate = ndi.binary_closing(plate, iterations=3) & on & ~k["coat"] & ~k["scarf"] & ~k["gold"] & (yy > 126)
        hi = k["skin"] & (yy > 126) & (xx < 112); plate |= hi
        bell = (xx > 94) & (xx < 120) & (yy > 186) & (yy < 218) & ~k["coat"] & on
        linen = (k["linen"] | (k["skin"] & (yy > 168)) | (k["gold"] & (yy > 168) & (xx > 126))) & (yy > 148) & (xx > 124) & (xx < 176)
        src = a.copy(); r, g, b = (src[..., i].astype(int) for i in range(3))
        ramp(a, k["coat"], COAT, 20, 122, L); ramp(a, k["scarf"] & ((yy > 117) | ((yy > 104) & ~face)), IVORY, 34, 124, L); ramp(a, linen, STEEL, 105, 214, L); ramp(a, plate, STEEL, 22, 124, L); ramp(a, bell, STEEL, 20, 190, L)
        ramp(a, hair & ~eyes, HAIR, 20, 124, L)
        if name not in ("happy", "hurt"):     # grey-green eyes
            ramp(a, eyes & (L > 34), [(20, 30, 40), (44, 96, 100), (104, 172, 160)], 30, 92, L)
        a[on & (r - g > 40) & (b - g > 30), :3] = INK
        crown = 11.5 + np.clip(xx - 140, 0, 60) ** 1.25 * .255      # a smooth crown in place of his cowlick
        band = (xx >= 136) & (xx < 172); a[band & (yy < crown)] = 0
        gap = band & (yy >= crown) & (yy < 34) & (a[..., 3] == 0); a[gap] = (*HAIR[1], 255)
        rim = band & (yy >= crown) & (yy < crown + 1.1); a[rim] = (*INK, 255)
        im = Image.fromarray(a); d = ImageDraw.Draw(im)
        if name not in ("happy", "hurt"):     # lashes
            for p in ([(119, 79), (122, 76)], [(118, 77), (121, 75)], [(168, 78), (171, 75)]): d.line(p, fill=(28, 24, 38, 255))
        if name in ("neutral", "determined", "worried"):
            d.line([(143, 112), (150, 112)], fill=(206, 120, 104, 255)); d.line([(144, 113), (149, 113)], fill=(222, 148, 122, 255))
        a = np.array(im); body = a[..., 3] > 0
        back = np.zeros_like(a)                # tied tail behind the shoulder
        lock(back, [(84, 44), (40, 22), (36, 92), (14, 176)], 21, 2, tie=True, z=2.2)
        q = ~body; a[q] = back[q]
        front = (ndi.binary_dilation(hair & ~face) | face) & (yy < 104)
        lock(a, [(98, 72), (92, 96), (106, 118), (100, 160)], 8.5, 1, under=face & (xx > 113), z=1.3, seed=2)
        lock(a, [(174, 62), (184, 86), (171, 106), (174, 138)], 7, 1, under=face & (xx < 168), z=1.2, seed=4)
        Image.fromarray(a).save(ROOT / f"tamsin/portraits/{name}.png", optimize=True)


if __name__ == "__main__":
    for job in sys.argv[1:] or ("battle", "field", "faces"): globals()[job]()
