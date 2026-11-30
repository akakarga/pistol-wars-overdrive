import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ARENA_BOTTOM,
    ARENA_TOP,
    CHAOS_ROULETTE_POOL,
    CRATE_POWER_WEAPONS,
    MUTATORS,
    WEAPONS,
    WORLD_W
} from '../../src/core/constants.mjs';
import { Bullet, SupplyCrate, createArenaZones } from '../../src/core/entities.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { GameRenderer } from '../../src/render/renderer.mjs';

function makeSeededRng(seed = 20261118) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 41: TURBO_RELOAD, MIRROR_BLAST mutators and CHAOS_ROULETTE_POOL exclude NONE', () => {
    assert.ok(MUTATORS.TURBO_RELOAD && MUTATORS.MIRROR_BLAST, 'New mutators exist in MUTATORS');
    assert.equal(CHAOS_ROULETTE_POOL.includes('NONE'), false, 'CHAOS_ROULETTE_POOL never rolls NONE');

    const simNormal = new GameSimulation({ rng: makeSeededRng(101), config: { mode: 'AI', arena: 'CYBER', mutator: 'NONE' } });
    const simTurbo = new GameSimulation({ rng: makeSeededRng(101), config: { mode: 'AI', arena: 'CYBER', mutator: 'TURBO_RELOAD' } });
    simNormal.blueGun.assignWeapon('PISTOL', 'NONE');
    simTurbo.blueGun.assignWeapon('PISTOL', 'TURBO_RELOAD');
    assert.ok(
        simTurbo.blueGun.getEffectiveReloadTime('TURBO_RELOAD') < simNormal.blueGun.getEffectiveReloadTime('NONE'),
        'TURBO_RELOAD shortens reload duration'
    );
    assert.ok(
        simTurbo.blueGun.getEffectiveFireDelay('TURBO_RELOAD') < simNormal.blueGun.getEffectiveFireDelay('NONE'),
        'TURBO_RELOAD shortens fire delay'
    );

    const simMirror = new GameSimulation({ rng: makeSeededRng(202), config: { mode: 'AI', arena: 'CYBER', mutator: 'MIRROR_BLAST' } });
    simMirror.startFromReady();
    simMirror.blueGun.assignWeapon('PISTOL', 'MIRROR_BLAST');
    simMirror.bullets = [];
    simMirror.shootGun(true);
    assert.equal(simMirror.bullets.length, 1);
    assert.ok(simMirror.bullets[0].blastRadius >= 52, 'MIRROR_BLAST grants 52px impact shockwave');
    const speedMag = Math.hypot(simMirror.bullets[0].vx, simMirror.bullets[0].vy);
    assert.ok(speedMag < WEAPONS.PISTOL.bulletSpeed, 'MIRROR_BLAST trims projectile speed by 10%');
});

test('Faz 41: Boss Phase 2 persists across rounds and resets only on full match restart', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(303), config: { mode: 'ARCADE', ruleMode: 'CLASSIC' } });
    sim.restartMatch(true, { arcadeStageIndex: 4 });
    sim.startFromReady();
    assert.equal(sim.redGun.isBoss, true);
    assert.equal(sim.redGun.bossPhase, 1);

    const winScore = sim.getEffectiveWinScore();
    sim.blueScore = winScore - 1;
    sim.consumeEvents();
    sim.updateGun(sim.redGun, 1, sim.getArenaBounds(), 0.21);
    assert.equal(sim.redGun.bossPhase, 2);
    assert.equal(sim.bossPhaseTriggered, true);

    sim.startNextRound();
    assert.equal(sim.redGun.bossPhase, 2, 'Boss stays in Phase 2 in subsequent round');

    sim.restartMatch(true, { arcadeStageIndex: 4 });
    assert.equal(sim.redGun.bossPhase, 1, 'Boss resets to Phase 1 on new match');
});

test('Faz 41: FEATHER_FRAME near-miss emits HUD_DIRTY/RELOAD_READY and standard near-miss shaves reload + GRAZE_ARC', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(404), config: { mode: 'AI', arena: 'CYBER', ruleMode: 'CLASSIC' } });
    sim.startFromReady();
    sim.blueGun.setCards(['FEATHER_FRAME']);
    sim.blueGun.isReloading = true;
    sim.blueGun.ammo = 0;
    sim.blueGun.reloadStart = sim.simTimeMs - 200;
    sim.blueGun.spawnProtectTimer = 0;

    const tx = sim.blueGun.x + sim.blueGun.w / 2;
    const ty = sim.blueGun.y + sim.blueGun.h / 2 + 28;
    const b = new Bullet(tx - 20, ty - 4, 15, 0, false, WEAPONS.PISTOL);
    b.prevX = tx - 30;
    b.prevY = ty - 4;
    b.x = tx + 20;
    b.y = ty - 4;
    sim.bullets = [b];
    sim.consumeEvents();
    sim.checkCollisions();
    const evs = sim.consumeEvents();

    assert.equal(sim.blueGun.isReloading, false, 'FEATHER_FRAME near-miss completes active reload');
    assert.ok(evs.some(e => e.type === 'GRAZE_ARC'), 'Near-miss emits GRAZE_ARC visual cue');
    assert.ok(evs.some(e => e.type === 'HUD_DIRTY'), 'FEATHER_FRAME near-miss refill emits HUD_DIRTY');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'RELOAD_READY'), 'FEATHER_FRAME near-miss refill plays RELOAD_READY');

    const baseReloadStart = 5000;
    sim.simTimeMs = 5300;
    sim.blueGun.setCards([]);
    sim.blueGun.isReloading = true;
    sim.blueGun.reloadStart = baseReloadStart;
    const b2 = new Bullet(tx - 20, ty - 4, 15, 0, false, WEAPONS.PISTOL);
    b2.prevX = tx - 30;
    b2.prevY = ty - 4;
    b2.x = tx + 20;
    b2.y = ty - 4;
    sim.bullets = [b2];
    sim.checkCollisions();
    assert.equal(sim.blueGun.reloadStart, baseReloadStart - 120, 'Standard near-miss trims 120ms from active reload');
});

