import test from 'node:test';
import assert from 'node:assert/strict';
import { CARD_SYNERGIES, FIXED_DT_MS, WEAPON_KEYS, WEAPONS } from '../../src/core/constants.mjs';
import { Bullet, applyCardsToMods, getActiveSynergies } from '../../src/core/entities.mjs';
import { drawRandomCards } from '../../src/core/ai.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';

function makeSeededRng(seed = 12345) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('all 12 weapons can equip, shoot cleanly, flip recoil, and handle specials', () => {
    assert.equal(WEAPON_KEYS.length, 12);
    for (const weaponKey of WEAPON_KEYS) {
        const sim = new GameSimulation({
            rng: makeSeededRng(42),
            config: { mode: 'PVP', weaponMode: weaponKey, arena: 'CYBER', ruleMode: 'CLASSIC' }
        });
        sim.startFromReady();
        const initialFacing = sim.blueGun.facing;
        const fired = sim.shootGun(true);
        assert.equal(fired, true, `${weaponKey} should shoot cleanly`);
        assert.equal(sim.matchStats.shotsFired.blue, 1);

        if (weaponKey === 'BURST') {
            // Burst keeps facing forward until the 3rd shot completes ~140ms later
            assert.equal(sim.blueGun.burstShotsRemaining, 2);
            for (let f = 0; f < 14; f++) sim.stepFixed(FIXED_DT_MS);
            assert.equal(sim.blueGun.burstShotsRemaining, 0);
            assert.equal(sim.blueGun.facing, -initialFacing);
            assert.ok(sim.bullets.length >= 2);
        } else {
            assert.equal(sim.blueGun.facing, -initialFacing, `${weaponKey} flips on recoil`);
            assert.ok(sim.bullets.length >= 1, `${weaponKey} spawns bullet(s)`);
        }
    }
});

test('ROCKET triggers AoE splash explosion and destroys Canyon crates', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(7),
        config: { mode: 'PVP', weaponMode: 'ROCKET', arena: 'CANYON', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    assert.equal(sim.arenaObstacles.length, 3);

    // Aim rocket straight horizontally into center Canyon crate column
    const midCrate = sim.arenaObstacles[1];
    sim.blueGun.x = midCrate.x - 160;
    sim.blueGun.y = midCrate.y;
    sim.blueGun.facing = 1;
    sim.blueGun.angle = 0;

    assert.equal(sim.shootGun(true), true);
    for (let i = 0; i < 40; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }

    const evs = sim.consumeEvents();
    const blasted = evs.some(e => e.type === 'SFX' && e.name === 'ROCKET_BLAST');
    assert.equal(blasted, true, 'ROCKET impact must emit ROCKET_BLAST');
    assert.ok(sim.arenaObstacles.length < 3, 'ROCKET AoE splash must destroy Canyon crate(s)');
});

test('SHOCK orb emits EMP zap that disables opposing projectiles in radius', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(19),
        config: { mode: 'PVP', weaponMode: 'SHOCK', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.blueGun.x = 200;
    sim.blueGun.y = 320;
    sim.blueGun.facing = 1;
    sim.blueGun.angle = 0;
    sim.shootGun(true);

    // Place a red pistol bullet near the central bumper where the Shock orb will hit
    const shockBullet = sim.bullets[0];
    assert.ok(shockBullet.empRadius > 0);

    sim.redGun.assignWeapon('PISTOL');
    sim.redGun.x = 680;
    sim.redGun.y = 320;
    sim.redGun.facing = -1;
    sim.shootGun(false);

    for (let i = 0; i < 60; i++) sim.stepFixed(FIXED_DT_MS);
    const evs = sim.consumeEvents();
    assert.equal(evs.some(e => e.type === 'SFX' && e.name === 'EMP_ZAP'), true);
});

