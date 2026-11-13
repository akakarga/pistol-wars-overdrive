import { FIXED_DT_MS, MAX_FRAME_MS } from './core/constants.mjs';
import { loadPersistedState, savePersistedState } from './core/persistence.mjs';
import { GameSimulation } from './core/simulation.mjs';
import { createPortalAdapter } from './platform/portalAdapter.mjs';
import { SoundEngine } from './audio/soundEngine.mjs';
import { InputManager } from './input/inputManager.mjs';
import { GameRenderer } from './render/renderer.mjs';
import { DomController } from './ui/domController.mjs';

export function installRoundRectPolyfill() {
    if (typeof CanvasRenderingContext2D === 'undefined') return;
    if (!CanvasRenderingContext2D.prototype.roundRect) {
        CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
            const radius = Math.min(r, w / 2, h / 2);
            this.beginPath();
            this.moveTo(x + radius, y);
            this.arcTo(x + w, y, x + w, y + h, radius);
            this.arcTo(x + w, y + h, x, y + h, radius);
            this.arcTo(x, y + h, x, y, radius);
            this.arcTo(x, y, x + w, y, radius);
            this.closePath();
            return this;
        };
    }
}

export function bootGame() {
    installRoundRectPolyfill();

    const storage = typeof window !== 'undefined' ? window.localStorage : null;
    const persistentState = loadPersistedState(storage);
    const portal = createPortalAdapter();

    // Respect OS prefers-reduced-motion if no explicit toggle was saved yet
    const motionQuery = typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    if (motionQuery && motionQuery.matches && persistentState.reduceMotion === false) {
        const hasV2 = storage && storage.getItem('pistol_wars_overdrive_v2');
        if (!hasV2) {
            persistentState.reduceMotion = true;
        }
    }

    const canvas = document.getElementById('gameCanvas');
    const renderer = new GameRenderer(canvas);
    renderer.setTheme(persistentState.selectedTheme);
    renderer.setAccessibility(persistentState.reduceMotion);

    let simRef = null;
    const audio = new SoundEngine(() => {
        if (!simRef) return { gameState: 'READY', isMatchPoint: false, isBoss: false };
        const winScore = simRef.getEffectiveWinScore();
        const isMatchPoint = simRef.config.mode !== 'SURVIVAL' &&
            (simRef.blueScore === winScore - 1 || simRef.redScore === winScore - 1);
        return { gameState: simRef.gameState, isMatchPoint, isBoss: simRef.isBossEncounter() };
    });
    audio.sfxEnabled = persistentState.sfxEnabled;
    audio.musicEnabled = persistentState.musicEnabled;

    const persistAll = () => {
        persistentState.config = { ...simRef.config };
        persistentState.careerStats = { ...simRef.careerStats };
        persistentState.achievements = [...simRef.achievements];
        savePersistedState(storage, persistentState);
    };

    const sim = new GameSimulation({
        config: persistentState.config,
        careerStats: persistentState.careerStats,
        achievements: persistentState.achievements,
        onPersist: persistAll
    });
    simRef = sim;

    let ui = null;
    let lastPortalPlaying = false;
    const syncPortalState = (events) => {
        const activeNow = sim.gameState === 'PLAYING' || sim.gameState === 'ROUND_OVER';
        if (activeNow && !lastPortalPlaying) {
            portal.gameplayStart();
        } else if (!activeNow && lastPortalPlaying) {
            portal.gameplayStop();
        }
        lastPortalPlaying = activeNow;

        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type === 'RESET_VISUALS') {
                audio.resetBeat();
            } else if (ev.type === 'GAME_OVER' && ev.summary?.blueWon) {
                portal.happyTime();
            }
        }
    };

    const flushEvents = () => {
        const evs = sim.consumeEvents();
        if (evs.length > 0) {
            syncPortalState(evs);
            if (ui) ui.processEvents(evs);
        } else {
            syncPortalState([]);
        }
    };

    const inputManager = new InputManager({
        canvas,
        onUserGesture: () => audio.init(),
        onAction: (action) => {
            if (action.type === 'CHECK_REPEAT_PREVENT') {
                if (sim.gameState !== 'MENU' && action.prevent) action.prevent();
                return;
            }
            if (action.type === 'TOGGLE_MENU') {
                if (sim.gameState === 'MENU') ui.closePauseMenu();
                else ui.openPauseMenu();
                syncPortalState([]);
                return;
            }
            if (action.type === 'MENU_BACK') {
                if (sim.gameState === 'MENU') {
                    ui.closePauseMenu();
                    syncPortalState([]);
                }
                return;
            }
            if (action.type === 'SELECT_CARD') {
                if (sim.gameState === 'CARD_DRAFT') {
                    if (action.prevent) action.prevent();
                    audio.init();
                    sim.pickDraftCard(action.index);
                    flushEvents();
                }
                return;
            }
            if (action.type === 'POINTER_FIRE') {
                if (sim.gameState === 'READY') {
                    audio.init();
                    sim.startFromReady();
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                audio.init();
                if (sim.config.mode === 'PVP') {
                    if (action.isRightClick || action.clientX > action.viewW / 2) {
                        sim.shootGun(false);
                    } else {
                        sim.shootGun(true);
                    }
                } else {
                    sim.shootGun(true);
                }
                flushEvents();
                return;
            }
            if (action.type === 'KEY_FIRE' || action.type === 'GAMEPAD_FIRE') {
                if (sim.gameState === 'GAMEOVER' && (action.code === 'Space' || action.code === 'Enter' || action.type === 'GAMEPAD_FIRE')) {
                    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    if (nowMs - (ui?.lastGameOverAtMs || 0) < 650) return;
                    if (action.prevent) action.prevent();
                    audio.init();
                    const keepStage = sim.config.mode === 'ARCADE';
                    sim.restartMatch(true, { keepArcadeStage: keepStage, arcadeStageIndex: sim.arcadeStageIndex });
                    flushEvents();
                    return;
                }
                if (sim.gameState === 'READY') {
                    if (action.prevent) action.prevent();
                    audio.init();
                    sim.startFromReady();
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                if (action.prevent) action.prevent();
                audio.init();
                if (action.side === 'P2' && sim.config.mode === 'PVP') {
                    sim.shootGun(false);
                } else {
                    sim.shootGun(true);
                }
                flushEvents();
            }
        }
    });

    ui = new DomController({
        sim,
        audio,
        renderer,
        inputManager,
        persistentState,
        onSaveState: persistAll
    });

    if (motionQuery && typeof motionQuery.addEventListener === 'function') {
        motionQuery.addEventListener('change', (ev) => {
            persistentState.reduceMotion = Boolean(ev.matches);
            ui.syncReduceMotionButton();
            persistAll();
        });
    }

    inputManager.attach();
    window.addEventListener('resize', () => renderer.resize());

    // Initial READY event flush
    flushEvents();
    portal.notifyLoadingFinished();

    let lastTime = performance.now();
    let accumulatorMs = 0;

    function frame(now) {
        const frameGap = Math.min(MAX_FRAME_MS, Math.max(0, now - lastTime));
        lastTime = now;

        inputManager.pollGamepads();

        if (sim.gameState === 'PLAYING' || sim.gameState === 'ROUND_OVER') {
            accumulatorMs += frameGap;
            let steps = 0;
            while (accumulatorMs >= FIXED_DT_MS && steps < 6) {
                sim.stepFixed(FIXED_DT_MS);
                accumulatorMs -= FIXED_DT_MS;
                steps++;
            }
        } else {
            accumulatorMs = 0;
        }

        flushEvents();
        renderer.stepFx(Math.min(40, frameGap), sim.timeScale, sim.hitStopTimer > 0);
        renderer.render(sim);

        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
    bootGame();
}
