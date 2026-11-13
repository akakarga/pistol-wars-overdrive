import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ARENAS,
    ARCADE_STAGES,
    CARD_SYNERGIES,
    CHAOS_ROULETTE_POOL,
    CONTROL_PRESETS,
    FIXED_DT_MS,
    SUDDEN_DEATH_START_MS,
    WEAPON_KEYS,
    WEAPON_LADDER_ORDER,
    WEAPONS
} from '../../src/core/constants.mjs';
import { createArenaZones } from '../../src/core/entities.mjs';
import { inferAiPersonality, pickAiCard } from '../../src/core/ai.mjs';
import {
    localizeAccolade,
    localizeArcadeStage,
    localizePresetName,
    localizeSynergy,
    localizeWeaponName,
    uiStr
} from '../../src/core/i18n.mjs';
import { loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { isEditableTarget, resolveKeyFireSide } from '../../src/input/inputManager.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';

function makeSeededRng(seed = 2026) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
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

test('resolveKeyFireSide and CONTROL_PRESETS route simultaneous 2P keys without conflict', () => {
    assert.equal(Object.keys(CONTROL_PRESETS).length, 4);

    assert.equal(resolveKeyFireSide('Space', ' ', 'DEFAULT'), 'P1');
    assert.equal(resolveKeyFireSide('ArrowUp', 'ArrowUp', 'DEFAULT'), 'P2');

    assert.equal(resolveKeyFireSide('KeyA', 'a', 'WIDE_AL'), 'P1');
    assert.equal(resolveKeyFireSide('KeyL', 'L', 'WIDE_AL'), 'P2');

    assert.equal(resolveKeyFireSide('KeyE', 'e', 'LAPTOP_EO'), 'P1');
    assert.equal(resolveKeyFireSide('KeyO', 'o', 'LAPTOP_EO'), 'P2');

    assert.equal(resolveKeyFireSide('KeyQ', 'q', 'WIDE_QP'), 'P1');
    assert.equal(resolveKeyFireSide('KeyP', 'p', 'WIDE_QP'), 'P2');

    // Fallback when KeyboardEvent.code is empty (synthetic events)
    assert.equal(resolveKeyFireSide('', ' ', 'DEFAULT'), 'P1');
    assert.equal(resolveKeyFireSide('', 'ArrowUp', 'DEFAULT'), 'P2');
    assert.equal(resolveKeyFireSide('', 'A', 'WIDE_AL'), 'P1');
    assert.equal(resolveKeyFireSide('', 'L', 'WIDE_AL'), 'P2');

    // Editable targets must suppress game hotkeys
    assert.equal(isEditableTarget({ tagName: 'INPUT' }), true);
    assert.equal(isEditableTarget({ tagName: 'select' }), true);
    assert.equal(isEditableTarget({ tagName: 'textarea' }), true);
    assert.equal(isEditableTarget({ tagName: 'div', isContentEditable: true }), true);
    assert.equal(isEditableTarget({ tagName: 'CANVAS' }), false);
    assert.equal(isEditableTarget({ tagName: 'BUTTON' }), false);
    assert.equal(isEditableTarget(null), false);
});

test('queueShotInput fires P1 and P2 simultaneously, freezes across hitStop, and alternates tie-break order', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(101),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.consumeEvents();

    // Queue both players in the exact same frame
    assert.equal(sim.queueShotInput(true, 115), true);
    assert.equal(sim.queueShotInput(false, 115), true);
    sim.stepFixed(FIXED_DT_MS);

    assert.equal(sim.matchStats.shotsFired.blue, 1, 'Blue gun must fire on simultaneous tick');
    assert.equal(sim.matchStats.shotsFired.red, 1, 'Red gun must fire on simultaneous tick');
    const r1Dirs = sim.consumeEvents().filter(e => e.type === 'MUZZLE_FLASH').map(e => e.dir);
    assert.equal(r1Dirs.length, 2, 'Round 1 simultaneous frame emits 2 MUZZLE_FLASH events');

    // Hit-stop buffer preservation: input queued during hitStop must survive until hitStop ends
    sim.triggerHitStop(40);
    sim.blueGun.lastShotTime = -9999;
    sim.redGun.lastShotTime = -9999;
    sim.queueShotInput(false, 115);
    sim.stepFixed(16);
    assert.equal(sim.matchStats.shotsFired.red, 1, 'Shot stays buffered during hitStop freeze');
    assert.ok(sim.shotBufferMs.red > 0);
    sim.stepFixed(30); // exits hitStop
    sim.stepFixed(FIXED_DT_MS); // drains buffer
    assert.equal(sim.matchStats.shotsFired.red, 2, 'Buffered shot fires immediately after hitStop');

    // Dry fire warning throttling during reload
    sim.blueGun.ammo = 0;
    sim.blueGun.isReloading = true;
    sim.blueGun.reloadStart = sim.simTimeMs;
    sim.consumeEvents();
    sim.queueShotInput(true, 100);
    sim.queueShotInput(true, 100); // second immediate press is throttled
    const dryEvents = sim.consumeEvents().filter(e => e.type === 'SFX' && e.name === 'DRY_FIRE');
    assert.equal(dryEvents.length, 1, 'Dry fire feedback fires once per throttle window');

    // Round 2 alternates drain priority vs Round 1
    sim.currentRound = 2;
    sim.blueGun.isReloading = false;
    sim.blueGun.ammo = 4;
    sim.blueGun.facing = 1;
    sim.redGun.facing = -1;
    sim.blueGun.lastShotTime = -9999;
    sim.redGun.lastShotTime = -9999;
    sim.consumeEvents();
    sim.queueShotInput(true, 115);
    sim.queueShotInput(false, 115);
    sim.stepFixed(FIXED_DT_MS);
    const r2Dirs = sim.consumeEvents().filter(e => e.type === 'MUZZLE_FLASH').map(e => e.dir);
    assert.equal(r2Dirs.length, 2);
    assert.notEqual(r2Dirs[0], r1Dirs[0], 'Drain tie-break alternates by round parity');
});