test('Faz 41: RAILGUN emits multi-segment RAIL_BEAM across PORTAL_LAB portals and RELOAD_SWEET_SPOT chime fires once', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(505), config: { mode: 'AI', arena: 'PORTAL_LAB', weaponMode: 'RAILGUN' } });
    sim.startFromReady();
    const portal = sim.arenaObstacles.find(o => o.type === 'PORTAL');
    assert.ok(portal, 'PORTAL_LAB contains portals');

    const poseOffsetX = sim.blueGun.w / 2 + 12;
    sim.blueGun.facing = 1;
    sim.blueGun.scaleX = 1;
    sim.blueGun.scaleY = 1;
    sim.blueGun.angle = 0;
    sim.blueGun.x = portal.x - 120 - sim.blueGun.w / 2 - poseOffsetX;
    sim.blueGun.y = (portal.y + portal.h / 2) - sim.blueGun.h / 2 + 3;
    sim.consumeEvents();
    sim.shootGun(true);
    const beamEvents = sim.consumeEvents().filter(e => e.type === 'RAIL_BEAM');
    assert.ok(beamEvents.length >= 2, `Expected multi-segment RAIL_BEAM through portal, got ${beamEvents.length}`);

    sim.blueGun.assignWeapon('PISTOL', 'NONE');
    sim.blueGun.isReloading = true;
    sim.blueGun.ammo = 0;
    const dur = sim.blueGun.getEffectiveReloadTime('NONE');
    sim.blueGun.reloadStart = sim.simTimeMs - dur * 0.70;
    sim.consumeEvents();
    sim.updateGun(sim.blueGun, 1, sim.getArenaBounds(), 0.21);
    const sweetEvs1 = sim.consumeEvents().filter(e => e.type === 'SFX' && e.name === 'RELOAD_SWEET_SPOT');
    assert.equal(sweetEvs1.length, 1, 'RELOAD_SWEET_SPOT triggers upon entering fast-reload window');
    sim.updateGun(sim.blueGun, 1, sim.getArenaBounds(), 0.21);
    const sweetEvs2 = sim.consumeEvents().filter(e => e.type === 'SFX' && e.name === 'RELOAD_SWEET_SPOT');
    assert.equal(sweetEvs2.length, 0, 'RELOAD_SWEET_SPOT does not spam across subsequent frames');
});

