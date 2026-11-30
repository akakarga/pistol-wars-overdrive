import test from 'node:test';
import assert from 'node:assert/strict';
import {
    clampValue,
    raycastArena,
    segmentDistSq,
    segmentHitsRect
} from '../../src/core/geometry.mjs';
import {
    STORAGE_KEY_V1,
    STORAGE_KEY_V2,
    createDefaultState,
    evaluateMatchAchievements,
    isThemeUnlocked,
    loadPersistedState,
    migrateV1ToV2,
    savePersistedState
} from '../../src/core/persistence.mjs';
import { createPortalAdapter } from '../../src/platform/portalAdapter.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { P2PSession, generateRoomCode } from '../../src/network/p2pSession.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        dump() { return Object.fromEntries(map.entries()); }
    };
}

test('segmentHitsRect computes exact entry t and opposing surface normal', () => {
    const hitLeft = segmentHitsRect(0, 50, 100, 50, 40, 20, 30, 60);
    assert.ok(hitLeft);
    assert.ok(Math.abs(hitLeft.t - 0.4) < 1e-6);
    assert.equal(hitLeft.nx, -1);
    assert.equal(hitLeft.ny, 0);

    const miss = segmentHitsRect(0, 0, 100, 0, 40, 20, 30, 60);
    assert.equal(miss, null);
});

test('segmentDistSq detects crossing bullets within parry threshold', () => {
    const cross = segmentDistSq(0, 100, 100, 100, 100, 104, 0, 104);
    assert.ok(cross.distSq <= 16.0001);
    assert.ok(Math.abs(cross.t - 0.5) < 1e-6);
});

test('raycastArena stops at bumper before arena wall', () => {
    const bounds = { left: 16, right: 1264, top: 100, bottom: 678 };
    const obstacles = [{ x: 600, y: 200, w: 40, h: 200, type: 'BUMPER' }];
    const hit = raycastArena(200, 300, 1, 0, 1200, bounds, obstacles);
    assert.equal(hit.hitType, 'BUMPER');
    assert.ok(Math.abs(hit.x - 600) < 1e-6);
    assert.equal(hit.nx, -1);
});

test('persistence migrates v1 storage cleanly into v2 schema', () => {
    const v1Payload = {
        config: { mode: 'PVP', aiDifficulty: 'GOD', weaponMode: 'ROCKET', arena: 'ORBITAL', winScore: 7 },
        sfxEnabled: false,
        musicEnabled: true,
        careerStats: { matches: 9, aiWins: 4, currentAiStreak: 2, bestAiStreak: 3, totalParries: 11 }
    };
    const storage = createMemoryStorage({
        [STORAGE_KEY_V1]: JSON.stringify(v1Payload)
    });

    const loaded = loadPersistedState(storage);
    assert.equal(loaded.version, 2);
    assert.equal(loaded.config.mode, 'PVP');
    assert.equal(loaded.config.weaponMode, 'ROCKET');
    assert.equal(loaded.config.ruleMode, 'CARDS');
    assert.equal(loaded.sfxEnabled, false);
    assert.equal(loaded.musicEnabled, true);
    assert.equal(loaded.careerStats.totalParries, 11);
    assert.ok(storage.getItem(STORAGE_KEY_V2), 'should write migrated v2 record');
});

test('loadPersistedState handles corrupt JSON without crashing', () => {
    const storage = createMemoryStorage({
        [STORAGE_KEY_V2]: '{bad-json'
    });
    const loaded = loadPersistedState(storage);
    const def = createDefaultState();
    assert.deepEqual(loaded.config, def.config);
});

