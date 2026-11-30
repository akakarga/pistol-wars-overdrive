import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ARENA_BOTTOM,
    ARENA_TOP,
    FIXED_DT_MS,
    WEAPONS
} from '../../src/core/constants.mjs';
import { Bullet } from '../../src/core/entities.mjs';
import { raycastArena, traceMultiBounceRay } from '../../src/core/geometry.mjs';
import { localizeAccolade } from '../../src/core/i18n.mjs';
import { loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { VerletWorld } from '../../src/render/verletPhysics.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';

function makeSeededRng(seed = 9001) {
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

test('Focus hold 420ms release arms FOCUS_SNAP with +12% boost & blocks accidental post-shot tap double-fire', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(101),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // Baseline normal PISTOL shot speed
    sim.blueGun.angle = 0;
    sim.blueGun.lastShotTime = -9999;
    sim.shootGun(true);
    const normalBullet = sim.bullets[sim.bullets.length - 1];
    assert.ok(normalBullet, 'Normal shot spawns bullet');
    assert.equal(normalBullet.isFocusShot, false);
    const normalSpeed = Math.hypot(normalBullet.vx, normalBullet.vy);
    sim.bullets = [];

    // Holding ~450ms immediately after firing a Pistol shot must brake in air WITHOUT accidental Focus double-fire
    sim.setHoldInput(true, true);
    for (let i = 0; i < 27; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.ok(sim.blueGun.focusHoldMs >= 420, 'Gyro Air-Brake focusHoldMs progresses normally');
    assert.ok(sim.blueGun.focusSnapHoldMs < 420, 'Post-shot cycling damps focusSnapHoldMs against ~450ms tap misfire');
    const earlyRelease = sim.setHoldInput(true, false);
    assert.equal(earlyRelease, false, 'Releasing right after post-shot cycling does not misfire Focus Shot');
    assert.equal(sim.blueGun.ammo, 5, 'Ammo preserved cleanly without accidental second shot');

    // Focus 420ms hold when chamber is ready + release fires FOCUS_SNAP
    sim.bullets = [];
    sim.blueGun.x = 260;
    sim.blueGun.y = 360;
    sim.blueGun.vx = 0;
    sim.blueGun.vy = 0;
    sim.blueGun.facing = 1;
    sim.blueGun.angle = 0;
    sim.blueGun.lastShotTime = -9999;
    sim.setHoldInput(true, true);
    for (let i = 0; i < 26; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.ok(sim.blueGun.focusSnapHoldMs >= 420, 'Focus snap hold reaches 420ms threshold');
    sim.consumeEvents();

    const released = sim.setHoldInput(true, false);
    assert.equal(released, true, 'Release after >=420ms fires Focus Shot');
    const evs = sim.consumeEvents();
    const snapEv = evs.find(e => e.type === 'SFX' && e.name === 'FOCUS_SNAP');
    assert.ok(snapEv, 'FOCUS_SNAP SFX event emitted');
    assert.equal(snapEv.isBlue, true);

    sim.stepFixed(FIXED_DT_MS);
    const focusBullet = sim.bullets[sim.bullets.length - 1];
    assert.ok(focusBullet, 'Focus release spawns bullet via shot queue');
    assert.equal(focusBullet.isFocusShot, true);
    const focusSpeed = Math.hypot(focusBullet.vx, focusBullet.vy);
    assert.ok(focusSpeed > normalSpeed * 1.10, `Focus speed (${focusSpeed.toFixed(2)}) beats normal (${normalSpeed.toFixed(2)}) by ~12%`);
});

test('shotFiredDuringHold prevents 850ms hold double-fire, still arms at ~1.3s, and clamp-resets during reload', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(109),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // 1. Keydown fires Shot #1 and immediately enters hold state on the same press
    sim.setHoldInput(true, true);
    sim.queueShotInput(true, false);
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.blueGun.ammo, 5, 'Initial keydown shot consumed 1 round');
    assert.equal(sim.blueGun.shotFiredDuringHold, true, 'shootGun marks shotFiredDuringHold during active hold');

    // Snapshot & network apply round-trip preserves shotFiredDuringHold
    const snap = sim.getSnapshot();
    assert.equal(snap.blueGun.shotFiredDuringHold, true);
    const mirror = new GameSimulation({
        rng: makeSeededRng(109),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    mirror.applyNetworkState(snap);
    assert.equal(mirror.blueGun.shotFiredDuringHold, true);

    // 2. Holding up to ~850ms (51 frames) on the same press must NOT arm Focus double-fire
    for (let i = 0; i < 50; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.ok(sim.blueGun.focusHoldMs >= 800, `focusHoldMs (${sim.blueGun.focusHoldMs.toFixed(1)}) tracks air-brake hold`);
    assert.ok(sim.blueGun.focusSnapHoldMs < 420, `0.4x rate keeps focusSnapHoldMs (${sim.blueGun.focusSnapHoldMs.toFixed(1)}) < 420ms at 850ms`);
    assert.equal(sim.setHoldInput(true, false), false, 'Releasing at 850ms does not misfire second bullet');
    assert.equal(sim.blueGun.shotFiredDuringHold, false, 'Release clears shotFiredDuringHold');
    assert.equal(sim.blueGun.ammo, 5, 'Ammo stays 5 without double-fire');

    // 3. Intentional longer hold (~1.3s) after shooting still arms FOCUS_SNAP
    sim.blueGun.lastShotTime = -9999;
    sim.setHoldInput(true, true);
    sim.queueShotInput(true, false);
    sim.stepFixed(FIXED_DT_MS);
    for (let i = 0; i < 77; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.ok(sim.blueGun.focusSnapHoldMs >= 420, `Long hold reaches Focus threshold (${sim.blueGun.focusSnapHoldMs.toFixed(1)}ms)`);
    sim.consumeEvents();
    assert.equal(sim.setHoldInput(true, false), true, 'Intentional ~1.3s hold release fires FOCUS_SNAP');
    assert.ok(sim.consumeEvents().some(e => e.type === 'SFX' && e.name === 'FOCUS_SNAP'));

    // 4. Reload state clamps focusSnapHoldMs strictly to 0
    sim.blueGun.isReloading = true;
    sim.blueGun.reloadStart = sim.simTimeMs;
    sim.blueGun.ammo = 0;
    sim.setHoldInput(true, true);
    for (let i = 0; i < 30; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.equal(sim.blueGun.focusSnapHoldMs, 0, 'isReloading clamps focusSnapHoldMs to 0');
});

test('traceMultiBounceRay locks ENEMY / SUPPLY targets and skips inactive CAPACITOR pylons', () => {
    const bounds = { left: 16, right: 1264, top: 100, bottom: 678 };
    const obstacles = [
        { type: 'CAPACITOR', x: 520, y: 280, w: 38, h: 28, hp: 0, maxHp: 2 }
    ];
    const extraTargets = [
        { type: 'SUPPLY', x: 700, y: 276, w: 38, h: 38 },
        { type: 'ENEMY', x: 960, y: 276, w: 56, h: 28 }
    ];

    // Ray passes straight through inactive (hp === 0) CAPACITOR and locks onto SUPPLY first
    const hitSupply = raycastArena(300, 294, 1, 0, 1200, bounds, obstacles, extraTargets);
    assert.equal(hitSupply.hitType, 'SUPPLY');
    assert.ok(Math.abs(hitSupply.x - 700) < 1);

    // Without SUPPLY blocking, traceMultiBounceRay terminates cleanly on ENEMY
    const pts = traceMultiBounceRay(300, 290, 1, 0, 1600, 2, bounds, obstacles, [extraTargets[1]]);
    const terminal = pts[pts.length - 1];
    assert.equal(terminal.hitType, 'ENEMY');
    assert.ok(Math.abs(terminal.x2 - 960) < 1);
});

test('CYBER CAPACITOR overloads on 2 hits with EMP pulse and recharges automatically', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(202),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    const caps = sim.arenaObstacles.filter(o => o.type === 'CAPACITOR');
    assert.equal(caps.length, 2, 'CYBER spawns top & bottom CAPACITOR pylons');
    const cap = caps[0];
    assert.equal(cap.hp, 2);

    // Hit 1: damages pylon without overload yet
    sim.bullets = [new Bullet(cap.x - 6, cap.y + cap.h / 2 - 3, 18, 0, true, WEAPONS.PISTOL)];
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(cap.hp, 1);

    // Hit 2: drops hp to 0, triggers CAPACITOR_ZAP + EMP slow on close gun, starts rechargeTimer
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.x = cap.x + cap.w + 30;
    sim.redGun.y = cap.y;
    sim.bullets = [new Bullet(cap.x - 6, cap.y + cap.h / 2 - 3, 18, 0, true, WEAPONS.PISTOL)];
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const evs = sim.consumeEvents();

    assert.equal(cap.hp, 0);
    assert.ok(cap.rechargeTimer > 200, 'Overloaded capacitor enters recharge timer');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'CAPACITOR_ZAP'), 'Emits CAPACITOR_ZAP on overload');
    assert.ok(sim.redGun.empSlowTimer > 0, 'Nearby rival gun suffers EMP slow from capacitor overload');

    // Fast-forward recharge timer to completion
    cap.rechargeTimer = 1;
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(cap.hp, cap.maxHp, 'Capacitor restores full HP after recharge completes');
});

test('FOUNDRY HEAT_VENT lifts guns thermally above gravity and accelerates bullets once by +25%', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(303),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    const vent = sim.arenaZones.find(z => z.kind === 'HEAT_VENT');
    assert.ok(vent, 'FOUNDRY includes a central HEAT_VENT zone');

    // Place Blue inside HEAT_VENT and Red outside HEAT_VENT at equal initial vy=0
    sim.blueGun.x = vent.x + 20;
    sim.blueGun.y = vent.y + 20;
    sim.blueGun.vy = 0;
    sim.redGun.x = 180;
    sim.redGun.y = vent.y + 20;
    sim.redGun.vy = 0;
    sim.stepFixed(FIXED_DT_MS);
    assert.ok(sim.blueGun.vy < 0, `Gun inside HEAT_VENT must truly rise upward against gravity (got vy=${sim.blueGun.vy})`);
    assert.ok(sim.blueGun.vy < sim.redGun.vy, 'Gun inside HEAT_VENT receives upward thermal lift vs gun outside');

    // Bullet entering HEAT_VENT gets 1.25x speed once + +1 bounce + thermal shockwave
    const b = new Bullet(vent.x + vent.w / 2, vent.y + vent.h / 2, 10, 0, true, WEAPONS.PISTOL);
    sim.bullets = [b];
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(b.heatedByVent, true);
    assert.ok(Math.abs(b.vx - 12.5) < 0.01, `Bullet vx heated once to ~12.5 (got ${b.vx})`);
    assert.equal(b.bouncesLeft, 1, 'HEAT_VENT grants +1 bonus bounce');

    // Second frame still inside vent must NOT stack +25% again
    sim.stepFixed(FIXED_DT_MS);
    assert.ok(Math.abs(b.vx - 12.5) < 0.01, 'Thermal acceleration applies strictly once per projectile');
});

test('Trick-Shot instant reload (2+ bounces) & High-Airborne kill trigger style accolades', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(404),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC', winScore: 3 }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    sim.blueGun.ammo = 1;
    sim.redGun.shieldTimer = 0;
    sim.redGun.spawnProtectTimer = 0;

    const trickBullet = new Bullet(sim.redGun.x - 10, sim.redGun.y + sim.redGun.h / 2 - 3, 20, 0, true, WEAPONS.MAGNUM);
    trickBullet.bouncesLeft = 0;
    trickBullet.bouncedCount = 2;
    trickBullet.firedHighAirborne = true;
    sim.bullets = [trickBullet];
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const evs = sim.consumeEvents();

    assert.equal(sim.redGun.alive, false, 'Target hit cleanly');
    assert.equal(sim.blueGun.ammo, sim.blueGun.getEffectiveMaxAmmo('NONE'), '2+ bounce hit refills shooter magazine instantly');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'STYLE_COMBO'), 'Trick-shot bank hit emits STYLE_COMBO SFX');
    assert.ok(sim.matchStats.styleReloads.blue >= 1, 'matchStats.styleReloads tracks trick reloads');
    assert.ok(sim.matchStats.airKills.blue >= 1, 'matchStats.airKills tracks high-airborne kills');

    const accolades = sim.computeMatchAccolades(true);
    assert.ok(accolades.includes('TRICK_ACE'), 'TRICK_ACE accolade unlocked after style reload');
    assert.ok(accolades.includes('SKY_DUELIST'), 'SKY_DUELIST accolade unlocked after high-airborne kill');
    assert.equal(localizeAccolade('TRICK_ACE', 'en').badge, 'STYLE MASTER');
    assert.equal(localizeAccolade('SKY_DUELIST', 'tr').badge, 'HAVA VURUŞU');
});

