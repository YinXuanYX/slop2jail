# FACET — Implementation Progress

**Repository:** `YinXuanYX/slop2jail`  
**Cloud Environment:** GitHub Codespaces (`slop2jail-dev-97w6rpp74xjfxprr`, Ubuntu Linux x86_64, 2 vCPU, 7.8 GiB RAM)  
**Primary Spec:** `GOAL.md`

## Milestone Status

| Milestone | Scope | Status |
|---|---|---|
| M0 | Cloud dev environment (Go 1.24, sqlc v1.28, sqlite3, age, Playwright) & repo scaffold | Done |
| M1 | SQLite schema (18 tables), embedded migrations, sqlc, Argon2id auth, invites, CSRF, rate limit, profiles, strict 0..100 ratings, revisions, uploads + Go tests | Done |
| M2 | Reviews, discussion, moderation, duplicate merge (conflict preview + explicit resolution + self-rating recheck), Home/People/Leaderboard/Versus/Tiers/Random/Badges, SSE + Go tests | Done |
| M3 | Visual system (`#101015` / `#D1FF65` / `#B29AFF`, self-hosted Space Grotesk/Inter/JetBrains Mono), 4 themes + auto-contrast custom accent, motion modes, custom SVG live radar, deterministic faceted avatars, Quick Add, unset-first Rating Editor | Done |
| M4 | All 8 product areas (Home, People with scroll/filter restore & multi-select, Profile sheet, Leaderboard with ties/movement/history/gated overall, Versus, Personal S–F Tier List with DnD + touch + keyboard Move menu, Random pack draw, Achievements, Admin, Settings, PWA) | Done |
| M5 | Go `embed` single binary, opt-in demo seed, Playwright E2E (2 simultaneous sessions, live SSE, anonymity, Blind Mode, offline draft preservation, 360/390/768/1440px responsive checks) & visual screenshot QA | Done |
| M6 | 5,000-profile + 9-session scale benchmark, encrypted backup/restore to empty dir, Raspberry Pi `arm64`/`armv7` cross-compile (`CGO_ENABLED=0`), CI workflow & Pi operating guide | Done |

## Verification Evidence

### Automated Checks Run
- `cd web && npm run typecheck`: **0 errors**
- `cd web && npm run lint`: **0 errors, 0 warnings**
- `cd web && npm run build`: Vite production bundle built cleanly with self-hosted `@fontsource` fonts & PWA static-only Service Worker
- `sqlc generate && go vet ./...`: clean
- `go test -v -count=1 ./...`: **3/3 comprehensive integration suites passed** (`TestAuthInvitesSessionsAndCSRF`, `TestRatingMathValidationSelfLinkAnonymityAndBlindMode`, `TestUploadsModerationMergeTiesTiersAndBackup`)
- Playwright E2E (`scripts/e2e_verify.mjs`): **All checks passed** across 2 simultaneous member sessions (live SSE update, anonymous privacy scrubbing, Blind Mode hide/reveal without unmounting draft, unset-first validation, offline draft preservation, all 8 product areas, zero horizontal overflow at `360px`, `390px`, `768px`, `1440px`, 0 uncaught console errors)
- Encrypted Backup & Restore (`deploy/backup.sh` -> `deploy/restore.sh` to empty directory): **Verified** (`PRAGMA integrity_check = ok`, 12/12 demo profiles + uploaded marker file restored)
- Raspberry Pi Release Cross-Compile (`CGO_ENABLED=0`):
  - `facet-linux-arm64` (13 MB)
  - `facet-linux-armv7` (13 MB)
  - `facet-linux-amd64` (14 MB)

### Scale Benchmark (Development Codespace VM — NOT live Raspberry Pi hardware)
Tested against **5,000 synthetic profiles** and **9 concurrent active member sessions** (`scripts/perf_bench.py`, x86_64 2 vCPU Codespace):
- **SQLite DB size:** `5.80 MB` (seeded in `0.97s`)
- **Server RAM (RSS):** `10.7 MB` idle → `32.3 MB` peak under 9 concurrent active sessions
- **Endpoint latencies (after 60s session-touch throttling):**
  - `people_page` (paginated 24/page): `p50=117.2ms`, `p95=269.8ms`
  - `people_search_sort`: `p50=114.7ms`, `p95=275.2ms`
  - `leaderboard_looks`: `p50=152.3ms`, `p95=293.9ms`
  - `random_draw`: `p50=142.2ms`, `p95=456.6ms`
  - `rating_write`: `p50=151.0ms`, `p95=217.1ms`

