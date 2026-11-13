# .codex/PROJECT_CONTEXT.md — Live Engineering & Handoff Memory

**Last Updated:** 2026-11-14
**Current Milestone:** Faz 6 -> Faz 9 Completed & Verified. Added `modes.mjs` (`DAILY` date-seeded 3-stage challenge + streak/bestMs, `BOSS_RUSH` 3-boss gauntlet, `4` `CUSTOM_PRESETS`), full `TR | EN` i18n (`i18n.mjs`, default `'tr'`), Colorblind high-contrast diamond/hexagon rendering (`colorblindMode`), mobile 2P split touch guide (`#p2SplitGuide`), `PORTAL_LAB` trick-shot AI (`ai.mjs`), `P2P` snapshot interpolation (`queueNetworkSnapshot`/`interpolateNetworkState`), live TCP WS relay tests, and `14` achievements.

## 1. Verified Architecture & Constraints
- **Repository:** `c:\Users\gokha\OneDrive\Desktop\Oyun` (`main`).
- **Modular Source -> Single-File Output:** `src/` modules compiled cleanly by `scripts/build.mjs` (`16` modules -> single standalone `~406 KB` `<500 KB` `index.html`, zero external network requests, `file://` CORS-free).
- **Portal/PWA Distribution:** `node scripts/package-portal.mjs` outputs `dist/web/` (`index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.svg`, `icon-512.svg`) without touching root single-file `index.html`.
- **Simulation / Render Split:** `src/core/*` (`constants.mjs`, `i18n.mjs`, `geometry.mjs`, `persistence.mjs`, `entities.mjs`, `modes.mjs`, `ai.mjs`, `simulation.mjs`) contains zero DOM/Canvas/Audio globals and runs headlessly in Node.
- **Game Modes (`DEFAULT_CONFIG.mode`):** `'AI'`, `'PVP'`, `'ARCADE'`, `'SURVIVAL'`, `'DAILY'`, `'BOSS_RUSH'`, `'TRIALS'`, `'TRAINING'`, `'P2P'`.
- **Arenas:** `'CYBER'`, `'FOUNDRY'`, `'ORBITAL'`, `'CANYON'`, `'REACTOR'`, `'PORTAL_LAB'`.
- **Cards, Synergies, Achievements & Themes:** `16` Overdrive cards, `4` `CARD_SYNERGIES`, `14` `ACHIEVEMENTS` (+`DAILY_CHAMP`, `BOSS_RUSHER`), `6` `COSMETIC_THEMES` (P1 + P2 independent).

## 2. Hardened Failure Shields (Symptom -> Cause -> Fix)
- **`raycastArena` Portal AI Field Mismatch (`ai.mjs` vs `geometry.mjs`):** `raycastArena()` returns `{ hitType, obs }` (not `.obj`), which previously prevented `PORTAL_LAB` portal entry detection from resolving the portal object cleanly. Fixed `ai.mjs` to inspect `rayHit.obs` and verified with dedicated `PORTAL_LAB` trick-shot unit test.
- **Duplicate Theme Selector Helper Leftover (`domController.mjs`):** Merging/updating `buildThemeButtons()` during colorblind & i18n edits could shadow custom handlers if an older function body remained. Verified single clean `buildThemeButtons()` definition synced across `applyLanguage()`.
- **Same-Frame Double Kill / Mis-Attributed Draft (`simulation.mjs`):** Guarded via `if (this.gameState !== 'PLAYING') return;` + loop guards in `checkCollisions()` and `shootGun()`.
- **Explicit Stage Index Overwrite on Retry (`simulation.mjs`):** `restartMatch` preserves explicit numeric indices (`trialIndex`, `arcadeStageIndex`, `dailyStageIndex`, `bossRushIndex`) alongside `keepStage` flags.
- **Barrel Chain Aliasing & Portal Infinite Warp (`simulation.mjs`):** Barrel chains share `triggeredBarrels` `Set` (max depth `4`), and warped bullets get `portalCooldown: 14` frames outside the exit portal AABB.
- **P2P Interpolation Teleports vs Smooth Lerp (`simulation.mjs`):** `interpolateNetworkState()` applies bounded factor lerp for small jitter, while snapping immediately when delta `> 160px`, on first snapshot, round change, or revive transition.
- **Hidden Section Specificity & Mobile Modal Translucent Ghost (`styles/main.css`):** Explicit `.hidden` rules on modal sub-blocks (`#trialsPickerBlock`, `#p2pRoomBlock`, `#dailyPickerBlock`, `#bossRushBlock`, `#presetsBlock`, `#trainingBar`) and `#p2SplitGuide`, with opaque modal backdrops on mobile.
- **Codex Image Elements (`domController.mjs`):** Weapon icons render via `img.codex-svg` with URL-encoded `data:image/svg+xml` data URIs.

## 3. Standard Verification Commands
- `node scripts/build.mjs` (`16` modules -> single `index.html`)
- `node scripts/package-portal.mjs` (`dist/web/` 5-file PWA/portal bundle)
- `node --check scripts/relay-server.mjs`
- `node --test tests/unit/*.test.mjs` (`37` tests covering geometry, persistence, portal SDKs, replay, P2P, modes, i18n, AI portal trick-shots, snapshot interpolation, live TCP WS relay, weapons, cards, synergies, bosses, and arenas)
- `python -m pytest tests/e2e -v` (`9` Chromium Playwright tests including `file://`, mobile viewports, Card Draft, 2P split guide, TR/EN switch, Colorblind shapes, Daily/Boss Rush/Presets, Trials, Training, Portals/Reactor, Codex/Sliders, Killcam Replay, 2-tab BroadcastChannel P2P, and `dist/web/` PWA manifest/SW check)
