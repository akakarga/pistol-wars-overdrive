import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ARENAS,
    ARCADE_STAGES,
    CARD_SYNERGIES,
    CHAOS_ROULETTE_POOL,
    CONTROL_PRESETS,
    FIXED_DT_MS,
    OVERDRIVE_CARDS,
    SUDDEN_DEATH_START_MS,
    WEAPON_KEYS,
    WEAPON_LADDER_ORDER,
    WEAPONS
} from '../../src/core/constants.mjs';
import { createArenaZones } from '../../src/core/entities.mjs';
import { traceMultiBounceRay } from '../../src/core/geometry.mjs';
import { inferAiPersonality, pickAiCard } from '../../src/core/ai.mjs';
import {
    localizeAccolade,
    localizeArcadeStage,
    localizeCard,
    localizePresetName,
    localizeSynergy,
    localizeWeaponName,
    uiStr
} from '../../src/core/i18n.mjs';
import { loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { isEditableTarget, resolveKeyFireSide } from '../../src/input/inputManager.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { VerletWorld } from '../../src/render/verletPhysics.mjs';
import { WebGLPostProcessor, parseHexRgbNormalized } from '../../src/render/webglPostProcessor.mjs';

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

    // Synergy completion prioritization when owned partner card is present
    const synergyPick = pickAiCard(
        [{ id: 'OPTIC_LOCK' }, { id: 'FEATHER_FRAME' }, { id: 'HEAVY_CALIBER' }],
        ['BLAST_CORE'],
        'BALANCED'
    );
    assert.equal(synergyPick.id, 'HEAVY_CALIBER', 'AI prioritizes completing SYN_RAIL_CRUSHER synergy');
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
    for (let i = 0; i < 115; i++) sim.stepFixed(FIXED_DT_MS);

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

test('Faz 11-15: traceMultiBounceRay, specular wall bounce, Gyro Air-Brake, Pinball shockwave, Boss archetypes, and Replay events', () => {
    // 1. English card copy accuracy check (Faz 11)
    const turboEn = localizeCard(OVERDRIVE_CARDS.find(c => c.id === 'TURBO_CHAMBER'), 'en');
    const drumEn = localizeCard(OVERDRIVE_CARDS.find(c => c.id === 'DRUM_MAG'), 'en');
    assert.ok(turboEn.desc.includes('38%') && turboEn.desc.includes('28%'));
    assert.equal(drumEn.badge, 'AMMO +2');

    // 2. Multi-bounce raycast across arena walls
    const sim = new GameSimulation({
        rng: makeSeededRng(777),
        config: { mode: 'PVP', arena: 'ORBITAL', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    const bounds = sim.getArenaBounds();
    const raySegs = traceMultiBounceRay(400, 360, 0.92, -0.39, 1800, 2, bounds, []);
    assert.ok(raySegs.length >= 2, 'traceMultiBounceRay produces multiple specular segments');
    assert.equal(raySegs[0].hitType, 'WALL');

    // 3. Tap-vs-Hold Gyro Air-Brake & Focus Aim Sweep + Release Snap-Shot (Faz 12)
    sim.blueGun.vy = 7.5;
    sim.setHoldInput(true, true);
    for (let i = 0; i < 26; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.equal(sim.blueGun.isFocusBraking(), true, 'Holding >= 90ms engages Gyro Air-Brake');
    assert.ok(sim.blueGun.vy < 3.0, 'Gyro Air-Brake dampens vertical fall velocity');
    // Release after >= 280ms queues precision snap-shot
    sim.blueGun.ammo = 4;
    sim.blueGun.lastShotTime = -9999;
    sim.setHoldInput(true, false);
    assert.equal(sim.shotBufferMs.blue > 0, true, 'Releasing after >= 280ms hold queues Focus Snap-Shot');

    // 4. Specular reflection preserves vertical momentum sign unless HOMING_ARC is active
    sim.bullets = [];
    sim.blueGun.x = bounds.right - 90;
    sim.blueGun.y = 220;
    sim.blueGun.facing = 1;
    sim.blueGun.angle = -0.35; // Aiming upward-right into right wall while redGun is much lower
    sim.redGun.y = 560;
    sim.shootGun(sim.blueGun);
    const shotBullet = sim.bullets[sim.bullets.length - 1];
    shotBullet.bouncesLeft = 2;
    assert.ok(shotBullet.vy < 0, 'Bullet starts moving upward');
    for (let i = 0; i < 12; i++) {
        shotBullet.update(1, bounds, sim.redGun);
        if (shotBullet.bouncedCount > 0) break;
    }
    assert.equal(shotBullet.bouncedCount > 0, true);
    assert.ok(shotBullet.vy < 0, 'True specular wall bounce preserves upward vy instead of auto-aiming downward');

    // 5. SYN_PINBALL shockwave knockback on wall/bumper bounce (Faz 14)
    sim.blueGun.addCard('RICOCHET_PLUS');
    sim.blueGun.addCard('GROWTH_SHOT');
    assert.equal(sim.blueGun.mods.pinballBounceShockwave, true);
    const redPrevVx = sim.redGun.vx;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.x = bounds.right - 55;
    sim.redGun.y = 260;
    sim.triggerPinballShockwave(bounds.right - 6, 260, true);
    assert.notEqual(sim.redGun.vx, redPrevVx, 'Pinball shockwave imparts physical impulse to nearby enemy gun');

    // 6. Boss Archetypes: IRON_TURTLE shield reboot, VOLT_PHANTOM blink, OMEGA_AEGIS Phase 2 (Faz 14)
    const bossSim = new GameSimulation({
        rng: makeSeededRng(888),
        config: { mode: 'BOSS_RUSH', arena: 'REACTOR', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 3 }
    });
    bossSim.startFromReady();
    assert.equal(bossSim.redGun.bossArchetype, 'IRON_TURTLE');
    bossSim.redGun.hasShield = false;
    bossSim.redGun.bossShieldRegenMs = 10;
    bossSim.stepFixed(FIXED_DT_MS);
    assert.equal(bossSim.redGun.hasShield, true, 'IRON_TURTLE regenerates shield when timer expires');

    bossSim.restartMatch(true, { bossRushIndex: 1 });
    bossSim.startFromReady();
    assert.equal(bossSim.redGun.bossArchetype, 'VOLT_PHANTOM');
    const beforeBlinkY = bossSim.redGun.y;
    bossSim.redGun.bossAbilityCooldownMs = 0;
    bossSim.bullets.push({
        active: true,
        isBlue: true,
        x: bossSim.redGun.x - 120,
        y: bossSim.redGun.y,
        w: 12,
        h: 6,
        vx: 15,
        vy: 0,
        trail: [],
        weapon: WEAPONS.PISTOL,
        update() {},
        getSweptSegment() { return { x1: this.x, y1: this.y, x2: this.x + 15, y2: this.y }; }
    });
    bossSim.updateGun(bossSim.redGun, 1, bounds, 0.14);
    assert.notEqual(bossSim.redGun.y, beforeBlinkY, 'VOLT_PHANTOM blinks vertically out of incoming bullet path');

    bossSim.restartMatch(true, { bossRushIndex: 2 });
    bossSim.startFromReady();
    assert.equal(bossSim.redGun.bossArchetype, 'OMEGA_AEGIS');
    assert.equal(bossSim.redGun.bossPhase, 1);
    bossSim.blueScore = bossSim.getEffectiveWinScore() - 1;
    bossSim.updateGun(bossSim.redGun, 1, bounds, 0.14);
    assert.equal(bossSim.redGun.bossPhase, 2, 'OMEGA_AEGIS enters Phase 2 Overdrive at match point');

    // 7. ReplayRecorder captures combat events & arenaZones and replays them (Faz 13)
    const repSim = new GameSimulation({
        rng: makeSeededRng(999),
        config: { mode: 'PVP', arena: 'SLIPSTREAM', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 3 }
    });
    repSim.startFromReady();
    repSim.consumeEvents();
    const rec = new ReplayRecorder(60);
    repSim.queueShotInput(true);
    for (let i = 0; i < 6; i++) {
        repSim.stepFixed(FIXED_DT_MS);
        rec.record(repSim);
        repSim.consumeEvents();
    }
    assert.equal(rec.startPlayback(), true);
    const view = rec.toRenderView(repSim);
    assert.ok(Array.isArray(view.arenaZones) && view.arenaZones.length > 0, 'Replay view preserves SLIPSTREAM arenaZones');
    rec.stepPlayback(40);
    const replayEvs = rec.consumePlaybackEvents();
    assert.ok(replayEvs.some(e => e.type === 'MUZZLE_FLASH' || e.type === 'SFX'), 'ReplayRecorder replays recorded combat FX/SFX events');
});

test('Faz 16-20: Focus Snap-Shot release, IRON_TURTLE Reflective Aegis, VOLT_PHANTOM EMP Afterimage, and OMEGA_AEGIS Phase 2 Split Shot', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(2026),
        config: { mode: 'BOSS_RUSH', arena: 'REACTOR', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 3 }
    });
    sim.startFromReady();
    sim.consumeEvents();

    // 1. Focus Snap-Shot emits FOCUS_SNAP when releasing after >= 420ms while ready to shoot
    sim.blueGun.lastShotTime = -9999;
    sim.setHoldInput(true, true);
    for (let i = 0; i < 26; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    sim.consumeEvents();
    sim.setHoldInput(true, false);
    const snapEvents = sim.consumeEvents();
    assert.ok(snapEvents.some(e => e.type === 'SFX' && e.name === 'FOCUS_SNAP'), 'Releasing hold after >= 280ms emits FOCUS_SNAP SFX');

    // 2. IRON_TURTLE Reflective Aegis deflects absorbed player bullet into a counter-ricochet shard
    assert.equal(sim.redGun.bossArchetype, 'IRON_TURTLE');
    sim.redGun.hasShield = true;
    sim.redGun.spawnProtectTimer = 0;
    sim.bullets = [];
    const rcx = sim.redGun.x + sim.redGun.w * 0.5;
    const rcy = sim.redGun.y + sim.redGun.h * 0.5;
    sim.bullets.push({
        active: true,
        isBlue: true,
        x: rcx - 4,
        y: rcy,
        prevX: rcx - 28,
        prevY: rcy,
        w: 12,
        h: 6,
        vx: 16,
        vy: 0,
        bouncedCount: 0,
        trail: [],
        weapon: WEAPONS.PISTOL,
        getSweptSegment() { return { x1: this.prevX, y1: this.prevY, x2: this.x, y2: this.y }; }
    });
    sim.consumeEvents();
    sim.checkCollisions();
    const deflectEvents = sim.consumeEvents();
    assert.ok(deflectEvents.some(e => e.type === 'SFX' && e.name === 'AEGIS_DEFLECT'), 'IRON_TURTLE shield absorption triggers AEGIS_DEFLECT');
    assert.ok(sim.bullets.some(b => b.active && !b.isBlue && b.bouncedCount === 1), 'IRON_TURTLE spawns an active counter-ricochet shard');

    // 3. VOLT_PHANTOM Phase Blink emits PHASE_AFTERIMAGE and neutralizes close player bullets via EMP
    sim.restartMatch(true, { bossRushIndex: 1 });
    sim.startFromReady();
    assert.equal(sim.redGun.bossArchetype, 'VOLT_PHANTOM');
    sim.redGun.bossAbilityCooldownMs = 0;
    const departX = sim.redGun.x + sim.redGun.w * 0.5;
    const departY = sim.redGun.y + sim.redGun.h * 0.5;
    const closeBlueBullet = {
        active: true,
        isBlue: true,
        x: departX - 30,
        y: departY,
        w: 12,
        h: 6,
        vx: 15,
        vy: 0,
        trail: [],
        weapon: WEAPONS.PISTOL,
        update() {},
        getSweptSegment() { return { x1: this.x, y1: this.y, x2: this.x + 15, y2: this.y }; }
    };
    sim.bullets = [closeBlueBullet];
    sim.consumeEvents();
    sim.updateGun(sim.redGun, 1, sim.getArenaBounds(), 0.14);
    const blinkEvents = sim.consumeEvents();
    assert.ok(blinkEvents.some(e => e.type === 'PHASE_AFTERIMAGE'), 'VOLT_PHANTOM blink emits PHASE_AFTERIMAGE event');
    assert.equal(closeBlueBullet.active, false, 'VOLT_PHANTOM departure EMP neutralizes nearby incoming blue bullet');

    // 4. OMEGA_AEGIS Phase 2 Overdrive fires +1 extra split projectile
    sim.restartMatch(true, { bossRushIndex: 2 });
    sim.startFromReady();
    assert.equal(sim.redGun.bossArchetype, 'OMEGA_AEGIS');
    sim.bullets = [];
    sim.redGun.bossPhase = 1;
    sim.spawnShotProjectiles(sim.redGun, false, true);
    const phase1Count = sim.bullets.length;
    sim.bullets = [];
    sim.redGun.bossPhase = 2;
    sim.spawnShotProjectiles(sim.redGun, false, true);
    const phase2Count = sim.bullets.length;
    assert.equal(phase2Count, phase1Count + 1, 'OMEGA_AEGIS Phase 2 fires +1 additional split projectile');
});

test('Faz 21-24: VerletPhysicsEngine chains/lanyards/gibs, WebGLPostProcessor uniforms, Barrel Thermal Heat, and gfxMode persistence', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(777),
        config: { mode: 'AI', arena: 'FOUNDRY', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 3 }
    });
    sim.startFromReady();

    // 1. Barrel thermal heat builds on shot and cools over time
    assert.equal(sim.blueGun.barrelHeat, 0);
    sim.blueGun.lastShotTime = -9999;
    sim.shootGun(sim.blueGun);
    assert.ok(sim.blueGun.barrelHeat >= 0.3, 'Firing weapon heats barrel');
    const peakHeat = sim.blueGun.barrelHeat;
    sim.stepFixed(FIXED_DT_MS);
    assert.ok(sim.blueGun.barrelHeat < peakHeat, 'Barrel cools down across simulation steps');

    // 2. VerletWorld simulates weapon lanyards, ceiling chains, shockwave impulses, and polygon shatter gibs
    const verlet = new VerletWorld();
    verlet.setupArenaChains('FOUNDRY', sim.getArenaBounds());
    assert.equal(verlet.arenaChains.length, 4, 'Arena spawns 4 interactive ceiling Verlet chains');
    const chainTipBeforeX = verlet.arenaChains[1].nodes[verlet.arenaChains[1].nodes.length - 1].x;
    verlet.applyShockwave(chainTipBeforeX - 24, 140, 120, 9.5);
    verlet.step(sim, 1, '#38bdf8', '#f43f5e');
    const chainTipAfterX = verlet.arenaChains[1].nodes[verlet.arenaChains[1].nodes.length - 1].x;
    assert.notEqual(chainTipAfterX, chainTipBeforeX, 'Shockwave impulse displaces ceiling Verlet chain');

    verlet.spawnPolygonGibs(640, 360, '#38bdf8');
    assert.equal(verlet.shatterGibs.length, 5, 'Shatter spawns 5 distinct rigid polygon weapon gibs');
    const gibY0 = verlet.shatterGibs[0].y;
    verlet.step(sim, 1, '#38bdf8', '#f43f5e');
    assert.notEqual(verlet.shatterGibs[0].y, gibY0, 'Polygon shatter gibs integrate velocity and gravity');

    // 3. WebGLPostProcessor packs dynamic point lights & shockwaves and falls back safely without GL
    const rgb = parseHexRgbNormalized('#38bdf8');
    assert.ok(rgb[2] > rgb[0], 'Hex RGB parser normalizes sky-blue channel accurately');
    const post = new WebGLPostProcessor(null);
    assert.equal(post.isActive(), false, 'Null canvas falls back cleanly to 2D');
    post.packSceneUniforms(
        {
            viewW: 1280,
            viewH: 720,
            worldScale: 1,
            worldOffsetX: 0,
            worldOffsetY: 0,
            shockwaves: [{ x: 640, y: 360, radius: 75, life: 12, maxLife: 18 }],
            muzzleFlashes: [{ x: 320, y: 300, color: '#fde047', life: 4, maxLife: 5 }],
            blastFlashes: [{ x: 800, y: 400, radius: 90, life: 10, maxLife: 14 }]
        },
        sim
    );
    assert.ok(post.waveBuf[3] > 0, 'Active shockwave is packed into GPU refraction buffer');
    assert.ok(post.lightBuf[3] > 0, 'Muzzle flash & bullets are packed into GPU dynamic point light buffer');

    // 4. gfxMode persists across save/load roundtrip
    const memStore = {
        data: {},
        getItem(k) { return this.data[k] ?? null; },
        setItem(k, v) { this.data[k] = String(v); }
    };
    const state = loadPersistedState(memStore);
    assert.equal(state.gfxMode, 'ULTRA');
    state.gfxMode = 'CRT';
    savePersistedState(memStore, state);
    const reloaded = loadPersistedState(memStore);
    assert.equal(reloaded.gfxMode, 'CRT');
});

