#!/usr/bin/env python3
"""
Automated sprite normalizer & atlas packer for The Seventh Bell.

Pipeline per ART_BIBLE.md:
1. Removes solid chroma background (#FF00FF magenta) via border flood-fill + chroma distance.
2. Suppresses magenta edge spill / anti-aliased fringe halos on outer pixels.
3. Crops isolated dust specks and aligns every frame to the exact target canvas:
   - Field sprites:  96 x 128 px, foot anchor (48, 120)
   - Battle sprites: 256 x 256 px, foot anchor (128, 236)
   - Portraits:      256 x 256 px bust crop
4. Uses consistent scale across frames in a sheet so characters never flicker in size.
5. Emits packed PNG sheets + JSON atlas metadata for Three.js & /viewer.
"""

from __future__ import annotations

import json
import math
import os
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets_raw"
OUT_DIR = ROOT / "public" / "assets" / "sprites"


def is_magenta_like(r: int, g: int, b: int, strict: bool = False) -> bool:
    """Detect pure magenta #FF00FF and JPEG-compressed magenta fringe."""
    # Pure magenta has high R, high B, very low G
    if strict:
        return r > 175 and b > 175 and g < 85 and (r - g) > 110 and (b - g) > 110
    # Slightly looser for edge/flood fill
    return r > 140 and b > 140 and g < 110 and (r - g) > 65 and (b - g) > 65


def magenta_spill_score(r: int, g: int, b: int) -> float:
    """0.0 = clean, 1.0 = pure magenta."""
    if g >= r or g >= b:
        return 0.0
    excess = min(r, b) - g
    # How close to #FF00FF in chromaticity
    return max(0.0, min(1.0, (excess - 45.0) / 145.0))