test('SLIPSTREAM arena creates UPDRAFT wind zones, lifts guns vertically, and animates horizontal bumper', () => {
    const zones = createArenaZones('SLIPSTREAM');
    assert.ok(zones.length >= 1 && zones.some(z => z.kind === 'UPDRAFT'));

    const sim = new GameSimulation({
        rng: makeSeededRng(77),
        config: { mode: 'PVP', arena: 'SLIPSTREAM', weaponMode: 'PISTOL', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();

    assert.ok(sim.arenaObstacles.some(o => o.moveAxis === 'x'), 'SLIPSTREAM requires horizontal moving bumper');
    const bumper = sim.arenaObstacles.find(o => o.moveAxis === 'x');
    const startX = bumper.x;

    // Place Blue gun inside the updraft zone and Red gun well outside
    const updraft = sim.arenaZones.find(z => z.kind === 'UPDRAFT');
    sim.blueGun.x = updraft.x + updraft.w / 2 - sim.blueGun.w / 2;
    sim.blueGun.y = updraft.y + updraft.h / 2;
    sim.blueGun.vx = 0;
    sim.blueGun.vy = 0;

    sim.redGun.x = ARENAS.SLIPSTREAM.id ? sim.getArenaBounds().right - 80 : 1120;
    sim.redGun.y = updraft.y + updraft.h / 2;
    sim.redGun.vx = 0;
    sim.redGun.vy = 0;

    for (let i = 0; i < 18; i++) sim.stepFixed(FIXED_DT_MS);

    assert.ok(sim.blueGun.vy < sim.redGun.vy, 'Gun inside UPDRAFT should fall slower / lift upward relative to outside');
    assert.notEqual(bumper.x, startX, 'Horizontal SLIPSTREAM bumper must translate smoothly');
});

test('CHAOS_ROULETTE resolves active round mutator and LADDER advances weapons across rounds', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(303),
        config: { mode: 'PVP', mutator: 'CHAOS_ROULETTE', weaponMode: 'LADDER', arena: 'CYBER', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();

    const firstMut = sim.getEffectiveMutator();
    assert.ok(CHAOS_ROULETTE_POOL.includes(firstMut), `Expected roulette mutator from pool, got ${firstMut}`);
    assert.equal(sim.blueGun.weapon.id, WEAPON_LADDER_ORDER[0], 'Ladder starts at first weapon');

    sim.blueScore = 2;
    sim.redScore = 1;
    sim.rollRoundMutator();
    sim.assignRoundWeapons();
    const secondMut = sim.getEffectiveMutator();
    assert.ok(CHAOS_ROULETTE_POOL.includes(secondMut));
    assert.notEqual(secondMut, firstMut, 'Roulette avoids repeating identical mutator back-to-back');
    assert.equal(sim.blueGun.weapon.id, WEAPON_LADDER_ORDER[Math.min(2, WEAPON_LADDER_ORDER.length - 1)]);
    assert.equal(sim.redGun.weapon.id, WEAPON_LADDER_ORDER[Math.min(1, WEAPON_LADDER_ORDER.length - 1)]);
});

test('AI personality adapts by arena/weapon/score and guides card preference', () => {
    assert.equal(inferAiPersonality({ arena: 'PORTAL_LAB', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 0, redScore: 0 }), 'TRICKSHOT');
    assert.equal(inferAiPersonality({ arena: 'ORBITAL', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 0, redScore: 0 }), 'SNIPER');
    assert.equal(inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'RAILGUN', blueScore: 0, redScore: 0 }), 'SNIPER');
    assert.equal(inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 0, redScore: 0 }), 'BALANCED');
    assert.equal(inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'SMG', blueScore: 0, redScore: 0 }), 'AGGRESSOR');
    assert.equal(inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 3, redScore: 1 }), 'AGGRESSOR');

    const balancedPick = pickAiCard(
        [{ id: 'DRUM_MAG' }, { id: 'RICOCHET_PLUS' }, { id: 'OPTIC_LOCK' }],
        [],
        'BALANCED'
    );
    const trickPick = pickAiCard(
        [{ id: 'DRUM_MAG' }, { id: 'RICOCHET_PLUS' }, { id: 'OPTIC_LOCK' }],
        [],
        'TRICKSHOT'
    );
    assert.equal(balancedPick.id, 'OPTIC_LOCK');
    assert.equal(trickPick.id, 'RICOCHET_PLUS', 'TRICKSHOT personality prioritizes RICOCHET_PLUS over OPTIC_LOCK');
});

