# .codex/PROJECT_CONTEXT.md — Live Engineering & Handoff Memory

**Last Updated:** 2026-11-13
**Current Milestone:** Faz 2 -> Faz 5 Completed & Hardened. Modular `src/` build, 8 weapons, Card Draft, Arcade + Survival modes, Web Audio compressor, Dual Gamepad, Portal Adapter, and automated Unit + E2E QA suite.

## 1. Verified Architecture & Constraints
- **Repository:** `c:\Users\gokha\OneDrive\Desktop\Oyun` (`main`).
- **Modular Source -> Single-File Output:** `src/` modules compiled cleanly by `scripts/build.mjs` (`12` modules -> single standalone `<500 KB` `index.html`, zero external network requests, `file://` CORS-free).
- **Simulation / Render Split:** `src/core/*` (`constants.mjs`, `geometry.mjs`, `persistence.mjs`, `entities.mjs`, `ai.mjs`, `simulation.mjs`) contains zero DOM/Canvas/Audio globals and executes headlessly in Node.
- **Game Modes (`DEFAULT_CONFIG.mode`):** `'AI'`, `'PVP'`, `'ARCADE'`, `'SURVIVAL'`.
- **Portal Adapter:** `src/platform/portalAdapter.mjs` safely hooks `PokiSDK` and `CrazyGames.SDK.game` (`gameplayStart`, `gameplayStop`, `happyTime`) with zero-error no-op locally.

## 2. Hardened Failure Shields (Symptom -> Cause -> Fix)
- **Same-Frame Double Kill / Mis-Attributed Draft (`simulation.mjs`):** `damageOrKillGun` did not check `gameState === 'PLAYING'`; two rockets or split shots colliding in one tick could score both sides. Fixed via top-level `if (this.gameState !== 'PLAYING') return;` + loop guards in `checkCollisions()` and `shootGun()`.
- **Burst Gun Reload Overlap & Wall-Flip Bug (`simulation.mjs`):** `shootGun` immediately began reload on trigger pull #1 and wall/obstacle hits flipped `facing` mid-burst. Fixed via deferred `BURST` ammo consumption upon burst completion, `pendingBurstCrit`, and facing lock while `burstShotsRemaining > 0`.
- **Rocket Direct Kill Skipping Blast & Unoccluded Blast (`simulation.mjs`):** Direct lethal Rocket hit skipped `triggerBlastWave`, and explosions went through solid `BUMPER` walls. Fixed by checking `isBlastBlockedByBumper`, always emitting two-zone `BLAST_DETONATION` + crate shatter on direct hit (`skipDirectTarget = true`), and fair self-splash shield-break inside `< 40%` blast radius.
- **One-Chamber + Drum Mag Dead Pick & Card Clutter (`ai.mjs`, `domController.mjs`):** `drawRandomCards` offered `DRUM_MAG` during `ONE_CHAMBER` and allowed unique passive fallbacks. Fixed via `mutatorId` filtering, `UNIQUE_CARD_IDS` deduplication, and `cards-row` 3-chip + `+N` cap.
- **Mobile UI Clip & Tap-Highlight Blue Box (`styles/main.css`):** Tall modal scrolled action footer off-screen on `390×844`, gradient text and WebKit tap highlight artifacted on touch. Fixed via `viewport-fit=cover`, flex-column `.menu-card` with sticky `.modal-actions`, solid `#f8fafc` + SVG emblem title, and `-webkit-tap-highlight-color: transparent`.
- **Node Offline PlayWright (`npx` `ECONNRESET`):** Run browser E2E via Python Playwright (`python -m pytest tests/e2e -v`) and unit tests via Node built-in runner (`node --test tests/unit/*.test.mjs`).

## 3. Standard Verification Commands
- `node scripts/build.mjs`
- `node --test tests/unit/*.test.mjs`
- `python -m pytest tests/e2e -v`
