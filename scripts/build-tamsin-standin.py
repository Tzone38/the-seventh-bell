#!/usr/bin/env python3
"""
Builds a high-detail pixel-art palette-swapped stand-in battle atlas & portrait
for Tamsin Vey from Rowan's approved crisp pixel anatomy so Step 3's two-hero
battle slice has zero colored boxes or stick figures while waiting on image-gen
quota reset for Tamsin's unique generated master reference & lance sheets.

Uses strict HSV hue checks so skin tones remain 100% natural and crisp!
"""

from __future__ import annotations

import colorsys
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ROWAN_DIR = ROOT / "public" / "assets" / "sprites" / "rowan"
OUT_DIR = ROOT / "public" / "assets" / "sprites" / "tamsin"


def remap_pixel_to_tamsin(r: int, g: int, b: int, a: int) -> tuple[int, int, int, int]:
    if a == 0:
        return (0, 0, 0, 0)

    h, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
    deg = h * 360.0

    # Keep dark colored outlines crisp
    if v < 0.16:
        return (20, 26, 36, 255)

    # Shift Rowan's slate-blue coat (hue ~195°..245°) -> Tamsin's muted army teal (#2F4842 .. #4F7A70)
    if 190 <= deg <= 250 and s > 0.18:
        nr, ng, nb = colorsys.hsv_to_rgb(164 / 360.0, min(0.55, s * 0.72), min(0.95, v * 1.08))
        return (int(nr * 255), int(ng * 255), int(nb * 255), 255)

    # Shift Rowan's bright crimson scarf (hue <= 14° or >= 340°, high sat) -> Tamsin's deep burgundy-crimson banner
    if (deg <= 14 or deg >= 340) and s > 0.42:
        nr, ng, nb = colorsys.hsv_to_rgb(350 / 360.0, min(0.68, s * 0.88), v * 0.96)
        return (int(nr * 255), int(ng * 255), int(nb * 255), 255)

    # Shift chestnut hair (warm brown, moderate saturation, lower value than skin) -> dark ash charcoal
    # Skin is higher value (v > 0.56) and stays completely untouched!
    if 16 <= deg <= 38 and s > 0.25 and v < 0.50:
        nr, ng, nb = colorsys.hsv_to_rgb(220 / 360.0, 0.18, v * 0.88)
        return (int(nr * 255), int(ng * 255), int(nb * 255), 255)

    # Preserve skin, linen shirt, steel blade, eyes, and brass highlights cleanly!
    return (r, g, b, 255)


def remap_image(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            px[x, y] = remap_pixel_to_tamsin(*px[x, y])
    return rgba


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "portraits").mkdir(parents=True, exist_ok=True)

    battle_img = Image.open(ROWAN_DIR / "battle.png")
    tamsin_battle = remap_image(battle_img)
    tamsin_battle.save(OUT_DIR / "battle.png", optimize=True)

    meta = json.loads((ROWAN_DIR / "battle.json").read_text(encoding="utf-8"))
    meta["id"] = "tamsin_battle"
    meta["sheet"] = "/assets/sprites/tamsin/battle.png"
    (OUT_DIR / "battle.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")

    portrait = Image.open(ROWAN_DIR / "portraits" / "neutral.png")
    tamsin_portrait = remap_image(portrait)
    tamsin_portrait.save(OUT_DIR / "portraits" / "neutral.png", optimize=True)

    print("Rebuilt clean HSV-remapped Tamsin stand-in battle sheet & portrait.")


if __name__ == "__main__":
    main()
