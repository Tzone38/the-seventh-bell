# The Seventh Bell — Progress Checklist

> **Current Step:** Step 4 (World: Town, Forest & Dungeon) — **In progress**  
> **Target Demo Length:** 15–20 minutes, high polish over breadth  
> **Last Updated:** 2026-12-31

---

## Step 1 — Plan, Art Bible & Rules *(STOP & GET APPROVAL)*
- [x] Write `ART_BIBLE.md` (palette, light direction, outlines, proportions, sprite sizes, camera angle, packing rules)
- [x] Write `PROGRESS.md` (milestone checklist)
- [x] Write `AGENTS.md` (lasting project rules distilled from prompt)
- [x] Write short implementation plan artifact for review
- [x] Initialize git repository and commit Step 1 files
- [x] **GATE:** User approves plan & art direction before Step 2 begins

---

## Step 2 — Art Test & Sprite Viewer *(STOP & GET APPROVAL)*
- [x] Scaffold TypeScript + Vite + Three.js project (clean separation: `src/game/` logic, `src/render/` Three.js, `src/data/` JSON/TS data, `src/config/names.ts`)
- [x] Write automated sprite normalization & packing script (`scripts/pack-sprites.py`): identical canvas, foot baseline alignment, scale match, chroma/halo cleanup, stray-fragment removal, JSON atlas output
- [x] Generate **Rowan Hale** master reference image
- [x] Generate Rowan's full field sprite set (`96x128`, 4 dirs: idle 4f, walk 6f, run 6f, interact)
- [~] Generate Rowan's full battle sprite set (`256x256`): **done** `idle`, `ready`, `attack_chain` (8f), `cast`, `guard`, `hurt`, `low_health` — **pending quota reset (~5h):** `knocked_out`, `victory`, `special`/Resonance
- [~] Generate Rowan's 6 dialogue portrait expressions (`256x256`): **done** `neutral` crop from master ref — **pending quota reset:** `happy`, `determined`, `worried`, `hurt`, `surprised`
- [~] Generate **1 enemy** (`Mire Clapper`) master reference + battle animations: **done** master ref + `idle` (4f breathing) — **pending quota reset:** `attack`, `hurt`, `defeat`
- [x] Build `/viewer` sprite viewer page (in-game, dark, light & alpha backgrounds, zoom, speed, pixel grid, anchor guide, onion skin, filmstrip)
- [x] Inspect every animation in `/viewer` — fixed stray neighbor blade fragments in `attack_chain` #3/#4 and stage canvas fit
- [x] Build 1 detailed dusk canal town corner (cobblestones, shop facade, flickering windows, swaying lanterns, canal water & rain ripples, chimney smoke, cat, distant Seventh Belfry, Low/Med/High presets, playable Rowan)
- [x] Run in browser, fix console errors (removed external font request, added inline SVG favicon), verify framing & commit
- [x] **GATE:** User approves look & sprite quality before Step 3 begins *(remaining 4 image-gen sheets queued for quota reset)*

---

## Step 3 — Vertical-Slice Battle *(STOP & LET USER PLAY)*
- [~] **Tamsin Vey** sprites: palette-accurate HSV stand-in atlas & portrait built via `scripts/build-tamsin-standin.py` (no colored boxes/stick figures) — **pending image-gen quota reset:** generate Tamsin's unique master reference, lance battle sheets, field sheets & 6 portrait expressions
- [x] Build decoupled turn-based battle engine (`src/game/battle/engine.ts`): visible turn order timeline, live speed/delay preview
- [x] Implement timed attack chains (rhythm ring adds hits & damage) + timed guarding + `Timed: ON/OFF` toggle
- [x] Implement hidden enemy weaknesses, guard gauge break & stun (`BROKEN` skips turn & takes 1.5× damage)
- [x] Implement Resonance meter (`0–100%`), transformed golden/verdigris aura state, bonus finisher skills & camera focus
- [x] Implement 5 skills per hero + 1 combined skill (`Twin Chime`), 3 battle items, status effects (`Echo`, `Braced`, `Rallied`, `Hasted`, `Broken`), level-ups
- [x] Implement camera moves, hit pauses, screen shake, elemental burst particles, shockwave rings, floating damage numbers, `1×`/`2×` battle speed
- [x] Wire original Web Audio battle music (D-minor bell ostinato + rain bed) & SFX (menu, slash, perfect chime, guard clang, Break shatter, Resonance swell, heal, victory)
- [x] Test battle in browser (zero console errors, fixed sprite/plate overlap & Tamsin skin remap), screenshot, update `PROGRESS.md`, commit
- [x] **GATE:** User plays and approves battle feel before Step 4 begins *(live on Cloud Run; mobile polish deferred to Step 6)*

