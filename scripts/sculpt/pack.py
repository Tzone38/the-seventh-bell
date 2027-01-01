#!/usr/bin/env python3
"""Turn raw sculpt frames into finished pixel-art atlases.

For every native pixel: majority material wins, its light value is snapped to that
material's palette ramp, then ink lines are drawn on the silhouette and wherever
depth or surface direction jumps. Output matches scripts/pack-sprites.py atlases:
fixed cell, shared foot anchor, hard alpha, colours from ART_BIBLE.md.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

INK = (0x14, 0x18, 0x24)


def hexes(s):
    return np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in s.split()], dtype=np.float32)


# Dark -> light. Hues come from the ART_BIBLE swatches, extended toward ink and highlight.
RAMPS = {
    1: hexes("2a2026 4a3a30 6a5a3e 9c814e c7ae72 efdca6"),      # bell bronze
    2: hexes("16262c 21403f 2d4f49 497a6e 6fa08e a4c9b0"),      # verdigris
    3: hexes("1b2030 343c50 525c72 7c889e acb8cc dfe8f4"),      # pale steel
    4: hexes("201e2c 343449 4a4e69 6c7390 929cb8 c0cbdf"),      # silenced ash
    5: hexes("24202c 3c3644 5a5260 82788a ada6b2 d6d2d8"),      # fur / pale hide
    6: hexes("10131d 181b28 1f2233 2b3045 3b4159 50587a"),      # void slate
    7: hexes("b65a38 d9762e e09638 f4b652 f4c86a fff0be"),      # ember / amber glow
    8: hexes("50738a 7fa3c6 a3c0e0 c7d6ee e2ecfa f7fbff"),      # hush glow
    9: hexes("16151f 242231 343144 4a4560 625e7e 7f7d9e"),      # dark cloth / wing
    10: hexes("4a4658 6d687c 948ea0 b9b3bd d9cfc8 f2e6d2"),     # bone / pale pattern
    11: hexes("2a1a24 4a2230 6e2c3a 9e3e4b c25a5c e08a7c"),     # crimson cloth
    12: hexes("3a1418 6e2418 a83a20 d9602c f29a48 ffdf9a"),     # hot crack
    13: hexes("1c2233 2c3750 41506e 5f7294 8a9dbd bccbe2"),     # slate shroud
    14: hexes("5c3038 8e5548 bd7f63 dca684 efc9a5 fae4c8"),     # skin
    15: hexes("14161f 1e222d 2a2f3a 3e4554 5b6475 8b96a8"),     # dark ash hair
    16: hexes("14181f 1f2b2f 2f4040 46585a 647675 8d9c95"),     # coat cloth
    17: hexes("4a3a34 766052 a58a6c d4b48c e6cfa8 f5e8cc"),     # canvas wraps
    18: hexes("54607a 8d99b3 bcc6d8 dfe6f0 f4f7fb ffffff"),     # eye white
    19: hexes("18131a 2b2122 41302a 5d4636 7d6048 a5845f"),     # leather
    20: hexes("12232a 1f4a4e 2f7471 4ba296 7fcdb9 c0f0dc"),     # iris
    21: hexes("2a1a24 4a2230 6e2c3a 9e3e4b c25a5c e08a7c"),     # accent cloth (townsfolk override)
    22: hexes("101c1e 1b2e2d 2f4842 44655a 638575 90ac96"),     # army teal cloak
}


def load(path, res, native):
    a = np.frombuffer(path.read_bytes(), np.uint8).reshape(res, res, 4)[::-1].astype(np.float32) / 255
    ss = res // native
    return a.reshape(native, ss, native, ss, 4).transpose(0, 2, 1, 3, 4).reshape(native, native, ss * ss, 4)


def finish(shade, geo, steps=6):
    n = shade.shape[0]
    solid = shade[..., 3] > .5
    alpha = solid.mean(2) >= .5
    mats = np.where(solid, np.rint(shade[..., 1] * 32), 0).astype(int)
    votes = np.stack([(mats == m).sum(2) for m in range(24)], -1)
    votes[..., 0] = 0
    mat = votes.argmax(-1)
    same = (mats == mat[..., None]) & solid
    w = np.maximum(same.sum(2), 1)
    lit = (shade[..., 0] * same).sum(2) / w
    nrm = (geo[..., :3] * solid[..., None]).sum(2) / np.maximum(solid.sum(2), 1)[..., None] * 2 - 1
    dep = (geo[..., 3] * solid).sum(2) / np.maximum(solid.sum(2), 1) * 12

    # A whisper of ordered dither breaks up banding without reading as noise
    bayer = np.array([[0, 2], [3, 1]])[np.ix_(np.arange(n) % 2, np.arange(n) % 2)] / 4 - .375
    idx = np.clip(np.floor(lit * steps + bayer * .32), 0, steps - 1).astype(int)

    # Interior lines: a pixel that sits behind a neighbour, or across a sharp crease, drops to the ramp's darks
    def sh(a, dy, dx):
        return np.roll(np.roll(a, dy, 0), dx, 1)
    line = np.zeros((n, n), bool)
    crease = np.zeros((n, n), bool)
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        both = alpha & sh(alpha, dy, dx)
        line |= both & (dep - sh(dep, dy, dx) > .085)
        crease |= both & ((nrm * sh(nrm, dy, dx)).sum(-1) < .45) & (dep >= sh(dep, dy, dx))
    glow = np.isin(mat, (7, 8, 12))
    idx = np.where(crease & ~glow, np.maximum(idx - 1, 0), idx)
    idx = np.where(line & ~glow, 0, idx)

    rgb = np.zeros((n, n, 3), np.float32)
    for m, ramp in RAMPS.items():
        k = mat == m
        rgb[k] = ramp[idx[k]]
    # Silhouette ink, drawn inside the shape so size never changes
    edge = alpha & ~(sh(alpha, 1, 0) & sh(alpha, -1, 0) & sh(alpha, 0, 1) & sh(alpha, 0, -1))
    rgb[edge & ~glow] = INK
    rgb[edge & glow] *= .55

    # Drop islands of 1-3 pixels
    out = np.dstack([rgb, alpha * 255.]).astype(np.uint8)
    return despeckle(out)


def despeckle(px, keep=10):
    a = px[..., 3] > 0
    seen = np.zeros_like(a)
    h, w = a.shape
    for y, x in zip(*np.nonzero(a)):
        if seen[y, x]:
            continue
        stack, blob = [(y, x)], []
        seen[y, x] = True
        while stack:
            cy, cx = stack.pop()
            blob.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and a[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        stack.append((ny, nx))
        if len(blob) < keep:
            for cy, cx in blob:
                px[cy, cx] = 0
    return px


def write_atlas(atlas_id, sheet_url, out_png, cell, anchor, animations, rows, unit=None):
    cw, ch = cell if isinstance(cell, tuple) else (cell, cell)
    sheet = np.zeros((ch * len(rows), cw * max(len(f) for _, f in rows), 4), np.uint8)
    meta = {"id": atlas_id, "sheet": sheet_url, "cellWidth": cw, "cellHeight": ch,
            "anchorX": anchor[0], "anchorY": anchor[1], "animations": {}}
    if unit:
        meta["unitHeight"] = unit
    for r, (name, frames) in enumerate(rows):
        a = animations[name]
        for c, f in enumerate(frames):
            sheet[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw] = f
        meta["animations"][name] = {
            "fps": a["fps"], "loop": a["loop"],
            "frames": [{"x": c * cw, "y": r * ch, "w": cw, "h": ch,
                        "durationMs": round(1000 / a["fps"])} for c in range(len(frames))]}
    out_png = Path(out_png)
    out_png.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(sheet).save(out_png, optimize=True)
    out_png.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")


def main():
    poses, raw, out_png, atlas_id = sys.argv[1:5]
    spec = json.loads(Path(poses).read_text())
    cell = spec["cell"]
    for m, ramp in spec.get("ramps", {}).items():
        RAMPS[int(m)] = hexes(ramp)
    rows = []
    for name, a in spec["animations"].items():
        frames = []
        for i in range(len(a["frames"])):
            p0 = Path(raw) / f"{name}_{i}_0.raw"
            res = int(round((p0.stat().st_size / 4) ** .5))
            f = finish(load(p0, res, cell), load(Path(raw) / f"{name}_{i}_1.raw", res, cell))
            cw = spec.get("crop", cell)
            frames.append(f[:, (cell - cw) // 2:(cell + cw) // 2])
        rows.append((name, frames))
    url = "/" + str(Path(out_png)).split("public/")[-1]
    write_atlas(atlas_id, url, out_png, (spec.get("crop", cell), cell), spec["anchor"], spec["animations"], rows, spec.get("unit"))


if __name__ == "__main__":
    main()