test('CARDS rule triggers CARD_DRAFT modal only for human round loser and applies stat mods', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(101),
        config: { mode: 'AI', aiDifficulty: 'SMART', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CARDS', winScore: 3 }
    });
    sim.startFromReady();

    // Force red point via simulation damage handler cleanly
    sim.blueGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.blueGun, false, 'TAM İSABET!', -5, false, 'PISTOL');
    assert.equal(sim.gameState, 'ROUND_OVER');
    assert.equal(sim.redScore, 1);

    // Step past 1150ms round-over countdown
    for (let i = 0; i < 80; i++) sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.gameState, 'CARD_DRAFT');
    assert.ok(sim.pendingCardDraft);
    assert.equal(sim.pendingCardDraft.recipientSide, 'blue');
    assert.equal(sim.pendingCardDraft.cards.length, 3);

    const chosenCard = sim.pendingCardDraft.cards[1];
    assert.equal(sim.pickDraftCard(1), true);
    assert.equal(sim.gameState, 'PLAYING');
    assert.equal(sim.currentRound, 2);
    assert.deepEqual(sim.blueGun.cards, [chosenCard.id]);
});

test('Mutators modify ammo, gravity, bounces, and sudden death timing', () => {
    const simOne = new GameSimulation({
        rng: makeSeededRng(5),
        config: { mode: 'PVP', weaponMode: 'SMG', mutator: 'ONE_CHAMBER' }
    });
    assert.equal(simOne.blueGun.getEffectiveMaxAmmo('ONE_CHAMBER'), 1);

    const simChaos = new GameSimulation({
        rng: makeSeededRng(5),
        config: { mode: 'PVP', weaponMode: 'PISTOL', mutator: 'CHAOS_BOUNCE' }
    });
    simChaos.startFromReady();
    simChaos.shootGun(true);
    assert.equal(simChaos.bullets[0].bouncesLeft, 2);

    const simFastSd = new GameSimulation({
        rng: makeSeededRng(5),
        config: { mode: 'PVP', mutator: 'FAST_SUDDEN' }
    });
    simFastSd.roundElapsedMs = 12000;
    assert.equal(simFastSd.getArenaBounds().isSuddenDeath, true);
});

test('Parry clashes increment bulletParries and consecutive parryCombo', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(11),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();

    for (let round = 0; round < 2; round++) {
        sim.blueGun.x = 300;
        sim.blueGun.y = 300;
        sim.blueGun.vy = 0;
        sim.blueGun.angle = 0;
        sim.blueGun.facing = 1;
        sim.blueGun.lastShotTime = -9999;

        sim.redGun.x = 700;
        sim.redGun.y = 300;
        sim.redGun.vy = 0;
        sim.redGun.angle = 0;
        sim.redGun.facing = -1;
        sim.redGun.lastShotTime = -9999;

        assert.equal(sim.shootGun(true), true);
        assert.equal(sim.shootGun(false), true);

        for (let i = 0; i < 18; i++) sim.stepFixed(FIXED_DT_MS);
    }

    assert.ok(sim.matchStats.bulletParries >= 2, 'Bullets should clash mid-air');
    assert.ok(sim.matchStats.bestParryCombo >= 2, 'Parry combo should track consecutive clashes');
});

test('ARCADE mode progresses through 5 stages ending with OMEGA AEGIS Boss', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(99),
        config: { mode: 'ARCADE', ruleMode: 'CLASSIC' }
    });
    assert.equal(sim.arcadeStageIndex, 0);
    assert.equal(sim.redGun.isBoss, false);

    // Advance to Stage 5 Boss
    sim.arcadeStageIndex = 3;
    assert.equal(sim.advanceArcadeStage(), true);
    assert.equal(sim.arcadeStageIndex, 4);
    assert.equal(sim.redGun.isBoss, true);
    assert.equal(sim.redGun.hasShield, true);
    assert.equal(sim.getEffectiveWinScore(), 5);

    // Finish tournament cleanly
    sim.blueScore = 5;
    sim.finishMatch();
    assert.equal(sim.lastMatchSummary.arcadeWonTournament, true);
    assert.equal(sim.achievements.includes('ARCADE_CHAMP'), true);
});

