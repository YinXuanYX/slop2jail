# FACET Gacha System — Design Specification

**Branch:** `laiow/facet`  
**Date:** 2026-12-21  
**Status:** Approved by user for implementation on `laiow/facet`

## 1. Intent & Goals
Add a miHoYo-style (Genshin Impact / Honkai: Star Rail) collectible card gacha system to FACET so friends can pull 1× or 10× packs of group profiles, chase 5★ gold-foil cards, track pity and 50/50 guarantees, and upgrade personal Constellations (`C0` → `C6`)—with zero real money and zero grind currency.

## 2. Core Rules & Constraints
- **No currency:** Pulls (`1×` and `10×`) are free and unlimited.
- **Score-driven rarity (scoped to Gacha):**
  - Each rated profile's **Gacha Overall Marks** is the equal arithmetic mean of its 5 active attribute averages: `(Looks + Competence + Real + Humble + Normality) / 5`.
  - **5★ Pool (Gold `#FACC15`):** Rated profiles (`rating_count > 0`) with Overall ≥ `80.0`. *(If zero profiles currently reach 80+, gracefully falls back to top-scoring rated profiles with a clear UI notice.)*
  - **4★ Pool (Lavender `#B29AFF`):** Rated profiles with Overall `< 80.0` *(falls back to rated profiles if all are 80+)*.
  - **3★ Pool (Blue `#60A5FA`):** 14 original collectible FACET Keepsake cards so every friend drop at 4★/5★ feels rewarding.
  - **Invariant preserved:** Main app leaderboards, profile pages, and auto-tiers remain unchanged/gated so `main` compatibility is preserved.
- **Exact miHoYo Pity & 50/50 Mechanics (per member, per banner):**
  - **5★:** `0.6%` base rate; **Soft Pity** starts at pull `74` (`+6%` per pull); **Hard Pity** at pull `90` (`100%`).
  - **4★:** `5.1%` base rate; soft ramp at pull `9` (`56.1%`); **Hard Pity** at pull `10` (`100%` for 4★+).
  - **Featured Banner (`featured`):** Auto-rotates 1 Featured 5★ (from 80+ pool) and up to 3 Featured 4★ (from <80 pool) weekly—no manual admin curation required. Features **50/50** with **100% Guarantee** on the next 5★ (and next 4★) after a 50/50 loss.
  - **Standard Banner (`standard`):** Equal odds across all eligible 5★ and 4★ profiles.
- **Collection & Constellations:** Personal per-member collection tracks copies owned (`1st copy = C0`, `2nd–7th = C1..C6`, plus overflow count).

## 3. Animation Direction — Option 3: Sealed Foil Pack
1. **Drop:** Sealed obsidian metallic FACET booster pack appears (`1×` or `10×`).
2. **Tear:** Drag/swipe across the perforated top seam (or click / press Enter/Space) to peel back the foil strip.
3. **Light Leak & Fake-Out:** Blue / Purple / Gold glow pours out of the tear; occasional 5★ hits tease Purple briefly before cracking into blazing Gold.
4. **Card Fan & Reveal:** Step/flick through revealed cards showing rarity stars, holographic frame, avatar, rolling **Overall Marks**, mini 5-axis radar, `NEW` / `C1–C6` badge, and quick **Open Profile** link—with persistent **Skip** button, optional Web Audio synthesized SFX (Mute toggle), and instant reveal in **Reduced Motion** mode.
5. **10-Pull Showcase Grid:** Displays all 10 pulls sorted by rarity with quick **Pull 10× Again** action.

## 4. Architecture & Storage (Raspberry Pi Lightweight)
- **Migration `0003_gacha.sql`:** Adds `gacha_pity_state`, `gacha_pulls`, and `gacha_collection` tables with strict constraints and indexes.
- **Backend (`internal/gacha`, `internal/api/gacha_handlers.go`):** Pure Go PRNG + atomic SQLite transactions for 1×/10× rolls; endpoints `GET /api/gacha/state`, `POST /api/gacha/pull`, `GET /api/gacha/history`, `GET /api/gacha/collection`.
- **Frontend (`web/src/pages/GachaPage.tsx`, `web/src/components/gacha/FoilPackStage.tsx`, `web/src/lib/gachaAudio.ts`):** Zero new npm dependencies (uses existing Motion + Lucide + Web Audio API + CSS 3D transforms).
