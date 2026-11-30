import test from 'node:test';
import assert from 'node:assert/strict';

import {
    FIXED_DT_MS,
    OVERDRIVE_CARDS
} from '../../src/core/constants.mjs';
import {
    loadPersistedState,
    savePersistedState,
    STORAGE_KEY_V2
} from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';

function makeSeededRng(seed = 2026) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createMemoryStorage(initial = {}) {
    const map = new Map(Object.entries(initial));
    return {
        getItem(k) { return map.has(k) ? map.get(k) : null; },
        setItem(k, v) { map.set(k, String(v)); },
        removeItem(k) { map.delete(k); }
    };
}

test('Faz 31: DODGE training dummy fires evasive downward/away hops and respects cycle labels', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3101),
        lang: 'tr',
        config: { mode: 'TRAINING', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();

    assert.equal(sim.trainingDummyMode, 'OFF');
    assert.equal(sim.toggleTrainingDummyAi(), true);
    assert.equal(sim.trainingDummyMode, 'FIGHT');
    assert.equal(sim.toggleTrainingDummyAi(), true);
    assert.equal(sim.trainingDummyMode, 'DODGE');
    const toggleEvs = sim.consumeEvents();
    assert.ok(toggleEvs.some(e => e.type === 'CALLOUT' && e.text === 'BOT: KAÇIN'));

    const bounds = sim.getArenaBounds();
    sim.blueGun.x = 220;
    sim.blueGun.y = 320;
    sim.redGun.x = 1020;
    sim.redGun.y = bounds.bottom - 120;
    sim.redGun.vy = 1.6;
    sim.redGun.facing = 1;
    sim.redGun.angle = 0.72; // aimX > 0 (away from blue on left), aimY > 0.12 (downward recoil lift)
    sim.redGun.ammo = 4;
    sim.redGun.isReloading = false;
    sim.redGun.lastShotTime = -9999;
    sim.bullets = [];

    sim.stepFixed(FIXED_DT_MS);
    assert.ok(sim.bullets.some(b => !b.isBlue), 'DODGE dummy fires evasive away-and-downward hop shot');

    assert.equal(sim.toggleTrainingDummyAi(), false);
    assert.equal(sim.trainingDummyMode, 'OFF');
});

test('Faz 31: persistence roundtrips bossRushBestMs and clamps invalid values cleanly', () => {
    const storage = createMemoryStorage();
    const state = loadPersistedState(storage);
    assert.equal(state.careerStats.bossRushBestMs, 0);

    state.careerStats.bossRushBestMs = 42150.7;
    savePersistedState(storage, state);

    const reloaded = loadPersistedState(storage);
    assert.equal(reloaded.careerStats.bossRushBestMs, 42150);

    storage.setItem(STORAGE_KEY_V2, JSON.stringify({
        careerStats: { bossRushBestMs: -999 }
    }));
    assert.equal(loadPersistedState(storage).careerStats.bossRushBestMs, 0);
});

test('Faz 31: CARD_DRAFT snapshot is structuredClone-safe, tracks per-side rerolls, and hydrates Guest P2P state', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3102),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CARDS', winScore: 3 }
    });
    sim.startFromReady();

    // Blue scores -> Red gets CARD_DRAFT with Red's independent reroll counter
    sim.blueScore = 1;
    sim.lastRoundWinner = 'blue';
    sim.gameState = 'ROUND_OVER';
    sim.advanceAfterRoundOver();

    assert.equal(sim.gameState, 'CARD_DRAFT');
    assert.equal(sim.pendingCardDraft.recipientSide, 'red');
    assert.equal(sim.pendingCardDraft.rerollsLeft, 1);

    const redRerolled = sim.rerollDraftCards();
    assert.equal(redRerolled, true);
    assert.equal(sim.draftRerollsBySide.red, 0);
    assert.equal(sim.draftRerollsBySide.blue, 1, 'Red reroll must not consume Blue reroll budget');
    assert.equal(sim.rerollDraftCards(), false);

    // Pick card on host while verifying snapshot serialization and guest hydration
    const snap = sim.getSnapshot();
    assert.equal(snap.pendingCardDraft.cards.length, 3);
    assert.equal(typeof snap.pendingCardDraft.cards[0].apply, 'undefined', 'Snapshot strips non-cloneable card apply functions');
    const cloned = structuredClone(snap);

    const guestSim = new GameSimulation({
        rng: makeSeededRng(999),
        config: { mode: 'P2P', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CARDS', winScore: 3 }
    });
    guestSim.applyNetworkState(cloned, true);

    assert.equal(guestSim.gameState, 'CARD_DRAFT');
    assert.equal(guestSim.pendingCardDraft.recipientSide, 'red');
    assert.equal(guestSim.draftRerollsBySide.red, 0);
    assert.equal(guestSim.draftRerollsBySide.blue, 1);
    assert.equal(guestSim.pendingCardDraft.cards[0].id, cloned.pendingCardDraft.cards[0].id);

    // Leaving CARD_DRAFT clears guest pendingCardDraft
    sim.pickDraftCard(0);
    guestSim.applyNetworkState(structuredClone(sim.getSnapshot()), true);
    assert.equal(guestSim.gameState, 'PLAYING');
    assert.equal(guestSim.pendingCardDraft, null);
});