test('evaluateMatchAchievements unlocks expected milestones and themes', () => {
    const state = createDefaultState();
    state.careerStats.bestAiStreak = 5;

    assert.equal(isThemeUnlocked('APEX_CROWN', state.achievements), false);

    const unlocked = evaluateMatchAchievements(state, {
        blueWon: true,
        redScore: 0,
        winScore: 5,
        bulletParries: 4,
        ricochetKillByBlue: true,
        heavyArsenalRoundWinByBlue: true,
        ruleMode: 'CARDS',
        arcadeWonTournament: true
    });

    assert.equal(unlocked.length, 8);
    assert.equal(isThemeUnlocked('GOLD_OVERDRIVE', state.achievements), true);
    assert.equal(isThemeUnlocked('APEX_CROWN', state.achievements), true);
    assert.equal(clampValue(99, 0, 10), 10);
});

test('migrateV1ToV2 rejects invalid fields safely', () => {
    const migrated = migrateV1ToV2({
        config: { mode: 'HACKED', winScore: 999, arena: 'MARS' },
        careerStats: { matches: -5 }
    });
    assert.equal(migrated.config.mode, 'AI');
    assert.equal(migrated.config.winScore, 5);
    assert.equal(migrated.config.arena, 'CYBER');
    assert.equal(migrated.careerStats.matches, 0);
    assert.equal(savePersistedState(null, migrated), false);
});

test('evaluateMatchAchievements prevents PvP idle farming and unlocks Survival/Synergy milestones', () => {
    const pvpState = createDefaultState();
    const pvpUnlocked = evaluateMatchAchievements(pvpState, {
        mode: 'PVP',
        blueWon: true,
        redScore: 0,
        winScore: 5,
        bulletParries: 6
    });
    assert.deepEqual(pvpUnlocked, []);

    const survState = createDefaultState();
    const survUnlocked = evaluateMatchAchievements(survState, {
        mode: 'SURVIVAL',
        blueWon: false,
        survivalWave: 5,
        blueCardsCount: 4
    });
    assert.equal(survUnlocked.includes('SURVIVAL_5'), true);
    assert.equal(survUnlocked.includes('CARD_SYNERGY'), true);
});

test('loadPersistedState sanitizes non-finite numbers and SURVIVAL best wave', () => {
    const storage = createMemoryStorage({
        [STORAGE_KEY_V2]: JSON.stringify({
            version: 2,
            config: { mode: 'SURVIVAL' },
            careerStats: { matches: 'NaN', totalParries: Infinity, bestSurvivalWave: 7.9 },
            achievements: ['FIRST_WIN', 'FIRST_WIN', 'BOGUS_ID']
        })
    });
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.config.mode, 'SURVIVAL');
    assert.equal(loaded.careerStats.matches, 0);
    assert.equal(loaded.careerStats.totalParries, 0);
    assert.equal(loaded.careerStats.bestSurvivalWave, 7);
    assert.deepEqual(loaded.achievements, ['FIRST_WIN']);
});

test('portalAdapter handles PokiSDK, CrazyGames, and offline no-op safely', () => {
    const calls = [];
    const portal = createPortalAdapter({
        PokiSDK: {
            gameLoadingFinished: () => calls.push('poki:load'),
            gameplayStart: () => calls.push('poki:start'),
            gameplayStop: () => calls.push('poki:stop')
        },
        CrazyGames: {
            SDK: {
                game: {
                    gameplayStart: () => calls.push('cg:start'),
                    gameplayStop: () => calls.push('cg:stop'),
                    happytime: () => calls.push('cg:happy')
                }
            }
        }
    });
    assert.equal(portal.isPortalHosted(), true);
    portal.notifyLoadingFinished();
    portal.gameplayStart();
    portal.gameplayStart(); // duplicate start suppressed
    portal.happyTime();
    portal.gameplayStop();
    portal.gameplayStop(); // duplicate stop suppressed
    assert.deepEqual(calls, ['poki:load', 'poki:start', 'cg:start', 'cg:happy', 'poki:stop', 'cg:stop']);

    const offline = createPortalAdapter(null);
    assert.equal(offline.isPortalHosted(), false);
    offline.gameplayStart();
    offline.gameplayStop();
});

