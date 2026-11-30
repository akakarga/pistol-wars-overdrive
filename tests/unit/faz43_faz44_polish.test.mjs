import test from 'node:test';
import assert from 'node:assert/strict';
import {
    CARD_SYNERGIES,
    CHAOS_ROULETTE_POOL,
    FIXED_DT_MS,
    MUTATORS,
    OVERDRIVE_CARDS,
    WEAPONS
} from '../../src/core/constants.mjs';
import { Bullet, createArenaZones } from '../../src/core/entities.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { getAllFeaturePreviewIds } from '../../src/render/synergyPreview.mjs';
import { WebGLPostProcessor } from '../../src/render/webglPostProcessor.mjs';

function makeRng(seed = 4301) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 43: Rebalanced cards (HEAVY_CALIBER, DRUM_MAG, GROWTH_SHOT, REVERSAL_ROUND) & synergies (39/39 previews)', () => {
    assert.equal(CARD_SYNERGIES.length, 21);
    assert.equal(getAllFeaturePreviewIds().length, 39);
    assert.ok(CHAOS_ROULETTE_POOL.includes('PARRY_OVERDRIVE') && MUTATORS.PARRY_OVERDRIVE);

    const sim = new GameSimulation({
        rng: makeRng(101),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CARDS' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // DRUM_MAG empowers FIRST shot AND final 2 shots as Critical, and halves fireDelay in lower half
    sim.blueGun.setCards(['DRUM_MAG']);
    sim.blueGun.assignWeapon('PISTOL', 'NONE');
    sim.shootGun(true);
    assert.equal(sim.bullets[0]?.isCrit, true, 'DRUM_MAG empowers opening round as Critical');
    sim.consumeEvents();
    sim.bullets.length = 0;

    // SYN_VAMP_DRUM refills +2 ammo and arms nextShotCrit on parry / shield break
    sim.blueGun.setCards(['DRUM_MAG', 'VAMPIRIC_SHIELD']);
    sim.blueGun.ammo = 2;
    sim.blueGun.isReloading = false;
    sim.redGun.hasShield = true;
    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'SHIELD', 5, false, 'PISTOL');
    assert.equal(sim.blueGun.ammo, 4, 'SYN_VAMP_DRUM restores +2 ammo on shield break');
    assert.equal(sim.blueGun.nextShotCrit, true, 'SYN_VAMP_DRUM arms nextShotCrit');

    // SYN_GIANT_BOOMERANG enlarges boomerang to 1.28x with 55px shockwave-only blast
    const boomer = new Bullet(900, 320, 12, 0, true, WEAPONS.PISTOL, {
        id: 501,
        reversalRound: true,
        giantBoomerang: true
    });
    boomer.triggerBoomerangTurn(920, sim.redGun);
    assert.equal(boomer.hasReversed, true);
    assert.ok(boomer.scaleFactor >= 1.28);
    assert.equal(boomer.blastRadius, 55);
    assert.equal(boomer.isShockwaveOnly, true);

    // SYN_GRAV_NOVA grants +30% blast radius when paired with BLAST_CORE + GROWTH_SHOT (capped at 1.45)
    sim.blueGun.setCards(['GROWTH_SHOT', 'BLAST_CORE']);
    assert.equal(sim.blueGun.mods.gravNova, true);
    const growB = new Bullet(200, 320, 14, 0, true, WEAPONS.PISTOL, {
        growthPerFrame: 0.2,
        blastRadius: 105,
        gravNova: true
    });
    for (let i = 0; i < 12; i++) growB.advance(1, null);
    assert.ok(growB.scaleFactor <= 1.45);
    assert.ok(growB.blastRadius >= Math.round(105 * 1.3), 'SYN_GRAV_NOVA expands blastRadius +30% at >= 1.35x scale');
});