import { decideAiHold } from '../../src/core/ai.mjs';
import { CROSSHAIR_STYLES } from '../../src/core/constants.mjs';
import { isReticleUnlocked } from '../../src/core/persistence.mjs';

test('Paket A/B/C: decideAiHold, OMEGA_AEGIS pulse, SLIPSTREAM bullet updraft, SYN_ZERO_WAIT, Survival boss +1 life, Poligon 2.0, Replay controls, and reticle persistence', () => {
    // 1. decideAiHold air-brake triggers above incoming threatening bullet
    const simHold = new GameSimulation({
        rng: makeSeededRng(808),
        config: { mode: 'BOSS_RUSH', arena: 'CYBER', aiDifficulty: 'VETERAN' }
    });
    simHold.restartMatch(true, { bossRushIndex: 2 });
    simHold.startFromReady();
    const bounds = simHold.getArenaBounds();
    simHold.redGun.vy = 2.5;
    simHold.redGun.ammo = simHold.redGun.weapon.ammo;
    const redCx = simHold.redGun.x + simHold.redGun.w / 2;
    const redCy = simHold.redGun.y + simHold.redGun.h / 2;
    const mockIncoming = { active: true, isBlue: true, x: redCx - 120, y: redCy + 42, w: 8, h: 8, vx: 12, vy: 0 };
    assert.equal(decideAiHold({
        gun: simHold.redGun,
        target: simHold.blueGun,
        bullets: [mockIncoming],
        bounds,
        simTimeMs: 5000,
        difficulty: 'VETERAN',
        mutatorId: 'NONE'
    }), true);

    // 1b. OMEGA_AEGIS active pulse triggers BOSS_ABILITY when cooldown reaches 0
    assert.equal(simHold.redGun.bossArchetype, 'OMEGA_AEGIS');
    simHold.consumeEvents();
    simHold.redGun.bossAbilityCooldownMs = 0;
    simHold.stepFixed(FIXED_DT_MS);
    const bossEvs = simHold.consumeEvents();
    assert.equal(bossEvs.some(e => e.type === 'SFX' && e.name === 'BOSS_ABILITY'), true, 'OMEGA_AEGIS fires BOSS_ABILITY pulse');

    // 2. SLIPSTREAM UPDRAFT zone deflects active bullet vertically
    const simWind = new GameSimulation({
        rng: makeSeededRng(909),
        config: { mode: 'PVP', arena: 'SLIPSTREAM', ruleMode: 'CLASSIC' }
    });
    simWind.startFromReady();
    const updraft = simWind.arenaZones.find(z => z.kind === 'UPDRAFT');
    assert.ok(updraft, 'SLIPSTREAM arena provides UPDRAFT wind zone');
    simWind.spawnShotProjectiles(simWind.blueGun, false, true);
    const testBullet = simWind.bullets[0];
    testBullet.x = updraft.x + updraft.w / 2;
    testBullet.y = updraft.y + updraft.h / 2;
    testBullet.prevX = testBullet.x;
    testBullet.prevY = testBullet.y;
    testBullet.vy = 0;
    simWind.stepFixed(FIXED_DT_MS);
    assert.ok(testBullet.vy < 0, 'SLIPSTREAM UPDRAFT applies vertical lift to traversing bullet');

    // 3. SYN_ZERO_WAIT differentiates stats
    simWind.blueGun.addCard('FAST_HANDS');
    simWind.blueGun.addCard('DRUM_MAG');
    assert.ok(simWind.blueGun.mods.activeSynergies.includes('SYN_ZERO_WAIT'));
    assert.ok(simWind.blueGun.mods.bonusAmmo >= 2);
    assert.ok(simWind.blueGun.mods.fireDelayMult <= 0.9);

    // 4. Survival Wave 5 Boss clear grants +1 Life
    const simSurv = new GameSimulation({
        rng: makeSeededRng(515),
        config: { mode: 'SURVIVAL', ruleMode: 'CLASSIC' }
    });
    simSurv.startFromReady();
    simSurv.survivalWave = 5;
    simSurv.survivalLives = 2;
    simSurv.redGun.hasShield = false;
    simSurv.redGun.spawnProtectTimer = 0;
    simSurv.damageOrKillGun(simSurv.redGun, true, 'BOSS DOWN!', 6, false, 'PISTOL');
    for (let i = 0; i < 85; i++) simSurv.stepFixed(FIXED_DT_MS);
    assert.equal(simSurv.survivalLives, 3, 'Boss wave clear restores +1 survival life');

    // 5. Poligon 2.0: 3-state dummy cycle + dummy weapon & shield controls
    const simTrain = new GameSimulation({
        rng: makeSeededRng(616),
        config: { mode: 'TRAINING', arena: 'PORTAL_LAB' }
    });
    simTrain.startFromReady();
    assert.equal(simTrain.trainingDummyMode, 'OFF');
    simTrain.toggleTrainingDummyAi();
    assert.equal(simTrain.trainingDummyMode, 'FIGHT');
    simTrain.toggleTrainingDummyAi();
    assert.equal(simTrain.trainingDummyMode, 'DODGE');
    simTrain.toggleTrainingDummyAi();
    assert.equal(simTrain.trainingDummyMode, 'OFF');
    assert.equal(simTrain.setTrainingDummyWeapon('RAILGUN'), true);
    assert.equal(simTrain.redGun.weapon.id, 'RAILGUN');
    assert.equal(simTrain.toggleTrainingDummyShield(true), true);
    assert.equal(simTrain.redGun.hasShield, true);

    // 6. Portal ray trace carries exit metadata when hitting PORTAL_LAB portal
    const portalA = simTrain.arenaObstacles.find(o => o.type === 'PORTAL');
    assert.ok(portalA, 'PORTAL_LAB provides portal obstacle');
    const portalRay = traceMultiBounceRay(
        portalA.x - 120,
        portalA.y + portalA.h / 2,
        1,
        0,
        2200,
        2,
        bounds,
        simTrain.arenaObstacles
    );
    assert.ok(Array.isArray(portalRay) && portalRay.length >= 2);
    const hasPortalLink = portalRay.some(seg => Number.isFinite(seg.portalExitX) && Number.isFinite(seg.portalExitY));
    assert.equal(hasPortalLink, true, 'Portal segment stores linked exit coordinates');

    // 7. ReplayRecorder speed/pause/seekFraction controls
    const rec = new ReplayRecorder();
    for (let i = 0; i < 12; i++) {
        simTrain.stepFixed(FIXED_DT_MS);
        rec.record(simTrain);
    }
    rec.startPlayback();
    rec.setSpeed(0.25);
    assert.equal(rec.speed, 0.25);
    assert.equal(rec.togglePause(), true);
    rec.seekFraction(0.5);
    assert.ok(rec.getProgress() >= 0.4 && rec.getProgress() <= 0.6);
    rec.stop();

    // 8. Reticle unlock rules & winScore/p2pRelayUrl persistence
    assert.equal(isReticleUnlocked('CLASSIC', []), true);
    assert.equal(isReticleUnlocked('DIAMOND', []), false);
    assert.equal(isReticleUnlocked('DIAMOND', ['RICOCHET_KILL']), true);
    assert.ok(CROSSHAIR_STYLES.RING);

    const store = createMemoryStorage();
    const st = loadPersistedState(store);
    st.config.winScore = 9;
    st.achievements = ['RICOCHET_KILL'];
    st.selectedReticle = 'DIAMOND';
    st.p2pRelayUrl = 'ws://localhost:8787';
    savePersistedState(store, st);
    const loaded = loadPersistedState(store);
    assert.equal(loaded.config.winScore, 9);
    assert.equal(loaded.selectedReticle, 'DIAMOND');
    assert.equal(loaded.p2pRelayUrl, 'ws://localhost:8787');
});