test('Parry combo >= 2 grants +1 ammo surge & spawnProtectTimer deflect throttles SFX', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(505),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // 1. Parry streak >= 2 refills +1 ammo (capped by maxAmmo)
    sim.blueGun.ammo = 2;
    sim.redGun.ammo = 2;
    sim.parryCombo = 1;
    const b1 = new Bullet(630, 340, 12, 0, true, WEAPONS.PISTOL);
    const b2 = new Bullet(645, 340, -12, 0, false, WEAPONS.PISTOL);
    sim.bullets = [b1, b2];
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const parryEvs = sim.consumeEvents();
    assert.equal(sim.parryCombo, 2);
    assert.equal(sim.blueGun.ammo, 3, '2x parry streak restores +1 ammo to Blue');
    assert.equal(sim.redGun.ammo, 3, '2x parry streak restores +1 ammo to Red');
    assert.ok(parryEvs.some(e => e.type === 'SFX' && e.name === 'STYLE_COMBO'));

    // 2. spawnProtectTimer deflects bullets cleanly without spamming SPAWN_SHIELD SFX every frame
    sim.hitStopTimer = 0;
    sim.parryCombo = 0;
    sim.bullets = [
        new Bullet(sim.redGun.x - 10, sim.redGun.y + sim.redGun.h / 2 - 3, 20, 0, true, WEAPONS.PISTOL),
        new Bullet(sim.redGun.x - 12, sim.redGun.y + sim.redGun.h / 2 - 3, 20, 0, true, WEAPONS.PISTOL)
    ];
    sim.redGun.spawnProtectTimer = 30;
    sim.redGun.spawnDeflectCooldown = 0;
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const deflectEvs = sim.consumeEvents();
    const shieldSfxCount = deflectEvs.filter(e => e.type === 'SFX' && e.name === 'SPAWN_SHIELD').length;
    assert.equal(sim.redGun.alive, true, 'Protected gun takes zero damage during spawnProtectTimer');
    assert.equal(shieldSfxCount, 1, 'Deflect throttles SPAWN_SHIELD SFX across simultaneous deflected rounds');
});

