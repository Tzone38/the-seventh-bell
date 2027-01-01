"""Extends the two hand-approved master sheets (Rowan, Mire Clapper) with the poses they were missing.

Every new frame is built only from pixels of the approved reference, so face, outfit and palette cannot drift:
the Clapper is cut into jointed parts and re-posed; Rowan's extra battle frames are re-posed master frames with
drawn bell-light; his expressions are repainted eyes, brows and mouth on the neutral portrait.

Usage: python3 scripts/derive-poses.py [mire|rowan|faces]...   (safe to re-run; originals live in git history)
"""
import json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).parent.parent / "public/assets/sprites"
SRC = Path(__file__).parent / "masters"          # untouched master sheets
INK = (33, 20, 46, 255)


def clean(im):
    a = np.array(im.convert("RGBA")); a[..., 3] = np.where(a[..., 3] > 127, 255, 0); a[a[..., 3] == 0] = 0
    return Image.fromarray(a)


def turn(im, deg, pivot, shift=(0, 0)):
    """Rotate clockwise-negative about a pivot without blurring: 4x nearest up, rotate, centre-sample."""
    k, m = 4, 128           # margin keeps limbs that swing outside the cell until the shift brings them back
    wide = Image.new("RGBA", (im.width + 2 * m, im.height + 2 * m)); wide.paste(im, (m, m))
    big = wide.resize((wide.width * k, wide.height * k), 0).rotate(deg, Image.NEAREST, center=((pivot[0] + m) * k, (pivot[1] + m) * k))
    small = big.resize(wide.size, Image.NEAREST)
    dst = Image.new("RGBA", im.size); dst.paste(small, (round(shift[0]) - m, round(shift[1]) - m))
    return dst


def rows_to_atlas(path, atlas_id, cell, anchor, rows, old=None, extra=None):
    cw, ch = cell
    sheet = Image.new("RGBA", (cw * max(len(r[3]) for r in rows), ch * len(rows)))
    meta = {"id": atlas_id, "sheet": f"/assets/sprites/{path}.png", "cellWidth": cw, "cellHeight": ch, "anchorX": anchor[0], "anchorY": anchor[1], **(extra or {}), "animations": {}}
    for y, (name, fps, loop, frames) in enumerate(rows):
        for x, f in enumerate(frames):
            sheet.paste(f, (x * cw, y * ch))
        meta["animations"][name] = {"fps": fps, "loop": loop, "frames": [
            {"x": x * cw, "y": y * ch, "w": cw, "h": ch, "durationMs": round(1000 / fps)} for x in range(len(frames))]}
    sheet.save(ROOT / f"{path}.png", optimize=True)
    (ROOT / f"{path}.json").write_text(json.dumps(meta, indent=2) + "\n")


def load(name):
    im = clean(Image.open(SRC / f"{name}.png")); meta = json.loads((SRC / f"{name}.json").read_text())
    return {k: (v["fps"], v["loop"], [im.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])) for f in v["frames"]]) for k, v in meta["animations"].items()}


# --- Mire Clapper ----------------------------------------------------------------------------------------------
CW, CH, OX, OY = 448, 320, 96, 64


def cut(im, poly):
    m = Image.new("L", im.size); ImageDraw.Draw(m).polygon(poly, fill=255)
    part, rest = im.copy(), im.copy()
    a = np.array(im); k = np.array(m) > 0
    p = a.copy(); p[~k] = 0; r = a.copy(); r[k] = 0
    return Image.fromarray(p), Image.fromarray(r)


def grow(im, n, within, box):
    """Fill what was hidden behind a part by spreading neighbouring pixels, slightly darkened."""
    a = np.array(im); lim = np.array(within)[..., 3] > 0
    x0, y0, x1, y1 = box; yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
    lim &= (xx >= x0 + OX) & (xx < x1 + OX) & (yy >= y0 + OY) & (yy < y1 + OY)
    for _ in range(n):
        solid = a[..., 3] > 0
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            b = np.roll(np.roll(a, dy, 0), dx, 1); k = lim & (a[..., 3] == 0) & (b[..., 3] > 0) & (b[..., :3].sum(-1) > 150)
            a[k] = b[k]; a[k, :3] = (a[k, :3] * .985).astype(np.uint8)
    return Image.fromarray(a)


