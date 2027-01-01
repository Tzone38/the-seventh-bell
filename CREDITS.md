# Credits — *The Seventh Bell*

## Original IP, Code & Architecture
- Game concept, characters (*Rowan Hale*, *Tamsin Vey*, *Vesper, The Unrung*, and the townspeople of *Vellbridge*), story, dialogue, puzzles, battle mechanics, and UI written originally for this tech demo.
- Built with **TypeScript**, **Vite**, and **Three.js** (MIT License).

## Music & Sound Effects
- **100% Original Procedural Web Audio** (`src/audio/soundEngine.ts`):
  - Title, Town (*Vellbridge*), Forest (*Lanternhollow Path*), Dungeon (*The Seventh Belfry*), Battle, Boss (*Vesper, The Unrung*), and Dawn themes.
  - Filtered rain bed ambiance, harmonic bell notes, menu clicks, sword slashes, timed-hit chimes, guard clangs, Break shatters, heals, Resonance awakening, and victory fanfare.
  - Zero third-party audio samples, zero external APIs.

## Visual Art & Icons
- Rowan Hale and the Mire Clapper: master art generated through the project reference pipeline (`ART_BIBLE.md`), packed by `scripts/pack-sprites.py`. Their later poses and Rowan's extra expressions are derived from those masters by `scripts/derive-poses.py`.
- Tamsin Vey: redrawn from Rowan's master art by `scripts/redraw_tamsin.py`, with her own hair, armour, coat and lance.
- Gloom-Moth, Silenced Hound, Vesper, the townsfolk, cats, trees and props: modelled from scratch as code in `scripts/sculpt/` and rendered locally to pixel art. No image service or third-party asset is involved.
- Cobblestone, timber, slate, planks, forest floor, windows and the SVG icons are generated in-engine.
- Zero copyrighted assets, zero stock watermarks, zero paid services.
