import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ACHIEVEMENTS,
    CARD_SYNERGIES,
    FIXED_DT_MS,
    OVERDRIVE_CARDS,
    TRIAL_STAGES,
    WEAPONS
} from '../../src/core/constants.mjs';
import { Bullet, Gun, createArenaZones, isGunCritReady } from '../../src/core/entities.mjs';
import { decideAiAction } from '../../src/core/ai.mjs';
import { traceMultiBounceRay } from '../../src/core/geometry.mjs';
import { buildDailyChallengeStages } from '../../src/core/modes.mjs';
import { createDefaultState, loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { getAllFeaturePreviewIds } from '../../src/render/synergyPreview.mjs';
import { WebGLPostProcessor } from '../../src/render/webglPostProcessor.mjs';

function makeRng(seed = 4501) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 45: traceMultiBounceRay crosses full zone arena without 486px truncation & merges straight segments', () => {
    const sim = new GameSimulation({ rng: makeRng(11), config: { mode: 'PVP', arena: 'ORBITAL' } });
    const bounds = sim.getArenaBounds();
    const zones = createArenaZones('ORBITAL');
    // Ray along top lane avoiding center grav well & bumpers across full 1248px span
    const segs = traceMultiBounceRay(bounds.left + 20, bounds.top + 30, 1, 0, 1500, 0, bounds, [], [], zones);
    assert.ok(segs.length >= 1, 'Produces ray segment');
    const lastSeg = segs[segs.length - 1];
    assert.ok(lastSeg.x2 >= bounds.right - 2, `Ray reaches right wall (${lastSeg.x2} vs ${bounds.right}) without 486px cap`);
    assert.equal(segs.length, 1, 'Straight NONE steps outside zone merge cleanly into a single segment');
});

test('Faz 45: Daily/BossRush timer reset & stageStartBlueCards anti-farm + Daily card dedup + Trials out-of-order guard', () => {
    // 1. Daily cards never duplicate OPTIC_LOCK on stage 3 or pick DRUM_MAG under ONE_CHAMBER
    for (let d = 1; d <= 20; d++) {
        const stages = buildDailyChallengeStages(`2026-11-${String(d).padStart(2, '0')}`);
        for (const st of stages) {
            const uniqueSet = new Set(st.enemyCards);
            assert.equal(uniqueSet.size, st.enemyCards.length, `Daily stage ${st.stage} has unique enemy cards (${st.enemyCards})`);
            if (st.mutator === 'ONE_CHAMBER') {
                assert.equal(st.enemyCards.includes('DRUM_MAG'), false, 'ONE_CHAMBER Daily excludes DRUM_MAG');
            }
        }
    }

    // 2. Daily stage retry restores stageStartBlueCards (prevents loser card-farming loop) & Stage 0 resets timer
    const dailySim = new GameSimulation({ rng: makeRng(22), config: { mode: 'DAILY', ruleMode: 'CARDS' } });
    dailySim.startFromReady();
    dailySim.dailyTotalElapsedMs = 15000;
    dailySim.restartMatch(true, { dailyStageIndex: 0 });
    assert.equal(dailySim.dailyTotalElapsedMs, 0, 'Fresh Stage 0 Daily resets dailyTotalElapsedMs even when dailyStageIndex: 0 is passed');

    dailySim.blueGun.setCards(['OPTIC_LOCK']);
    dailySim.advanceDailyStage();
    assert.deepEqual(dailySim.stageStartBlueCards, ['OPTIC_LOCK']);
    dailySim.blueGun.addCard('SPLIT_BARREL');
    dailySim.restartMatch(true, { keepDailyStage: true, dailyStageIndex: dailySim.dailyStageIndex, restoreStageCards: true });
    assert.deepEqual(dailySim.blueGun.cards, ['OPTIC_LOCK'], 'Stage retry restores stageStartBlueCards cleanly');

    // 3. Playing Trial 8 first does NOT falsely mark completedAllTrials
    const trialSim = new GameSimulation({ rng: makeRng(33), config: { mode: 'TRIALS' } });
    trialSim.restartMatch(true, { keepTrialStage: true, trialIndex: TRIAL_STAGES.length - 1 });
    trialSim.blueScore = trialSim.getEffectiveWinScore();
    trialSim.finishMatch();
    assert.equal(trialSim.lastMatchSummary.completedAllTrials, false, 'Trial 8 alone does not set completedAllTrials');
    assert.equal(trialSim.achievements.includes('TRIALS_MASTER'), false, 'Trial 8 alone does not unlock TRIALS_MASTER');
});