test('same-frame simultaneous lethal hits award strictly one round point', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(77),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.blueGun.spawnProtectTimer = 0;
    sim.redGun.spawnProtectTimer = 0;
    sim.blueGun.hasShield = false;
    sim.redGun.hasShield = false;

    // Put bullets overlapping both targets simultaneously on opposing ends
    const b1 = new Bullet(sim.redGun.x + 8, sim.redGun.y + 8, 20, 0, true, WEAPONS.PISTOL);
    b1.prevX = b1.x - 20;
    b1.prevY = b1.y;
    const b2 = new Bullet(sim.blueGun.x + 8, sim.blueGun.y + 8, -20, 0, false, WEAPONS.PISTOL);
    b2.prevX = b2.x + 20;
    b2.prevY = b2.y;
    sim.bullets.push(b1, b2);

    sim.checkCollisions();
    assert.equal(sim.blueScore + sim.redScore, 1, 'Total points scored per round must strictly equal 1');
    assert.equal(sim.gameState, 'ROUND_OVER');
});

test('BURST weapon finishes full 3-shot burst with crit intact before reloading', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(31),
        config: { mode: 'PVP', weaponMode: 'BURST', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.blueGun.x = 120;
    sim.blueGun.y = 320;
    sim.blueGun.vy = 0;
    sim.blueGun.angle = 0;
    sim.blueGun.facing = 1;
    sim.redGun.x = 1100;
    sim.redGun.y = 140;
    sim.blueGun.ammo = 1; // Last burst in magazine -> all 3 rounds should be Crit
    sim.consumeEvents();

    assert.equal(sim.shootGun(true), true);
    assert.equal(sim.blueGun.isReloading, false, 'Must not begin reloading before 3-shot burst completes');
    assert.equal(sim.bullets.length, 1);
    assert.equal(sim.bullets[0].isCrit, true);

    for (let f = 0; f < 14; f++) sim.stepFixed(FIXED_DT_MS);
    const critShots = sim.consumeEvents().filter(e => e.type === 'SFX' && e.name === 'SHOT' && e.isCrit);
    assert.equal(sim.blueGun.burstShotsRemaining, 0);
    assert.equal(sim.blueGun.isReloading, true, 'Reload starts once burst completes on empty mag');
    assert.equal(critShots.length, 3, 'All 3 burst bullets inherit last-mag Crit');
});

test('HEAVY_CALIBER crushes light bullet in mid-air parry and ROCKET respects Bumper occlusion', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(55),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.blueGun.addCard('HEAVY_CALIBER');
    sim.blueGun.x = 300;
    sim.blueGun.y = 300;
    sim.blueGun.vy = 0;
    sim.blueGun.angle = 0;
    sim.blueGun.facing = 1;
    sim.redGun.x = 500;
    sim.redGun.y = 300;
    sim.redGun.vy = 0;
    sim.redGun.angle = 0;
    sim.redGun.facing = -1;

    sim.shootGun(true);
    sim.shootGun(false);
    for (let i = 0; i < 8; i++) sim.stepFixed(FIXED_DT_MS);
    assert.ok(sim.matchStats.bulletParries >= 1);
    assert.equal(sim.bullets.some(b => b.isBlue), true, 'Heavy Caliber blue bullet survives clash against light P2 bullet');
    assert.equal(sim.bullets.some(b => !b.isBlue), false, 'Light red bullet is destroyed');

    // Bumper occlusion test on Foundry center steel pillar (x ~ 618..662)
    sim.bullets = [];
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.redGun.alive = true;
    const obs = sim.arenaObstacles[0];
    sim.redGun.x = obs.x + obs.w + 18;
    sim.redGun.y = obs.y + 40;
    sim.triggerBlastWave(obs.x - 16, obs.y + 40, 110, true, 'ROCKET', false, false);
    assert.equal(sim.redGun.alive, true, 'Solid steel bumper must shield fighter behind it from blast wave');
});