test('Faz 43: MIRROR_BLAST shockwave-only fairness, ORBITAL GRAV_WELL gun+bullet physics & TRIALS/Survival fixes', () => {
    // 1. MIRROR_BLAST splash does not KO at edge or self-pop own shield at close range
    const simMirror = new GameSimulation({
        rng: makeRng(202),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'MIRROR_BLAST' }
    });
    simMirror.startFromReady();
    simMirror.roundFreeze = 0;
    simMirror.blueGun.hasShield = true;
    simMirror.redGun.hasShield = false;
    simMirror.redGun.spawnProtectTimer = 0;
    simMirror.blueGun.spawnProtectTimer = 0;
    simMirror.blueGun.x = 200;
    simMirror.blueGun.y = 300;
    simMirror.redGun.x = 218;
    simMirror.redGun.y = 300;
    simMirror.triggerBlastWave(206, 300, 52, true, 'PISTOL', false, false, 0, false, true);
    const evs = simMirror.consumeEvents();
    assert.equal(simMirror.redGun.alive, true, 'MIRROR_BLAST shockwave-only knocks back without lethal splash KO');
    assert.equal(simMirror.blueGun.hasShield, true, 'MIRROR_BLAST shockwave-only does not pop shooter own shield');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'MINI_BLAST'), 'Shockwave-only blast emits MINI_BLAST');

    // 2. ORBITAL GRAV_WELL pulls Gun gently + speeds/curves bullets with GRAV_DEFLECT SFX
    const orbSim = new GameSimulation({
        rng: makeRng(303),
        config: { mode: 'PVP', arena: 'ORBITAL', weaponMode: 'PISTOL' }
    });
    orbSim.startFromReady();
    orbSim.roundFreeze = 0;
    const well = createArenaZones('ORBITAL')[0];
    orbSim.blueGun.x = well.cx - orbSim.blueGun.w / 2 - 40;
    orbSim.blueGun.y = well.cy - orbSim.blueGun.h / 2;
    orbSim.blueGun.vx = 0;
    orbSim.blueGun.vy = 0;
    orbSim.updateGun(orbSim.blueGun, 1, orbSim.getArenaBounds(), orbSim.getArenaGravity());
    assert.ok(orbSim.blueGun.vx > 0, 'ORBITAL GRAV_WELL gently pulls Gun toward core');

    orbSim.bullets.push(new Bullet(well.cx - 10, well.cy - 20, 14, 0, true, WEAPONS.PISTOL, { id: 99 }));
    orbSim.stepFixed(FIXED_DT_MS);
    const gwEvs = orbSim.consumeEvents();
    assert.equal(orbSim.bullets[0].orbitalBoosted, true);
    assert.ok(gwEvs.some(e => e.type === 'SFX' && e.name === 'GRAV_DEFLECT'), 'GRAV_WELL entry emits GRAV_DEFLECT SFX');

    // 3. Survival Wave 5 lose sets blueWon = false & portal revive capped to 1 per run + Wave 6+ mutator rotates
    const survSim = new GameSimulation({
        rng: makeRng(404),
        config: { mode: 'SURVIVAL', ruleMode: 'CARDS' }
    });
    survSim.startFromReady();
    survSim.survivalWave = 5;
    survSim.survivalLives = 0;
    survSim.applySurvivalWaveEnemySetup();
    survSim.finishMatch();
    assert.equal(survSim.lastMatchSummary.blueWon, false, 'Survival run termination marks blueWon=false');
    assert.equal(survSim.reviveSurvivalFromPortal(), true, 'First Survival portal revive allowed');
    assert.equal(survSim.survivalLives, 1);
    survSim.survivalLives = 0;
    survSim.finishMatch();
    assert.equal(survSim.reviveSurvivalFromPortal(), false, 'Second Survival portal revive blocked in same run');

    survSim.restartMatch(true);
    survSim.survivalWave = 6;
    survSim.applySurvivalWaveEnemySetup();
    assert.ok(survSim.survivalMutator && survSim.survivalMutator !== 'NONE', 'Survival Wave 6+ activates rotating mutator');

    // 4. TRIALS disables random crate spawns & Focus Snap grants SAW +1 bounce and SHOCK 64px aura (rebalanced in Faz 51)
    const trialSim = new GameSimulation({ rng: makeRng(505), config: { mode: 'TRIALS' } });
    trialSim.startFromReady();
    trialSim.roundFreeze = 0;
    trialSim.crateSpawnTimer = -5;
    trialSim.stepFixed(FIXED_DT_MS);
    assert.equal(trialSim.supplyCrates.length, 0, 'TRIALS mode skips random SupplyCrate spawns');

    const focusSim = new GameSimulation({ rng: makeRng(606), config: { mode: 'PVP', weaponMode: 'SHOCK', arena: 'CYBER' } });
    focusSim.startFromReady();
    focusSim.roundFreeze = 0;
    focusSim.blueGun.assignWeapon('SHOCK', 'NONE');
    focusSim.blueGun.focusSnapArmed = true;
    focusSim.shootGun(true);
    assert.equal(focusSim.bullets[0].liveEmpRadius, 64, 'SHOCK Focus Snap boosts liveEmpRadius to 64px');

    // 5. P2P snapshot preserves bullet.id, isShockwaveOnly, and Survival wave/lives
    const snap = simMirror.getSnapshot();
    const guestSim = new GameSimulation({ rng: makeRng(707), config: { mode: 'P2P', arena: 'ORBITAL' } });
    guestSim.queueNetworkSnapshot({
        ...snap,
        survivalWave: 7,
        survivalLives: 2,
        bullets: [{ id: 88, x: 300, y: 200, prevX: 290, prevY: 200, w: 12, h: 8, vx: 10, vy: 0, isBlue: true, weaponId: 'MORTAR', isShockwaveOnly: true, bulletGravity: 0.21, trail: [] }]
    });
    assert.equal(guestSim.survivalWave, 7);
    assert.equal(guestSim.bullets[0].id, 88);
    assert.equal(guestSim.bullets[0].isShockwaveOnly, true);
    guestSim.interpolateNetworkState(0.3, 1);
    assert.ok(guestSim.bullets[0].vy > 0, 'Guest bullet extrapolation integrates bulletGravity');
});