def remove_magenta_bg(img: Image.Image) -> Image.Image:
    """
    Convert RGB/RGBA image with #FF00FF chroma backdrop into clean RGBA
    with zero magenta halos and preserved dark colored outlines.
    """
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Check if image already has real transparency
    has_alpha = False
    if img.mode == "RGBA":
        alpha_min, _ = img.getchannel("A").getextrema()
        if alpha_min < 250:
            has_alpha = True

    if not has_alpha:
        visited = [[False] * w for _ in range(h)]
        q: deque[Tuple[int, int]] = deque()

        # Seed flood-fill from image borders where pixels are magenta-like
        for x in range(w):
            for y in (0, h - 1):
                r, g, b, a = px[x, y]
                if is_magenta_like(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))
        for y in range(h):
            for x in (0, w - 1):
                if visited[y][x]:
                    continue
                r, g, b, a = px[x, y]
                if is_magenta_like(r, g, b):
                    visited[y][x] = True
                    q.append((x, y))

        # BFS flood fill across connected magenta background
        while q:
            cx, cy = q.popleft()
            px[cx, cy] = (0, 0, 0, 0)
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                    r, g, b, a = px[nx, ny]
                    if is_magenta_like(r, g, b):
                        visited[ny][nx] = True
                        q.append((nx, ny))

        # Also knock out trapped pure magenta pockets (between legs, under arms, inside scarf)
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a > 0 and is_magenta_like(r, g, b, strict=True):
                    px[x, y] = (0, 0, 0, 0)

    # Edge decontamination / magenta despill pass on pixels adjacent to transparency
    # Runs 2 rings inward so outlines are pure dark indigo ink with no pink fringe.
    for _pass in range(2):
        to_clear: List[Tuple[int, int]] = []
        to_darken: List[Tuple[int, int, Tuple[int, int, int, int]]] = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_transparent = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if nx < 0 or ny < 0 or nx >= w or ny >= h or px[nx, ny][3] == 0:
                        touches_transparent = True
                        break
                if not touches_transparent:
                    continue

                spill = magenta_spill_score(r, g, b)
                if spill > 0.42:
                    to_clear.append((x, y))
                elif spill > 0.08:
                    # Clamp magenta bias down into neutral/cold ink (#141824)
                    factor = 1.0 - spill
                    nr = int(max(18, min(r, g + (r - g) * factor * 0.4)))
                    nb = int(max(24, min(b, g + (b - g) * factor * 0.45)))
                    ng = int(g)
                    # Blend dark fringe slightly toward outline ink #141824
                    if (nr + ng + nb) < 260:
                        nr = int(nr * 0.5 + 20 * 0.5)
                        ng = int(ng * 0.5 + 24 * 0.5)
                        nb = int(nb * 0.5 + 36 * 0.5)
                    to_darken.append((x, y, (nr, ng, nb, 255)))

        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, color in to_darken:
            px[x, y] = color

    # Remove stray disconnected fragments (e.g. neighboring-cell blade tips)
    visited_cc = [[False] * w for _ in range(h)]
    components: List[List[Tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if visited_cc[y][x] or px[x, y][3] == 0:
                continue
            comp: List[Tuple[int, int]] = []
            q = deque([(x, y)])
            visited_cc[y][x] = True
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not visited_cc[ny][nx] and px[nx, ny][3] > 0:
                        visited_cc[ny][nx] = True
                        q.append((nx, ny))
            components.append(comp)

    if components:
        max_len = max(len(c) for c in components)
        min_keep = max(24, int(max_len * 0.04))
        for comp in components:
            if len(comp) < min_keep:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)

    return rgba


def slice_grid(path: Path, cols: int, rows: int, count: Optional[int] = None) -> List[Image.Image]:
    """Slice a uniform grid sprite sheet into cleaned RGBA frames."""
    src = Image.open(path)
    w, h = src.size
    cell_w = w // cols
    cell_h = h // rows
    frames: List[Image.Image] = []
    total = cols * rows if count is None else count
    for idx in range(total):
        r = idx // cols
        c = idx % cols
        crop = src.crop((c * cell_w, r * cell_h, (c + 1) * cell_w, (r + 1) * cell_h))
        frames.append(remove_magenta_bg(crop))
    return frames


def alpha_bbox(img: Image.Image) -> Optional[Tuple[int, int, int, int]]:
    return img.getchannel("A").getbbox()


def body_center_x(img: Image.Image, bbox: Tuple[int, int, int, int]) -> float:
    """
    Compute horizontal centroid weighted toward the torso & feet so trailing
    scarves or long sword blades do not cause horizontal jitter/sliding.
    """
    w, h = img.size
    px = img.load()
    x0, y0, x1, y1 = bbox
    height = max(1, y1 - y0)
    # Focus weight on middle/lower torso & legs (35%..95% down bbox)
    wy0 = y0 + int(height * 0.25)
    wy1 = y0 + int(height * 0.96)
    total_w = 0.0
    sum_x = 0.0
    for y in range(max(0, wy0), min(h, wy1)):
        for x in range(max(0, x0), min(w, x1)):
            if px[x, y][3] > 128:
                sum_x += x
                total_w += 1.0
    if total_w == 0:
        return (x0 + x1) * 0.5
    return sum_x / total_w


def normalize_frame(
    frame: Image.Image,
    canvas_w: int,
    canvas_h: int,
    anchor_x: int,
    anchor_y: int,
    target_height: int,
    ref_raw_height: Optional[float] = None,
) -> Image.Image:
    """
    Place a cleaned RGBA frame onto the exact target canvas with foot baseline
    aligned at (anchor_x, anchor_y) and consistent pixel scale.
    """
    bbox = alpha_bbox(frame)
    out = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    if bbox is None:
        return out

    x0, y0, x1, y1 = bbox
    raw_h = max(1, y1 - y0)
    raw_w = max(1, x1 - x0)

    # Scale relative to reference sequence height if provided (prevents flicker)
    denom = ref_raw_height if ref_raw_height and ref_raw_height > 0 else float(raw_h)
    scale = target_height / denom

    # Ensure extreme poses (e.g., wide sword lunge) still fit inside canvas horizontally
    max_w = canvas_w - 6
    max_h = anchor_y - 4
    if raw_w * scale > max_w:
        scale = max_w / raw_w
    if raw_h * scale > max_h:
        scale = min(scale, max_h / raw_h)

    new_w = max(1, int(round(raw_w * scale)))
    new_h = max(1, int(round(raw_h * scale)))

    cropped = frame.crop(bbox)
    resized = cropped.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Harden alpha to crisp pixel-art edges (zero blurry semi-transparent halos)
    rpx = resized.load()
    for y in range(new_h):
        for x in range(new_w):
            r, g, b, a = rpx[x, y]
            if a < 110:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                rpx[x, y] = (r, g, b, 255)

    # Compute weighted horizontal center inside cropped frame
    cx_full = body_center_x(frame, bbox)
    cx_crop = (cx_full - x0) * scale

    paste_x = int(round(anchor_x - cx_crop))
    paste_y = int(round(anchor_y - new_h))

    # Clamp safely within canvas bounds
    paste_x = max(1, min(canvas_w - new_w - 1, paste_x))
    paste_y = max(1, min(canvas_h - new_h - 1, paste_y))

    out.alpha_composite(resized, (paste_x, paste_y))
    return out


def pack_atlas(
    atlas_id: str,
    out_dir: Path,
    sheet_name: str,
    cell_w: int,
    cell_h: int,
    anchor_x: int,
    anchor_y: int,
    animations: Dict[str, Dict],
) -> None:
    """Pack named animation frame lists into one PNG sheet + JSON metadata."""
    out_dir.mkdir(parents=True, exist_ok=True)

    max_cols = max(len(cfg["frames"]) for cfg in animations.values())
    max_cols = max(1, min(max_cols, 12))

    # Each animation starts on its own clean row for effortless debugging
    rows = len(animations)
    sheet_w = max_cols * cell_w
    sheet_h = rows * cell_h
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))

    meta_anims = {}
    for row_idx, (anim_name, cfg) in enumerate(animations.items()):
        frames: List[Image.Image] = cfg["frames"]
        fps: float = cfg["fps"]
        loop: bool = cfg["loop"]
        dur_ms = int(round(1000.0 / fps))
        frame_entries = []
        for col_idx, fr in enumerate(frames):
            fx = col_idx * cell_w
            fy = row_idx * cell_h
            sheet.alpha_composite(fr, (fx, fy))
            frame_entries.append(
                {
                    "x": fx,
                    "y": fy,
                    "w": cell_w,
                    "h": cell_h,
                    "durationMs": dur_ms,
                }
            )
        meta_anims[anim_name] = {
            "fps": fps,
            "loop": loop,
            "frames": frame_entries,
        }

    png_path = out_dir / f"{sheet_name}.png"
    json_path = out_dir / f"{sheet_name}.json"
    sheet.save(png_path, optimize=True)

    meta = {
        "id": atlas_id,
        "sheet": f"/assets/sprites/{out_dir.name}/{sheet_name}.png",
        "cellWidth": cell_w,
        "cellHeight": cell_h,
        "anchorX": anchor_x,
        "anchorY": anchor_y,
        "animations": meta_anims,
    }
    json_path.write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    print(f"Packed {atlas_id}: {png_path.relative_to(ROOT)} ({sheet_w}x{sheet_h}, {rows} anims)")