test('ONE_CHAMBER excludes DRUM_MAG from card draft and BUMPER bounce increments ricochet count', () => {
    const rng = makeSeededRng(88);
    for (let i = 0; i < 15; i++) {
        const picked = drawRandomCards(3, ['AEGIS_CORE'], rng, 'ONE_CHAMBER');
        assert.equal(picked.some(c => c.id === 'DRUM_MAG'), false, 'DRUM_MAG is useless in ONE_CHAMBER');
        assert.equal(picked.some(c => c.id === 'AEGIS_CORE'), false, 'Unique card AEGIS_CORE must not repeat');
    }

    const sim = new GameSimulation({
        rng: makeSeededRng(9),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'FOUNDRY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    const obs = sim.arenaObstacles[0];
    const b = new Bullet(obs.x, obs.y + 40, 22, 0, true, WEAPONS.PISTOL);
    b.prevX = obs.x - 24;
    b.prevY = b.y;
    sim.bullets.push(b);
    sim.checkCollisions();
    assert.equal(b.bouncedCount, 1, 'BUMPER hit increments bullet bouncedCount');
});

test('SURVIVAL mode advances waves, spawns boss at wave 5, and tracks lives to GAMEOVER', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(12),
        config: { mode: 'SURVIVAL', ruleMode: 'CARDS' }
    });
    sim.startFromReady();
    assert.equal(sim.survivalWave, 1);
    assert.equal(sim.survivalLives, 3);

    // Defeat wave 1 enemy
    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'TAM İSABET!', 5, false, 'PISTOL');
    for (let i = 0; i < 80; i++) sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.survivalWave, 2);
    assert.equal(sim.gameState, 'CARD_DRAFT');
    assert.equal(sim.pickDraftCard(0), true);
    assert.equal(sim.gameState, 'PLAYING');

    // Verify wave 5 becomes BOSS encounter
    sim.survivalWave = 5;
    sim.applySurvivalWaveEnemySetup();
    assert.equal(sim.isBossEncounter(), true);
    assert.equal(sim.redGun.isBoss, true);

    // Exhaust 3 lives cleanly to GAMEOVER
    for (let life = 0; life < 3; life++) {
        sim.blueGun.hasShield = false;
        sim.blueGun.spawnProtectTimer = 0;
        sim.damageOrKillGun(sim.blueGun, false, 'TAM İSABET!', -5, false, 'PISTOL');
        for (let i = 0; i < 110; i++) sim.stepFixed(FIXED_DT_MS);
    }
    assert.equal(sim.survivalLives, 0);
    assert.equal(sim.gameState, 'GAMEOVER');
    assert.equal(sim.careerStats.bestSurvivalWave >= 5, true);
    assert.equal(sim.achievements.includes('SURVIVAL_5'), true);
});

test('REACTOR moving piston animates and BARREL blast unlocks BARREL_CHAIN achievement', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(77),
        config: { mode: 'AI', aiDifficulty: 'ROOKIE', arena: 'REACTOR', winScore: 1, ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();

    const piston = sim.arenaObstacles.find(o => o.type === 'BUMPER' && o.moveAxis === 'y');
    const barrel = sim.arenaObstacles.find(o => o.type === 'BARREL');
    assert.ok(piston, 'REACTOR must spawn a moving vertical piston bumper');
    assert.ok(barrel, 'REACTOR must spawn explosive barrels');

    const startY = piston.y;
    for (let i = 0; i < 12; i++) sim.stepFixed(FIXED_DT_MS);
    assert.notEqual(piston.y, startY, 'Moving bumper must oscillate over fixed steps');

    // Place redGun next to barrel and detonate barrel with blue bullet
    sim.consumeEvents();
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.redGun.x = barrel.x + barrel.w + 18;
    sim.redGun.y = barrel.y;

    const shot = new Bullet(barrel.x + 12, barrel.y + 12, 16, 0, true, WEAPONS.PISTOL);
    shot.prevX = barrel.x - 16;
    shot.prevY = shot.y;
    sim.bullets.push(shot);
    sim.checkCollisions();

    const evs = sim.consumeEvents();
    assert.equal(evs.some(e => e.type === 'SFX' && e.name === 'BARREL_BLAST'), true);
    assert.equal(sim.redGun.alive, false, 'Barrel blast kills nearby target');
    assert.equal(sim.matchStats.barrelKillByBlue, true);

    for (let i = 0; i < 110; i++) sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.gameState, 'GAMEOVER');
    assert.equal(sim.achievements.includes('BARREL_CHAIN'), true);
});