test('persistence preserves audio sliders, p2Theme, TRIALS/TRAINING modes, completedTrials, and new achievements', () => {
    const storage = createMemoryStorage({
        [STORAGE_KEY_V2]: JSON.stringify({
            version: 2,
            config: { mode: 'TRIALS', arena: 'PORTAL_LAB' },
            selectedTheme: 'PRISM_NEXUS',
            p2Theme: 'VOLT_GOLD',
            sfxVolume: 0.42,
            musicVolume: 0.15,
            careerStats: { completedTrials: [1, 2, 2, 99, 'bad', 8] },
            achievements: ['FIRST_WIN', 'TRIALS_MASTER']
        })
    });
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.config.mode, 'TRIALS');
    assert.equal(loaded.config.arena, 'PORTAL_LAB');
    assert.equal(loaded.selectedTheme, 'PRISM_NEXUS');
    assert.equal(loaded.p2Theme, 'CLASSIC', 'Locked theme VOLT_GOLD falls back to CLASSIC');
    assert.equal(loaded.sfxVolume, 0.42);
    assert.equal(loaded.musicVolume, 0.15);
    assert.deepEqual(loaded.careerStats.completedTrials, [1, 2, 8]);

    loaded.careerStats.completedTrials = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    loaded.achievements = ['FIRST_WIN'];
    const unlocked = evaluateMatchAchievements(loaded, {
        mode: 'TRIALS',
        blueWon: true,
        redScore: 0,
        winScore: 4,
        barrelKillByBlue: true
    });
    assert.equal(unlocked.includes('BARREL_CHAIN'), true);
    assert.equal(unlocked.includes('TRIALS_MASTER'), true);

    // TRAINING never records match victories or unlocks achievements
    const trainState = createDefaultState();
    const trainUnlocked = evaluateMatchAchievements(trainState, {
        mode: 'TRAINING',
        blueWon: true,
        barrelKillByBlue: true
    });
    assert.deepEqual(trainUnlocked, []);
});