def median_height(frames: List[Image.Image]) -> float:
    hs = []
    for f in frames:
        bb = alpha_bbox(f)
        if bb:
            hs.append(bb[3] - bb[1])
    if not hs:
        return 100.0
    hs.sort()
    return float(hs[len(hs) // 2])


def build_rowan() -> None:
    out_dir = OUT_DIR / "rowan"
    out_dir.mkdir(parents=True, exist_ok=True)

    # --- FIELD SPRITES (96 x 128, anchor 48, 120) ---
    walk_down_raw = slice_grid(RAW_DIR / "rowan_field_walk_down.jpg", 3, 2)
    walk_right_raw = slice_grid(RAW_DIR / "rowan_field_walk_side.jpg", 3, 2)
    walk_up_raw = slice_grid(RAW_DIR / "rowan_field_walk_up.jpg", 3, 2)
    run_down_raw = slice_grid(RAW_DIR / "rowan_field_run_down.jpg", 3, 2)
    run_right_raw = slice_grid(RAW_DIR / "rowan_field_run_side.jpg", 3, 2)
    run_up_raw = slice_grid(RAW_DIR / "rowan_field_run_up.jpg", 3, 2)
    idle_grid = slice_grid(RAW_DIR / "rowan_field_idle_interact.jpg", 2, 2)

    idle_down_base = idle_grid[0]
    idle_right_base = idle_grid[1]
    idle_up_base = idle_grid[2]
    interact_base = idle_grid[3]

    field_h = 108

    def norm_field_seq(seq: List[Image.Image], ref_h: Optional[float] = None) -> List[Image.Image]:
        rh = ref_h if ref_h is not None else median_height(seq)
        return [normalize_frame(f, 96, 128, 48, 120, field_h, rh) for f in seq]

    def make_breath_idle(base: Image.Image) -> List[Image.Image]:
        """Create subtle 4-frame idle breathing loop from the clean idle frame."""
        ref_h = median_height([base])
        norm = normalize_frame(base, 96, 128, 48, 120, field_h, ref_h)
        # Subtle 1px vertical settle on frame 1 and 2 (feet stay locked at y=120!)
        f0 = norm
        f1 = normalize_frame(base, 96, 128, 48, 120, field_h - 1, ref_h)
        f2 = normalize_frame(base, 96, 128, 48, 120, field_h - 2, ref_h)
        f3 = f1
        return [f0, f1, f2, f3]

    def make_interact(base: Image.Image, idle_base: Image.Image) -> List[Image.Image]:
        rh = median_height([idle_base, base])
        f_idle = normalize_frame(idle_base, 96, 128, 48, 120, field_h, rh)
        f_reach = normalize_frame(base, 96, 128, 48, 120, field_h, rh)
        f_hold = normalize_frame(base, 96, 128, 48, 120, field_h - 1, rh)
        return [f_idle, f_reach, f_hold, f_reach, f_idle]

    walk_down = norm_field_seq(walk_down_raw)
    walk_right = norm_field_seq(walk_right_raw)
    walk_left = [ImageOps.mirror(f) for f in walk_right]
    walk_up = norm_field_seq(walk_up_raw)

    run_down = norm_field_seq(run_down_raw)
    run_right = norm_field_seq(run_right_raw)
    run_left = [ImageOps.mirror(f) for f in run_right]
    run_up = norm_field_seq(run_up_raw)

    idle_down = make_breath_idle(idle_down_base)
    idle_right = make_breath_idle(idle_right_base)
    idle_left = [ImageOps.mirror(f) for f in idle_right]
    idle_up = make_breath_idle(idle_up_base)
    interact = make_interact(interact_base, idle_down_base)

    field_anims = {
        "idle_down": {"fps": 4, "loop": True, "frames": idle_down},
        "idle_right": {"fps": 4, "loop": True, "frames": idle_right},
        "idle_left": {"fps": 4, "loop": True, "frames": idle_left},
        "idle_up": {"fps": 4, "loop": True, "frames": idle_up},
        "walk_down": {"fps": 9, "loop": True, "frames": walk_down},
        "walk_right": {"fps": 9, "loop": True, "frames": walk_right},
        "walk_left": {"fps": 9, "loop": True, "frames": walk_left},
        "walk_up": {"fps": 9, "loop": True, "frames": walk_up},
        "run_down": {"fps": 12, "loop": True, "frames": run_down},
        "run_right": {"fps": 12, "loop": True, "frames": run_right},
        "run_left": {"fps": 12, "loop": True, "frames": run_left},
        "run_up": {"fps": 12, "loop": True, "frames": run_up},
        "interact_down": {"fps": 7, "loop": False, "frames": interact},
        "interact_right": {"fps": 7, "loop": False, "frames": interact},
        "interact_left": {"fps": 7, "loop": False, "frames": [ImageOps.mirror(f) for f in interact]},
        "interact_up": {"fps": 7, "loop": False, "frames": interact},
    }

    pack_atlas("rowan_field", out_dir, "field", 96, 128, 48, 120, field_anims)

    # --- BATTLE SPRITES (256 x 256, anchor 128, 236) ---
    idle_ready_raw = slice_grid(RAW_DIR / "rowan_battle_idle_ready.jpg", 3, 2)
    attack_raw = slice_grid(RAW_DIR / "rowan_battle_attack_chain.jpg", 4, 2)
    actions_raw = slice_grid(RAW_DIR / "rowan_battle_actions.jpg", 3, 2)

    battle_ref_h = median_height(idle_ready_raw[:4] + attack_raw)
    battle_h = 204

    def norm_battle_seq(seq: List[Image.Image], scale_h: int = battle_h) -> List[Image.Image]:
        return [normalize_frame(f, 256, 256, 128, 236, scale_h, battle_ref_h) for f in seq]

    battle_anims = {
        "idle": {"fps": 5, "loop": True, "frames": norm_battle_seq(idle_ready_raw[:4])},
        "ready": {"fps": 4, "loop": True, "frames": norm_battle_seq(idle_ready_raw[4:6] + [idle_ready_raw[5], idle_ready_raw[4]])},
        "attack_chain": {"fps": 10, "loop": False, "frames": norm_battle_seq(attack_raw, 206)},
        "cast": {"fps": 5, "loop": True, "frames": norm_battle_seq([actions_raw[0], actions_raw[1], actions_raw[1], actions_raw[0]])},
        "guard": {"fps": 4, "loop": True, "frames": norm_battle_seq([actions_raw[2], actions_raw[3], actions_raw[3], actions_raw[2]])},
        "hurt": {"fps": 6, "loop": False, "frames": norm_battle_seq([actions_raw[4], actions_raw[4], idle_ready_raw[0]])},
        "low_health": {"fps": 3, "loop": True, "frames": [
            normalize_frame(actions_raw[5], 256, 256, 128, 236, battle_h - 4, battle_ref_h),
            normalize_frame(actions_raw[5], 256, 256, 128, 236, battle_h - 7, battle_ref_h),
            normalize_frame(actions_raw[5], 256, 256, 128, 236, battle_h - 4, battle_ref_h),
        ]},
    }
    pack_atlas("rowan_battle", out_dir, "battle", 256, 256, 128, 236, battle_anims)

    # --- PORTRAIT CROP (neutral bust from master ref while waiting on 6-expr sheet quota) ---
    portraits_dir = out_dir / "portraits"
    portraits_dir.mkdir(parents=True, exist_ok=True)
    ref_clean = remove_magenta_bg(Image.open(RAW_DIR / "rowan_ref.jpg"))
    bb = alpha_bbox(ref_clean)
    if bb:
        x0, y0, x1, y1 = bb
        h = y1 - y0
        # Head + shoulders crop
        crop_size = int(h * 0.48)
        cx = (x0 + x1) // 2 + 12
        cy = y0 + int(h * 0.23)
        px0 = max(0, cx - crop_size // 2)
        py0 = max(0, cy - crop_size // 2)
        bust = ref_clean.crop((px0, py0, min(ref_clean.width, px0 + crop_size), min(ref_clean.height, py0 + crop_size)))
        bust = bust.resize((256, 256), Image.Resampling.LANCZOS)
        bust.save(portraits_dir / "neutral.png", optimize=True)
        print(f"Saved portrait: {(portraits_dir / 'neutral.png').relative_to(ROOT)} (256x256)")


def build_mire_clapper() -> None:
    out_dir = OUT_DIR / "mire_clapper"
    out_dir.mkdir(parents=True, exist_ok=True)

    ref_clean = remove_magenta_bg(Image.open(RAW_DIR / "mire_clapper_ref.jpg"))
    ref_h = median_height([ref_clean])
    base_h = 216

    # Clean breathing idle sequence from the master reference while waiting on
    # image-gen quota reset for mire_clapper_battle_1 & mire_clapper_battle_2.
    f0 = normalize_frame(ref_clean, 256, 256, 128, 236, base_h, ref_h)
    f1 = normalize_frame(ref_clean, 256, 256, 128, 236, base_h - 3, ref_h)
    f2 = normalize_frame(ref_clean, 256, 256, 128, 236, base_h - 6, ref_h)
    f3 = f1

    anims = {
        "idle": {"fps": 4, "loop": True, "frames": [f0, f1, f2, f3]},
    }
    pack_atlas("mire_clapper_battle", out_dir, "battle", 256, 256, 128, 236, anims)


def main() -> None:
    build_rowan()
    build_mire_clapper()
    print("Done packing sprites.")


if __name__ == "__main__":
    main()