def mire():
    base = load("mire_clapper")
    idle = []
    for f in base["idle"][2]:
        c = Image.new("RGBA", (CW, CH)); c.paste(f, (OX, OY)); idle.append(c)
    m = idle[0]
    P = lambda *pts: [(x + OX, y + OY) for x, y in pts]
    fore, m1 = cut(m, P((62, 117), (92, 117), (91, 132), (78, 143), (97, 143), (97, 164), (80, 178), (76, 190), (52, 200), (46, 236), (0, 236), (0, 196), (40, 180), (50, 150)))
    upper, m2 = cut(m1, P((68, 96), (80, 93), (93, 110), (93, 128), (64, 128), (66, 110)))
    far, m3 = cut(m2, P((170, 90), (194, 78), (196, 96), (214, 110), (214, 192), (194, 190), (183, 192), (163, 184), (163, 172), (176, 154), (172, 118)))
    bell, m4 = cut(m3, P((96, 18), (112, 18), (112, 30), (122, 40), (131, 66), (124, 70), (104, 62), (92, 70), (88, 77), (80, 68), (88, 52), (89, 34)))
    legs, body = cut(m4, P((60, 133), (105, 128), (112, 124), (118, 132), (150, 133), (152, 124), (166, 124), (176, 158), (215, 190), (215, 240), (60, 240)))
    body = grow(body, 14, m, (88, 58, 134, 84)); body = grow(body, 10, m, (100, 110, 172, 136)); legs = grow(legs, 40, m, (150, 140, 188, 194))
    hip, sh, el, far_sh, neck = (130 + OX, 128 + OY), (80 + OX, 88 + OY), (79 + OX, 120 + OY), (184 + OX, 92 + OY), (108 + OX, 66 + OY)

    def about(pt, c, deg):
        a = math.radians(-deg); x, y = pt[0] - c[0], pt[1] - c[1]
        return (c[0] + x * math.cos(a) - y * math.sin(a), c[1] + x * math.sin(a) + y * math.cos(a))

    def attach(part, pivot, target, deg):
        return turn(part, deg, pivot, (target[0] - pivot[0], target[1] - pivot[1]))

    def pose(torso=0, arm=0, fore_=0, far_=0, head=0, dx=0, dy=0, drop=0, head_off=None, dim=1.):
        """Angles in degrees, negative = clockwise on screen (the mallet swings up and forward)."""
        out = Image.new("RGBA", (CW, CH))
        H = (hip[0] + dx, hip[1] + dy)
        mv = lambda p: (lambda q: (q[0] + dx, q[1] + dy))(about(p, hip, torso))
        out.alpha_composite(attach(far, far_sh, mv(far_sh), torso + far_))
        out.alpha_composite(legs)
        out.alpha_composite(attach(body, hip, H, torso))
        if head_off is None:
            out.alpha_composite(attach(bell, neck, mv(neck), torso + head))
        else:
            out.alpha_composite(attach(bell, neck, head_off, head))
        S = mv(sh); E = (lambda q: (q[0] + S[0] - sh[0], q[1] + S[1] - sh[1]))(about(el, sh, torso + arm))
        out.alpha_composite(attach(upper, sh, S, torso + arm))
        out.alpha_composite(attach(fore, el, E, torso + arm + fore_))
        # pauldron stays over the joint
        pad, _ = cut(body, P((60, 50), (92, 50), (90, 98), (62, 100)))
        out.alpha_composite(attach(pad, hip, H, torso))
        a = np.array(out); a[OY + 236:] = 0
        if dim < 1:
            a[..., :3] = (a[..., :3] * dim).astype(np.uint8)
        return Image.fromarray(a)

    def arc(im, a0, a1, r, alpha):
        """Bell-bronze smear that follows the mallet head."""
        d = ImageDraw.Draw(im, "RGBA"); c = (74 + OX, 104 + OY)
        for i, col in enumerate(((244, 200, 106), (199, 174, 114), (255, 240, 190))):
            rr = r - i * 7
            d.arc((c[0] - rr, c[1] - rr, c[0] + rr, c[1] + rr), a0 + i * 5, a1 - i * 3, fill=(*col, 255), width=3 - (i > 0))
        return im

    attack = [pose(2, 6, 4, 2, -3), pose(7, 30, 22, 8, -7, 4, 1), pose(10, 44, 34, 12, -10, 7, 1),
              pose(2, -62, -30, 4, 4), pose(-4, -104, -34, -4, 7, -4),
              arc(pose(-10, -30, -18, -14, 12, -12, 5), 175, 268, 128, 1), pose(-10, -14, 2, -16, 14, -13, 7), pose(-9, -12, 2, -14, 9, -12, 6), pose(-3, -3, 2, -4, 3, -3, 1)]
    hurt = [pose(9, -16, -12, -12, -16, 9, 1), pose(11, -22, -16, -16, -20, 11, 2), pose(5, -8, -4, -6, 8, 5, 1), pose(1, 0, 0, 0, -3, 1)]
    X, Y = neck
    defeat = [pose(8, -14, -8, -10, -14, 8, 2), pose(4, -6, 0, -4, 9, 3, 5),
              pose(-6, 0, 8, 2, 16, -5, 12), pose(-14, 8, 16, 10, 25, -10, 24, head_off=(X - 30, Y + 20), dim=.95),
              pose(-22, 16, 24, 20, 62, -14, 40, head_off=(X - 62, Y + 70), dim=.9), pose(-28, 22, 32, 26, 100, -16, 56, head_off=(X - 88, Y + 128), dim=.84),
              pose(-31, 25, 36, 30, 112, -16, 62, head_off=(X - 96, Y + 138), dim=.76)]
    rows_to_atlas("mire_clapper/battle", "mire_clapper_battle", (CW, CH), (CW // 2, 236 + OY),
                  [("idle", 4, True, idle), ("attack", 12, False, attack), ("hurt", 10, False, hurt), ("defeat", 8, False, defeat)], extra={"unitHeight": 256})


# --- Rowan -----------------------------------------------------------------------------------------------------
GOLD = [(182, 90, 56), (224, 150, 56), (244, 200, 106), (255, 240, 190)]


def gild(im, power=1.):
    """Blade takes the bell's light; a one-pixel warm rim hugs the silhouette."""
    a = np.array(im).astype(int); r, g, b, al = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    steel = (al > 0) & (abs(r - g) < 26) & (b >= r - 4) & (b - r < 46) & (r > 92)
    lum = (r + g + b) / 3
    for i, c in enumerate(GOLD):
        k = steel & (lum >= (0, 120, 155, 200)[i]); a[k, :3] = c
    solid = al > 0
    out = np.zeros_like(solid)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        out |= np.roll(np.roll(solid, dy, 0), dx, 1)
    rim = out & ~solid; rim[:, [0, -1]] = False; rim[[0, -1]] = False
    a[rim] = (*GOLD[2 if power >= 1 else 1], 255)
    return Image.fromarray(a.astype(np.uint8))


def rings(im, c, radii, sparks=0, seed=0):
    d = ImageDraw.Draw(im)
    for i, r in enumerate(radii):
        for s in range(0, 360, 30):     # broken, hand-placed arcs read as sound rather than a halo
            d.arc((c[0] - r, c[1] - r, c[0] + r, c[1] + r), s + i * 11, s + i * 11 + 18, fill=(*GOLD[3 - min(i, 2)], 255), width=2)
    g = np.random.default_rng(seed)
    for _ in range(sparks):
        t, r = g.uniform(0, TAU), g.uniform(10, 46); x, y = c[0] + r * math.cos(t), c[1] + r * math.sin(t)
        d.line((x - 2, y, x + 2, y), fill=(*GOLD[2], 255)); d.line((x, y - 2, x, y + 2), fill=(*GOLD[3], 255))
    return im


TAU = math.tau


def slash(im, c, r, a0, a1):
    under = Image.new("RGBA", im.size); d = ImageDraw.Draw(under)
    for i in range(9):
        k = i / 8; d.arc((c[0] - r + i, c[1] - r + i, c[0] + r - i, c[1] + r - i), a0 + (a1 - a0) * k * .55, a1, fill=(*GOLD[3 - min(3, i // 2)], 255), width=2)
    under.alpha_composite(im)
    return under


def point_blade(frame, length=15):
    """The master crops two thrusts short of the sword tip: taper the blade end to a point."""
    f = np.array(frame)
    a = f[..., 3] > 40
    end = np.where(a.any(0))[0].max()
    mid = {x: np.where(a[:, x])[0].mean() for x in (end, end - length)}
    half = len(np.where(a[:, end - length])[0]) / 2
    slope = (mid[end] - mid[end - length]) / length
    for x in range(end - length, end + 1):
        t = (x - (end - length)) / length
        for y in np.where(a[:, x])[0]:
            if abs(y - (mid[end - length] + slope * (x - end + length))) > max(.6, half * (1 - t)):
                f[y, x] = 0
    return Image.fromarray(f) if isinstance(frame, Image.Image) else f


def rowan():
    b = load("rowan_battle")
    F = {k: v[2] for k, v in b.items()}
    lay = lambda im, deg, dx, dy: turn(im, deg, (128, 200), (dx, dy))
    def floor(im, y=236):
        a = np.array(im); ys = np.nonzero(a[..., 3].any(1))[0]; return Image.fromarray(np.roll(a, y - 1 - ys[-1], 0))
    hurt = F["hurt"][0]
    limp = F["low_health"][0]
    ko = [hurt, floor(lay(hurt, 22, 20, 0)), floor(lay(hurt, 52, 52, 0)), floor(lay(limp, 78, 74, 0)), floor(lay(limp, 90, 78, 0))]
    # bell positions in the two cast poses
    c0, c1 = (200, 824 - 768), (210, 824 - 768)
    cast = F["cast"]
    win = [F["idle"][0].copy(), cast[0].copy(), rings(cast[1].copy(), c1, [20], 2, 1), rings(cast[2].copy(), c1, [20, 30], 4, 2),
           rings(cast[1].copy(), c1, [26, 38], 5, 3), rings(cast[2].copy(), c1, [32], 4, 4)]
    at = F["attack_chain"]
    for i in (1, 2):
        at[i] = point_blade(at[i])
    sp = [gild(cast[0], .5), rings(gild(cast[1]), c1, [18], 3, 5), rings(gild(cast[2]), c1, [22, 34], 6, 6), gild(F["ready"][1]), gild(at[0]),
          slash(gild(at[2]), (118, 150), 104, -60, 20), gild(at[3]), slash(gild(at[4]), (120, 130), 100, -120, -30), gild(at[5]),
          slash(gild(at[6]), (118, 150), 112, -95, 38), slash(gild(at[6], .5), (118, 150), 116, -30, 38), F["ready"][0].copy()]
    rows = [(k, v[0], v[1], v[2]) for k, v in b.items()] + [("knocked_out", 9, False, ko), ("victory", 6, False, win), ("special", 12, False, sp)]
    rows_to_atlas("rowan/battle", "rowan_battle", (256, 256), (128, 236), rows)


def faces():
    n = Image.open(SRC / "rowan_neutral.png").convert("RGBA")
    px = np.array(n)
    SK, SH, LN, HAIR, WHITE, LIP = (239, 196, 156, 255), (214, 158, 118, 255), (150, 92, 66, 255), (44, 26, 26, 255), (244, 244, 246, 255), (122, 44, 44, 255)
    K = 4       # strokes are drawn large and box-reduced so they sit in the painterly master, not on top of it

    def paint(im, fn):
        o = Image.new("RGBA", (256 * K, 256 * K), (239, 196, 156, 0)); fn(ImageDraw.Draw(o))
        im.alpha_composite(o.resize((256, 256), Image.BOX))

    def sc(*p):
        return [(x * K, y * K) for x, y in p]

    def line(d, pts, w, c=HAIR):
        d.line(sc(*pts), fill=c, width=round(w * K), joint="curve")
        for x, y in (pts[0], pts[-1]):
            r = w * K * .42; d.ellipse((x * K - r, y * K - r, x * K + r, y * K + r), fill=c)

    def poly(d, pts, c):
        d.polygon(sc(*pts), fill=c)

    mouth = lambda d: poly(d, [(136, 106), (156, 106), (156, 115), (136, 115)], SK)
    brows = lambda d: (poly(d, [(119, 70.5), (136, 71), (146, 72), (147, 76), (139, 79), (138, 75.5), (120, 75.5)], SK), poly(d, [(157, 72), (170, 70.5), (170, 75.5), (157, 75.5)], SK))
    eyes = lambda d: (poly(d, [(119, 75), (141, 75), (142, 89), (119, 89)], SK), poly(d, [(154.5, 75), (168.5, 75), (168.5, 90), (154.5, 90)], SK))

    def make(name, clear, fn, stretch=0):
        im = n.copy()
        for c in clear: paint(im, c)
        if stretch:
            for x0, x1 in ((118, 141), (154, 169)):
                e = n.crop((x0, 76, x1, 89)); im.paste(e.resize((x1 - x0, 13 + stretch), Image.BICUBIC), (x0, 76 - stretch + 1))
        paint(im, fn)
        # fringe strands always fall over the brows
        a = np.array(im); yy, xx = np.mgrid[:256, :256]; dark = (px[..., :3].sum(-1) < 250) & (px[..., 3] > 0)
        keep = dark & ((yy < 71) | ((xx > 145) & (xx < 153) & (yy < 80)) | (xx < 117) | (xx > 169)); a[keep] = px[keep]
        Image.fromarray(a).save(ROOT / f"rowan/portraits/{name}.png", optimize=True)

    def happy(d):
        line(d, [(121, 84), (125, 80), (130, 78.5), (135, 80), (138, 84)], 2.4); line(d, [(156, 84), (159, 80), (162, 79), (165, 80.5), (167, 84)], 2.4)
        line(d, [(120, 74), (127, 71.5), (137, 73)], 2); line(d, [(158, 73), (164, 71.5), (169, 73.5)], 2)
        poly(d, [(139, 105), (155, 104.5), (153, 110), (148, 113), (143, 111)], LIP); poly(d, [(140, 105.5), (154, 105), (153, 107.5), (141, 108)], WHITE); line(d, [(137.5, 104.5), (140, 105.3), (154, 104.8), (156, 103.5)], 1, LN)
        for x in (120, 161): line(d, [(x, 93), (x + 6, 91)], 1.6, (228, 152, 120, 255))

    def determined(d):
        line(d, [(119, 70.5), (129, 73.5), (142, 78.5)], 3); line(d, [(155, 78.5), (162, 74.5), (170, 71.5)], 2.8)
        line(d, [(139, 109), (147, 108.5), (153, 107), (155, 105)], 1.5, LN); line(d, [(144, 113), (149, 113)], 1.5, SH)

    def worried(d):
        line(d, [(119, 74.5), (127, 72), (137, 68.5)], 2.3); line(d, [(157, 68.5), (164, 71), (170, 74.5)], 2.3)
        line(d, [(140, 110.5), (144, 108.3), (149, 108.3), (153, 110.5)], 1.5, LN); line(d, [(144, 114), (149, 114)], 1.5, SH)

    def hurt(d):
        line(d, [(120, 79), (131, 83), (138, 83.5)], 2.6); line(d, [(121, 87.5), (131, 84)], 1.6); line(d, [(156, 84), (167, 80)], 2.6); line(d, [(159, 84.5), (167, 88)], 1.6)
        line(d, [(119, 71.5), (129, 74), (141, 79)], 2.6); line(d, [(155, 79), (163, 75), (170, 72.5)], 2.6)
        poly(d, [(138, 105.5), (155, 105.5), (154, 112.5), (140, 112.5)], LIP); poly(d, [(139.5, 106.7), (153.7, 106.7), (153, 111.2), (141, 111.2)], WHITE); line(d, [(140, 109), (153.5, 109)], .6, (150, 140, 160, 255))
        line(d, [(117, 97), (125, 102)], 1.6, (158, 62, 75, 255)); line(d, [(118, 100.5), (123, 103.5)], 1, (190, 90, 92, 255))

    def surprised(d):
        line(d, [(119, 69.5), (127, 66.5), (137, 67)], 2.1); line(d, [(158, 67), (164, 66), (170, 69.5)], 2.1)
        d.ellipse((143 * K, 105 * K, 151 * K, 114.5 * K), fill=LIP, outline=LN, width=K); d.ellipse((145 * K, 106.2 * K, 149.5 * K, 108.5 * K), fill=WHITE)

    n.save(ROOT / "rowan/portraits/neutral.png", optimize=True)
    make("happy", (eyes, brows, mouth), happy); make("determined", (brows, mouth), determined); make("worried", (brows, mouth), worried)
    make("hurt", (eyes, brows, mouth), hurt); make("surprised", (brows, mouth), surprised, 4)


if __name__ == "__main__":
    for job in sys.argv[1:] or ("mire", "rowan", "faces"):
        globals()[job]()
