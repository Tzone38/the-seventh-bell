# The Seventh Bell — Progress Checklist

> **Current Step:** Step 1 (Planning & Art Bible) — **Waiting for user approval**  
> **Target Demo Length:** 15–20 minutes, high polish over breadth  
> **Last Updated:** 2026-12-31

---

## Step 1 — Plan, Art Bible & Rules *(STOP & GET APPROVAL)*
- [x] Write `ART_BIBLE.md` (palette, light direction, outlines, proportions, sprite sizes, camera angle, packing rules)
- [x] Write `PROGRESS.md` (milestone checklist)
- [x] Write `AGENTS.md` (lasting project rules distilled from prompt)
- [x] Write short implementation plan artifact for review
- [x] Initialize git repository and commit Step 1 files
- [ ] **GATE:** User approves plan & art direction before Step 2 begins

---

## Step 2 — Art Test & Sprite Viewer *(STOP & GET APPROVAL)*
- [ ] Scaffold TypeScript + Vite + Three.js project (clean separation: `src/game/` logic, `src/render/` Three.js, `src/data/` JSON/TS data, `src/config/names.ts`)
- [ ] Write automated sprite normalization & packing script (`scripts/pack-sprites.mjs` or `.py`): identical canvas, foot baseline alignment, scale match, palette snap, edge halo cleanup, JSON atlas output
- [ ] Generate **Rowan Hale** master reference image
- [ ] Generate Rowan's full field sprite set (`96x128`, 4 dirs: idle 4f, walk 6f+, run 6f+, interact 4f+)
- [ ] Generate Rowan's full battle sprite set (`256x256`: idle, ready, attack_chain 8f+, cast, guard, hurt, low_health, knocked_out, victory, special/Resonance)
- [ ] Generate Rowan's 6 dialogue portrait expressions (`256x256`)
- [ ] Generate **1 enemy** master reference + battle animations (idle, attack, hurt, defeat)
- [ ] Build `/viewer` sprite viewer page (light, dark & in-game backgrounds, animation playback, anchor/baseline guide, loop checker)
- [ ] Inspect every animation in `/viewer` — redo any frame with sliding feet, flicker, halos, outfit drift, or loop pops
- [ ] Build 1 detailed dusk canal town corner (foreground/midground/background, rain ripples, swaying lanterns, wet reflections, dynamic shadow, particles, 60 fps target)
- [ ] Run in browser, verify zero console errors, capture screenshots, update `PROGRESS.md`, commit
- [ ] **GATE:** User approves look & sprite quality before Step 3 begins

---

## Step 3 — Vertical-Slice Battle *(STOP & LET USER PLAY)*
- [ ] Generate **Tamsin Vey** master reference + full field & battle sprite sets + 6 portrait expressions
- [ ] Build decoupled turn-based battle engine (`src/game/battle/`): visible turn order timeline, speed/delay manipulation
- [ ] Implement timed attack chains (rhythm button presses add hits & damage) + timed guarding + toggle to turn timing off
- [ ] Implement hidden enemy weaknesses, guard gauge break & stun
- [ ] Implement Resonance meter, transformation sprites, bonus skills & short cinematic
- [ ] Implement 5 skills per hero + 1 combined skill, items, status effects, level-ups
- [ ] Implement camera moves, hit pauses, screen shake, elemental effects, damage numbers, 2x battle speed
- [ ] Wire initial battle SFX (hits, guard, break, menus, footsteps/rain ambiance) via Web Audio
- [ ] Test battle in browser (desktop + landscape touch controls + keyboard/mouse/gamepad), fix console errors, screenshot, update `PROGRESS.md`, commit
- [ ] **GATE:** User plays and approves battle feel before Step 4 begins

---

## Step 4 — World: Town, Forest & Dungeon
- [ ] Generate remaining 2 regular enemies (total 3 regular + 1 boss) with idle, attack, hurt, defeat
- [ ] **Canal Town at Dusk:** 8+ distinct NPCs with original dialogue, 2 detailed storytelling interiors, 1 working shop, 1 small side quest
- [ ] Living world details: rain ripples on canals, swaying lanterns & puddle reflections, chimney smoke, flickering windows, ledge cats, scattering birds
- [ ] **Forest Path at Night:** visible patrolling enemies, back-attack first-turn advantage, treasure chests, hidden secret area, moving branches, fireflies, ground mist
- [ ] **Bell Tower Dungeon:** short atmospheric ascent, 1 clear tactile puzzle (sound/bell mechanism), ambient Hush tension
- [ ] Implement contextual short tutorials (only appear when first needed)
- [ ] Test full walk from town → forest → dungeon in browser, fix console errors, screenshot, update `PROGRESS.md`, commit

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