test('ReplayRecorder buffers simulation snapshots up to maxFrames and plays back at 0.45x slow-mo', () => {
    const sim = new GameSimulation({
        config: { mode: 'TRAINING', arena: 'PORTAL_LAB', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    assert.equal(sim.setTrainingWeapon('RAILGUN'), true);
    const recorder = new ReplayRecorder(8);

    assert.equal(recorder.hasReplay(), false);
    assert.equal(recorder.startPlayback(), false);

    assert.equal(sim.shootGun(true), true);
    for (let i = 0; i < 12; i++) {
        sim.stepFixed(1000 / 60);
        recorder.record(sim);
    }

    assert.equal(recorder.frames.length, 8, 'Ring buffer must cap at maxFrames=8');
    assert.equal(recorder.hasReplay(), true);

    let completed = false;
    assert.equal(recorder.startPlayback(() => { completed = true; }), true);
    assert.equal(recorder.playing, true);

    const view1 = recorder.stepPlayback(1000 / 60);
    assert.ok(view1);
    assert.equal(view1.timeScale, 0.45);
    assert.equal(view1.config.mode, 'REPLAY');
    assert.equal(view1.getEffectiveArena(), 'PORTAL_LAB');
    assert.equal(view1.blueGun.weapon.id, 'RAILGUN');

    // Step enough simulated frames to reach the end and drain holdRemainingMs (650ms)
    for (let i = 0; i < 40; i++) {
        recorder.stepPlayback(100);
    }
    assert.equal(completed, true);
    assert.equal(recorder.playing, false);
});

test('P2PSession establishes BroadcastChannel Host/Guest handshake, relays packets, and closes cleanly', () => {
    const bus = new Map();
    class MockBroadcastChannel {
        constructor(name) {
            this.name = name;
            this.onmessage = null;
            if (!bus.has(name)) bus.set(name, new Set());
            bus.get(name).add(this);
        }
        postMessage(data) {
            const peers = bus.get(this.name);
            if (!peers) return;
            for (const peer of peers) {
                if (peer !== this && typeof peer.onmessage === 'function') {
                    peer.onmessage({ data });
                }
            }
        }
        close() {
            bus.get(this.name)?.delete(this);
        }
    }

    const code = generateRoomCode(() => 0.5);
    assert.equal(code.length, 6);

    const hostReceived = [];
    const guestReceived = [];
    const hostStatuses = [];
    const host = new P2PSession({
        BroadcastChannelCtor: MockBroadcastChannel,
        onMessage: (m) => hostReceived.push(m),
        onStatus: (s) => hostStatuses.push(s.state)
    });
    const guest = new P2PSession({
        BroadcastChannelCtor: MockBroadcastChannel,
        onMessage: (m) => guestReceived.push(m)
    });

    assert.equal(host.openBroadcastRoom(code, 'HOST'), code);
    assert.equal(guest.openBroadcastRoom(code, 'GUEST'), code);

    assert.equal(host.connected, true);
    assert.equal(guest.connected, true);
    assert.equal(hostStatuses.includes('CONNECTED'), true);

    assert.equal(guest.send({ t: 'INPUT_FIRE' }), true);
    assert.equal(host.send({ t: 'STATE', seq: 7 }), true);

    assert.equal(hostReceived.some(m => m.t === 'INPUT_FIRE'), true);
    assert.equal(guestReceived.some(m => m.t === 'STATE' && m.seq === 7), true);

    // Invalid WebSocket URL emits ERROR and returns false
    const badWs = new P2PSession({
        WebSocketCtor: class {},
        onStatus: (s) => hostStatuses.push(s.state)
    });
    assert.equal(badWs.connectWebSocket({ url: 'http://invalid', roomCode: code }), false);
    assert.equal(hostStatuses.includes('ERROR'), true);

    host.close();
    guest.close();
    badWs.close();
});

test('portalAdapter supports Poki v2 breaks, CrazyGames v3 mute listener, and safe fallback', async () => {
    const events = [];
    let settingsListener = null;
    const muteObserved = [];

    const cgPortal = createPortalAdapter({
        CrazyGames: {
            SDK: {
                init: async () => events.push('cg:init'),
                game: {
                    gameplayStart: () => events.push('cg:start'),
                    gameplayStop: () => events.push('cg:stop'),
                    settings: {
                        muteAudio: true,
                        addSettingsChangeListener: (fn) => { settingsListener = fn; }
                    }
                },
                ad: {
                    requestAd: (type, handlers) => {
                        events.push(`cg:ad:${type}`);
                        handlers.adStarted();
                        handlers.adFinished();
                    }
                }
            }
        }
    });

    assert.equal(cgPortal.getPlatformName(), 'CRAZYGAMES');
    assert.equal(cgPortal.canRequestAd(), true);
    assert.equal(cgPortal.canRewardedRevive(), true);
    await cgPortal.initSdk({ onPlatformMute: (m) => muteObserved.push(m) });
    assert.equal(cgPortal.isPlatformMuted(), true);
    settingsListener({ muteAudio: false });
    assert.equal(cgPortal.isPlatformMuted(), false);
    assert.deepEqual(muteObserved, [true, false]);

    cgPortal.gameplayStart();
    const midgameOk = await cgPortal.requestCommercialBreak({
        onAdStart: () => events.push('ad:start'),
        onAdEnd: () => events.push('ad:end')
    });
    assert.equal(midgameOk, true);
    const rewardRes = await cgPortal.requestRewardedBreak();
    assert.equal(rewardRes.granted, true);
    assert.ok(events.includes('cg:stop'));
    assert.ok(events.includes('cg:ad:rewarded'));

    const pokiPortal = createPortalAdapter({
        PokiSDK: {
            init: async () => {},
            commercialBreak: async () => {},
            rewardedBreak: async () => false
        }
    });
    assert.equal(pokiPortal.getPlatformName(), 'POKI');
    assert.equal(await pokiPortal.requestCommercialBreak(), true);
    assert.deepEqual(await pokiPortal.requestRewardedBreak(), { granted: false });
});
