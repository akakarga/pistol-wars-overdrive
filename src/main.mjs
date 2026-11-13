import { FIXED_DT_MS, MAX_FRAME_MS, SUDDEN_DEATH_START_MS } from './core/constants.mjs';
import { loadPersistedState, savePersistedState } from './core/persistence.mjs';
import { GameSimulation } from './core/simulation.mjs';
import { createPortalAdapter } from './platform/portalAdapter.mjs';
import { SoundEngine } from './audio/soundEngine.mjs';
import { InputManager } from './input/inputManager.mjs';
import { ReplayRecorder } from './render/replayRecorder.mjs';
import { GameRenderer } from './render/renderer.mjs';
import { P2PSession } from './network/p2pSession.mjs';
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
    renderer.setTheme(persistentState.selectedTheme, persistentState.p2Theme || 'CLASSIC');
    renderer.setAccessibility(persistentState.reduceMotion, persistentState.colorblindMode);
    renderer.setLanguage(persistentState.lang);

    let simRef = null;
    const audio = new SoundEngine(() => {
        if (!simRef) return { gameState: 'READY', isMatchPoint: false, isBoss: false, isSuddenDeath: false };
        const winScore = simRef.getEffectiveWinScore();
        const isMatchPoint = simRef.config.mode !== 'SURVIVAL' &&
            simRef.config.mode !== 'TRAINING' &&
            (simRef.blueScore === winScore - 1 || simRef.redScore === winScore - 1);
        const sdStart = simRef.getEffectiveMutator() === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
        return {
            gameState: simRef.gameState,
            isMatchPoint,
            isBoss: simRef.isBossEncounter(),
            isSuddenDeath: simRef.config.mode !== 'TRAINING' && simRef.roundElapsedMs >= sdStart
        };
    });
    audio.sfxEnabled = persistentState.sfxEnabled;
    audio.musicEnabled = persistentState.musicEnabled;
    audio.sfxVolume = persistentState.sfxVolume ?? 0.85;
    audio.musicVolume = persistentState.musicVolume ?? 0.70;

    portal.initSdk({
        onPlatformMute: (muted) => audio.setPlatformMuted(muted)
    });

    const persistAll = () => {
        persistentState.config = { ...simRef.config };
        persistentState.careerStats = { ...simRef.careerStats };
        persistentState.achievements = [...simRef.achievements];
        savePersistedState(storage, persistentState);
    };

    const sim = new GameSimulation({
        config: persistentState.config,
        lang: persistentState.lang,
        careerStats: persistentState.careerStats,
        achievements: persistentState.achievements,
        onPersist: persistAll
    });
    simRef = sim;

    const replay = new ReplayRecorder(110);
    let isKillcamPlaying = false;
    let isAdBreakActive = false;
    let netSyncCounter = 0;

    let ui = null;
    let lastPortalPlaying = false;
    let localRematchVoted = false;
    let remoteRematchVoted = false;

    const p2p = new P2PSession({
        lang: persistentState.lang,
        onStatus: (statusObj) => {
            ui?.updateP2pStatus(statusObj);
        },
        onMessage: (msg) => {
            if (!msg) return;
            if (p2p.role === 'HOST') {
                if (msg.t === 'HELLO') {
                    localRematchVoted = false;
                    remoteRematchVoted = false;
                    sim.config.mode = 'P2P';
                    replay.clear();
                    sim.restartMatch(true);
                    flushEvents();
                    p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                } else if (msg.t === 'INPUT_FIRE') {
                    sim.queueShotInput(false);
                    flushEvents();
                } else if (msg.t === 'DRAFT_PICK' && sim.gameState === 'CARD_DRAFT' && sim.pendingCardDraft?.recipientSide === 'red') {
                    sim.pickDraftCard(msg.index);
                    flushEvents();
                    p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                } else if (msg.t === 'DRAFT_REROLL' && sim.gameState === 'CARD_DRAFT' && sim.pendingCardDraft?.recipientSide === 'red') {
                    if (sim.rerollDraftCards()) {
                        flushEvents();
                        p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                    }
                } else if (msg.t === 'REMATCH_VOTE' && sim.gameState === 'GAMEOVER') {
                    remoteRematchVoted = true;
                    ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
                    if (localRematchVoted && remoteRematchVoted) {
                        localRematchVoted = false;
                        remoteRematchVoted = false;
                        sim.triggerRematch({ randomArena: Boolean(msg.randomArena) });
                        ui?.triggerSplitGuide();
                        flushEvents();
                        p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                    }
                }
            } else if (p2p.role === 'GUEST') {
                if (msg.t === 'STATE' && msg.snap) {
                    const prevState = sim.gameState;
                    sim.config.mode = 'P2P';
                    document.getElementById('menuModal')?.classList.add('hidden');
                    if (prevState === 'GAMEOVER' && msg.snap.gameState !== 'GAMEOVER') {
                        localRematchVoted = false;
                        remoteRematchVoted = false;
                        document.getElementById('gameOverModal')?.classList.add('hidden');
                    }
                    if (prevState === 'CARD_DRAFT' && msg.snap.gameState !== 'CARD_DRAFT') {
                        document.getElementById('cardDraftModal')?.classList.add('hidden');
                    }
                    sim.queueNetworkSnapshot(msg.snap);
                    ui?.updateHudLabels();
                    ui?.updateScoreBoard();
                } else if (msg.t === 'EVENTS' && Array.isArray(msg.events)) {
                    syncPortalState(msg.events);
                    ui?.processEvents(msg.events);
                } else if (msg.t === 'REMATCH_STATE') {
                    remoteRematchVoted = Boolean(msg.hostVoted);
                    ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
                }
            }
        }
    });

    const stopKillcam = () => {
        if (!isKillcamPlaying) return;
        isKillcamPlaying = false;
        replay.stop();
        document.getElementById('gameOverModal')?.classList.remove('hidden');
    };

    const startKillcam = () => {
        if (!replay.hasReplay()) return;
        document.getElementById('gameOverModal')?.classList.add('hidden');
        isKillcamPlaying = replay.startPlayback(() => {
            isKillcamPlaying = false;
            document.getElementById('gameOverModal')?.classList.remove('hidden');
        });
    };

    const runCommercialBreakIfHosted = async () => {
        if (!portal.canRequestAd()) return;
        isAdBreakActive = true;
        await portal.requestCommercialBreak({
            onAdStart: () => {
                isAdBreakActive = true;
                audio.setAdMuted(true);
            },
            onAdEnd: () => {
                audio.setAdMuted(false);
                isAdBreakActive = false;
            }
        });
        audio.setAdMuted(false);
        isAdBreakActive = false;
    };

    const syncPortalState = (events) => {
        const activeNow = (sim.gameState === 'PLAYING' || sim.gameState === 'ROUND_OVER') && !isAdBreakActive;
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
                if (sim.currentRound === 1 && sim.roundElapsedMs === 0) {
                    replay.clear();
                }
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
            if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                p2p.send({ t: 'EVENTS', events: evs });
            }
        } else {
            syncPortalState([]);
        }
    };

    const requestP2pRematch = (randomArena = false) => {
        if (sim.config.mode !== 'P2P' || !p2p.connected) return false;
        if (p2p.role === 'HOST') {
            localRematchVoted = true;
            if (remoteRematchVoted) {
                localRematchVoted = false;
                remoteRematchVoted = false;
                sim.triggerRematch({ randomArena });
                ui?.triggerSplitGuide();
                flushEvents();
                p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
            } else {
                p2p.send({ t: 'REMATCH_STATE', hostVoted: true });
                ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
            }
            return true;
        }
        if (p2p.role === 'GUEST') {
            localRematchVoted = true;
            p2p.send({ t: 'REMATCH_VOTE', randomArena });
            ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
            return true;
        }
        return false;
    };

    const inputManager = new InputManager({
        canvas,
        presetId: persistentState.controlPreset || 'DEFAULT',
        onUserGesture: () => audio.init(),
        onKeyStateChange: (keyState) => ui?.updateKeyTestStatus(keyState),
        onAction: (action) => {
            if (isAdBreakActive) return;

            if (isKillcamPlaying) {
                if (!action.isRepeat && (action.type === 'POINTER_FIRE' || action.type === 'KEY_FIRE' || action.type === 'TOGGLE_MENU' || action.type === 'MENU_BACK' || action.type === 'GAMEPAD_FIRE')) {
                    if (action.prevent) action.prevent();
                    stopKillcam();
                }
                return;
            }

            if ((action.type === 'KEY_FIRE' || action.type === 'KEY_UP' || action.type === 'DRAFT_REROLL') && !action.isEditableTarget && sim.gameState !== 'MENU') {
                if (action.prevent) action.prevent();
            }

            if (action.type === 'KEY_UP' || action.isRepeat) {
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
                    if (sim.config.mode === 'P2P') {
                        if (p2p.role === 'GUEST') {
                            if (sim.pendingCardDraft?.recipientSide === 'red') {
                                p2p.send({ t: 'DRAFT_PICK', index: action.index });
                            }
                            return;
                        }
                        if (p2p.role === 'HOST' && sim.pendingCardDraft?.recipientSide !== 'blue') {
                            return;
                        }
                    }
                    sim.pickDraftCard(action.index);
                    flushEvents();
                    if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                        p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                    }
                }
                return;
            }
            if (action.type === 'DRAFT_REROLL') {
                if (sim.gameState === 'CARD_DRAFT') {
                    audio.init();
                    if (sim.config.mode === 'P2P') {
                        if (p2p.role === 'GUEST') {
                            if (sim.pendingCardDraft?.recipientSide === 'red') {
                                p2p.send({ t: 'DRAFT_REROLL' });
                            }
                            return;
                        }
                        if (p2p.role === 'HOST' && sim.pendingCardDraft?.recipientSide !== 'blue') {
                            return;
                        }
                    }
                    if (sim.rerollDraftCards()) {
                        flushEvents();
                        if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                            p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                        }
                    }
                }
                return;
            }
            if (action.type === 'POINTER_FIRE') {
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    if (sim.gameState === 'PLAYING') {
                        audio.init();
                        p2p.send({ t: 'INPUT_FIRE' });
                    }
                    return;
                }
                if (sim.gameState === 'READY') {
                    audio.init();
                    sim.startFromReady();
                    ui?.triggerSplitGuide();
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                audio.init();
                if (sim.config.mode === 'PVP') {
                    if (action.isRightClick || action.clientX > action.viewW / 2) {
                        sim.queueShotInput(false);
                    } else {
                        sim.queueShotInput(true);
                    }
                } else {
                    sim.queueShotInput(true);
                }
                flushEvents();
                return;
            }
            if (action.type === 'KEY_FIRE' || action.type === 'GAMEPAD_FIRE') {
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    if (sim.gameState === 'PLAYING') {
                        audio.init();
                        p2p.send({ t: 'INPUT_FIRE' });
                    } else if (sim.gameState === 'GAMEOVER' && (action.code === 'Space' || action.code === 'Enter' || action.code === 'NumpadEnter' || action.type === 'GAMEPAD_FIRE')) {
                        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                        if (nowMs - (ui?.lastGameOverAtMs || 0) >= 650 && !document.activeElement?.closest?.('#gameOverModal button')) {
                            audio.init();
                            requestP2pRematch(false);
                        }
                    }
                    return;
                }
                if (sim.gameState === 'GAMEOVER' && (action.code === 'Space' || action.code === 'Enter' || action.code === 'NumpadEnter' || action.type === 'GAMEPAD_FIRE')) {
                    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    if (nowMs - (ui?.lastGameOverAtMs || 0) < 650) return;
                    if (document.activeElement?.closest?.('#gameOverModal button')) return;
                    audio.init();
                    if (sim.config.mode === 'P2P' && p2p.connected) {
                        requestP2pRematch(false);
                        return;
                    }
                    const keepStage = sim.config.mode === 'ARCADE';
                    const keepTrial = sim.config.mode === 'TRIALS';
                    const keepDaily = sim.config.mode === 'DAILY';
                    const keepBossRush = sim.config.mode === 'BOSS_RUSH';
                    sim.restartMatch(true, {
                        keepArcadeStage: keepStage,
                        arcadeStageIndex: sim.arcadeStageIndex,
                        keepTrialStage: keepTrial,
                        trialIndex: sim.trialIndex,
                        keepDailyStage: keepDaily,
                        dailyStageIndex: sim.dailyStageIndex,
                        keepBossRushStage: keepBossRush,
                        bossRushIndex: sim.bossRushIndex
                    });
                    ui?.triggerSplitGuide();
                    flushEvents();
                    return;
                }
                if (sim.gameState === 'READY') {
                    audio.init();
                    sim.startFromReady();
                    ui?.triggerSplitGuide();
                    const isP2Key = action.side === 'P2' && sim.config.mode === 'PVP';
                    if (!(sim.config.mode === 'P2P' && action.side === 'P2')) {
                        sim.queueShotInput(!isP2Key);
                    }
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                audio.init();
                if (action.side === 'P2' && sim.config.mode === 'PVP') {
                    sim.queueShotInput(false);
                } else if (!(sim.config.mode === 'P2P' && action.side === 'P2')) {
                    sim.queueShotInput(true);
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
        onSaveState: persistAll,
        replayRecorder: replay,
        portal,
        p2p,
        onPlayKillcam: startKillcam,
        onCommercialBreak: runCommercialBreakIfHosted,
        onRequestP2pRematch: requestP2pRematch,
        onStartP2pHost: ({ transport, roomCode, url }) => {
            localRematchVoted = false;
            remoteRematchVoted = false;
            sim.config.mode = 'P2P';
            replay.clear();
            if (transport === 'WS') {
                p2p.connectWebSocket({ url, roomCode, role: 'HOST' });
            } else {
                p2p.openBroadcastRoom(roomCode, 'HOST');
            }
            sim.restartMatch(false);
            flushEvents();
        },
        onJoinP2pGuest: ({ transport, roomCode, url }) => {
            localRematchVoted = false;
            remoteRematchVoted = false;
            sim.config.mode = 'P2P';
            if (transport === 'WS') {
                p2p.connectWebSocket({ url, roomCode, role: 'GUEST' });
            } else {
                p2p.openBroadcastRoom(roomCode, 'GUEST');
            }
        }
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

        if (isAdBreakActive) {
            accumulatorMs = 0;
            requestAnimationFrame(frame);
            return;
        }

        if (isKillcamPlaying) {
            const replayView = replay.stepPlayback(frameGap);
            if (replayView) {
                renderer.stepFx(Math.min(40, frameGap), 0.45, false);
                renderer.render(replayView, { isReplay: true });
            } else {
                renderer.render(sim);
            }
            requestAnimationFrame(frame);
            return;
        }

        const isRemoteGuest = sim.config.mode === 'P2P' && p2p.role === 'GUEST';
        if (!isRemoteGuest && (sim.gameState === 'PLAYING' || sim.gameState === 'ROUND_OVER')) {
            accumulatorMs += frameGap;
            let steps = 0;
            while (accumulatorMs >= FIXED_DT_MS && steps < 6) {
                sim.stepFixed(FIXED_DT_MS);
                if (sim.gameState === 'PLAYING' || (sim.gameState === 'ROUND_OVER' && sim.roundEndCountdownMs > 850)) {
                    replay.record(sim);
                }
                accumulatorMs -= FIXED_DT_MS;
                steps++;
                if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                    netSyncCounter++;
                    if (netSyncCounter % 2 === 0) {
                        p2p.send({ t: 'STATE', snap: sim.getSnapshot() });
                    }
                }
            }
        } else {
            accumulatorMs = 0;
            if (isRemoteGuest) {
                sim.interpolateNetworkState(Math.min(0.45, Math.max(0.14, frameGap / 32)));
            }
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