test('Faz 44: Parry combo emits HUD_DIRTY at full ammo, WebGL lazy CLEAN init & SoundEngine slowMo/SFX', () => {
    const pSim = new GameSimulation({
        rng: makeRng(808),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL' }
    });
    pSim.startFromReady();
    pSim.roundFreeze = 0;
    pSim.parryCombo = 1;
    pSim.blueGun.ammo = pSim.blueGun.getEffectiveMaxAmmo('NONE');
    pSim.redGun.ammo = pSim.redGun.getEffectiveMaxAmmo('NONE');
    pSim.bullets.push(
        new Bullet(400, 320, 12, 0, true, WEAPONS.PISTOL, { id: 1, shotGroupId: 11 }),
        new Bullet(408, 320, -12, 0, false, WEAPONS.PISTOL, { id: 2, shotGroupId: 12 })
    );
    pSim.checkCollisions();
    const evs = pSim.consumeEvents();
    assert.ok(evs.some(e => e.type === 'HUD_DIRTY'), 'parryCombo >= 2 emits HUD_DIRTY even at full ammo');

    let getContextCalls = 0;
    const fakeCanvas = { width: 1280, height: 720, style: {}, getContext() { getContextCalls++; return null; } };
    const postClean = new WebGLPostProcessor(fakeCanvas, { mode: 'CLEAN', reduceMotion: false });
    assert.equal(getContextCalls, 0, 'WebGLPostProcessor skips context creation when started in CLEAN mode');
    postClean.setMode('ULTRA', true);
    assert.ok(getContextCalls >= 1, 'WebGLPostProcessor lazily requests context when switched to ULTRA');

    const sfx = new SoundEngine(() => ({ gameState: 'PLAYING' }));
    assert.equal(typeof sfx.playMiniBlast, 'function');
    assert.equal(typeof sfx.playGravDeflect, 'function');
    assert.equal(typeof sfx.playBoomerang, 'function');
});