test('Faz 41: Mid-air MORTAR intercept detonates at 0.72x radius, ORBITAL GRAV_WELL grants +1 bounce, CANYON crate respawns at 540f', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(606), config: { mode: 'AI', arena: 'ORBITAL', ruleMode: 'CLASSIC' } });
    sim.startFromReady();

    const zones = createArenaZones('ORBITAL');
    assert.equal(zones[0]?.kind, 'GRAV_WELL', 'ORBITAL defines central GRAV_WELL zone');

    const gwBullet = new Bullet(zones[0].cx - 8, zones[0].cy - 4, 14, 0, true, WEAPONS.PISTOL, { bounces: 0 });
    gwBullet.prevX = gwBullet.x - 14;
    gwBullet.prevY = gwBullet.y;
    sim.bullets = [gwBullet];
    sim.stepFixed(1000 / 60);
    assert.equal(gwBullet.orbitalBoosted, true, 'ORBITAL GRAV_WELL boosts projectile once');
    assert.equal(gwBullet.bouncesLeft, 1, 'ORBITAL GRAV_WELL grants +1 wall bounce');

    const simIntercept = new GameSimulation({ rng: makeSeededRng(607), config: { mode: 'AI', arena: 'CYBER', ruleMode: 'CLASSIC' } });
    simIntercept.startFromReady();
    const mortar = new Bullet(620, 360, -8, 0, false, WEAPONS.MORTAR, { blastRadius: WEAPONS.MORTAR.blastRadius });
    mortar.prevX = 628;
    mortar.prevY = 360;
    assert.equal(mortar.interceptHp, 2, 'Faz 50 MORTAR shell starts with armored interceptHp = 2');
    const light1 = new Bullet(618, 360, 14, 0, true, WEAPONS.PISTOL);
    light1.prevX = 604;
    light1.prevY = 360;
    simIntercept.bullets = [mortar, light1];
    simIntercept.consumeEvents();
    simIntercept.checkCollisions();
    assert.equal(mortar.interceptHp, 1, 'First light bullet cracks MORTAR shell armor (2 -> 1)');
    const light2 = new Bullet(618, 360, 14, 0, true, WEAPONS.PISTOL);
    light2.prevX = 604;
    light2.prevY = 360;
    simIntercept.bullets = [mortar, light2];
    simIntercept.consumeEvents();
    simIntercept.checkCollisions();
    const intEvs = simIntercept.consumeEvents();
    const blastEv = intEvs.find(e => e.type === 'BLAST_DETONATION');
    assert.ok(blastEv, 'Second intercept hit detonates MORTAR with BLAST_DETONATION');
    assert.equal(blastEv.radius, Math.round(WEAPONS.MORTAR.blastRadius * 0.72), 'Intercepted blast radius scales to 0.72x');
    assert.ok(intEvs.some(e => e.type === 'CALLOUT' && (e.text === 'HAVADA İMHA!' || e.text === 'INTERCEPT!')), 'Intercept shows INTERCEPT callout');

    const simCanyon = new GameSimulation({ rng: makeSeededRng(608), config: { mode: 'AI', arena: 'CANYON', ruleMode: 'CLASSIC' } });
    simCanyon.startFromReady();
    const targetCrate = simCanyon.arenaObstacles[1];
    targetCrate.hp = 1;
    const craterBullet = new Bullet(targetCrate.x - 5, targetCrate.y + targetCrate.h / 2 - 4, 15, 0, true, WEAPONS.PISTOL);
    craterBullet.prevX = targetCrate.x - 20;
    craterBullet.prevY = craterBullet.y;
    simCanyon.bullets = [craterBullet];
    simCanyon.checkCollisions();
    assert.equal(simCanyon.arenaObstacles.length, 2, 'Crate immediately removed on destruction');
    assert.equal(simCanyon.pendingObstacleRespawns.length, 1, 'Crate queued for timed respawn');

    for (let f = 0; f < 545; f++) {
        simCanyon.updateObstacles(1, simCanyon.getArenaBounds());
    }
    assert.equal(simCanyon.arenaObstacles.length, 3, 'Canyon crate respawns cleanly after 540 frames');
});

test('Faz 41: SupplyCrate pre-rolls weaponId, avoids duplicate equipped weapon, and Training helpers track telemetry', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(707), config: { mode: 'TRAINING', arena: 'CYBER' } });
    sim.startFromReady();
    const crate = new SupplyCrate(sim.getArenaBounds(), makeSeededRng(708), { forcedType: 'WEAPON', weaponId: 'ROCKET' });
    assert.ok(CRATE_POWER_WEAPONS.includes(crate.weaponId));

    sim.setTrainingWeapon('ROCKET');
    sim.applyCrateBuff(sim.blueGun, crate);
    assert.notEqual(sim.blueGun.weapon.id, 'ROCKET', 'Weapon crate skips duplicate already-equipped weapon');

    assert.equal(sim.spawnTrainingCrate('SHIELD'), true);
    assert.equal(sim.supplyCrates.length, 1);
    assert.equal(sim.setTrainingMutator('TURBO_RELOAD'), true);
    assert.equal(sim.getEffectiveMutator(), 'TURBO_RELOAD');

    // Verify deterministic SAW rendering does not depend on wall-clock performance.now()
    const origPerf = globalThis.performance;
    try {
        let nowVal = 1000;
        globalThis.performance = { now: () => nowVal };
        const fakeCtx = {
            save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
            beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
            fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, roundRect() {},
            clearRect() {}, setTransform() {}, setLineDash() {},
            createRadialGradient() { return { addColorStop() {} }; },
            createLinearGradient() { return { addColorStop() {} }; },
            globalAlpha: 1, lineWidth: 1, strokeStyle: '', fillStyle: '', shadowBlur: 0, globalCompositeOperation: 'source-over'
        };
        const rotations = [];
        fakeCtx.rotate = (a) => rotations.push(a);
        const fakeCanvas = {
            width: WORLD_W, height: 720, style: {},
            clientWidth: WORLD_W, clientHeight: 720,
            getContext: () => fakeCtx,
            parentElement: { clientWidth: WORLD_W, clientHeight: 720 }
        };
        const r = new GameRenderer(fakeCanvas, null);
        const saw = new Bullet(300, 300, 12, 0, true, WEAPONS.SAW);
        saw.lifeFrames = 7;
        r.drawBullet(saw, { simTimeMs: 1000, config: { mode: 'AI' } });
        nowVal = 999999;
        r.drawBullet(saw, { simTimeMs: 1000, config: { mode: 'AI' } });
        const half = rotations.length / 2;
        assert.ok(rotations.length >= 2 && rotations.length % 2 === 0);
        for (let idx = 0; idx < half; idx++) {
            assert.equal(rotations[idx], rotations[half + idx], 'SAW disc spin depends on simulation lifeFrames/bounces rather than wall-clock now()');
        }
    } finally {
        globalThis.performance = origPerf;
    }
});
