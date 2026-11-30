import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    CARD_SYNERGIES,
    COSMETIC_THEMES,
    OVERDRIVE_CARDS,
    TRIAL_STAGES,
    WEAPON_KEYS
} from '../../src/core/constants.mjs';
import { createArenaLayout } from '../../src/core/entities.mjs';
import {
    getAiDifficultyTitle,
    localizeAchievement,
    localizeCard,
    localizeSynergy,
    localizeTheme,
    localizeTrial,
    localizeWeaponTip,
    SUPPORTED_LANGS,
    uiStr
} from '../../src/core/i18n.mjs';
import {
    BOSS_RUSH_STAGES,
    buildDailyChallengeStages,
    computeNextDailyStreak,
    CUSTOM_PRESETS
} from '../../src/core/modes.mjs';
import { decideAiAction } from '../../src/core/ai.mjs';
import { loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';
import { createRelayServer } from '../../scripts/relay-server.mjs';

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); }
    };
}

test('i18n translates all cards, synergies, themes, trials, weapons, and achievements to EN cleanly', () => {
    assert.deepEqual(SUPPORTED_LANGS, ['tr', 'en']);
    assert.equal(uiStr('tabMatch', 'en'), 'MATCH & WEAPONS');
    assert.equal(uiStr('tabMatch', 'tr'), 'MAÇ & SİLAHLAR');
    assert.equal(getAiDifficultyTitle('GOD', 'en'), 'LEGEND AI');

    for (const c of OVERDRIVE_CARDS) {
        const en = localizeCard(c, 'en');
        assert.ok(en.name && en.desc && en.name !== c.name, `Missing EN card copy for ${c.id}`);
    }
    for (const s of CARD_SYNERGIES) {
        const en = localizeSynergy(s, 'en');
        assert.ok(en.name && en.desc && en.name !== s.name, `Missing EN synergy copy for ${s.id}`);
    }
    for (const t of Object.values(COSMETIC_THEMES)) {
        const en = localizeTheme(t, 'en');
        assert.ok(en.name && en.desc && en.name !== t.name, `Missing EN theme copy for ${t.id}`);
    }
    for (const tr of TRIAL_STAGES) {
        const en = localizeTrial(tr, 'en');
        assert.ok(en.title.startsWith('TRIAL ') && en.desc !== tr.desc, `Missing EN trial copy for ${tr.trial}`);
    }
    for (const a of ACHIEVEMENTS) {
        const en = localizeAchievement(a, 'en');
        assert.ok(en.title && en.desc && en.title !== a.title, `Missing EN achievement copy for ${a.id}`);
    }
    for (const k of WEAPON_KEYS) {
        assert.notEqual(localizeWeaponTip(k, 'fallback', 'en'), 'fallback', `Missing EN weapon tip for ${k}`);
    }
});

test('modes.mjs produces deterministic seeded Daily stages, Boss Rush stages, and accurate streak counts', () => {
    const runA = buildDailyChallengeStages('2026-11-14');
    const runB = buildDailyChallengeStages('2026-11-14');
    const runOtherDay = buildDailyChallengeStages('2026-11-15');

    assert.equal(runA.length, 3);
    assert.deepEqual(runA, runB);
    assert.equal(runA[2].isBoss, true);
    assert.notDeepEqual(
        runA.map(s => `${s.arena}:${s.mutator}:${s.weaponMode}`),
        runOtherDay.map(s => `${s.arena}:${s.mutator}:${s.weaponMode}`)
    );

    assert.equal(BOSS_RUSH_STAGES.length, 5);
    assert.ok(BOSS_RUSH_STAGES.every(st => st.isBoss === true && st.difficulty === 'BOSS'));
    assert.equal(CUSTOM_PRESETS.length, 8);

    assert.equal(computeNextDailyStreak('', 0, '2026-11-14'), 1);
    assert.equal(computeNextDailyStreak('2026-11-14', 1, '2026-11-14'), 1);
    assert.equal(computeNextDailyStreak('2026-11-13', 2, '2026-11-14'), 3);
    assert.equal(computeNextDailyStreak('2026-11-10', 4, '2026-11-14'), 1);
});