test('Faz 45: Obstacle respawns across blast/pinball/PORTAL_LAB, Crit pierce single blast, Mortar bumper/portal fuse & Boomerang corner survival', () => {
    // 1. Blast-destroyed REACTOR barrel & PORTAL_LAB crate queue obstacle respawns
    const rSim = new GameSimulation({ rng: makeRng(44), config: { mode: 'PVP', arena: 'REACTOR' } });
    rSim.startFromReady();
    const barrel = rSim.arenaObstacles.find(o => o.type === 'BARREL');
    assert.ok(barrel);
    rSim.triggerBlastWave(barrel.x + barrel.w / 2, barrel.y + barrel.h / 2, 110, true, 'ROCKET');
    assert.ok(rSim.pendingObstacleRespawns.some(r => r.template.type === 'BARREL'), 'Blast-destroyed REACTOR barrel queues respawn');

    const pSim = new GameSimulation({ rng: makeRng(55), config: { mode: 'PVP', arena: 'PORTAL_LAB' } });
    pSim.startFromReady();
    const pCrate = pSim.arenaObstacles.find(o => o.type === 'CRATE');
    assert.ok(pCrate);
    pSim.triggerBlastWave(pCrate.x + pCrate.w / 2, pCrate.y + pCrate.h / 2, 110, true, 'ROCKET');
    assert.ok(pSim.pendingObstacleRespawns.some(r => r.template.type === 'CRATE'), 'PORTAL_LAB crate queues respawn');

    // 2. Crit Rocket piercing a crate does NOT explode twice (skips mid-flight crate blast, detonates once at wall/target)
    const cSim = new GameSimulation({ rng: makeRng(66), config: { mode: 'PVP', arena: 'CANYON', weaponMode: 'ROCKET' } });
    cSim.startFromReady();
    const crate = cSim.arenaObstacles.find(o => o.type === 'CRATE');
    const critRocket = new Bullet(crate.x - 6, crate.y + crate.h / 2 - 5, 22, 0, true, WEAPONS.ROCKET, {
        id: 101,
        isCrit: true,
        pierceCrates: true,
        blastRadius: 140
    });
    cSim.bullets = [critRocket];
    cSim.events.length = 0;
    cSim.stepFixed(FIXED_DT_MS);
    const blastCountAfterCrate = cSim.events.filter(e => e.type === 'BLAST_DETONATION').length;
    assert.equal(blastCountAfterCrate, 0, 'Piercing crit Rocket does not detonate prematurely while continuing through crate');
    assert.equal(critRocket.active, true, 'Piercing crit Rocket continues after breaking crate');

    // 3. MORTAR portal warp does not arm proximity fuse, and steel bumper blocks proximity fuse
    const mSim = new GameSimulation({ rng: makeRng(77), config: { mode: 'PVP', arena: 'FOUNDRY', weaponMode: 'MORTAR' } });
    mSim.startFromReady();
    const bumper = mSim.arenaObstacles.find(o => o.type === 'BUMPER');
    mSim.redGun.spawnProtectTimer = 0;
    mSim.redGun.x = bumper.x + bumper.w + 8;
    mSim.redGun.y = bumper.y + 40;
    const mortarB = new Bullet(bumper.x - 14, bumper.y + 44, 0, 0, true, WEAPONS.MORTAR, { id: 201 });
    mortarB.bouncedCount = 1; // e.g., portal warp only (wallOrBumperBounces = 0)
    mortarB.wallOrBumperBounces = 0;
    mSim.bullets = [mortarB];
    mSim.stepFixed(FIXED_DT_MS);
    assert.equal(mortarB.active, true, 'Mortar with portal-only bouncedCount does not trigger proximity airburst');
    mortarB.wallOrBumperBounces = 1;
    mSim.stepFixed(FIXED_DT_MS);
    assert.equal(mortarB.active, true, 'Mortar proximity fuse respects steel bumper occlusion');

    // 4. Boomerang hitting side+bottom corner on same frame survives instead of self-destructing
    const bnds = mSim.getArenaBounds();
    const cornerBoomer = new Bullet(bnds.right - 6, bnds.bottom - 6, 12, 8, true, WEAPONS.PISTOL, {
        id: 301,
        bounces: 0,
        reversalRound: true
    });
    cornerBoomer.lifeFrames = 20;
    cornerBoomer.resolveBounds(bnds, mSim.redGun);
    assert.equal(cornerBoomer.active, true, 'Corner boomerang stays alive after turning on side wall');
    assert.equal(cornerBoomer.hasReversed, true);
});