test('rerollDraftCards, computeMatchAccolades, sessionSetScore, and triggerRematch operate consistently', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(505),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CARDS', winScore: 3 }
    });
    sim.startFromReady();

    // Force a clean round loss for Red to open CARD_DRAFT
    sim.blueScore = 1;
    sim.lastRoundWinner = 'blue';
    sim.redGun.alive = false;
    sim.handleRoundPointScored(true);
    for (let i = 0; i < 85; i++) sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.gameState, 'CARD_DRAFT');
    assert.equal(sim.draftRerollsLeft, 1);

    const firstIds = sim.pendingCardDraft.cards.map(c => c.id);
    assert.equal(sim.rerollDraftCards(), true, 'First draft reroll must succeed');
    assert.equal(sim.draftRerollsLeft, 0);
    assert.equal(sim.rerollDraftCards(), false, 'Second draft reroll must be rejected');
    assert.notDeepEqual(sim.pendingCardDraft.cards.map(c => c.id), firstIds, 'Reroll offers fresh cards');

    sim.pickDraftCard(0);
    sim.consumeEvents();

    // Finish match 3 - 0 and verify sessionSetScore + aligned localized accolades
    sim.blueScore = 3;
    sim.redScore = 0;
    sim.lastRoundWinner = 'blue';
    sim.matchStats.bulletParries = 3;
    sim.matchStats.ricochetKills.blue = 1;
    sim.redGun.alive = false;
    sim.handleRoundPointScored(true);
    for (let i = 0; i < 85; i++) sim.stepFixed(FIXED_DT_MS);

    assert.equal(sim.gameState, 'GAMEOVER');
    assert.equal(sim.sessionSetScore.blue, 1);
    assert.ok(sim.lastMatchSummary.accolades.includes('FLAWLESS'));
    assert.ok(sim.lastMatchSummary.accolades.includes('PARRY_MASTER'));
    for (const accId of sim.lastMatchSummary.accolades) {
        assert.notEqual(localizeAccolade(accId, 'tr').title, accId, `Missing TR accolade copy for ${accId}`);
        assert.notEqual(localizeAccolade(accId, 'en').title, accId, `Missing EN accolade copy for ${accId}`);
    }

    // Rematch with randomArena preserves sessionSetScore and rotates arena
    const oldArena = sim.config.arena;
    sim.triggerRematch({ randomArena: true });
    assert.notEqual(sim.config.arena, oldArena, 'Random arena rematch selects a different arena');
    assert.equal(sim.sessionSetScore.blue, 1, 'Rematch retains sessionSetScore');

    // Switching out of PVP/P2P resets sessionSetScore
    sim.config.mode = 'AI';
    sim.restartMatch(false);
    assert.deepEqual(sim.sessionSetScore, { blue: 0, red: 0 });
});