test('DAILY and BOSS_RUSH advance through 3 stages, record career stats, and unlock achievements', () => {
    const storage = createMemoryStorage();
    const state = loadPersistedState(storage);
    state.lang = 'en';
    state.colorblindMode = true;
    savePersistedState(storage, state);
    const reloaded = loadPersistedState(storage);
    assert.equal(reloaded.lang, 'en');
    assert.equal(reloaded.colorblindMode, true);

    const sim = new GameSimulation({
        config: { mode: 'DAILY', ruleMode: 'CLASSIC' },
        lang: 'en',
        dailyDateKey: '2026-11-14',
        careerStats: reloaded.careerStats,
        achievements: reloaded.achievements
    });
    sim.restartMatch(true, { dailyDateKey: '2026-11-14', dailyStageIndex: 0 });
    sim.stepFixed(16.6667);

    // Win Daily stage 1 -> advance -> win stage 2 -> advance -> win stage 3
    for (let s = 0; s < 3; s++) {
        sim.blueScore = sim.getEffectiveWinScore();
        sim.finishMatch();
        if (s < 2) {
            assert.equal(sim.lastMatchSummary.dailyHasNext, true);
            assert.equal(sim.advanceDailyStage(), true);
        }
    }

    assert.equal(sim.lastMatchSummary.completedDaily, true);
    assert.equal(sim.careerStats.dailyClears, 1);
    assert.equal(sim.careerStats.dailyStreak, 1);
    assert.equal(sim.careerStats.lastDailyDate, '2026-11-14');
    assert.ok(sim.careerStats.dailyBestMs >= 1);
    assert.ok(sim.achievements.includes('DAILY_CHAMP'));

    sim.config.mode = 'BOSS_RUSH';
    sim.restartMatch(true, { bossRushIndex: 0 });
    for (let b = 0; b < BOSS_RUSH_STAGES.length; b++) {
        sim.blueScore = sim.getEffectiveWinScore();
        sim.finishMatch();
        if (b < BOSS_RUSH_STAGES.length - 1) {
            assert.equal(sim.lastMatchSummary.bossRushHasNext, true);
            assert.equal(sim.advanceBossRushStage(), true);
        }
    }
    assert.equal(sim.lastMatchSummary.bossRushWonTournament, true);
    assert.equal(sim.careerStats.bossRushClears, 1);
    assert.ok(sim.achievements.includes('BOSS_RUSHER'));
});

test('AI fires portal trick shots in PORTAL_LAB and withholds wasted low-ammo away shots', () => {
    const sim = new GameSimulation({ config: { mode: 'AI', arena: 'PORTAL_LAB', weaponMode: 'PISTOL' } });
    sim.restartMatch(true);
    const bounds = sim.getArenaBounds();
    const obstacles = createArenaLayout('PORTAL_LAB');
    const portals = obstacles.filter(o => o.type === 'PORTAL');
    assert.equal(portals.length, 2);

    // Align AI (right side) firing LEFT into portal[1] -> exits portal[0] right onto Blue at x=260
    sim.blueGun.x = 260;
    sim.blueGun.y = portals[0].y + portals[0].h / 2 - sim.blueGun.h / 2;
    sim.redGun.x = portals[1].x + 110;
    sim.redGun.y = portals[1].y + portals[1].h / 2 - sim.redGun.h / 2;
    sim.redGun.facing = -1;
    sim.redGun.angle = 0; // pose.fireAngle = PI -> hits portal[1] horizontally
    sim.redGun.ammo = 4;

    const portalShot = decideAiAction({
        gun: sim.redGun,
        target: sim.blueGun,
        bullets: [],
        supplyCrates: [],
        arenaObstacles: obstacles,
        bounds,
        gravity: 0.21,
        simTimeMs: 5000,
        difficulty: 'GOD',
        mutatorId: 'NONE',
        roundElapsedMs: 2500,
        rng: () => 0.5
    });
    assert.equal(portalShot, true);

    // Now test low-ammo guard when facing strictly away with no wall/portal hit toward target
    const openObstacles = createArenaLayout('CYBER');
    sim.blueGun.x = 220;
    sim.blueGun.y = 320;
    sim.redGun.x = 960;
    sim.redGun.y = 320;
    sim.redGun.facing = 1; // Facing right wall, away from Blue at left
    sim.redGun.angle = 0.08;
    sim.redGun.ammo = 1;

    const strayLowAmmoShot = decideAiAction({
        gun: sim.redGun,
        target: sim.blueGun,
        bullets: [],
        supplyCrates: [],
        arenaObstacles: openObstacles,
        bounds,
        gravity: 0.21,
        simTimeMs: 9000,
        difficulty: 'SMART',
        mutatorId: 'ONE_CHAMBER',
        roundElapsedMs: 3000,
        rng: () => 0.1
    });
    assert.equal(strayLowAmmoShot, false);
});