test('Faz 45: Synergies invariant (21 total, every card >= 2 synergies, 39/39 previews), Focus perks, Poligon continuous & Career stats', () => {
    assert.equal(CARD_SYNERGIES.length, 21);
    assert.equal(ACHIEVEMENTS.length, 20);
    assert.equal(getAllFeaturePreviewIds().length, OVERDRIVE_CARDS.length + CARD_SYNERGIES.length);

    // Every single one of the 18 Overdrive Cards belongs to >= 2 synergies
    for (const card of OVERDRIVE_CARDS) {
        const count = CARD_SYNERGIES.filter(s => s.requires.includes(card.id)).length;
        assert.ok(count >= 2, `Card ${card.id} participates in >= 2 synergies (got ${count})`);
    }

    const sim = new GameSimulation({ rng: makeRng(88), config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CARDS' } });
    sim.startFromReady();

    // SYN_REFLEX_AEGIS restores broken shield on Near Miss
    sim.blueGun.setCards(['AEGIS_CORE', 'FEATHER_FRAME']);
    assert.equal(sim.blueGun.mods.reflexAegis, true);
    sim.blueGun.hasShield = false;
    sim.blueGun.spawnProtectTimer = 0;
    sim.bullets.push(new Bullet(sim.blueGun.x + 12, sim.blueGun.y - 24, -14, 0, false, WEAPONS.PISTOL, { id: 401 }));
    sim.bullets[0].prevX = sim.blueGun.x + 26;
    sim.bullets[0].prevY = sim.blueGun.y - 24;
    sim.checkCollisions();
    assert.equal(sim.blueGun.hasShield, true, 'SYN_REFLEX_AEGIS restores broken shield on Near Miss');

    // SYN_RAPID_OVERCLOCK primes nextShotCrit on green Fast Reload + isGunCritReady reports true
    sim.blueGun.setCards(['TURBO_CHAMBER', 'FAST_HANDS']);
    sim.blueGun.isReloading = true;
    sim.blueGun.reloadStart = sim.simTimeMs - 900;
    sim.blueGun.ammo = 0;
    sim.shootGun(true);
    assert.equal(sim.blueGun.nextShotCrit, true, 'SYN_RAPID_OVERCLOCK arms nextShotCrit after Fast Reload');
    assert.equal(isGunCritReady(sim.blueGun, 'NONE'), true, 'Shared isGunCritReady detects nextShotCrit');

    // PISTOL & SMG signature Focus Snap perks
    sim.bullets.length = 0;
    sim.simTimeMs += 500;
    sim.blueGun.setCards([]);
    sim.blueGun.assignWeapon('PISTOL', 'NONE');
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    assert.equal(sim.bullets[0].pierceCrates, true, 'PISTOL Focus Shot pierces crates');

    sim.bullets.length = 0;
    sim.simTimeMs += 500;
    sim.blueGun.assignWeapon('SMG', 'NONE');
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    assert.equal(sim.bullets.length, 2, 'SMG Focus Shot bursts tight twin round');

    // Survival mid-run bestSurvivalWave & SURVIVAL_5 save
    const surv = new GameSimulation({ rng: makeRng(99), config: { mode: 'SURVIVAL', ruleMode: 'CLASSIC' } });
    surv.startFromReady();
    surv.survivalWave = 4;
    surv.lastRoundWinner = 'blue';
    surv.advanceAfterRoundOver();
    assert.equal(surv.survivalWave, 5);
    assert.equal(surv.careerStats.bestSurvivalWave, 5, 'Survival persists bestSurvivalWave mid-run');
    assert.ok(surv.achievements.includes('SURVIVAL_5'), 'Survival unlocks SURVIVAL_5 mid-run at Wave 5');

    // Poligon continuous drill respawns dead dummy in-place without ROUND_OVER
    const tr = new GameSimulation({ rng: makeRng(111), config: { mode: 'TRAINING' } });
    tr.startFromReady();
    tr.toggleTrainingContinuous(true);
    tr.redGun.spawnProtectTimer = 0;
    tr.damageOrKillGun(tr.redGun, true, 'HIT', 5, false, 'PISTOL');
    assert.equal(tr.gameState, 'PLAYING', 'Continuous Poligon stays in PLAYING state');
    assert.equal(tr.redGun.alive, false);
    for (let f = 0; f < 30; f++) tr.stepFixed(FIXED_DT_MS);
    assert.equal(tr.redGun.alive, true, 'Continuous Poligon respawns target automatically');

    // Persistence roundtrips lifetime careerStats
    const mem = new Map();
    const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
    const st = createDefaultState();
    st.careerStats.totalKills = 30;
    st.careerStats.totalAirKills = 4;
    savePersistedState(storage, st);
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.careerStats.totalKills, 30);
    assert.equal(loaded.careerStats.totalAirKills, 4);
});

test('Faz 45: P2P Guest MENU preservation, baseMutator, lifeFrames interpolation, Replay 30Hz scale & SoundEngine Phase2/SD cues', () => {
    const host = new GameSimulation({ rng: makeRng(202), config: { mode: 'P2P', mutator: 'CHAOS_ROULETTE' } });
    host.startFromReady();
    host.bullets.push(new Bullet(300, 260, 12, 0, true, WEAPONS.SAW, { id: 901 }));
    const snap = host.getSnapshot();
    assert.equal(snap.baseMutator, 'CHAOS_ROULETTE');

    const guest = new GameSimulation({ rng: makeRng(203), config: { mode: 'P2P' } });
    guest.gameState = 'MENU';
    guest.queueNetworkSnapshot(snap);
    assert.equal(guest.gameState, 'MENU', 'applyNetworkState does not force-exit Guest open MENU');
    assert.equal(guest.stateBeforeMenu, 'PLAYING');
    assert.equal(guest.config.mutator, 'CHAOS_ROULETTE', 'CHAOS_ROULETTE baseMutator preserved on Guest');
    const lf0 = guest.bullets[0].lifeFrames;
    guest.interpolateNetworkState(0.3, 1);
    assert.ok(guest.bullets[0].lifeFrames > lf0, 'Guest interpolation advances bullet lifeFrames');

    // Replay preserves sourceMode & frameRateScale
    const rec = new ReplayRecorder();
    host.config.mode = 'PVP';
    for (let i = 0; i < 8; i++) rec.record(host, { frameRateScale: 0.5 });
    rec.startPlayback();
    const view = rec.stepPlayback(FIXED_DT_MS);
    assert.equal(view.config.mode, 'REPLAY', 'Replay renderView keeps REPLAY mode flag');
    assert.equal(view.config.sourceMode, 'PVP', 'Replay renderView preserves original sourceMode');
    assert.ok(rec.playhead < 0.3, 'Guest 30Hz replay advances at 0.5x frame rate scale (true 1:1 speed)');

    // WebGL redGun light uses theme.p2Body & SoundEngine has playBossPhase2 / playSdStart
    const post = new WebGLPostProcessor(null, { mode: 'CLEAN' });
    host.redGun.hasShield = true;
    post.packSceneUniforms({ viewW: 1280, viewH: 720, worldScale: 1, worldOffsetX: 0, worldOffsetY: 0, getThemeColors: () => ({ p1Body: '#38bdf8', p2Body: '#f43f5e' }) }, host);
    assert.ok(post.lightColBuf[0] > 0.8 || post.lightColBuf[3] > 0.8, 'WebGL packs redGun p2Body crimson light');

    const sfx = new SoundEngine(() => ({ gameState: 'PLAYING', isBoss: true, bossPhase: 2 }));
    assert.equal(typeof sfx.playBossPhase2, 'function');
    assert.equal(typeof sfx.playSdStart, 'function');
});

test('Faz 45: AI crate interception aligns with barrel ray, avoids ceiling-lock, and GOD SMG finishes idle P1 reliably', () => {
    const bounds = { left: 16, right: 1264, top: 100, bottom: 678 };
    const red = new Gun(false);
    const blue = new Gun(true);
    red.assignWeapon('SMG', 'NONE');
    blue.assignWeapon('SMG', 'NONE');
    red.x = 960;
    red.y = 430;
    red.facing = -1;
    red.angle = -0.38; // tilted sharply upward (would miss crate at x=440, y=380 by >150px)
    red.vy = -3.8;
    red.lastShotTime = 0;
    blue.x = 260;
    blue.y = 620;
    blue.vy = 0;

    const crate = { x: 440, y: 380, w: 32, h: 32, active: true, kind: 'SHIELD' };
    const shouldFireUpwardMiss = decideAiAction({
        gun: red,
        target: blue,
        bullets: [],
        supplyCrates: [crate],
        arenaObstacles: [],
        arenaZones: [],
        bounds,
        gravity: 0.22,
        simTimeMs: 5000,
        difficulty: 'GOD',
        mutatorId: 'NONE',
        roundElapsedMs: 5000,
        personality: 'AGGRESSOR',
        rng: () => 0.99
    });
    assert.equal(shouldFireUpwardMiss, false, 'AI does not waste shots into thin air when barrel is tilted away from crate');

    // Align barrel horizontally directly onto the crate -> AI fires cleanly
    red.angle = -0.06;
    const shouldFireAlignedCrate = decideAiAction({
        gun: red,
        target: blue,
        bullets: [],
        supplyCrates: [crate],
        arenaObstacles: [],
        arenaZones: [],
        bounds,
        gravity: 0.22,
        simTimeMs: 5000,
        difficulty: 'GOD',
        mutatorId: 'NONE',
        roundElapsedMs: 5000,
        personality: 'AGGRESSOR',
        rng: () => 0.99
    });
    assert.equal(shouldFireAlignedCrate, true, 'AI intercepts supply crate once barrel trajectory lines up');

    // 10 deterministic seeds: GOD AI SMG FAST_SUDDEN CYBER winScore=3 finishes idle P1 cleanly under 32s every time
    for (let seed = 1; seed <= 10; seed++) {
        const sim = new GameSimulation({ rng: makeRng(seed * 97 + 13) });
        Object.assign(sim.config, {
            mode: 'AI',
            ruleMode: 'CLASSIC',
            aiDifficulty: 'GOD',
            mutator: 'FAST_SUDDEN',
            weaponMode: 'SMG',
            arena: 'CYBER',
            winScore: 3
        });
        sim.restartMatch(true);
        let frames = 0;
        while (sim.gameState !== 'GAMEOVER' && frames < 60 * 35) {
            sim.stepFixed(FIXED_DT_MS);
            sim.events.length = 0;
            frames++;
        }
        assert.equal(sim.gameState, 'GAMEOVER', `Seed ${seed} reaches GAMEOVER cleanly`);
        assert.equal(sim.redScore, 3, `Seed ${seed} GOD AI wins 3 rounds against idle P1`);
        assert.ok(frames / 60 < 32, `Seed ${seed} finishes under 32s (got ${(frames / 60).toFixed(2)}s)`);
    }
});
