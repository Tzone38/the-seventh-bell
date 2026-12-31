# The Seventh Bell — Agent & Project Rules

These are permanent project rules derived from the original brief. Follow them in every session.

## 1. Originality & Scope
- **100% Original IP:** Characters, names, story, art, music, and UI must be original. Take only the general feel of classic turn-based JRPGs; do not copy or closely imitate existing games.
- **Strict Demo Scope (15–20 min):**
  - Include: animated title screen, short opening scene, 1 rainy canal town (8+ NPCs, 2 interiors, 1 shop, 1 side quest), 1 night forest path (visible enemies, treasure, hidden area), 1 short bell tower dungeon (1 puzzle), 1 two-phase boss, post-boss town change, closing scene, end screen with play time & replay.
  - Exclude: world map, crafting, jobs, card games, extra regions.
  - Prioritize visual & mechanical polish over extra content, while keeping data/code structured for future expansion.
- **Centralized Naming:** Store all character, place, enemy, item, and skill display names in a single config file (`src/config/names.ts`).

## 2. Architecture & Tech Constraints
- **Stack:** TypeScript, Vite, Three.js. Static frontend build deployable on Vercel.
- **Zero Paid/External Runtime Dependencies:** No backend, no paid services, no API keys in the game.
- **Separation of Concerns:**
  - `src/game/` — pure game state, battle math, turn order, quest/puzzle logic, save/load (no Three.js imports).
  - `src/render/` — Three.js scenes, pixel-art billboards, shaders, lighting, DoF, bloom, fog, particles, camera.
  - `src/data/` — data files for characters, enemies, skills, items, maps, and dialogue.
  - `src/config/names.ts` — single source of truth for all proper names.
  - `src/audio/` — Web Audio procedural music & SFX with smooth crossfades.
  - `src/ui/` — readable HUD, menus, dialogue boxes, touch overlay, `/viewer` route.
- **Performance & Settings:** Target 60 fps on a normal laptop. Support `Low`, `Medium`, and `High` graphics presets.
- **Controls:** Support keyboard, mouse, gamepad, and touch (usable on desktop and mobile in landscape).
- **Accessibility & Comfort:** Toggle timed hits off, volume sliders, text speed, skippable scenes, reduce screen shaking and flashing, 2x battle speed.
- **Persistence:** Autosave + 3 manual save slots in browser `localStorage`.

## 3. Character & World Art Standards
- **Follow `ART_BIBLE.md` strictly** for palette, upper-left lighting, colored 1px outlines, proportions, canvas sizes, and camera angles.
- **Minimum Sizes:** Field sprites ≥ `96x128` px; battle sprites ≥ `256x256` px; boss noticeably fills the screen (`512x512` px) and changes appearance in Phase 2; portraits `256x256` px with 6 expressions per hero.
- **Required Animations:**
  - Rowan & Tamsin field (4 directions): idle, walk (6+ frames), run (6+ frames), interact.
  - Rowan & Tamsin battle: idle, ready, attack chain (8+ frames), cast, guard, hurt, low health, knocked out, victory, special/Resonance transform.
  - Secondary motion: capes, scarves, and hair lag behind body motion.
  - 4 enemy types total (3 regular + 1 boss): idle, attack, hurt, defeat.
- **Generation Pipeline:**
  - Generate one master reference image per character first, and always pass it back as reference for every pose so face, outfit, and proportions never drift.
  - True RGBA transparent background only — **never** a painted checkerboard, floor, or baked shadow.
  - Run every frame through the automated normalizer/packer script (identical canvas, aligned foot baseline, matched scale & palette, halo cleanup, JSON atlas output).
  - Inspect every animation in `/viewer` on light, dark, and in-game backgrounds. Redo any frame with sliding feet, flicker, halos, outfit drift, or loop pops.
- **Zero Placeholders in Finished Demo:** No colored boxes, emoji, or stick figures.
- **Living World:** Layered foreground/midground/far background, no big empty floors or obvious repeating tiles. Rain ripples, swaying lanterns, puddle reflections, chimney smoke, flickering windows, cats, moving branches, fireflies, mist, scattering birds.

## 4. Audio & Attribution
- Original Web Audio music (title, town, forest, dungeon, battle, boss) with smooth transitions, plus SFX (footsteps, rain, menus, weapons, magic).
- Any external CC0 assets used must be documented in `CREDITS.md`.

## 5. Verification, Git & Reporting Discipline
- **Do not skip milestone gates:** Stop for user approval after Step 1 (plan/bible), Step 2 (art test), and Step 3 (battle slice).
- **Real testing only:** After every coding step, run the app in the browser, play it, take screenshots, and fix console errors. Never claim something works unless tested.
- **Progress & Git:** Update `PROGRESS.md` and commit to git at the end of every step. Clearly report what the user should try and what remains unfinished.
- **Quota safety:** If running low on quota, finish the current step cleanly and save status in `PROGRESS.md`.
