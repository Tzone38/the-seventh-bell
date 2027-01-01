# The Seventh Bell — Progress Checklist

> **Current Step:** Step 7 (Final Art, Mobile & Balance)  
> **Target Demo Length:** 15–20 minutes, high polish over breadth  
> **Last Updated:** 2027-01-01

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
- [x] Rowan's full battle sprite set (`256x256`): `idle`, `ready`, `attack_chain` (8f), `cast`, `guard`, `hurt`, `low_health`, `knocked_out`, `victory`, `special` *(last three added in Step 7)*
- [x] Rowan's 6 dialogue portrait expressions (`256x256`) *(five added in Step 7)*
- [x] **Mire Clapper** master reference + `idle`, `attack`, `hurt`, `defeat` *(last three added in Step 7)*
- [x] Build `/viewer` sprite viewer page (in-game, dark, light & alpha backgrounds, zoom, speed, pixel grid, anchor guide, onion skin, filmstrip)
- [x] Inspect every animation in `/viewer` — fixed stray neighbor blade fragments in `attack_chain` #3/#4 and stage canvas fit
- [x] Build 1 detailed dusk canal town corner (cobblestones, shop facade, flickering windows, swaying lanterns, canal water & rain ripples, chimney smoke, cat, distant Seventh Belfry, Low/Med/High presets, playable Rowan)
- [x] Run in browser, fix console errors (removed external font request, added inline SVG favicon), verify framing & commit
- [x] **GATE:** User approves look & sprite quality before Step 3 begins *(remaining 4 image-gen sheets queued for quota reset)*

---

## Step 3 — Vertical-Slice Battle *(STOP & LET USER PLAY)*
- [x] **Tamsin Vey** sprites: recolour stand-in replaced in Step 7; redrawn on Rowan's master linework so both heroes share one style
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
- [x] `Gloom-Moth` and `Silenced Hound` sprites *(Step 7)*
- [x] **Canal Town at Dusk (`Vellbridge`):** 8 exterior NPCs + 2 interior NPCs (10 total) with original dialogue, 2 interiors (`Harrow's Brass & Sundries` & `The Quiet Oar` with **Tamsin Vey**), 1 working shop, 1 side quest (`The Missing Clapper`)
- [x] Living world details: rain ripples on canals, swaying lanterns, chimney smoke, flickering windows, moving forest branches, fireflies
- [x] **Forest Path at Night (`Lanternhollow Path`):** visible patrolling enemies, back-attack first-turn advantage, 2 treasure chests (incl. side-quest item), hidden secret area (`The Sunken Foundry`)
- [x] **Bell Tower Dungeon (`The Seventh Belfry`):** atmospheric stone chamber, 1 tactile 3-Bell Resonance Puzzle (`Low Bronze → Mid Silver → High Amber` with harmonic Web Audio bell notes) unlocking the Summit Arch
- [x] Contextual short tutorials (appear only once when first needed)
- [x] Tested town, dialogue, shop, side quest tracker, transitions & bell puzzle in browser (zero console errors; fixed dialogue overlap, NPC portal spacing, shop counter collision & lantern overlap), updated `PROGRESS.md`, committed & redeployed live

---

## Step 5 — Boss, Story Arc, Music, Menus & Saving
- [x] **Boss (`Vesper, The Unrung`)** dedicated `512×512` Phase 1 and Phase 2 sheets *(Step 7)*
- [x] Implement 2-phase boss fight with big-attack telegraph (`⚠ Charging GREAT HUSH`) and discoverable trick (hit with **Bell** or **Fire** to interrupt + deal bonus Guard Break!)
- [x] Implement **Opening Scene** (Rowan & Tamsin, humour, tension, *Alderfen* hook, skippable)
- [x] Implement **Quiet Emotional Moment** before the summit
- [x] Implement **Post-Boss Town State** (rain stops, sky/fog shift to warm copper-apricot dawn, townspeople recall *Alderfen*, `dawn` music theme)
- [x] Implement **Closing Scene** (hints at 6 other bells across the sea) + **End Screen** (play time, coins, side quest, secret area, Visit Dawn Town, Replay Demo)
- [x] Implement **Title Screen** with animated rain, glowing bell tower spire & canal shimmer
- [x] Original Web Audio music engine expanded to 7 themes (`title`, `town`, `forest`, `dungeon`, `battle`, `boss`, `dawn`) + SFX + `CREDITS.md`
- [x] Tabbed Menu (`Items`, `Save / Load` 3 manual slots + autosave, `Settings` with Master/Music/SFX volume sliders, `Timed Hits`, `Reduce Shake`, `Low`/`Med`/`High` GFX)
- [x] Tested Title Screen, Boss battle & End Screen in browser (fixed boss nameplate height, Turn Order trailing comma, and Title belfry placement; updated `PROGRESS.md`, committed & redeployed live)

---

## Step 6 — Final Polish & Production Build
- [x] Fixed Quiet Moment cutscene flow (plays fully with `Skip ⏭` before launching Vesper boss)
- [x] Wired persistent Settings (`timingEnabled`, `reduceShake`, volume sliders, `Low`/`Med`/`High` GFX) across world & battle
- [x] Added full touch D-pad + Interact button to unified World UI for phones & tablets
- [x] Added Gamepad API support (`src/game/gamepad.ts`) for left stick / D-pad movement & confirm button
- [x] Verified `npm run build` (`tsc --noEmit && vite build`) succeeds cleanly (`dist/` in 2.73s) with `vercel.json` SPA rewrites for every route (`/`, `/town`, `/battle`, `/boss`, `/end`, `/viewer`)
- [x] Deployed final build live to Cloud Run (`https://the-seventh-bell-364548428947.us-east1.run.app`) & committed cleanly to git
- [x] Queued art upgrades: done in Step 7

---

## Step 7 — Final Art, Mobile & Balance

**Art** (`scripts/sculpt/`, `scripts/derive-poses.py`)
- [x] Tamsin: redrawn in Rowan's art style (`scripts/redraw_tamsin.py`), 10 battle animations, 4-direction field set, 6 portraits
- [x] Rowan `knocked_out` / `victory` / `special` and 5 portraits, posed from his approved master
- [x] Mire Clapper `attack` / `hurt` / `defeat`, posed from its approved master
- [x] Gloom-Moth, Silenced Hound, Vesper Phase 1 and Phase 2
- [x] Ten townsfolk, cats, pines, ferns, hearth, barrels and standing stones in place of block shapes
- [x] Battles are staged where they happen: forest trail, belfry or canal bridge
- [x] Modelled treasure chests and the Summit Arch; Rowan's two cropped sword tips redrawn
- [x] `/viewer` lists every atlas and all 12 portraits

**Mobile**
- [x] Touch stick, 44px buttons, safe-area insets, one-row enemy plates, hints that never cover dialogue
- [x] Checked at 844×390, 667×375 and 390×844 (emulated phones, not physical ones)

**Game flow & balance**
- [x] HP, SP, levels and items carry between battles; shop purchases reach battle; Tamsin joins at the inn; the Carillon drops the Belfry Key
- [x] `npm run balance` simulates the battle route for four kinds of player
- [x] Repeated delay skills weaken until the target acts (they used to lock enemies out of the fight entirely)
- [x] `scripts/playthrough.cjs` plays title → end screen in a real browser and fails on any console error. Passed: full new game on Low; belfry key → end screen on Medium, High and at phone size

**Not verified here**
- [ ] 60 fps on a real GPU. The build machine only has software rendering; turn on Settings → Show FPS to check
- [ ] Real phones and real gamepads
- [ ] A timed human playthrough (15–20 min is an estimate)