---

## Step 4 — World: Town, Forest & Dungeon
- [~] Remaining 2 regular enemy sprites (`Gloom-Moth`, `Silenced Hound`): queued for image-gen quota reset (using `Mire Clapper` & tinted `Drowned Carillon` patrols cleanly meanwhile)
- [x] **Canal Town at Dusk (`Vellbridge`):** 8 exterior NPCs + 2 interior NPCs (10 total) with original dialogue, 2 interiors (`Harrow's Brass & Sundries` & `The Quiet Oar` with **Tamsin Vey**), 1 working shop, 1 side quest (`The Missing Clapper`)
- [x] Living world details: rain ripples on canals, swaying lanterns, chimney smoke, flickering windows, moving forest branches, fireflies
- [x] **Forest Path at Night (`Lanternhollow Path`):** visible patrolling enemies, back-attack first-turn advantage, 2 treasure chests (incl. side-quest item), hidden secret area (`The Sunken Foundry`)
- [x] **Bell Tower Dungeon (`The Seventh Belfry`):** atmospheric stone chamber, 1 tactile 3-Bell Resonance Puzzle (`Low Bronze → Mid Silver → High Amber` with harmonic Web Audio bell notes) unlocking the Summit Arch
- [x] Contextual short tutorials (appear only once when first needed)
- [x] Tested town, dialogue, shop, side quest tracker, transitions & bell puzzle in browser (zero console errors; fixed dialogue overlap, NPC portal spacing, shop counter collision & lantern overlap), updated `PROGRESS.md`, committed & redeployed live

---

## Step 5 — Boss, Story Arc, Music, Menus & Saving
- [ ] Generate **Boss** master reference + Phase 1 & Phase 2 transformed sprites (`512x512`) + animations + telegraph pose
- [ ] Implement 2-phase boss fight with big-attack warnings and 1 discoverable mechanic/trick
- [ ] Implement **Opening Scene** (Rowan & Tamsin, humour, tension, vanished village hook)
- [ ] Implement **Quiet Emotional Moment** before/around the summit
- [ ] Implement **Post-Boss Town State** (bell rings, rain stops, warm dawn lighting, lost people return)
- [ ] Implement **Closing Scene** (hint at bigger story) + **End Screen** (play time + replay option)
- [ ] Implement **Title Screen** with animated dusk canal & bell tower background
- [ ] Original Web Audio music tracks (title, town, forest, dungeon, battle, boss) with smooth crossfades + SFX + `CREDITS.md`
- [ ] Full readable menus: party, gear, skills, items, settings
- [ ] Autosave + 3 manual browser save slots (`localStorage`), volume sliders, text speed, skippable scenes, reduce shaking/flashing, Low/Medium/High graphics presets
- [ ] Full browser playthrough check, fix console errors, screenshot, update `PROGRESS.md`, commit

---

## Step 6 — Final Polish & Production Build
- [ ] Play end-to-end multiple times; track actual duration (target 15–20 min)
- [ ] Balance encounter difficulty, SP/HP economy, turn pacing, timed-hit windows
- [ ] Verify 60 fps target across Low/Medium/High presets on desktop & landscape mobile viewport
- [ ] Verify keyboard, mouse, gamepad, and touch controls on every screen
- [ ] Fix any remaining visual glitches, console warnings, or edge-case save/reload bugs
- [ ] Verify `npm run build` succeeds cleanly and bundle is ready for Vercel static hosting (`vercel.json` SPA rewrite for `/viewer`)
- [ ] Final screenshots, update `PROGRESS.md` & `CREDITS.md`, commit