test('P2PSession localization, snapshot SLIPSTREAM/mutator sync, SD_WARNING, and persistence roundtrip', () => {
    const p2p = new P2PSession({ lang: 'en', onStatus: () => {}, onMessage: () => {} });
    assert.equal(p2p.txt('TÜRKÇE', 'ENGLISH'), 'ENGLISH');
    p2p.setLanguage('tr');
    assert.equal(p2p.txt('TÜRKÇE', 'ENGLISH'), 'TÜRKÇE');

    // Host -> Guest snapshot sync for SLIPSTREAM zones, mutator, and winScore
    const host = new GameSimulation({
        rng: makeSeededRng(11),
        config: { mode: 'P2P', arena: 'SLIPSTREAM', mutator: 'LOW_GRAV', weaponMode: 'PISTOL', ruleMode: 'CLASSIC', winScore: 7 }
    });
    host.startFromReady();
    const snap = host.getSnapshot();

    const guest = new GameSimulation({ rng: makeSeededRng(12), config: { mode: 'P2P', arena: 'CYBER', mutator: 'NONE', winScore: 5 } });
    guest.applyNetworkState(snap, true);
    assert.equal(guest.config.arena, 'SLIPSTREAM');
    assert.equal(guest.config.mutator, 'LOW_GRAV');
    assert.equal(guest.config.winScore, 7);
    assert.equal(guest.arenaZones.length, snap.arenaZones.length);

    // Sudden Death 2s pre-warning event
    const sdSim = new GameSimulation({
        rng: makeSeededRng(99),
        config: { mode: 'PVP', arena: 'CYBER', mutator: 'FAST_SUDDEN', ruleMode: 'CLASSIC' }
    });
    sdSim.startFromReady();
    sdSim.roundElapsedMs = 8100;
    sdSim.consumeEvents();
    sdSim.stepFixed(FIXED_DT_MS);
    const evs = sdSim.consumeEvents();
    assert.equal(evs.some(e => e.type === 'SD_WARNING'), true, 'Emits SD_WARNING 2s before walls close');
    assert.ok(SUDDEN_DEATH_START_MS > 10000);

    // Persistence controlPreset + LADDER validation
    const storage = createMemoryStorage();
    savePersistedState(storage, {
        controlPreset: 'WIDE_AL',
        config: { mode: 'PVP', weaponMode: 'LADDER', arena: 'SLIPSTREAM', mutator: 'CHAOS_ROULETTE', ruleMode: 'CARDS', aiDifficulty: 'SMART', winScore: 5 }
    });
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.controlPreset, 'WIDE_AL');
    assert.equal(loaded.config.weaponMode, 'LADDER');
    assert.equal(loaded.config.arena, 'SLIPSTREAM');
    assert.equal(loaded.config.mutator, 'CHAOS_ROULETTE');

    // Invalid preset sanitizes safely back to DEFAULT
    savePersistedState(storage, { controlPreset: 'BOGUS_KEYMAP' });
    assert.equal(loadPersistedState(storage).controlPreset, 'DEFAULT');

    // i18n Phase 10 coverage
    assert.notEqual(localizeArcadeStage(ARCADE_STAGES[0], 'en').title, ARCADE_STAGES[0].title);
    assert.equal(localizeWeaponName(WEAPONS[WEAPON_KEYS[0]], 'en').length > 0, true);
    assert.notEqual(localizePresetName('WIDE_AL', 'en'), localizePresetName('WIDE_AL', 'tr'));
    for (const syn of CARD_SYNERGIES) {
        assert.ok(localizeSynergy(syn, 'en').badge.startsWith('SYNERGY:'));
    }
    assert.ok(uiStr('keyTestBothOk', 'en').length > 0);
});