test('Verlet skipRopes, P2P bullet extrapolation, tutorialCompleted persistence & SoundEngine panBusPool', () => {
    // 1. VerletWorld { skipRopes: true } preserves chains & moves shatterGibs cleanly
    const sim = new GameSimulation({ rng: makeSeededRng(606) });
    sim.startFromReady();
    const verlet = new VerletWorld();
    verlet.setupArenaChains('FOUNDRY', sim.getArenaBounds());
    const chainXBefore = verlet.arenaChains[0].nodes[verlet.arenaChains[0].nodes.length - 1].x;
    verlet.applyShockwave(chainXBefore - 10, 140, 120, 10);
    verlet.spawnPolygonGibs(500, 300, '#38bdf8');
    const gibYBefore = verlet.shatterGibs[0].y;
    verlet.step(sim, 1, '#38bdf8', '#f43f5e', { skipRopes: true });
    assert.equal(verlet.arenaChains[0].nodes[verlet.arenaChains[0].nodes.length - 1].x, chainXBefore, 'skipRopes skips unrendered ceiling chains');
    assert.notEqual(verlet.shatterGibs[0].y, gibYBefore, 'skipRopes still integrates polygon shatter gibs');

    // 2. Guest P2P bullet extrapolation clamps inside arena bounds
    const guest = new GameSimulation({ rng: makeSeededRng(607), config: { mode: 'P2P' } });
    guest.p2pRole = 'GUEST';
    const snap = sim.getSnapshot();
    snap.bullets = [{
        id: 1,
        x: 600,
        y: 320,
        vx: 18,
        vy: 0,
        w: 14,
        h: 6,
        isBlue: true,
        color: '#38bdf8',
        weaponId: 'PISTOL',
        trail: [],
        bouncesLeft: 0,
        isFocusShot: true,
        heatedByVent: true
    }];
    guest.queueNetworkSnapshot(snap);
    guest.interpolateNetworkState(0.5, 2);
    assert.equal(guest.bullets.length, 1);
    assert.ok(guest.bullets[0].x > 600, 'Guest P2P extrapolates bullet motion across render subframes');
    assert.equal(guest.bullets[0].isFocusShot, true);
    assert.equal(guest.bullets[0].heatedByVent, true);

    // 3. tutorialCompleted persistence roundtrip
    const mem = createMemoryStorage();
    const initial = loadPersistedState(mem);
    assert.equal(initial.tutorialCompleted, false);
    initial.tutorialCompleted = true;
    savePersistedState(mem, initial);
    assert.equal(loadPersistedState(mem).tutorialCompleted, true);

    // 4. SoundEngine pre-allocates 5 stereo panner lanes once in init() without leaking per shot
    let pannerCount = 0;
    const fakeParam = { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    const fakeCtx = {
        state: 'running',
        currentTime: 0,
        sampleRate: 44100,
        destination: {},
        createGain: () => ({ gain: { ...fakeParam, value: 1 }, connect() { return this; } }),
        createWaveShaper: () => ({ curve: null, oversample: 'none', connect() {} }),
        createBiquadFilter: () => ({ type: 'lowpass', frequency: { ...fakeParam, value: 20000 }, Q: { ...fakeParam, value: 1 }, connect() {} }),
        createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
        createBufferSource: () => ({ buffer: null, connect() {}, start() {} }),
        createStereoPanner: () => {
            pannerCount++;
            return { pan: { ...fakeParam }, connect() {} };
        },
        createDynamicsCompressor: () => ({
            threshold: { ...fakeParam },
            knee: { ...fakeParam },
            ratio: { ...fakeParam },
            attack: { ...fakeParam },
            release: { ...fakeParam },
            connect() {}
        })
    };
    const prevWin = globalThis.window;
    globalThis.window = { AudioContext: function FakeAudioCtx() { return fakeCtx; } };
    try {
        const sfx = new SoundEngine();
        sfx.init();
        assert.equal(pannerCount, 5, 'SoundEngine pre-allocates fixed 5-lane panBusPool');
        sfx.pendingPanX = 200;
        const out1 = sfx.getOutputNode();
        sfx.pendingPanX = 1100;
        const out2 = sfx.getOutputNode();
        assert.ok(out1 && out2 && out1 !== out2);
        assert.equal(pannerCount, 5, 'getOutputNode reuses pool without allocating new StereoPanner nodes');
    } finally {
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    }
});
