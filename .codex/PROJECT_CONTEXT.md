# .codex/PROJECT_CONTEXT.md — Live Engineering & Handoff Memory

**Last Updated:** 2026-11-13
**Current Milestone:** Stage 1 (Docs/Git/Plan) -> Transitioning immediately into Faz 2 (Modular `src/` + `60 Hz` Fixed Timestep + Build & Automated Tests) and Faz 3/4 core upgrades.

## 1. Verified Baseline State
- **Git Repo:** Initialized in `c:\Users\gokha\OneDrive\Desktop\Oyun` (`main`).
- **Pre-refactor Baseline Backup:** Preserved in session scratch (`index.phase1.html`, `156,120` bytes) and committed on `main` shortly before modular refactor.
- **Verified Environment Tools:**
  - `Node v24.14.1` (`node --test` built-in test runner ready)
  - `npm 11.11.0`, `typescript@6.0.3`, `tsx@4.22.4`
  - `Python 3.14.3` with `pytest 9.0.3` & `playwright 1.60.0` (Chromium binary present at `C:\Users\gokha\AppData\Local\ms-playwright\chromium-1223\chrome-win64\chrome.exe`)
  - **Environment Constraint:** `npx playwright` failed with `ECONNRESET` against `registry.npmjs.org`; therefore use Python Playwright + Node stdlib for zero-network builds and tests.

## 2. Active Decisions
- **Architecture:** Modular ESM under `src/` compiled by zero-dependency `scripts/build.mjs` into standalone single-file `index.html` (`file://` compatible, `<500 KB`).
- **Visual System:** OKLCH-calibrated dark tactical palette in `DESIGN.md`; offline-safe system font fallback without external requests blocking portal sandboxes; `prefers-reduced-motion` compliant.
- **Game Progression:** Preserve 1-button skill core; layer *ROUNDS*-style loser-first Overdrive Card Draft mode, 3 new distinct weapons, 5-stage Arcade Ladder + Boss, Dual Gamepad API, and Achievements/Cosmetics.

## 3. Verification Queue
- Baseline Faz 1 commit on `main`.
- Modular `src/` refactor + `scripts/build.mjs` + `node:test` physics/AI unit suite + Python Playwright E2E suite (desktop + `390x844` mobile emulation).
- Iterative implementation & full verification of Faz 2 -> Faz 3 -> Faz 4 milestones.
