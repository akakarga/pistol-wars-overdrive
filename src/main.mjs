import { FIXED_DT_MS, MAX_FRAME_MS, SUDDEN_DEATH_START_MS, WEAPON_KEYS } from './core/constants.mjs';
import { decideAiAction, decideAiHold } from './core/ai.mjs';
import { parseMatchShareParams } from './core/modes.mjs';
import { loadPersistedState, savePersistedState } from './core/persistence.mjs';
import { GameSimulation } from './core/simulation.mjs';
import { createPortalAdapter } from './platform/portalAdapter.mjs';
import { SoundEngine } from './audio/soundEngine.mjs';
import { InputManager } from './input/inputManager.mjs';
import { ReplayRecorder } from './render/replayRecorder.mjs';
import { GameRenderer } from './render/renderer.mjs';
import { renderMatchShareCardBlob } from './render/shareCard.mjs';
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
    const glCanvas = document.getElementById('glPostCanvas');
    const renderer = new GameRenderer(canvas, glCanvas, {
        gfxMode: persistentState.gfxMode || 'ULTRA',
        reduceMotion: persistentState.reduceMotion
    });
    renderer.setTheme(persistentState.selectedTheme, persistentState.p2Theme || 'CLASSIC');
    renderer.setReticleStyle(persistentState.selectedReticle || 'CLASSIC');
    renderer.setAccessibility(persistentState.reduceMotion, persistentState.colorblindMode);
    renderer.setGfxMode(persistentState.gfxMode || 'ULTRA');
    renderer.setLanguage(persistentState.lang);
    renderer.setWeaponKills(persistentState.careerStats?.weaponKills);

    let simRef = null;
    let wasInAttract = false;
    let guestAwaitingInitialSync = false;
    const audio = new SoundEngine(() => {
        if (!simRef) return { gameState: 'READY', isMatchPoint: false, isBoss: false, isSuddenDeath: false, isArenaSurge: false };
        const winScore = simRef.getEffectiveWinScore();
        const isMatchPoint = simRef.config.mode !== 'SURVIVAL' &&
            simRef.config.mode !== 'TRAINING' &&
            (simRef.blueScore === winScore - 1 || simRef.redScore === winScore - 1);
        const fastTiming = simRef.getEffectiveMutator() === 'FAST_SUDDEN' || Boolean(simRef.hasBossHeatMod?.('FAST_SURGE'));
        const sdStart = fastTiming ? 10000 : SUDDEN_DEATH_START_MS;
        return {
            gameState: simRef.gameState,
            isReplay: Boolean(isKillcamPlaying),
            arena: simRef.getEffectiveArena(),
            isMatchPoint,
            isBoss: simRef.isBossEncounter(),
            bossPhase: simRef.redGun?.bossPhase || 1,
            isSuddenDeath: simRef.config.mode !== 'TRAINING' && simRef.roundElapsedMs >= sdStart,
            isArenaSurge: Boolean(simRef.arenaSurgeTriggered)
        };
    });
    audio.sfxEnabled = persistentState.sfxEnabled;
    audio.musicEnabled = persistentState.musicEnabled;
    audio.sfxVolume = persistentState.sfxVolume ?? 0.85;
    audio.musicVolume = persistentState.musicVolume ?? 0.70;
    renderer.onShellClink = (x) => {
        if (!simRef || simRef.gameState === 'MENU' || wasInAttract) return;
        audio.handleEvents([{ type: 'SFX', name: 'SHELL_CLINK', x }]);
    };

    portal.initSdk({
        onPlatformMute: (muted) => audio.setPlatformMuted(muted)
    });

    const persistAll = () => {
        persistentState.config = { ...simRef.config };
        persistentState.careerStats = { ...simRef.careerStats };
        persistentState.achievements = [...simRef.achievements];
        persistentState.matchHistory = Array.isArray(simRef.matchHistory) ? [...simRef.matchHistory] : [];
        renderer.setWeaponKills(persistentState.careerStats?.weaponKills);
        savePersistedState(storage, persistentState);
    };

    const rawSearch = typeof window !== 'undefined' && window.location ? (window.location.search || '') : '';
    const rawHash = typeof window !== 'undefined' && window.location ? (window.location.hash || '') : '';
    const searchParsed = parseMatchShareParams(rawSearch);
    const hashParsed = parseMatchShareParams(rawHash);
    const initialShare = {
        configPatch: { ...searchParsed.configPatch, ...hashParsed.configPatch },
        hasConfigParams: searchParsed.hasConfigParams || hashParsed.hasConfigParams,
        roomCode: hashParsed.roomCode || searchParsed.roomCode,
        offerCode: hashParsed.offerCode || searchParsed.offerCode,
        matchSeed: hashParsed.matchSeed || searchParsed.matchSeed,
        tournamentSize: hashParsed.tournamentSize || searchParsed.tournamentSize,
        tournamentPlayersRaw: hashParsed.tournamentPlayersRaw || searchParsed.tournamentPlayersRaw,
        tournamentCupFormat: hashParsed.tournamentCupFormat || searchParsed.tournamentCupFormat
    };
    const bootConfig = {
        ...persistentState.config,
        ...initialShare.configPatch
    };

    const sim = new GameSimulation({
        config: bootConfig,
        matchSeed: initialShare.matchSeed,
        tournamentSize: initialShare.tournamentSize || 4,
        tournamentPlayersRaw: initialShare.tournamentPlayersRaw || '',
        tournamentCupFormat: initialShare.tournamentCupFormat || 'COUCH_2P',
        lang: persistentState.lang,
        careerStats: persistentState.careerStats,
        achievements: persistentState.achievements,
        matchHistory: persistentState.matchHistory,
        onPersist: persistAll
    });
    simRef = sim;

    // Isolated live AI-vs-AI Attract Mode simulation rendered behind #menuModal
    const attractSim = new GameSimulation({
        config: {
            mode: 'AI',
            ruleMode: 'CLASSIC',
            aiDifficulty: 'SMART',
            arena: bootConfig.arena || 'CYBER',
            weaponMode: bootConfig.weaponMode || 'DYNAMIC',
            p2WeaponMode: bootConfig.p2WeaponMode || 'SAME',
            mutator: bootConfig.mutator || 'NONE',
            winScore: 9,
            customRules: bootConfig.customRules
        },
        lang: persistentState.lang,
        onPersist: () => {}
    });
    let attractBaseSig = '';
    let attractConfigSig = '';
    let attractBlueDecisionTimer = 0;

    const syncAttractPreview = (draftCfg = null) => {
        const src = draftCfg || ui?.menuDraft || sim.config;
        const arena = src.arena || 'CYBER';
        const wMode = src.weaponMode || 'DYNAMIC';
        const p2W = src.p2WeaponMode || 'SAME';
        const mut = src.mutator || 'NONE';
        const cr = src.customRules || {};
        const baseSig = `${arena}|${wMode}|${p2W}|${mut}`;
        const fullSig = `${baseSig}|${cr.gravityScale ?? 1}|${cr.bulletSpeedScale ?? 1}|${cr.extraBounces ?? 0}|${cr.startShield ? 1 : 0}`;
        if (fullSig === attractConfigSig) return;
        const onlyCustomChanged = attractBaseSig !== '' && baseSig === attractBaseSig;
        attractBaseSig = baseSig;
        attractConfigSig = fullSig;
        attractSim.config.arena = arena;
        attractSim.config.weaponMode = wMode;
        attractSim.config.p2WeaponMode = p2W;
        attractSim.config.mutator = mut;
        attractSim.config.customRules = {
            gravityScale: cr.gravityScale ?? 1,
            bulletSpeedScale: cr.bulletSpeedScale ?? 1,
            extraBounces: cr.extraBounces ?? 0,
            startShield: Boolean(cr.startShield)
        };
        if (onlyCustomChanged) {
            if (attractSim.config.customRules.startShield) {
                if (attractSim.blueGun) attractSim.blueGun.hasShield = true;
                if (attractSim.redGun) attractSim.redGun.hasShield = true;
            }
            return;
        }
        attractSim.restartMatch(true);
        attractSim.blueGun.spawnProtectTimer = 0;
        attractSim.redGun.spawnProtectTimer = 0;
        attractSim.consumeEvents();
        if (sim.gameState === 'MENU') {
            renderer.resetVisuals?.(attractSim.getEffectiveArena());
        }
    };

    const downloadShareCardPng = async (payload) => {
        const blob = await renderMatchShareCardBlob(payload);
        if (!blob) return { ok: false };
        const ok = triggerBlobDownload(blob, `pistol-wars-card-${Date.now()}.png`);
        return { ok };
    };

    const replay = new ReplayRecorder(110);
    let isKillcamPlaying = false;
    let isExportingKillcam = false;
    let killcamAbortFn = null;
    let isAdBreakActive = false;
    let netSyncCounter = 0;
    let p2pNetSeq = 0;
    let lastSentP2pState = null;

    const sendHostState = (reliable = false) => {
        if (!p2p.connected || p2p.role !== 'HOST') return;
        lastSentP2pState = sim.gameState;
        p2p.send({ t: 'STATE', snap: sim.getNetworkSnapshot(++p2pNetSeq), reliable: Boolean(reliable) });
    };

    let ui = null;
    let lastPortalPlaying = false;
    let localRematchVoted = false;
    let remoteRematchVoted = false;
    let localRematchRandomArena = false;
    let remoteRematchRandomArena = false;
    let recordedHitStopFrame = false;

    let lastGuestRoundState = 'READY';
    const p2p = new P2PSession({
        lang: persistentState.lang,
        onStatus: (statusObj) => {
            ui?.updateP2pStatus(statusObj);
            if ((statusObj?.state === 'DISCONNECTED' || statusObj?.state === 'CLOSED' || statusObj?.state === 'ERROR') && sim.config.mode === 'P2P') {
                ui?.setRemotePaused?.(false);
                if (sim.gameState === 'GAMEOVER') {
                    ui?.updateP2pRematchStatus?.({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
                }
            }
        },
        onMessage: (msg) => {
            if (!msg) return;
            if (p2p.role === 'HOST') {
                if (msg.t === 'HELLO') {
                    if (sim.config.mode === 'P2P' && sim.gameState === 'PLAYING' && sim.roundElapsedMs > 1200) {
                        sendHostState(true);
                        return;
                    }
                    localRematchVoted = false;
                    remoteRematchVoted = false;
                    localRematchRandomArena = false;
                    remoteRematchRandomArena = false;
                    lastSentP2pState = null;
                    p2pNetSeq = 0;
                    sim.config.mode = 'P2P';
                    sim.sessionSetScore = { blue: 0, red: 0 };
                    replay.clear();
                    sim.restartMatch(true);
                    sendHostState(true);
                    flushEvents();
                } else if (msg.t === 'INPUT_FIRE') {
                    const lagBuffer = 115 + Math.min(50, Math.round((p2p.pingMs || 0) * 0.5));
                    sim.queueShotInput(false, lagBuffer);
                    flushEvents();
                } else if (msg.t === 'INPUT_HOLD') {
                    sim.setHoldInput(false, Boolean(msg.held));
                    flushEvents();
                } else if (msg.t === 'DRAFT_PICK' && sim.gameState === 'CARD_DRAFT' && sim.pendingCardDraft?.recipientSide === 'red') {
                    sim.pickDraftCard(msg.index);
                    sendHostState(true);
                    flushEvents();
                } else if (msg.t === 'DRAFT_REROLL' && sim.gameState === 'CARD_DRAFT' && sim.pendingCardDraft?.recipientSide === 'red') {
                    if (sim.rerollDraftCards()) {
                        sendHostState(true);
                        flushEvents();
                    }
                } else if (msg.t === 'REMATCH_VOTE' && sim.gameState === 'GAMEOVER') {
                    remoteRematchVoted = true;
                    remoteRematchRandomArena = Boolean(remoteRematchRandomArena || msg.randomArena);
                    ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
                    if (localRematchVoted && remoteRematchVoted) {
                        const useRandomArena = Boolean(localRematchRandomArena || remoteRematchRandomArena);
                        localRematchVoted = false;
                        remoteRematchVoted = false;
                        localRematchRandomArena = false;
                        remoteRematchRandomArena = false;
                        sim.triggerRematch({ randomArena: useRandomArena });
                        ui?.triggerSplitGuide();
                        sendHostState(true);
                        flushEvents();
                    }
                }
            } else if (p2p.role === 'GUEST') {
                if (msg.t === 'WELCOME') {
                    sim.lastNetSeq = -1;
                    return;
                }
                if (msg.t === 'STATE' && msg.snap) {
                    if (typeof msg.snap.seq === 'number' && msg.snap.seq <= sim.lastNetSeq) return;
                    const prevState = sim.gameState === 'MENU' ? sim.stateBeforeMenu : sim.gameState;
                    const prevDraftSig = sim.pendingCardDraft
                        ? `${sim.pendingCardDraft.recipientSide}|${(sim.pendingCardDraft.cards || []).map(c => c.id).join(',')}|${sim.pendingCardDraft.rerollsLeft ?? ''}`
                        : '';
                    sim.config.mode = 'P2P';
                    const incomingLive = msg.snap.gameState === 'PLAYING' || msg.snap.gameState === 'ROUND_OVER' || msg.snap.gameState === 'CARD_DRAFT';
                    if (
                        (prevState === 'READY' && msg.snap.gameState === 'PLAYING') ||
                        (sim.gameState === 'MENU' && guestAwaitingInitialSync && incomingLive)
                    ) {
                        if (sim.gameState === 'MENU') sim.gameState = msg.snap.gameState;
                        document.getElementById('menuModal')?.classList.add('hidden');
                    }
                    if (incomingLive) {
                        guestAwaitingInitialSync = false;
                    }
                    if (prevState === 'GAMEOVER' && msg.snap.gameState !== 'GAMEOVER') {
                        localRematchVoted = false;
                        remoteRematchVoted = false;
                        document.getElementById('gameOverModal')?.classList.add('hidden');
                    }
                    if (prevState === 'CARD_DRAFT' && msg.snap.gameState !== 'CARD_DRAFT') {
                        sim.pendingCardDraft = null;
                        document.getElementById('cardDraftModal')?.classList.add('hidden');
                    }
                    sim.queueNetworkSnapshot(msg.snap);
                    if (msg.snap.draftRerollsBySide) {
                        sim.draftRerollsBySide = {
                            blue: Number.isFinite(msg.snap.draftRerollsBySide.blue) ? msg.snap.draftRerollsBySide.blue : 1,
                            red: Number.isFinite(msg.snap.draftRerollsBySide.red) ? msg.snap.draftRerollsBySide.red : 1
                        };
                    }
                    if (msg.snap.gameState === 'PLAYING' || (msg.snap.gameState === 'ROUND_OVER' && lastGuestRoundState === 'PLAYING')) {
                        replay.record(sim, { frameRateScale: 0.5 });
                    }
                    lastGuestRoundState = msg.snap.gameState;
                    if (msg.snap.gameState === 'CARD_DRAFT' && msg.snap.pendingCardDraft) {
                        sim.pendingCardDraft = msg.snap.pendingCardDraft;
                        const nextDraftSig = `${msg.snap.pendingCardDraft.recipientSide}|${(msg.snap.pendingCardDraft.cards || []).map(c => c.id).join(',')}|${msg.snap.pendingCardDraft.rerollsLeft ?? ''}`;
                        if (prevState !== 'CARD_DRAFT' || prevDraftSig !== nextDraftSig) {
                            ui?.openCardDraftModal(msg.snap.pendingCardDraft);
                        }
                    } else if (msg.snap.gameState !== 'CARD_DRAFT') {
                        sim.pendingCardDraft = null;
                    }
                    ui?.updateHudLabels();
                    ui?.updateScoreBoard();
                } else if (msg.t === 'EVENTS' && Array.isArray(msg.events)) {
                    syncPortalState(msg.events);
                    triggerEventHaptic(msg.events);
                    replay.appendExternalEvents(msg.events);
                    ui?.processEvents(msg.events);
                } else if (msg.t === 'HOST_PAUSE') {
                    ui?.setRemotePaused?.(Boolean(msg.paused));
                } else if (msg.t === 'REMATCH_STATE') {
                    remoteRematchVoted = Boolean(msg.hostVoted);
                    ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
                }
            }
        }
    });

    const syncReplayBar = () => {
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('killcam-playing', Boolean(isKillcamPlaying || isExportingKillcam));
        }
        const bar = document.getElementById('replayControls');
        if (!bar) return;
        const show = isKillcamPlaying && !isExportingKillcam;
        bar.classList.toggle('hidden', !show);
        if (!show) return;
        const scrub = document.getElementById('replayScrub');
        if (scrub && typeof replay.getProgress === 'function') {
            scrub.value = String(Math.round(replay.getProgress() * 100));
        }
        const tcEl = document.getElementById('replayTimecode');
        if (tcEl && typeof replay.getTimecode === 'function') {
            const tc = replay.getTimecode();
            tcEl.textContent = `${tc.elapsedSec.toFixed(1)}s / ${tc.totalSec.toFixed(1)}s`;
        }
        const pauseBtn = document.getElementById('btnReplayPause');
        if (pauseBtn) pauseBtn.textContent = replay.paused ? '▶' : '⏸';
        bar.querySelectorAll('.replay-spd-btn').forEach(btn => {
            btn.classList.toggle('active', Math.abs(Number(btn.dataset.spd) - replay.speed) < 0.05);
        });
        const clipBestBtn = document.getElementById('btnReplayClipBest');
        const clipLastBtn = document.getElementById('btnReplayClipLast');
        const hasBest = typeof replay.hasBestHighlight === 'function' && replay.hasBestHighlight();
        if (clipBestBtn) {
            clipBestBtn.classList.toggle('hidden', !hasBest);
            clipBestBtn.classList.toggle('active', replay.activeClip === 'BEST');
        }
        if (clipLastBtn) {
            clipLastBtn.classList.toggle('hidden', !hasBest);
            clipLastBtn.classList.toggle('active', replay.activeClip !== 'BEST');
        }
    };

    const stopKillcam = (reopenGameOver = true) => {
        if (!isKillcamPlaying && !isExportingKillcam) return;
        isKillcamPlaying = false;
        if (killcamAbortFn) {
            const abort = killcamAbortFn;
            killcamAbortFn = null;
            abort();
        }
        isExportingKillcam = false;
        replay.stop();
        audio.setSlowMoFactor(1.0);
        renderer.resetTransientFx?.();
        syncReplayBar();
        if (reopenGameOver) {
            document.getElementById('gameOverModal')?.classList.remove('hidden');
        }
    };

    const startKillcam = (clip = 'LAST') => {
        const useClip = clip === 'BEST' && replay.hasBestHighlight() ? 'BEST' : 'LAST';
        const framesList = replay.getActiveFrames(useClip);
        if (!Array.isArray(framesList) || framesList.length < 6) return;
        document.getElementById('gameOverModal')?.classList.add('hidden');
        renderer.resetVisuals?.(framesList[0]?.arena || sim.getEffectiveArena());
        replay.setSpeed(0.45);
        isKillcamPlaying = replay.startPlayback(() => {
            isKillcamPlaying = false;
            renderer.resetTransientFx?.();
            syncReplayBar();
            document.getElementById('gameOverModal')?.classList.remove('hidden');
        }, { clip: useClip });
        syncReplayBar();
    };

    const triggerBlobDownload = (blob, filename) => {
        if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return false;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            try { document.body.removeChild(a); } catch (_) { /* noop */ }
            try { URL.revokeObjectURL(url); } catch (_) { /* noop */ }
        }, 1200);
        return true;
    };

    const downloadKillcamJsonFallback = (clip = 'LAST') => {
        const jsonPayload = replay.exportJson({
            mode: sim.config.mode,
            arena: sim.getEffectiveArena(),
            mutator: sim.getEffectiveMutator(),
            matchSeed: sim.activeMatchSeed
        }, clip);
        const blob = new Blob([jsonPayload], { type: 'application/json' });
        triggerBlobDownload(blob, `pistol-wars-killcam-${Date.now()}.json`);
        return { ok: true, format: 'json' };
    };

    const exportKillcamClip = async (clip = null) => {
        const requested = clip || (replay.activeClip === 'BEST' ? 'BEST' : 'LAST');
        const useClip = requested === 'BEST' && replay.hasBestHighlight() ? 'BEST' : 'LAST';
        const framesList = replay.getActiveFrames(useClip);
        if (!Array.isArray(framesList) || framesList.length < 6) return { ok: false, format: 'none' };
        if (isExportingKillcam) return { ok: false, format: 'busy' };
        const exportSpeed = replay.speed && replay.speed > 0.1 ? replay.speed : 0.45;
        if (isKillcamPlaying) stopKillcam(false);

        const canRecordStream = typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
        if (!canRecordStream) {
            return downloadKillcamJsonFallback(useClip);
        }

        let videoStream = null;
        let audioStream = null;
        let stream = null;
        let recorder = null;
        let selectedMime = '';
        try {
            videoStream = canvas.captureStream(60);
            try {
                audioStream = typeof audio.getAudioStream === 'function' ? audio.getAudioStream() : null;
            } catch (_) {
                audioStream = null;
            }
            const audioTracks = audioStream && typeof audioStream.getAudioTracks === 'function'
                ? audioStream.getAudioTracks()
                : [];
            const hasAudioTrack = audioTracks.length > 0;
            const mimeCandidates = hasAudioTrack
                ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
                : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
            if (typeof MediaRecorder.isTypeSupported === 'function') {
                selectedMime = mimeCandidates.find(m => MediaRecorder.isTypeSupported(m)) || '';
            }
            const combinedTracks = [...videoStream.getTracks(), ...audioTracks];
            stream = typeof MediaStream === 'function' ? new MediaStream(combinedTracks) : videoStream;
            recorder = selectedMime
                ? new MediaRecorder(stream, { mimeType: selectedMime })
                : new MediaRecorder(stream);
        } catch (_) {
            if (videoStream && typeof videoStream.getTracks === 'function') {
                videoStream.getTracks().forEach(t => {
                    try { t.stop(); } catch (_) { /* noop */ }
                });
            }
            return downloadKillcamJsonFallback(useClip);
        }

        return new Promise((resolve) => {
            const chunks = [];
            let finished = false;
            const cleanup = () => {
                if (videoStream && typeof videoStream.getTracks === 'function') {
                    videoStream.getTracks().forEach(t => {
                        try { t.stop(); } catch (_) { /* noop */ }
                    });
                }
                killcamAbortFn = null;
                isExportingKillcam = false;
                isKillcamPlaying = false;
                audio.setSlowMoFactor(1.0);
                renderer.resetTransientFx?.();
                syncReplayBar();
                document.getElementById('gameOverModal')?.classList.remove('hidden');
            };

            killcamAbortFn = () => {
                if (finished) return;
                finished = true;
                try {
                    if (recorder.state !== 'inactive') recorder.stop();
                } catch (_) { /* noop */ }
                cleanup();
                resolve({ ok: false, format: 'cancelled' });
            };

            recorder.ondataavailable = (ev) => {
                if (ev && ev.data && ev.data.size > 0) {
                    chunks.push(ev.data);
                }
            };

            recorder.onerror = () => {
                if (finished) return;
                finished = true;
                cleanup();
                resolve(downloadKillcamJsonFallback(useClip));
            };

            recorder.onstop = () => {
                if (finished) return;
                finished = true;
                const type = selectedMime || 'video/webm';
                const blob = new Blob(chunks, { type });
                cleanup();
                if (blob.size > 0) {
                    const prefix = useClip === 'BEST' ? 'pistol-wars-best-clip' : 'pistol-wars-killcam';
                    triggerBlobDownload(blob, `${prefix}-${Date.now()}.webm`);
                    resolve({ ok: true, format: 'webm', clip: useClip });
                } else {
                    resolve(downloadKillcamJsonFallback(useClip));
                }
            };

            isExportingKillcam = true;
            syncReplayBar();
            document.getElementById('gameOverModal')?.classList.add('hidden');
            renderer.resetVisuals?.(framesList[0]?.arena || sim.getEffectiveArena());
            replay.setSpeed(exportSpeed);
            try {
                recorder.start(100);
            } catch (_) {
                finished = true;
                cleanup();
                resolve(downloadKillcamJsonFallback(useClip));
                return;
            }

            isKillcamPlaying = replay.startPlayback(() => {
                if (finished) return;
                try {
                    if (recorder.state === 'recording') {
                        recorder.requestData?.();
                        recorder.stop();
                    } else if (recorder.state !== 'inactive') {
                        recorder.stop();
                    }
                } catch (_) {
                    if (!finished) {
                        finished = true;
                        cleanup();
                        resolve(downloadKillcamJsonFallback(useClip));
                    }
                }
            }, { clip: useClip });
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
                if (sim.currentRound === 1 && (!Array.isArray(sim.roundHistory) || sim.roundHistory.length === 0)) {
                    replay.clearBestHighlight();
                } else if (Array.isArray(sim.roundHistory) && sim.roundHistory.length > 0) {
                    replay.archiveRoundCandidate(sim.roundHistory[sim.roundHistory.length - 1]);
                }
                replay.clear();
            } else if (ev.type === 'GAME_OVER') {
                if (Array.isArray(sim.roundHistory) && sim.roundHistory.length > 0) {
                    replay.archiveRoundCandidate(sim.roundHistory[sim.roundHistory.length - 1]);
                }
                if (ev.summary?.blueWon) {
                    portal.happyTime();
                }
            }
        }
    };

    const triggerEventHaptic = (evs) => {
        if (persistentState.reduceMotion || !inputManager || typeof inputManager.triggerHaptic !== 'function') return;
        let prio = 0;
        let cfg = null;
        for (let i = 0; i < evs.length; i++) {
            const ev = evs[i];
            if (!ev || ev.type !== 'SFX') continue;
            const n = ev.name;
            if (n === 'KILL_EXPLOSION' && prio < 4) {
                prio = 4;
                cfg = [55, 0.75, 0.65];
            } else if (n === 'SHIELD_BREAK' && prio < 3) {
                prio = 3;
                cfg = [38, 0.55, 0.4];
            } else if (n === 'PARRY' && prio < 2) {
                prio = 2;
                cfg = [26, 0.35, 0.25];
            } else if (n === 'SHOT' && prio < 1) {
                prio = 1;
                cfg = [12, 0.14, 0.08];
            }
        }
        if (cfg) inputManager.triggerHaptic(cfg[0], cfg[1], cfg[2]);
    };

    const flushEvents = () => {
        const evs = sim.consumeEvents();
        if (evs.length > 0) {
            syncPortalState(evs);
            triggerEventHaptic(evs);
            if (ui) ui.processEvents(evs);
            if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                p2p.send({ t: 'EVENTS', events: evs });
            }
        } else {
            syncPortalState([]);
        }
        if (ui && sim.gameState === 'PLAYING' && (sim.blueGun?.isReloading || sim.redGun?.isReloading)) {
            ui.updateReloadPctTags();
        }
        if (ui && typeof ui.updateSurgeAndPaceHud === 'function') {
            ui.updateSurgeAndPaceHud();
        }
    };

    const requestP2pRematch = (randomArena = false) => {
        if (sim.config.mode !== 'P2P' || !p2p.connected) return false;
        if (p2p.role === 'HOST') {
            localRematchVoted = true;
            localRematchRandomArena = Boolean(localRematchRandomArena || randomArena);
            if (remoteRematchVoted) {
                const useRandomArena = Boolean(localRematchRandomArena || remoteRematchRandomArena);
                localRematchVoted = false;
                remoteRematchVoted = false;
                localRematchRandomArena = false;
                remoteRematchRandomArena = false;
                sim.triggerRematch({ randomArena: useRandomArena });
                ui?.triggerSplitGuide();
                sendHostState(true);
                flushEvents();
            } else {
                p2p.send({ t: 'REMATCH_STATE', hostVoted: true });
                ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
            }
            return true;
        }
        if (p2p.role === 'GUEST') {
            localRematchVoted = true;
            localRematchRandomArena = Boolean(localRematchRandomArena || randomArena);
            p2p.send({ t: 'REMATCH_VOTE', randomArena: localRematchRandomArena });
            ui?.updateP2pRematchStatus({ localVoted: localRematchVoted, remoteVoted: remoteRematchVoted });
            return true;
        }
        return false;
    };

    const inputManager = new InputManager({
        canvas,
        presetId: persistentState.controlPreset || 'DEFAULT',
        onUserGesture: () => audio.init(),
        onKeyStateChange: (keyState) => {
            ui?.updateKeyTestStatus(keyState);
            if (sim.gameState === 'PLAYING') {
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    p2p.send({ t: 'INPUT_HOLD', held: Boolean(keyState.p1Down || keyState.p2Down) });
                } else if (sim.isLocalTwoPlayerMode()) {
                    sim.setHoldInput(true, Boolean(keyState.p1Down));
                    sim.setHoldInput(false, Boolean(keyState.p2Down));
                    flushEvents();
                } else {
                    sim.setHoldInput(true, Boolean(keyState.p1Down || keyState.p2Down));
                    flushEvents();
                }
            }
        },
        onAction: (action) => {
            if (isAdBreakActive) return;

            if (isKillcamPlaying) {
                if (action.type === 'NAV_MOVE') {
                    const bar = document.getElementById('replayControls');
                    if (bar && !bar.classList.contains('hidden')) {
                        const scrub = document.getElementById('replayScrub');
                        if (document.activeElement === scrub && (action.dir === 'LEFT' || action.dir === 'RIGHT')) {
                            const delta = action.dir === 'RIGHT' ? 5 : -5;
                            scrub.value = String(Math.min(100, Math.max(0, Number(scrub.value || 0) + delta)));
                            scrub.dispatchEvent(new Event('input', { bubbles: true }));
                            return;
                        }
                        const items = Array.from(bar.querySelectorAll('button, input')).filter(el => !el.disabled && el.offsetParent !== null);
                        if (items.length > 0) {
                            const step = (action.dir === 'RIGHT' || action.dir === 'DOWN') ? 1 : -1;
                            const idx = items.indexOf(document.activeElement);
                            const nextIdx = idx < 0 ? 0 : (idx + step + items.length) % items.length;
                            items[nextIdx].focus({ preventScroll: true });
                        }
                    }
                    return;
                }
                if (action.type === 'GAMEPAD_FIRE') {
                    const focusedReplayBtn = document.activeElement?.closest?.('#replayControls button');
                    if (focusedReplayBtn && typeof focusedReplayBtn.click === 'function') {
                        focusedReplayBtn.click();
                        return;
                    }
                }
                if (action.type === 'KEY_FIRE' && (action.isInteractiveTarget || action.isEditableTarget)) {
                    return;
                }
                if (!action.isRepeat && (action.type === 'POINTER_FIRE' || action.type === 'KEY_FIRE' || action.type === 'TOGGLE_MENU' || action.type === 'MENU_BACK' || action.type === 'GAMEPAD_FIRE')) {
                    if (action.prevent) action.prevent();
                    stopKillcam();
                }
                return;
            }

            if ((action.type === 'KEY_FIRE' || action.type === 'KEY_UP' || action.type === 'DRAFT_REROLL') && !action.isEditableTarget && !action.isInteractiveTarget && sim.gameState !== 'MENU') {
                if (action.prevent) action.prevent();
            }

            if (action.type === 'KEY_UP' || action.isRepeat) {
                return;
            }

            if (action.type === 'TOGGLE_MENU') {
                const synPop = document.getElementById('synergyPopover');
                if (synPop && !synPop.classList.contains('hidden')) {
                    ui?.closeSynergyPopover?.();
                    return;
                }
                if (sim.gameState === 'MENU') ui.closePauseMenu();
                else ui.openPauseMenu();
                if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                    p2p.send({ t: 'HOST_PAUSE', paused: sim.gameState === 'MENU', reliable: true });
                }
                syncPortalState([]);
                return;
            }
            if (action.type === 'MENU_BACK') {
                const synPop = document.getElementById('synergyPopover');
                if (synPop && !synPop.classList.contains('hidden')) {
                    ui?.closeSynergyPopover?.();
                    return;
                }
                if (sim.gameState === 'MENU') {
                    ui.closePauseMenu();
                    if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                        p2p.send({ t: 'HOST_PAUSE', paused: false, reliable: true });
                    }
                    syncPortalState([]);
                }
                return;
            }
            if (action.isEditableTarget || (action.isInteractiveTarget && action.type === 'KEY_FIRE')) return;
            if (action.type === 'NAV_MOVE') {
                let container = null;
                if (sim.gameState === 'MENU') container = document.getElementById('menuModal');
                else if (sim.gameState === 'CARD_DRAFT') container = document.getElementById('cardDraftModal');
                else if (sim.gameState === 'GAMEOVER') container = document.getElementById('gameOverModal');
                if (!container || container.classList.contains('hidden')) return;
                const activeEl = document.activeElement;
                if (activeEl && activeEl.tagName === 'INPUT' && activeEl.type === 'range' && (action.dir === 'LEFT' || action.dir === 'RIGHT')) {
                    const min = Number(activeEl.min || 0);
                    const max = Number(activeEl.max || 100);
                    const stepSize = Number(activeEl.step || 5);
                    const nextVal = Math.min(max, Math.max(min, Number(activeEl.value || 0) + (action.dir === 'RIGHT' ? stepSize : -stepSize)));
                    activeEl.value = String(nextVal);
                    activeEl.dispatchEvent(new Event('input', { bubbles: true }));
                    return;
                }
                const candidates = Array.from(container.querySelectorAll('button, select, input, summary, [tabindex="0"]'))
                    .filter(el => !el.disabled && !el.closest('.hidden') && el.offsetParent !== null);
                if (candidates.length === 0) return;
                const step = (action.dir === 'RIGHT' || action.dir === 'DOWN') ? 1 : -1;
                const idx = candidates.indexOf(activeEl);
                const nextIdx = idx < 0
                    ? (step > 0 ? 0 : candidates.length - 1)
                    : (idx + step + candidates.length) % candidates.length;
                candidates[nextIdx].focus({ preventScroll: true });
                return;
            }
            if (action.type === 'SELECT_CARD' || action.type === 'TRAINING_WEAPON_HOTKEY') {
                if (sim.gameState === 'CARD_DRAFT' && action.type === 'SELECT_CARD') {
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
                        lastSentP2pState = sim.gameState;
                        p2p.send({ t: 'STATE', snap: sim.getSnapshot(), reliable: true });
                    }
                    return;
                }
                if (sim.config.mode === 'TRAINING' && (sim.gameState === 'PLAYING' || sim.gameState === 'READY')) {
                    const key = WEAPON_KEYS[action.index];
                    if (key) {
                        if (action.prevent) action.prevent();
                        audio.init();
                        sim.setTrainingWeapon(key);
                        flushEvents();
                        ui?.renderTrainingToolbar();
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
                            lastSentP2pState = sim.gameState;
                            p2p.send({ t: 'STATE', snap: sim.getSnapshot(), reliable: true });
                        }
                    }
                }
                return;
            }
            if (action.type === 'GAMEPAD_HOLD') {
                if (action.held && sim.gameState !== 'PLAYING') {
                    return;
                }
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    p2p.send({ t: 'INPUT_HOLD', held: Boolean(action.held) });
                    return;
                }
                const isBluePad = sim.isLocalTwoPlayerMode() ? action.side !== 'P2' : true;
                sim.setHoldInput(isBluePad, Boolean(action.held));
                flushEvents();
                return;
            }
            if (action.type === 'POINTER_UP') {
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    if ((action.remainingCount ?? 0) === 0) {
                        p2p.send({ t: 'INPUT_HOLD', held: false });
                    }
                    return;
                }
                if (sim.isLocalTwoPlayerMode()) {
                    if ((action.remainingOnHalf ?? 0) === 0) {
                        const isBlueSide = !action.isRightClick && (typeof action.clientX !== 'number' || action.clientX <= (action.viewW || 1280) / 2);
                        sim.setHoldInput(isBlueSide, false);
                    }
                } else if ((action.remainingCount ?? 0) === 0) {
                    sim.setHoldInput(true, false);
                }
                flushEvents();
                return;
            }
            if (action.type === 'POINTER_FIRE') {
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    if (sim.gameState === 'PLAYING') {
                        audio.init();
                        if (sim.redGun.alive && !sim.redGun.isReloading && sim.redGun.ammo > 0) {
                            sim.redGun.slideKick = Math.max(sim.redGun.slideKick || 0, 5);
                            audio.playUiTick();
                        }
                        p2p.send({ t: 'INPUT_FIRE' });
                        p2p.send({ t: 'INPUT_HOLD', held: true });
                    }
                    return;
                }
                if (sim.gameState === 'READY') {
                    if (sim.config.mode === 'P2P' && !p2p.connected) return;
                    audio.init();
                    sim.startFromReady();
                    ui?.triggerSplitGuide();
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                audio.init();
                if (sim.isLocalTwoPlayerMode()) {
                    if (action.isRightClick || action.clientX > action.viewW / 2) {
                        sim.queueShotInput(false);
                        sim.setHoldInput(false, true);
                    } else {
                        sim.queueShotInput(true);
                        sim.setHoldInput(true, true);
                    }
                } else {
                    sim.queueShotInput(true);
                    sim.setHoldInput(true, true);
                }
                flushEvents();
                return;
            }
            if (action.type === 'KEY_FIRE' || action.type === 'GAMEPAD_FIRE') {
                const isModalConfirm = action.type === 'GAMEPAD_FIRE'
                    || (action.type === 'KEY_FIRE' && (action.code === 'Space' || action.code === 'Enter' || action.code === 'NumpadEnter'));
                if (action.type === 'GAMEPAD_FIRE' && sim.gameState === 'MENU') {
                    const focusedMenuEl = document.activeElement?.closest?.('#menuModal button, #menuModal input, #menuModal select, #menuModal summary');
                    if (focusedMenuEl && typeof focusedMenuEl.click === 'function') {
                        focusedMenuEl.click();
                    }
                    return;
                }
                if (isModalConfirm && sim.gameState === 'CARD_DRAFT') {
                    const focusedDraftBtn = document.activeElement?.closest?.('#cardDraftModal button');
                    if (focusedDraftBtn && typeof focusedDraftBtn.click === 'function') {
                        focusedDraftBtn.click();
                    }
                    return;
                }
                if (sim.config.mode === 'P2P' && p2p.role === 'GUEST') {
                    if (sim.gameState === 'PLAYING') {
                        audio.init();
                        if (sim.redGun.alive && !sim.redGun.isReloading && sim.redGun.ammo > 0) {
                            sim.redGun.slideKick = Math.max(sim.redGun.slideKick || 0, 5);
                            audio.playUiTick();
                        }
                        p2p.send({ t: 'INPUT_FIRE' });
                    } else if (sim.gameState === 'GAMEOVER' && isModalConfirm) {
                        const focusedBtn = document.activeElement?.closest?.('#gameOverModal button');
                        if (focusedBtn) {
                            focusedBtn.click();
                            return;
                        }
                        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                        if (nowMs - (ui?.lastGameOverAtMs || 0) >= 650) {
                            audio.init();
                            requestP2pRematch(false);
                        }
                    }
                    return;
                }
                if (sim.gameState === 'GAMEOVER' && isModalConfirm) {
                    const focusedBtn = document.activeElement?.closest?.('#gameOverModal button');
                    if (focusedBtn) {
                        focusedBtn.click();
                        return;
                    }
                    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
                    if (nowMs - (ui?.lastGameOverAtMs || 0) < 650) return;
                    audio.init();
                    if (sim.config.mode === 'P2P' && p2p.connected) {
                        requestP2pRematch(false);
                        return;
                    }
                    if (sim.config.mode === 'TOURNAMENT') {
                        if (sim.tournamentBracket && !sim.tournamentBracket.champion) {
                            sim.advanceTournamentMatch();
                        } else {
                            sim.restartMatch(true, {
                                matchSeed: null,
                                tournamentSize: ui?.tournamentSize,
                                tournamentPlayersRaw: ui?.tournamentPlayersRaw,
                                tournamentCupFormat: ui?.tournamentCupFormat
                            });
                        }
                        ui?.triggerSplitGuide();
                        flushEvents();
                        return;
                    }
                    const sum = sim.lastMatchSummary;
                    if (sum?.trialHasNext) {
                        sim.advanceTrialStage();
                        ui?.triggerSplitGuide();
                        flushEvents();
                        return;
                    }
                    if (sum?.dailyHasNext) {
                        sim.advanceDailyStage({ withVictoryDraft: true });
                        ui?.triggerSplitGuide();
                        flushEvents();
                        return;
                    }
                    if (sum?.bossRushHasNext) {
                        sim.advanceBossRushStage({ withVictoryDraft: true });
                        ui?.triggerSplitGuide();
                        flushEvents();
                        return;
                    }
                    if (sum?.arcadeHasNextStage) {
                        sim.advanceArcadeStage({ withVictoryDraft: true });
                        ui?.triggerSplitGuide();
                        flushEvents();
                        return;
                    }
                    const keepStage = sim.config.mode === 'ARCADE' && !sum?.arcadeWonTournament;
                    const keepTrial = sim.config.mode === 'TRIALS';
                    const keepDaily = sim.config.mode === 'DAILY' && !sum?.completedDaily;
                    const keepBossRush = sim.config.mode === 'BOSS_RUSH' && !sum?.bossRushWonTournament;
                    sim.restartMatch(true, {
                        matchSeed: null,
                        keepArcadeStage: keepStage,
                        arcadeStageIndex: keepStage ? sim.arcadeStageIndex : 0,
                        keepTrialStage: keepTrial,
                        trialIndex: sim.trialIndex,
                        keepDailyStage: keepDaily,
                        dailyStageIndex: keepDaily ? sim.dailyStageIndex : 0,
                        keepBossRushStage: keepBossRush,
                        bossRushIndex: keepBossRush ? sim.bossRushIndex : 0,
                        bossRushHeatMods: ui?.bossRushHeatMods,
                        restoreStageCards: Boolean(keepStage || keepDaily || keepBossRush),
                        keepStageCards: false,
                        tournamentSize: ui?.tournamentSize,
                        tournamentPlayersRaw: ui?.tournamentPlayersRaw,
                        tournamentCupFormat: ui?.tournamentCupFormat
                    });
                    ui?.triggerSplitGuide();
                    flushEvents();
                    return;
                }
                if (sim.gameState === 'READY') {
                    if (sim.config.mode === 'P2P' && !p2p.connected) return;
                    audio.init();
                    sim.startFromReady();
                    ui?.triggerSplitGuide();
                    const isP2Key = action.side === 'P2' && sim.isLocalTwoPlayerMode();
                    if (!(sim.config.mode === 'P2P' && action.side === 'P2')) {
                        sim.queueShotInput(!isP2Key);
                    }
                    const held = inputManager.getHeldKeyState();
                    if (sim.isLocalTwoPlayerMode()) {
                        sim.setHoldInput(true, Boolean(held.p1Down || (action.type === 'GAMEPAD_FIRE' && action.side !== 'P2')));
                        sim.setHoldInput(false, Boolean(held.p2Down || (action.type === 'GAMEPAD_FIRE' && action.side === 'P2')));
                    } else {
                        sim.setHoldInput(true, Boolean(held.p1Down || held.p2Down || action.type === 'GAMEPAD_FIRE'));
                    }
                    flushEvents();
                    return;
                }
                if (sim.gameState !== 'PLAYING') return;
                audio.init();
                if (action.side === 'P2' && sim.isLocalTwoPlayerMode()) {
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
        onFlushEvents: () => flushEvents(),
        replayRecorder: replay,
        portal,
        p2p,
        initialShare,
        onPlayKillcam: startKillcam,
        onExportKillcam: exportKillcamClip,
        onDownloadShareCard: downloadShareCardPng,
        onMenuDraftPreview: (draftCfg) => syncAttractPreview(draftCfg),
        onCommercialBreak: runCommercialBreakIfHosted,
        onRequestP2pRematch: requestP2pRematch,
        onMenuToggle: (isOpen) => {
            const p2pLivePause = sim.config.mode === 'P2P' && p2p.connected && sim.stateBeforeMenu === 'PLAYING';
            if (isOpen && !p2pLivePause) {
                syncAttractPreview(ui?.menuDraft);
            } else if (!isOpen && wasInAttract) {
                wasInAttract = false;
                attractAccumulatorMs = 0;
                renderer.resetVisuals?.(sim.getEffectiveArena());
            }
            if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                p2p.send({ t: 'HOST_PAUSE', paused: Boolean(isOpen), reliable: true });
            }
            syncPortalState([]);
        },
        onStartP2pHost: ({ transport, roomCode, url }) => {
            guestAwaitingInitialSync = false;
            localRematchVoted = false;
            remoteRematchVoted = false;
            lastSentP2pState = null;
            p2pNetSeq = 0;
            sim.lastNetSeq = -1;
            const prevMode = sim.config.mode;
            const ok = transport === 'WS'
                ? p2p.connectWebSocket({ url, roomCode, role: 'HOST' })
                : p2p.openBroadcastRoom(roomCode, 'HOST');
            if (!ok) {
                sim.config.mode = prevMode;
                return false;
            }
            sim.config.mode = 'P2P';
            replay.clear();
            sim.restartMatch(false);
            flushEvents();
            return true;
        },
        onJoinP2pGuest: ({ transport, roomCode, url }) => {
            localRematchVoted = false;
            remoteRematchVoted = false;
            sim.lastNetSeq = -1;
            const prevMode = sim.config.mode;
            const ok = transport === 'WS'
                ? p2p.connectWebSocket({ url, roomCode, role: 'GUEST' })
                : p2p.openBroadcastRoom(roomCode, 'GUEST');
            if (!ok) {
                sim.config.mode = prevMode;
                return false;
            }
            sim.config.mode = 'P2P';
            guestAwaitingInitialSync = true;
            return true;
        },
        onGuestP2pReady: () => {
            localRematchVoted = false;
            remoteRematchVoted = false;
            sim.config.mode = 'P2P';
            sim.lastNetSeq = -1;
            guestAwaitingInitialSync = true;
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
    const replayControlsEl = document.getElementById('replayControls');
    if (replayControlsEl) {
        replayControlsEl.querySelectorAll('.replay-spd-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                replay.setSpeed(Number(btn.dataset.spd) || 0.45);
                syncReplayBar();
                btn.blur();
            });
        });
        const pauseBtn = document.getElementById('btnReplayPause');
        if (pauseBtn) {
            pauseBtn.addEventListener('click', () => {
                replay.togglePause();
                syncReplayBar();
                pauseBtn.blur();
            });
        }
        const scrubEl = document.getElementById('replayScrub');
        if (scrubEl) {
            scrubEl.addEventListener('input', () => {
                const frac = Math.min(1, Math.max(0, Number(scrubEl.value) / 100));
                replay.seekFraction(frac);
                renderer.resetTransientFx?.();
            });
            scrubEl.addEventListener('change', () => scrubEl.blur());
        }
        const closeBtn = document.getElementById('btnReplayClose');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                stopKillcam();
            });
        }
        const clipLastBtn = document.getElementById('btnReplayClipLast');
        if (clipLastBtn) {
            clipLastBtn.addEventListener('click', () => {
                startKillcam('LAST');
                clipLastBtn.blur();
            });
        }
        const clipBestBtn = document.getElementById('btnReplayClipBest');
        if (clipBestBtn) {
            clipBestBtn.addEventListener('click', () => {
                startKillcam('BEST');
                clipBestBtn.blur();
            });
        }
        const exportBarBtn = document.getElementById('btnReplayExport');
        if (exportBarBtn) {
            exportBarBtn.addEventListener('click', () => {
                exportKillcamClip(replay.activeClip === 'BEST' ? 'BEST' : 'LAST');
                exportBarBtn.blur();
            });
        }
    }
    document.getElementById('btnMenu')?.addEventListener('click', () => {
        if (isKillcamPlaying || isExportingKillcam) stopKillcam(false);
    }, { capture: true });
    window.addEventListener('resize', () => renderer.resize());
    window.addEventListener('pagehide', () => {
        if (p2p && p2p.connected) p2p.close();
    });

    // Initial READY event flush
    flushEvents();
    if (ui.pendingOpenOfferModal) {
        ui.pendingOpenOfferModal = false;
        ui.openPauseMenu();
    }
    portal.notifyLoadingFinished();

    let lastTime = performance.now();
    let accumulatorMs = 0;
    let attractAccumulatorMs = 0;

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
                const slowMo = replay.paused ? 0.45 : replay.speed;
                audio.setSlowMoFactor(slowMo);
                const replayEvs = replay.consumePlaybackEvents();
                if (replayEvs.length > 0) {
                    renderer.processEvents(replayEvs);
                    if (!replay.paused) audio.handleEvents(replayEvs);
                }
                const fxGap = replay.paused ? 0 : Math.min(40, frameGap);
                renderer.stepFx(fxGap, slowMo, false, replayView);
                const replayLocalSide = (sim.config.mode === 'P2P' && p2p.role === 'GUEST') ? 'red' : 'blue';
                renderer.render(replayView, {
                    isReplay: true,
                    localSide: replayLocalSide,
                    weaponKills: persistentState.careerStats?.weaponKills,
                    highlightMeta: typeof replay.getBestHighlightMeta === 'function' ? replay.getBestHighlightMeta() : null
                });
                const scrub = document.getElementById('replayScrub');
                if (scrub && document.activeElement !== scrub && typeof replay.getProgress === 'function') {
                    scrub.value = String(Math.round(replay.getProgress() * 100));
                }
                const tcEl = document.getElementById('replayTimecode');
                if (tcEl && typeof replay.getTimecode === 'function') {
                    const tc = replay.getTimecode();
                    tcEl.textContent = `${tc.elapsedSec.toFixed(1)}s / ${tc.totalSec.toFixed(1)}s`;
                }
            } else if (!isExportingKillcam) {
                audio.setSlowMoFactor(1.0);
                syncReplayBar();
                renderer.render(sim);
            }
            requestAnimationFrame(frame);
            return;
        }

        audio.setSlowMoFactor(sim.timeScale);

        const isRemoteGuest = sim.config.mode === 'P2P' && p2p.role === 'GUEST';
        if (!isRemoteGuest && (sim.gameState === 'PLAYING' || sim.gameState === 'ROUND_OVER')) {
            accumulatorMs += frameGap;
            let steps = 0;
            while (accumulatorMs >= FIXED_DT_MS && steps < 6) {
                sim.stepFixed(FIXED_DT_MS);
                if (sim.gameState === 'PLAYING' || (sim.gameState === 'ROUND_OVER' && sim.roundEndCountdownMs > 850)) {
                    if (sim.hitStopTimer > 0) {
                        if (!recordedHitStopFrame) {
                            replay.record(sim);
                            recordedHitStopFrame = true;
                        }
                    } else {
                        recordedHitStopFrame = false;
                        replay.record(sim);
                    }
                }
                accumulatorMs -= FIXED_DT_MS;
                steps++;
                if (sim.config.mode === 'P2P' && p2p.role === 'HOST' && p2p.connected) {
                    const stateChanged = lastSentP2pState !== sim.gameState;
                    netSyncCounter++;
                    if (stateChanged || netSyncCounter % 2 === 0) {
                        sendHostState(stateChanged);
                    }
                }
            }
        } else {
            accumulatorMs = 0;
            if (isRemoteGuest) {
                sim.interpolateNetworkState(Math.min(0.45, Math.max(0.14, frameGap / 32)), frameGap / FIXED_DT_MS);
            }
        }

        if (sim.gameState === 'MENU' && !isKillcamPlaying) {
            audio.setSlowMoFactor(1.0);
            const p2pLiveMenu = sim.config.mode === 'P2P' && p2p.connected && sim.stateBeforeMenu === 'PLAYING';
            if (p2pLiveMenu) {
                renderer.render(sim, {
                    localSide: isRemoteGuest ? 'red' : 'blue',
                    weaponKills: sim.careerStats?.weaponKills
                });
                requestAnimationFrame(frame);
                return;
            }
            if (attractSim.lang !== sim.lang) {
                attractSim.setLanguage(sim.lang);
            }
            if (!wasInAttract) {
                wasInAttract = true;
                syncAttractPreview(ui?.menuDraft);
                renderer.resetVisuals?.(attractSim.getEffectiveArena());
            }
            if (!persistentState.reduceMotion) {
                if (attractSim.gameState === 'GAMEOVER' || attractSim.gameState === 'READY') {
                    attractSim.restartMatch(true);
                    attractSim.blueGun.spawnProtectTimer = 0;
                    attractSim.redGun.spawnProtectTimer = 0;
                    attractSim.consumeEvents();
                    renderer.resetVisuals?.(attractSim.getEffectiveArena());
                }
                attractAccumulatorMs += frameGap * 0.82;
                let aSteps = 0;
                while (attractAccumulatorMs >= FIXED_DT_MS && aSteps < 4) {
                    if (attractSim.gameState === 'PLAYING' && attractSim.blueGun.alive && attractSim.redGun.alive) {
                        attractBlueDecisionTimer -= FIXED_DT_MS;
                        const aBounds = attractSim.getArenaBounds();
                        const aMut = attractSim.getEffectiveMutator();
                        const aGrav = attractSim.getArenaGravity();
                        if (attractBlueDecisionTimer <= 0) {
                            attractBlueDecisionTimer = 65;
                            const fireBlue = decideAiAction({
                                gun: attractSim.blueGun,
                                target: attractSim.redGun,
                                bullets: attractSim.bullets,
                                supplyCrates: attractSim.supplyCrates,
                                arenaObstacles: attractSim.arenaObstacles,
                                arenaZones: attractSim.arenaZones,
                                bounds: aBounds,
                                gravity: aGrav,
                                simTimeMs: attractSim.simTimeMs,
                                difficulty: 'SMART',
                                mutatorId: aMut,
                                roundElapsedMs: attractSim.roundElapsedMs,
                                personality: 'AGGRESSOR',
                                rng: attractSim.rng,
                                allowBlue: true,
                                customRules: attractSim.config.customRules
                            });
                            if (fireBlue) attractSim.queueShotInput(true);
                        }
                        const holdBlue = decideAiHold({
                            gun: attractSim.blueGun,
                            target: attractSim.redGun,
                            bullets: attractSim.bullets,
                            arenaZones: attractSim.arenaZones,
                            bounds: aBounds,
                            simTimeMs: attractSim.simTimeMs,
                            difficulty: 'SMART',
                            mutatorId: aMut
                        });
                        attractSim.setHoldInput(true, holdBlue, true);
                    }
                    attractSim.stepFixed(FIXED_DT_MS);
                    const aEvs = attractSim.consumeEvents();
                    if (aEvs.length > 0) {
                        renderer.processEvents(aEvs.filter(e =>
                            e.type !== 'SFX' &&
                            e.type !== 'BANNER' &&
                            e.type !== 'GAME_OVER' &&
                            e.type !== 'SHAKE' &&
                            e.type !== 'CHROMATIC_FLASH' &&
                            e.type !== 'KILL_FOCUS' &&
                            e.type !== 'CALLOUT' &&
                            e.type !== 'KILL_VECTOR'
                        ));
                    }
                    attractAccumulatorMs -= FIXED_DT_MS;
                    aSteps++;
                }
            } else {
                attractAccumulatorMs = 0;
            }
            renderer.stepFx(Math.min(40, frameGap), attractSim.timeScale * 0.82, attractSim.hitStopTimer > 0, attractSim);
            renderer.render(attractSim, { isAttract: true });
            requestAnimationFrame(frame);
            return;
        }
        if (wasInAttract) {
            wasInAttract = false;
            attractAccumulatorMs = 0;
            renderer.resetVisuals?.(sim.getEffectiveArena());
        }

        flushEvents();
        renderer.stepFx(Math.min(40, frameGap), sim.timeScale, sim.hitStopTimer > 0, sim);
        renderer.render(sim, {
            touchPoints: inputManager.getActiveTouchPoints(),
            localSide: isRemoteGuest ? 'red' : 'blue',
            weaponKills: sim.careerStats?.weaponKills
        });

        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
    bootGame();
}