test('PORTAL_LAB teleports bullets between linked portals without infinite loop', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(101),
        config: { mode: 'PVP', arena: 'PORTAL_LAB', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    const portals = sim.arenaObstacles.filter(o => o.type === 'PORTAL');
    assert.equal(portals.length, 2, 'PORTAL_LAB must create 2 linked portals');

    const entry = portals[0];
    const exit = portals[1];
    const b = new Bullet(entry.x + 8, entry.y + entry.h / 2 - 4, 18, 0, true, WEAPONS.PISTOL);
    b.prevX = entry.x - 18;
    b.prevY = b.y;
    sim.bullets.push(b);
    sim.checkCollisions();

    const evs = sim.consumeEvents();
    assert.equal(evs.some(e => e.type === 'SFX' && e.name === 'PORTAL_WARP'), true);
    assert.ok(b.portalCooldown > 0, 'Portal sets cooldown to block immediate re-entry');
    assert.equal(b.bouncedCount >= 1, true, 'Portal warp counts as tricky/ricochet shot');
    assert.ok(Math.abs((b.y + b.h / 2) - (exit.y + exit.h / 2)) < 48, 'Bullet exits near linked portal');

    const warpedY = b.y;
    sim.checkCollisions();
    assert.equal(b.y, warpedY, 'Immediate next checkCollisions must not warp back');
});

