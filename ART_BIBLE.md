# The Seventh Bell — Art Bible

> **Working Title:** *The Seventh Bell*  
> **Visual Pillar:** Rain-washed bronze, slate dusk, and crisp handcrafted pixel art inside a 3D-lit diorama world.  
> **Rule:** Every character sprite, enemy, portrait, prop, and environment texture must follow this document. If an asset drifts from these specs, regenerate or revise it.

---

## 1. Visual Tone & Atmosphere

- **Core Contrast:** Cool, damp, indigo-slate shadows broken by warm amber lantern light, verdigris bronze, and wet reflections.
- **World Arc (Visual Shift):**
  - **Opening / Canal Town (Pre-Boss):** Heavy dusk rain, low indigo fog, warm swaying lanterns reflected in cobblestones and canal water, muted slate roofs.
  - **Forest Path (Night):** Deep pine-teal darkness, silver moonlight shafts through moving branches, pulsing pale-gold fireflies, drifting ground mist.
  - **Bell Tower Dungeon:** Cold weathered limestone, tarnished brass clockwork, dusty volumetric light slits, faint cyan-silver Hush static near the summit.
  - **Canal Town (Post-Boss):** Rain stops, clouds break to warm copper-apricot dawn, dry highlights appear on roofs, bells glow softly bronze, and townspeople gather openly.

---

## 2. Color Palette

All sprites and world textures should snap toward this cohesive palette (no neon RGB primaries, no pure `#000000` or pure `#FFFFFF` except tiny specular pinpoints).