> **Unverified on actual Pi hardware:** CPU/RAM measurements above are from the cloud x86_64 Codespace. Run the checklist in `docs/DEPLOYMENT.md` Section 8 directly on the target Raspberry Pi (`uname -m`, `getconf LONG_BIT`, `free -h`, `modernc.org/sqlite` launch, `systemctl restart`, Tailscale Serve HTTPS verification, and off-Pi backup sync).

## Open Group Decisions (Intentionally Preserved)
1. **Overall Scoring Formula & Tier Cutoffs:** Undecided — overall rankings, automatic group tiers, and formula-dependent badges remain cleanly gated in both backend API and UI.
2. **"Normality" Definition:** Label fixed as `Normality`; helper text is editable live by admins under **Admin → Group Config**.
3. **Remote Push & Live Pi Deployment:** Commits are saved cleanly in Git inside the Codespace (`/workspaces/slop2jail`) and ready to push / deploy once explicitly authorized.
---

## Branch `laiow/facet` — miHoYo-Style Gacha Pack System (2026-12-21)

- **Design Spec:** `docs/superpowers/specs/2026-12-21-gacha-system-design.md`
- **Database Migration:** `migrations/0003_gacha.sql` (`gacha_pity_state`, `gacha_pulls`, `gacha_collection`)
- **Backend Engine & API:**
  - `internal/gacha/engine.go` + `engine_test.go`: Exact miHoYo pity curve (`0.6%` base 5★, soft pity @74 `+6%/pull`, hard pity @90; `5.1%` base 4★, soft @9, hard @10), weekly rate-up rotation, 50/50 + 100% Guarantee state, and 14 original 3★ FACET Keepsakes.
  - `internal/api/gacha_handlers.go` + `gacha_test.go`: `GET /api/gacha/state`, `POST /api/gacha/pull`, `GET /api/gacha/history`, `GET /api/gacha/collection`. Gacha-scoped Overall Marks (`>= 80.0` = 5★ Gold, `< 80.0` = 4★ Holo, with automatic top-3 fallback if no profile reaches 80+ yet). Main app overall-score gating remains untouched.
- **Frontend & Sealed Foil Pack Experience:**
  - `web/src/pages/GachaPage.tsx`: Prism Spotlight (weekly rate-up) & Permanent Collection banners, Live Pity Tracker, Drop Pool & Rates, personal Collection (`C0–C6`), and paginated Wish History.
  - `web/src/components/gacha/FoilPackStage.tsx`: Interactive Sealed Foil Pack tear-strip gesture (drag/swipe or click/keyboard), rarity light leak + fake-out gold crack, single-card holographic reveal with Overall Marks & mini 5-axis radar, 10-pack summary grid, persistent Skip button, and Reduced Motion support.
  - `web/src/lib/gachaAudio.ts`: Synthesized Web Audio SFX with persistent Mute toggle.
  - Navigation wired in `App.tsx`, `Layout.tsx`, `TabletopPage.tsx`, and `HomePage.tsx`.
- **Verification:** `npm run typecheck`, `npm run lint`, `npm run build`, `go vet ./...`, `go test -v -count=1 ./...` (all 7 suites PASS), and Playwright E2E + visual QA across desktop (1440px) and mobile (390px) with zero console errors or overflow.
### Pokémon TCG Pocket–Style 3D Booster Pack & Holo Card Upgrade (2026-12-21)
- `web/src/components/gacha/packTextures.ts`: Procedural high-res Canvas2D PBR textures (albedo front/back, crimp bump map, satin/gloss roughness map) with serrated metallic seals, foil crinkles, sunburst medallion, and metallic rear seam + barcode.
- `web/src/components/gacha/BoosterPack3D.tsx`: Real Three.js WebGL curved pillowed booster pouch with physical peeling top foil tear-strip, pointer tilt, click-to-flip back inspection, and automatic CSS 3D fallback.
- `web/src/components/gacha/HoloTradingCard.tsx`: Reusable 2.5:3.5 collectible trading card with 3D pointer tilt, prismatic rainbow holo foil glare, HP-style `PTS` badge, top-2 attribute bars + mini 5-axis radar, and `NEW` / `C0–C6` badges.
- `web/src/components/gacha/FoilPackStage.tsx` & `web/src/pages/GachaPage.tsx`: Upgraded to Pokémon TCG Pocket Booster Carousel hero, horizontal slice-to-open 3D pack ritual, stacked card deck reveal with glowing peeking edges behind the active card, 10-card results grid with 3D Holo Inspector lightbox, and Card Binder collection view.