test('Faz 31: P2PSession.close clears socket/channel/peer handlers and connectWebSocket handles invalid URL safely', () => {
    const fakeChannel = { onmessage: () => {}, onerror: () => {}, close() {} };
    const fakeDc = { onopen: () => {}, onmessage: () => {}, onerror: () => {}, onclose: () => {}, close() {} };
    const fakePc = { ondatachannel: () => {}, oniceconnectionstatechange: () => {}, onicecandidate: () => {}, close() {} };
    const fakeWs = { onopen: () => {}, onmessage: () => {}, onerror: () => {}, onclose: () => {}, close() {} };

    const session = new P2PSession({
        WebSocketCtor: class ThrowingWs {
            constructor() { throw new Error('Invalid WebSocket URL'); }
        }
    });
    assert.equal(session.connectWebSocket({ url: 'not-a-ws-url', roomCode: 'ROOM1', role: 'HOST' }), false);

    session.channel = fakeChannel;
    session.dc = fakeDc;
    session.pc = fakePc;
    session.ws = fakeWs;
    session.close();

    assert.equal(fakeChannel.onmessage, null);
    assert.equal(fakeChannel.onerror, null);
    assert.equal(fakeDc.onopen, null);
    assert.equal(fakeDc.onmessage, null);
    assert.equal(fakeDc.onerror, null);
    assert.equal(fakeDc.onclose, null);
    assert.equal(fakePc.ondatachannel, null);
    assert.equal(fakePc.oniceconnectionstatechange, null);
    assert.equal(fakePc.onicecandidate, null);
    assert.equal(fakeWs.onopen, null);
    assert.equal(fakeWs.onmessage, null);
    assert.equal(fakeWs.onerror, null);
    assert.equal(fakeWs.onclose, null);
});

test('Faz 31: SURVIVAL boss wave +1 LIFE emits SCORE_UPDATED and HUD_DIRTY before CARD_DRAFT', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3103),
        config: { mode: 'SURVIVAL', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CARDS', winScore: 5 }
    });
    sim.startFromReady();
    sim.survivalWave = 5;
    sim.survivalLives = 2;
    sim.lastRoundWinner = 'blue';
    sim.gameState = 'ROUND_OVER';
    sim.consumeEvents();

    sim.advanceAfterRoundOver();
    const evs = sim.consumeEvents();

    const scoreEv = evs.find(e => e.type === 'SCORE_UPDATED');
    assert.ok(scoreEv, 'Emits SCORE_UPDATED when Survival wave advances');
    assert.equal(scoreEv.survivalLives, 3);
    assert.equal(scoreEv.survivalWave, 6);
    assert.ok(evs.some(e => e.type === 'HUD_DIRTY'), 'Emits HUD_DIRTY so Survival lives badge updates immediately');
    assert.equal(sim.gameState, 'CARD_DRAFT');
});

test('Faz 32: Sudden Death 2.5s window emits SD_WARNING, per-second SD_TICK, and SoundEngine dispatches SD_TICK', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3104),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'FAST_SUDDEN', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.roundElapsedMs = 7490; // FAST_SUDDEN sdStart = 10000ms -> window starts at 7500ms
    sim.consumeEvents();

    const collected = [];
    for (let i = 0; i < 160; i++) {
        sim.stepFixed(FIXED_DT_MS);
        collected.push(...sim.consumeEvents());
    }

    const sdWarn = collected.find(e => e.type === 'SD_WARNING');
    assert.ok(sdWarn && sdWarn.remainingMs <= 2500 && sdWarn.remainingMs > 0);

    const sdTicks = collected.filter(e => e.type === 'SFX' && e.name === 'SD_TICK');
    assert.ok(sdTicks.length >= 2, `Expected >=2 SD_TICK events during countdown, got ${sdTicks.length}`);

    let playCount = 0;
    const audio = new SoundEngine();
    audio.playSdTick = () => { playCount++; };
    audio.handleEvents([{ type: 'SFX', name: 'SD_TICK', remainingMs: 1200 }]);
    assert.equal(playCount, 1);
});

test('Faz 32: Poligon 2.0 removeTrainingCardAt, resetTrainingTelemetry, setTrainingArena, and fast-cooldown work cleanly', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3105),
        config: { mode: 'TRAINING', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();

    assert.equal(OVERDRIVE_CARDS.length, 18);
    assert.equal(sim.addTrainingCard('TURBO_CHAMBER'), true);
    assert.equal(sim.addTrainingCard('DRUM_MAG'), true);
    assert.deepEqual(sim.blueGun.cards, ['TURBO_CHAMBER', 'DRUM_MAG']);

    assert.equal(sim.removeTrainingCardAt(0), true);
    assert.deepEqual(sim.blueGun.cards, ['DRUM_MAG']);
    assert.equal(sim.removeTrainingCardAt(99), false);

    assert.equal(sim.toggleTrainingFastCooldown(true), true);
    sim.blueGun.ammo = 0;
    sim.blueGun.isReloading = true;
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.blueGun.isReloading, false);
    assert.equal(sim.blueGun.ammo, sim.blueGun.getEffectiveMaxAmmo());

    sim.trainingTelemetry.shots = 12;
    sim.trainingTelemetry.hits = 6;
    assert.equal(sim.setTrainingArena('CANYON'), true);
    assert.equal(sim.config.arena, 'CANYON');
    assert.deepEqual(sim.blueGun.cards, ['DRUM_MAG'], 'setTrainingArena preserves loaded card loadout');
    assert.equal(sim.trainingTelemetry.shots, 12, 'setTrainingArena preserves telemetry until explicit reset');

    assert.equal(sim.resetTrainingTelemetry(), true);
    assert.equal(sim.trainingTelemetry.shots, 0);
    assert.equal(sim.trainingTelemetry.hits, 0);
});