| Role | Swatches (Hex) |
|---|---|
| **Outlines (never pure black)** | `#141824` (cold ink), `#221D28` (warm umber-ink), `#1B242B` (forest/stone ink) |
| **Dusk Sky & Fog** | `#161E31`, `#222F4A`, `#354866`, `#596C87` |
| **Canal Water & Wet Slate** | `#13202E`, `#1D3347`, `#2E4D63`, `#50738A` |
| **Lantern & Brass Glow** | `#B86A22`, `#E09638`, `#F4C86A`, `#FFF0BE` |
| **Oxidized Bell Bronze / Verdigris** | `#2D4F49`, `#497A6E`, `#6A5A3E`, `#9C814E`, `#C7AE72` |
| **Rowan Hale (Bellmaker's Apprentice)** | `#2C3E57` (slate coat), `#6F452E` (worn leather), `#B87A40` (brass buckles/bell motif), `#C94D3B` (scarf/ribbon accent), `#D9C7AD` (linen shirt), `#4A3327` (chestnut hair) |
| **Tamsin Vey (Deserter Lancer)** | `#2F4842` (muted army teal-cloak, worn), `#6E7885` (brushed steel armor), `#9E3E4B` (frayed crimson banner strip), `#D4B48C` (canvas wraps), `#2A2F3A` (dark ash hair) |
| **The Hush & Boss Accents** | `#1C1B26` (void slate), `#4A4E69` (silenced ash), `#8D99B3` (pallid silver), `#C7D6EE` (sonic ripple white-blue), `#B65A38` (cracked ember-brass) |
| **Post-Boss Dawn Shift** | `#4E5E7A`, `#9B7E74`, `#D99B66`, `#F4D0A0` |
| **UI Framing** | `#121622` (panel base, 88% alpha), `#262D40` (panel bevel), `#B39356` (aged brass border), `#EAE3D2` (primary text), `#A8B0C2` (secondary text) |

---

## 3. Lighting & Shading

- **Primary Key Light (Sprites & Baked Shading):** Upper-left at **-35° elevation, -45° azimuth**.
  - Top-left edges catch warm-neutral highlights; lower-right surfaces fall into cool indigo/slate shadows.
  - Because characters stand in a 3D-lit world with dynamic lights, sprites should keep **moderate, clean directional shading** (3–4 tone ramps per material) so Three.js lantern/moonlight tinting feels natural instead of fighting harsh baked contrast.
- **Rim Light:** Subtle 1px cool-silver rim on far silhouettes or warm amber bounce on boots/hems during dusk scenes (applied dynamically in shader or lightly suggested).
- **Shadows:** Never bake a ground shadow into any sprite PNG. All shadows are projected dynamically by Three.js (soft contact blob + directional shadow map).

---

## 4. Outline & Surface Detail Rules

- **Outer Silhouette:** 1px crisp, colored dark outline (`#141824` / `#221D28` / `#1B242B`) at native sprite resolution. No anti-aliased gray/white fringes or semi-transparent halos.
- **Internal Lines:** Thinner and softer—one step darker than the local material's shadow tone (sel-out style) to define seams, straps, armor plates, and cloth folds.
- **Material Readability:**
  - **Cloth:** Visible layered folds, stitched hems, subtle wear/fray at edges.
  - **Metal:** Sharp 2-step specular streaks across curved bell bronze and lance steel; tiny rivets and scratches.
  - **Leather & Wood:** Warm matte midtones with worn lighter edges on corners and knuckles.
  - **Hair:** Distinct grouped strands/locks with a soft top-left sheen band and trailing loose ends that animate separately.
  - **Faces:** Readable eyes, brows, nose bridge, and mouth line even on `96x128` field sprites; full expressive detail on `256x256` portraits.

---

## 5. Proportions, Pixel Density & Canvas Sizes

| Asset Type | Native Canvas | Foot Anchor / Pivot | Target Standing Height | Notes |
|---|---|---|---|---|
| **Field Hero / NPC** | `96 x 128 px` | `(48, 120)` | `104 – 114 px` | `~1 : 4.2` to `1 : 4.5` head-to-body ratio. 8px bottom margin for contact shadow & rings. |
| **Battle Hero** | `256 x 256 px` | `(128, 236)` | `190 – 212 px` | `~1 : 5.2` to `1 : 5.5` heroic ratio. Plenty of headroom for weapon swings & capes. |
| **Battle Hero (Resonance)** | `256 x 256 px` | `(128, 236)` | `196 – 218 px` | Expanded aura/particles rendered separately in Three.js so sprites stay crisp. |
| **Regular Enemies (3 types)** | `256 x 256 px` | `(128, 236)` | `160 – 220 px` | Distinct silhouettes per archetype (floating, hunched, towering). |
| **Boss (2 Phases)** | `512 x 512 px` | `(256, 476)` | `400 – 450 px` | Fills ~55–65% of battle screen height. Phase 2 noticeably transforms silhouette, cracks & glow. |
| **Dialogue Portraits** | `256 x 256 px` | Center-bottom | Bust / head-to-chest | 6 expressions each: `neutral`, `happy`, `determined`, `worried`, `hurt`, `surprised`. |

- **Nearest-Neighbor Filtering:** Always render sprites with `THREE.NearestFilter` (no blurry mipmaps on pixel art).
- **World Texel Ratio:** Keep environment props and stone/wood textures crisp and unified (~16–32 texels per world meter on midground diorama surfaces) so sprites never look pasted onto muddy photoreal geometry.

---

## 6. Animation Standards & Secondary Motion

- **Field Set (Rowan & Tamsin, 4 directions: `down`, `left`, `right`, `up`):**
  - `idle`: 4 frames (gentle breathing, subtle hair/scarf sway)
  - `walk`: **6+ frames** (clear contact, passing, high-point, opposite contact)
  - `run`: **6+ frames** (forward lean, wider stride, trailing scarf/cloak)
  - `interact`: 4–6 frames (reaching/ringing/examining gesture)
- **Battle Set (Rowan & Tamsin):**
  - `idle`: 4–6 frames (ready stance, breathing)
  - `ready`: 4 frames (selected/input active)
  - `attack_chain`: **8+ frames** (anticipation, slash/thrust arcs, follow-through, recovery)
  - `cast`: 6 frames (resonance bell/sigil channel)
  - `guard`: 4 frames (braced weapon/cloak shield)
  - `hurt`: 3–4 frames (recoil, grimace)
  - `low_health`: 4 frames (weary posture, slower breathing)
  - `knocked_out`: 1–2 frames (downed pose)
  - `victory`: 4–6 frames (distinct personality pose)
  - `special`: **8+ frames** (Resonance / combined finisher flourish)
- **Enemies (4 types total including boss):**
  - `idle`, `attack`, `hurt`, `defeat` (plus boss phase 1→2 transition & telegraph pose).
- **Secondary Motion:** Capes, scarves, loose hair strands, tassels, and coat tails **trail 1–2 frames behind** the torso and legs to sell weight and rhythm.

---

## 7. Camera Angles & Composition

- **Exploration (Field):** Elevated 3/4 oblique diorama view (`32°–38°` pitch, `38°–42°` vertical FOV). Foreground eaves/branches frame the edges, midground holds playable paths and NPCs, far background reveals distant bell tower silhouette and foggy canal skyline.
- **Battle:** Dynamic low-3/4 cinematic angle (`18°–24°` pitch, `36°–40°` vertical FOV), subtly orbiting during idle, pushing in on timed hits, guard breaks, boss telegraphs, and Resonance transformations.
- **Depth of Field:** Gentle tilt-shift-inspired blur on far background and extreme foreground edges only—**never blur the active party, enemy, or dialogue UI**.

---

## 8. Transparency & Sprite Packing Pipeline

1. **Master Reference First:** Generate one approved neutral reference image per character (`Rowan`, `Tamsin`, each enemy, boss Phase 1 & Phase 2). Pass that exact reference back into every subsequent pose generation so face, outfit, colors, and proportions never drift.
2. **Real Transparency Only:** Every frame must have true RGBA alpha background—**no painted checkerboard, no solid backdrop, no floor, no drop shadow**.
3. **Automated Normalizer & Packer Script:**
   - Crops excess whitespace, detects feet baseline, places every frame on the exact target canvas with identical anchor `(x, y)`.
   - Normalizes scale across a sequence so characters never grow/shrink between frames.
   - Snaps stray pixels to the character's approved palette and strips semi-transparent edge halos.
   - Exports packed PNG sprite sheets + JSON metadata (`frame`, `sourceSize`, `anchor`, `fps`, `loop`, `events`).
4. **QA Gate (`/viewer`):**
   - Every packed animation is inspected in `/viewer` against **light**, **dark**, and **in-game** backgrounds.
   - Reject and regenerate any frame showing: sliding feet, scale flicker, edge halos, drifted outfit details, or popped loop transitions.

---

## Heroes Share One Hand

Tamsin is drawn on Rowan's master linework by `scripts/redraw_tamsin.py`: same proportions, outline and light, with her own ash hair and tied tail, steel plate, teal coat, ivory scarf and lance with a crimson banner strip. Never replace either hero with sculpted art.

## Sculpt Pipeline (code-modelled sprites)

Characters made after Step 6 are signed-distance models in `scripts/sculpt/*.glsl`. One model renders every pose, so face, outfit and proportions cannot drift.

1. `build.py` holds the keyframed poses; `render.mjs` renders them in headless Chromium; `pack.py` snaps them to the palette ramps, inks the outline and writes the atlas.
2. `python3 scripts/sculpt/build.py moth --preview /tmp/t.png` gives a fast contact sheet. Without `--preview` it writes to `public/assets/sprites/`.
3. Sheets that need room for a weapon swing use a larger cell plus `unitHeight` in the JSON, which keeps the on-screen scale of a 256px cell.
