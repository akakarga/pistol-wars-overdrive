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