test('queueNetworkSnapshot blends small deltas smoothly and snaps jumps > 160px', () => {
    const host = new GameSimulation({ config: { mode: 'P2P', weaponMode: 'PISTOL' } });
    const guest = new GameSimulation({ config: { mode: 'P2P', weaponMode: 'PISTOL' } });
    host.restartMatch(true);
    guest.restartMatch(true);

    const s1 = host.getSnapshot();
    guest.queueNetworkSnapshot(s1);
    assert.equal(guest.blueGun.x, s1.blueGun.x);

    const s2 = structuredClone(s1);
    s2.blueGun.x += 40;
    s2.simTimeMs += 32;
    guest.queueNetworkSnapshot(s2);
    // Position held for interpolation rather than teleporting
    assert.equal(guest.blueGun.x, s1.blueGun.x);
    guest.interpolateNetworkState(0.5);
    assert.ok(Math.abs(guest.blueGun.x - (s1.blueGun.x + 20)) < 1e-9);

    // Distance > 160px forces immediate snap (e.g. respawn/desync reset)
    const s3 = structuredClone(s2);
    s3.blueGun.x += 220;
    guest.queueNetworkSnapshot(s3);
    assert.equal(guest.blueGun.x, s3.blueGun.x);
});

test('createRelayServer relays live WebSocket P2PSession handshake and state over TCP localhost', async () => {
    const { server } = createRelayServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    const url = `ws://127.0.0.1:${port}`;

    let hostStatus = '';
    const hostMsgs = [];
    const guestMsgs = [];

    const host = new P2PSession({
        WebSocketCtor: globalThis.WebSocket,
        onStatus: (s) => { hostStatus = `${s.state}:${s.detail}`; },
        onMessage: (m) => hostMsgs.push(m)
    });
    const guest = new P2PSession({
        WebSocketCtor: globalThis.WebSocket,
        onStatus: () => {},
        onMessage: (m) => guestMsgs.push(m)
    });

    const waitUntil = (pred, timeoutMs = 4000) => new Promise((resolve, reject) => {
        const start = Date.now();
        const iv = setInterval(() => {
            if (pred()) {
                clearInterval(iv);
                resolve();
            } else if (Date.now() - start > timeoutMs) {
                clearInterval(iv);
                reject(new Error(`Timeout waiting for predicate (hostStatus=${hostStatus})`));
            }
        }, 15);
    });

    try {
        host.connectWebSocket({ url, roomCode: 'LIVETCP1', role: 'HOST' });
        await waitUntil(() => host.ws && host.ws.readyState === 1 && hostStatus.startsWith('WAITING:'));

        guest.connectWebSocket({ url, roomCode: 'LIVETCP1', role: 'GUEST' });
        await waitUntil(() => host.connected && guest.connected);

        assert.equal(hostMsgs.some(m => m.t === 'HELLO'), true);
        assert.equal(guestMsgs.some(m => m.t === 'WELCOME'), true);

        host.send({ t: 'STATE', seq: 77, round: 2 });
        await waitUntil(() => guestMsgs.some(m => m.t === 'STATE' && m.seq === 77));
        assert.equal(guestMsgs.find(m => m.seq === 77).round, 2);

        guest.send({ t: 'INPUT_FIRE', seq: 88 });
        await waitUntil(() => hostMsgs.some(m => m.t === 'INPUT_FIRE' && m.seq === 88));
    } finally {
        host.close();
        guest.close();
        await new Promise((resolve) => server.close(resolve));
    }
});
