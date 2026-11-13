# .codex/PROJECT_CONTEXT.md — Live Engineering & Handoff Memory

**Last Updated:** 2026-11-14
**Current Milestone:** Faz 6 -> Faz 8 Completed & Verified. Added Dynamic Arenas (`REACTOR`, `PORTAL_LAB`), `TRIALS` (8 stages) & `TRAINING` (Poligon) & `P2P` (Online 1v1) modes, 16 Overdrive cards + 4 synergies, `0.45x` Killcam Replay, Workshop Weapon Codex + P1/P2 independent themes + split volume sliders, Poki v2/CrazyGames v3 lifecycle & ad integration, PWA packager (`dist/web/`), and zero-dependency RFC 6455 WS relay.

## 1. Verified Architecture & Constraints
- **Repository:** `c:\Users\gokha\OneDrive\Desktop\Oyun` (`main`).
- **Modular Source -> Single-File Output:** `src/` modules compiled cleanly by `scripts/build.mjs` (`14` modules -> single standalone `~339 KB` `<500 KB` `index.html`, zero external network requests, `file://` CORS-free).
- **Portal/PWA Distribution:** `node scripts/package-portal.mjs` outputs `dist/web/` (`index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.svg`, `icon-512.svg`) without touching root single-file `index.html`.
- **Simulation / Render Split:** `src/core/*` (`constants.mjs`, `geometry.mjs`, `persistence.mjs`, `entities.mjs`, `ai.mjs`, `simulation.mjs`) contains zero DOM/Canvas/Audio globals and runs headlessly in Node.
- **Game Modes (`DEFAULT_CONFIG.mode`):** `'AI'`, `'PVP'`, `'ARCADE'`, `'SURVIVAL'`, `'TRIALS'`, `'TRAINING'`, `'P2P'`.
- **Arenas:** `'CYBER'`, `'FOUNDRY'`, `'ORBITAL'`, `'CANYON'`, `'REACTOR'`, `'PORTAL_LAB'`.
- **Cards, Synergies, Achievements & Themes:** `16` Overdrive cards, `4` `CARD_SYNERGIES`, `12` `ACHIEVEMENTS`, `6` `COSMETIC_THEMES` (P1 + P2 independent).

## 2. Hardened Failure Shields (Symptom -> Cause -> Fix)
- **Same-Frame Double Kill / Mis-Attributed Draft (`simulation.mjs`):** Guarded via `if (this.gameState !== 'PLAYING') return;` + loop guards in `checkCollisions()` and `shootGun()`.
- **Explicit `trialIndex` / `arcadeStageIndex` Overwrite on Retry (`simulation.mjs`):** `restartMatch` previously ignored explicit numeric stage indices when `keepTrialStage` or `keepArcadeStage` was true. Fixed by checking `typeof options.trialIndex === 'number'` and `typeof options.arcadeStageIndex === 'number'` before resetting.
- **Barrel Chain Aliasing & Infinite Recursion (`simulation.mjs`):** Barrel chains share `triggeredBarrels` `Set` and cap recursion at depth `4`.
- **Portal Infinite Warp Loop (`simulation.mjs`):** Teleported bullets receive `portalCooldown: 14` frames and clamped exit coordinates outside the twin portal's AABB.
- **Hidden Section Specificity & Mobile Modal Translucent Ghost (`styles/main.css`):** Generic `.hidden` rules were scoped to `.modal-backdrop.hidden` / `.tab-panel.hidden`, leaving `#trialsPickerBlock`, `#p2pRoomBlock`, and `#trainingBar` visible when toggled; and `.modal-backdrop` `opacity` transition allowed `#hud` / `#roundBanner` bleed on mobile modal open frame 1. Added explicit `.hidden` display rules for those containers and removed the backdrop opacity fade (`background: rgba(5, 9, 17, 0.92)`).
- **Codex Image Elements (`domController.mjs`):** Weapon icons render via `img.codex-svg` with URL-encoded `data:image/svg+xml` data URIs (avoiding SVG `<defs>` ID conflicts while remaining 100% offline).

## 3. Standard Verification Commands
- `node scripts/build.mjs` (`14` modules -> single `index.html`)
- `node scripts/package-portal.mjs` (`dist/web/` 5-file PWA/portal bundle)
- `node --check scripts/relay-server.mjs`
- `node --test tests/unit/*.test.mjs` (`31` tests covering geometry, persistence, portal SDKs, replay, P2P, weapons, cards, synergies, AI, bosses, arenas, and all modes)
- `python -m pytest tests/e2e -v` (`7` Chromium Playwright tests including `file://`, mobile viewports, Card Draft, 2P, Trials, Training, Portals/Reactor, Codex/Sliders, Killcam Replay, and 2-tab BroadcastChannel P2P)