test('new Overdrive cards and CARD_SYNERGIES apply Growth, Reversal, Homing, Vampiric Shield, and 21 Synergies', () => {
    const syns = getActiveSynergies(['RICOCHET_PLUS', 'GROWTH_SHOT', 'TURBO_CHAMBER', 'VAMPIRIC_SHIELD']);
    assert.equal(syns.some(s => s.id === 'SYN_PINBALL'), true);
    assert.equal(syns.some(s => s.id === 'SYN_IMMORTAL_DUELIST'), true);
    assert.equal(CARD_SYNERGIES.length, 21);

    const allCardMods = applyCardsToMods([
        'RICOCHET_PLUS', 'GROWTH_SHOT', 'VAMPIRIC_SHIELD', 'REVERSAL_ROUND', 'HOMING_ARC',
        'FEATHER_FRAME', 'THRUST_RECOIL', 'FAST_HANDS', 'DRUM_MAG', 'HEAVY_CALIBER', 'BLAST_CORE', 'AEGIS_CORE', 'SPLIT_BARREL'
    ]);
    assert.equal(allCardMods.activeSynergies.includes('SYN_SKY_DANCER'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_ZERO_WAIT'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_RAIL_CRUSHER'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_AEGIS_NOVA'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_SWARM_ARC'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_TIMELOOP'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_VAMP_DRUM'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_GIANT_BOOMERANG'), true);
    assert.equal(allCardMods.activeSynergies.includes('SYN_GRAV_NOVA'), true);
    assert.equal(allCardMods.shieldBreakPulse, true);

    const mods = applyCardsToMods(['RICOCHET_PLUS', 'GROWTH_SHOT', 'VAMPIRIC_SHIELD', 'REVERSAL_ROUND', 'HOMING_ARC']);
    assert.equal(mods.pinballBounceShockwave, true);
    assert.equal(mods.vampiricShield, true);
    assert.equal(mods.reversalRound, true);
    assert.ok(mods.homingStrength > 0);
    assert.ok(mods.growthPerFrame > 0);

    // Verify SYN_AEGIS_NOVA breaks opponent bullets in 115px EMP radius when shield breaks
    const novaSim = new GameSimulation({
        rng: makeSeededRng(404),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    novaSim.startFromReady();
    novaSim.blueGun.addCard('AEGIS_CORE');
    novaSim.blueGun.addCard('VAMPIRIC_SHIELD');
    novaSim.blueGun.hasShield = true;
    novaSim.blueGun.spawnProtectTimer = 0;
    const nearbyEnemyBullet = new Bullet(novaSim.blueGun.x + 65, novaSim.blueGun.y + 8, -10, 0, false, WEAPONS.PISTOL);
    novaSim.bullets.push(nearbyEnemyBullet);
    novaSim.damageOrKillGun(novaSim.blueGun, false, 'HIT', -4, false, 'PISTOL');
    assert.equal(novaSim.blueGun.hasShield, false);
    assert.equal(nearbyEnemyBullet.active, false, 'SYN_AEGIS_NOVA clears incoming projectiles on shield break');

    // Verify FAST_HANDS grants speedBoostTimer on Fast Reload trigger
    novaSim.redGun.addCard('FAST_HANDS');
    novaSim.redGun.isReloading = true;
    novaSim.redGun.reloadStart = novaSim.simTimeMs - 900;
    novaSim.redGun.ammo = 0;
    novaSim.redGun.lastShotTime = -9999;
    novaSim.redGun.speedBoostTimer = 0;
    assert.equal(novaSim.shootGun(false), true);
    assert.ok(novaSim.redGun.speedBoostTimer >= 45, 'FAST_HANDS Fast Reload grants reflex speed burst');

    // Growth Shot & Reversal Round bullet update
    const b = new Bullet(500, 300, 14, 0, true, WEAPONS.PISTOL, {
        growthPerFrame: 0.02,
        reversalRound: true
    });
    const initW = b.w;
    const dummyTarget = { alive: true, x: 420, y: 300, w: 56, h: 28 };
    const bounds = { left: 64, right: 1216, top: 82, bottom: 646 };
    let sawBoomerang = false;
    for (let f = 0; f < 32; f++) {
        const evs = b.update(1, bounds, dummyTarget);
        if (evs.some(e => e.type === 'BOOMERANG')) sawBoomerang = true;
    }
    assert.ok(b.w > initW, 'Growth shot increases bullet size over flight');
    assert.equal(sawBoomerang, true, 'Reversal round triggers BOOMERANG event past target');
    assert.ok(b.vx < 0, 'Boomerang flips bullet back toward target');
});

test('TRIALS enforces Stage 2 ricochet kill rule and unlocks TRIALS_MASTER after Stage 8', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(33),
        config: { mode: 'TRIALS', ruleMode: 'CARDS' }
    });
    sim.restartMatch(true, { keepTrialStage: true, trialIndex: 1 }); // Stage 2
    assert.equal(sim.getEffectiveArena(), 'FOUNDRY');
    assert.equal(sim.getCurrentTrial().requireRicochetKill, true);

    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;

    // Direct non-bounced shot must be rejected in Stage 2
    const direct = new Bullet(sim.redGun.x + 10, sim.redGun.y + 8, 18, 0, true, WEAPONS.MAGNUM);
    direct.prevX = sim.redGun.x - 16;
    direct.prevY = direct.y;
    sim.bullets.push(direct);
    sim.checkCollisions();
    assert.equal(sim.redGun.alive, true, 'Direct non-bounced shot cannot score in Trial 2');
    assert.equal(sim.consumeEvents().some(e => e.type === 'CALLOUT' && e.text === 'SEKTİRME ŞART!'), true);

    // Ricochet shot succeeds
    const bounced = new Bullet(sim.redGun.x + 10, sim.redGun.y + 8, 18, 0, true, WEAPONS.MAGNUM);
    bounced.bouncedCount = 1;
    bounced.prevX = sim.redGun.x - 16;
    bounced.prevY = bounced.y;
    sim.bullets.push(bounced);
    sim.checkCollisions();
    assert.equal(sim.redGun.alive, false);
    assert.equal(sim.blueScore, 1);

    // Verify all 12 completed trials unlock TRIALS_MASTER
    sim.careerStats.completedTrials = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    sim.restartMatch(true, { keepTrialStage: true, trialIndex: 11 });
    sim.blueScore = sim.getEffectiveWinScore();
    sim.finishMatch();
    assert.equal(sim.careerStats.completedTrials.length, 12);
    assert.equal(sim.lastMatchSummary.completedAllTrials, true);
    assert.equal(sim.achievements.includes('TRIALS_MASTER'), true);
});

test('TRAINING sandbox switches weapons/cards live and preserves careerStats cleanly', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(44),
        config: { mode: 'TRAINING', arena: 'CYBER' }
    });
    sim.startFromReady();
    assert.equal(sim.setTrainingWeapon('RAILGUN'), true);
    assert.equal(sim.blueGun.weapon.id, 'RAILGUN');
    assert.equal(sim.addTrainingCard('BLAST_CORE'), true);
    assert.equal(sim.blueGun.cards.includes('BLAST_CORE'), true);

    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'TAM İSABET!', 5, false, 'RAILGUN');
    for (let i = 0; i < 60; i++) sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.gameState, 'PLAYING', 'TRAINING automatically respawns dummy without GAMEOVER');
    assert.equal(sim.careerStats.matches, 0, 'TRAINING must never pollute career match count');
});
