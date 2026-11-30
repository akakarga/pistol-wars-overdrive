import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ARENAS,
    ACHIEVEMENTS,
    CARD_SYNERGIES,
    FIXED_DT_MS,
    OVERDRIVE_CARDS,
    TRIAL_STAGES,
    WEAPONS
} from '../../src/core/constants.mjs';
import { BOSS_RUSH_STAGES, CUSTOM_PRESETS } from '../../src/core/modes.mjs';
import { Bullet, applyCardsToMods, createArenaLayout } from '../../src/core/entities.mjs';
import { traceMultiBounceRay } from '../../src/core/geometry.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import {
    computeCombatAnalytics,
    createDefaultState,
    evaluateMatchAchievements
} from '../../src/core/persistence.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { SynergyPreviewPlayer, getAllFeaturePreviewIds } from '../../src/render/synergyPreview.mjs';

function makeSeededRng(seed = 5201) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeMockAudioCtx() {
    const nodes = [];
    const makeParam = () => ({
        value: 0,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        cancelScheduledValues() {}
    });
    const makeNode = (kind) => {
        const n = {
            kind,
            type: 'sine',
            frequency: makeParam(),
            gain: makeParam(),
            Q: makeParam(),
            pan: makeParam(),
            connect() { return n; },
            disconnect() {},
            start() {},
            stop() {}
        };
        nodes.push(n);
        return n;
    };
    return {
        state: 'running',
        currentTime: 2.0,
        sampleRate: 44100,
        destination: {},
        resume: () => Promise.resolve(),
        createGain: () => makeNode('gain'),
        createOscillator: () => makeNode('osc'),
        createBiquadFilter: () => makeNode('filter'),
        createStereoPanner: () => makeNode('panner'),
        createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
        createBufferSource: () => makeNode('buf'),
        _nodes: nodes
    };
}

function makeMockCanvasCtx() {
    const noop = () => {};
    return {
        canvas: { width: 228, height: 104 },
        save: noop, restore: noop, clearRect: noop, fillRect: noop, strokeRect: noop,
        beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, arc: noop,
        ellipse: noop, quadraticCurveTo: noop, bezierCurveTo: noop, roundRect: noop,
        fill: noop, stroke: noop, clip: noop, translate: noop, rotate: noop, scale: noop, setTransform: noop,
        setLineDash: noop, fillText: noop, strokeText: noop,
        createLinearGradient: () => ({ addColorStop: noop }),
        createRadialGradient: () => ({ addColorStop: noop }),
        measureText: () => ({ width: 24 })
    };
}

test('Faz 52: MIRROR_VAULT 45° periscope reflection, raycast, RICOCHET_ONLY compliance & 12s Mirror Surge', () => {
    assert.ok(ARENAS.MIRROR_VAULT, 'MIRROR_VAULT registered in ARENAS');
    assert.equal(Object.keys(ARENAS).length, 10);

    const layout = createArenaLayout('MIRROR_VAULT');
    const mirrors = layout.filter(o => o.type === 'MIRROR');
    const crates = layout.filter(o => o.type === 'CRATE');
    assert.equal(mirrors.length, 4, 'MIRROR_VAULT places 4 symmetric 45° mirrors');
    assert.equal(crates.length, 2, 'MIRROR_VAULT places 2 central cover crates');
    assert.equal(mirrors.filter(m => m.mirrorSlope > 0).length, 2);
    assert.equal(mirrors.filter(m => m.mirrorSlope < 0).length, 2);

    const sim = new GameSimulation({
        rng: makeSeededRng(5202),
        config: { mode: 'PVP', arena: 'MIRROR_VAULT', weaponMode: 'MAGNUM', mutator: 'RICOCHET_ONLY', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;
    sim.consumeEvents();

    // Left-top mirror has mirrorSlope = +1 (\): bullet traveling RIGHT (+12, 0) must deflect DOWN (0, +13.8)
    const topLeftMirror = sim.arenaObstacles.find(o => o.type === 'MIRROR' && o.mirrorSlope > 0 && o.y < 300);
    assert.ok(topLeftMirror, 'Top-left +1 slope mirror found');
    const b1 = new Bullet(
        topLeftMirror.x - 4,
        topLeftMirror.y + topLeftMirror.h * 0.5,
        12,
        0,
        true,
        WEAPONS.MAGNUM,
        { id: 9101 }
    );
    b1.prevX = topLeftMirror.x - 18;
    b1.prevY = b1.y;
    b1.justSpawned = false;
    b1.x = topLeftMirror.x + 8;
    sim.bullets.push(b1);
    sim.checkCollisions();
    const evs1 = sim.consumeEvents();
    assert.ok(Math.abs(b1.vx) < 0.01, `Horizontal shot hitting \\ mirror zeros vx (got ${b1.vx})`);
    assert.ok(b1.vy > 13.0, `Horizontal shot hitting \\ mirror deflects downward with 1.15x boost (got ${b1.vy})`);
    assert.ok(b1.wallOrBumperBounces >= 1, 'Mirror reflection counts toward RICOCHET_ONLY bounces');
    assert.ok(evs1.some(e => e.type === 'SFX' && e.name === 'MIRROR_PING'), 'MIRROR_PING SFX emitted');

    // Right-top mirror has mirrorSlope = -1 (/): bullet traveling LEFT (-12, 0) must deflect DOWN (0, +13.8)
    const topRightMirror = sim.arenaObstacles.find(o => o.type === 'MIRROR' && o.mirrorSlope < 0 && o.y < 300);
    assert.ok(topRightMirror, 'Top-right -1 slope mirror found');
    const b2 = new Bullet(
        topRightMirror.x + topRightMirror.w - 6,
        topRightMirror.y + topRightMirror.h * 0.5,
        -12,
        0,
        false,
        WEAPONS.MAGNUM,
        { id: 9102 }
    );
    b2.prevX = topRightMirror.x + topRightMirror.w + 14;
    b2.prevY = b2.y;
    b2.justSpawned = false;
    sim.bullets.push(b2);
    sim.checkCollisions();
    assert.ok(Math.abs(b2.vx) < 0.01 && b2.vy > 13.0, 'Right-top / mirror deflects leftward shot straight down');

    // traceMultiBounceRay laser sightline reflects 90° off 45° mirror
    const raySegs = traceMultiBounceRay(
        topLeftMirror.x - 80,
        topLeftMirror.y + topLeftMirror.h * 0.5,
        1,
        0,
        900,
        2,
        sim.getArenaBounds(),
        [topLeftMirror]
    );
    assert.ok(raySegs.length >= 2, 'Laser sightline reflects off MIRROR obstacle');
    assert.equal(raySegs[0].hitType, 'MIRROR');
    assert.ok(raySegs[1].y2 > raySegs[1].y1 + 20, 'Laser ray reflects downward off \\ mirror');

    // 12s MIRROR_VAULT Surge overcharges all 4 mirrors
    sim.roundElapsedMs = 11990;
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.arenaSurgeTriggered, true);
    assert.ok(sim.arenaObstacles.filter(o => o.type === 'MIRROR').every(m => m.overcharged === true), 'Mirror Surge overcharges all 4 mirrors');
});

test('Faz 52: 5th Boss CHRONO_WARDEN TIME_STOP_PULSE freezes enemy bullets & Phase 2 twin shards', () => {
    assert.equal(BOSS_RUSH_STAGES.length, 5);
    assert.equal(BOSS_RUSH_STAGES[4].bossArchetype, 'CHRONO_WARDEN');
    assert.equal(BOSS_RUSH_STAGES[4].arena, 'CHRONO');

    const sim = new GameSimulation({
        rng: makeSeededRng(5203),
        config: { mode: 'BOSS_RUSH', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true, { keepBossRushStage: true, bossRushIndex: 4 });
    assert.equal(sim.redGun.isBoss, true);
    assert.equal(sim.redGun.bossArchetype, 'CHRONO_WARDEN');
    assert.equal(sim.getEffectiveArena(), 'CHRONO');

    // Place a player bullet within 220px of CHRONO_WARDEN
    const bx0 = sim.redGun.x - 120;
    const by0 = sim.redGun.y + 10;
    const incoming = new Bullet(bx0, by0, 15, 0, true, WEAPONS.PISTOL, { id: 9201 });
    sim.bullets.push(incoming);
    sim.redGun.bossAbilityCooldownMs = 10;
    sim.redGun.spawnProtectTimer = 0;
    sim.consumeEvents();

    sim.stepFixed(FIXED_DT_MS);
    const evs = sim.consumeEvents();
    assert.ok(incoming.stasisTimer > 0, 'CHRONO_WARDEN TIME_STOP_PULSE applies stasisTimer to nearby enemy bullet');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'BOSS_CHRONO_PULSE'), 'BOSS_CHRONO_PULSE SFX emitted');

    // Next tick: stasis bullet advances at ~0.12x speed instead of full 15px
    const xBefore = incoming.x;
    sim.stepFixed(FIXED_DT_MS);
    const deltaX = incoming.x - xBefore;
    assert.ok(deltaX > 0 && deltaX < 4.5, `Stasis bullet moves at drastically slowed rate (deltaX=${deltaX.toFixed(2)})`);

    // Phase 2 fires twin chrono shards alongside stasis pulse
    sim.redGun.bossPhase = 2;
    sim.redGun.bossAbilityCooldownMs = 10;
    sim.bullets.length = 0;
    sim.stepFixed(FIXED_DT_MS);
    const bossShards = sim.bullets.filter(b => !b.isBlue);
    assert.ok(bossShards.length >= 2, 'Phase 2 CHRONO_WARDEN fires twin counter-shards');

    // Survival wave 25 spawns CHRONO_WARDEN in 5-boss rotation
    const surv = new GameSimulation({ rng: makeSeededRng(5204), config: { mode: 'SURVIVAL' } });
    surv.survivalWave = 25;
    assert.equal(surv.resolveBossArchetype(), 'CHRONO_WARDEN');
});

test('Faz 52: PHASE_DODGE, RICOCHET_SPLIT & 4 new synergies (SYN_CHRONO_PHASE, SYN_SHATTER_STORM, SYN_MIRROR_BARRAGE, SYN_TEMPORAL_ECHO)', () => {
    assert.equal(OVERDRIVE_CARDS.length, 18);
    assert.equal(CARD_SYNERGIES.length, 21);

    const modsAll = applyCardsToMods(['PHASE_DODGE', 'FEATHER_FRAME', 'REVERSAL_ROUND', 'RICOCHET_SPLIT', 'RICOCHET_PLUS', 'HOMING_ARC']);
    assert.equal(modsAll.phaseDodge, true);
    assert.equal(modsAll.chronoPhasePulse, true);
    assert.equal(modsAll.temporalEcho, true);
    assert.equal(modsAll.ricochetSplit, true);
    assert.equal(modsAll.shatterStorm, true);
    assert.equal(modsAll.mirrorBarrage, true);

    const sim = new GameSimulation({
        rng: makeSeededRng(5205),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CARDS' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // PHASE_DODGE + SYN_CHRONO_PHASE + SYN_TEMPORAL_ECHO on empty-mag reload
    sim.blueGun.setCards(['PHASE_DODGE', 'FEATHER_FRAME', 'REVERSAL_ROUND']);
    sim.blueGun.ammo = 1;
    sim.blueGun.isReloading = false;
    sim.blueGun.phaseCooldownMs = 0;
    sim.blueGun.spawnProtectTimer = 0;
    sim.blueGun.nextShotCrit = false;
    // Enemy bullet 50px away should be wiped by SYN_CHRONO_PHASE 85px wave
    const danger = new Bullet(sim.blueGun.x + 50, sim.blueGun.y + 10, -10, 0, false, WEAPONS.PISTOL, { id: 9301 });
    sim.bullets.push(danger);
    sim.consumeEvents();

    assert.equal(sim.shootGun(true), true);
    const evsPhase = sim.consumeEvents();
    assert.equal(sim.blueGun.spawnProtectKind, 'PHASE');
    assert.ok(sim.blueGun.spawnProtectTimer >= 24, 'PHASE_DODGE grants brief invulnerability');
    assert.equal(danger.active, false, 'SYN_CHRONO_PHASE clears nearby enemy bullet on phase shift');
    assert.equal(sim.blueGun.nextShotCrit, true, 'SYN_TEMPORAL_ECHO primes nextShotCrit after Phase Dodge');
    assert.ok(evsPhase.some(e => e.type === 'SFX' && e.name === 'PHASE_SHIFT'));

    // Cooldown prevents immediate double trigger
    assert.equal(sim.triggerPhaseDodge(sim.blueGun), false, '1500ms cooldown blocks rapid Phase Dodge spam');

    // RICOCHET_SPLIT forks a round into twin angled shards on first wall bounce
    const sim2 = new GameSimulation({
        rng: makeSeededRng(5206),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CARDS' }
    });
    sim2.startFromReady();
    sim2.roundFreeze = 0;
    sim2.blueGun.setCards(['RICOCHET_SPLIT', 'RICOCHET_PLUS', 'HOMING_ARC']);
    const bounds = sim2.getArenaBounds();
    const forkBullet = new Bullet(bounds.left + 200, bounds.top + 3, 10, -12, true, WEAPONS.PISTOL, {
        id: 9302,
        bounces: 2,
        ricochetSplit: true,
        shatterStorm: true,
        mirrorBarrage: true
    });
    forkBullet.justSpawned = false;
    sim2.bullets.push(forkBullet);
    sim2.stepFixed(FIXED_DT_MS);
    const blueActive = sim2.bullets.filter(b => b.isBlue && b.active);
    assert.equal(blueActive.length, 2, 'RICOCHET_SPLIT forks round into 2 active projectiles on first wall bounce');
    assert.ok(blueActive.every(b => b.ricochetSplitDone === true), 'Forked shards will not infinitely re-split');
    assert.ok(blueActive.some(b => b.homingStrength >= 0.085), 'SYN_MIRROR_BARRAGE grants strong homing to forked shard');
});

test('Faz 52: 39/39 previews, 10-motif SoundEngine, Arena Analytics Breakdown & 20 Achievements', () => {
    assert.equal(TRIAL_STAGES.length, 12);
    assert.equal(CUSTOM_PRESETS.length, 8);
    assert.equal(ACHIEVEMENTS.length, 20);
    assert.equal(getAllFeaturePreviewIds().length, 39);

    // Every single one of all 39 feature previews renders cleanly across phases
    const player = new SynergyPreviewPlayer({ width: 228, height: 104, getContext: () => makeMockCanvasCtx() });
    for (const id of getAllFeaturePreviewIds()) {
        player.setFeature(id);
        for (const phase of [0.1, 0.5, 0.9]) {
            assert.doesNotThrow(() => player.renderAt(phase), `Preview ${id} renders cleanly at phase ${phase}`);
        }
    }

    // 10th audio motif MIRROR_VAULT & 3 new Faz 52 SFX synthesize cleanly
    const sfx = new SoundEngine();
    sfx.ctx = makeMockAudioCtx();
    sfx.sfxEnabled = true;
    sfx.musicEnabled = true;
    assert.doesNotThrow(() => sfx.scheduleBeatStep(0, 2.0, false, false, false, 'MIRROR_VAULT', 1, true));
    assert.doesNotThrow(() => sfx.playArenaSurge('MIRROR_VAULT'));
    assert.doesNotThrow(() => sfx.playMirrorPing(true));
    assert.doesNotThrow(() => sfx.playPhaseShift());
    assert.doesNotThrow(() => sfx.playBossChronoPulse());
    assert.doesNotThrow(() => sfx.handleEvents([
        { type: 'SFX', name: 'MIRROR_PING', overcharged: true },
        { type: 'SFX', name: 'PHASE_SHIFT' },
        { type: 'SFX', name: 'BOSS_CHRONO_PULSE' }
    ]));
    assert.ok(sfx.ctx._nodes.length > 10, 'New Faz 52 SFX create Web Audio nodes');

    // computeCombatAnalytics returns sorted arenaBreakdown (top 5 arenas with winRatePct)
    const analytics = computeCombatAnalytics(
        { totalKills: 18, totalShots: 54, weaponKills: { MAGNUM: 12, PISTOL: 6 } },
        [
            { mode: 'AI', arena: 'MIRROR_VAULT', blueWon: true, blueScore: 5, redScore: 2 },
            { mode: 'AI', arena: 'MIRROR_VAULT', blueWon: true, blueScore: 5, redScore: 1 },
            { mode: 'AI', arena: 'CHRONO', blueWon: false, blueScore: 3, redScore: 5 }
        ]
    );
    assert.equal(analytics.arenaBreakdown.length, 2);
    assert.equal(analytics.arenaBreakdown[0].id, 'MIRROR_VAULT');
    assert.equal(analytics.arenaBreakdown[0].matches, 2);
    assert.equal(analytics.arenaBreakdown[0].wins, 2);
    assert.equal(analytics.arenaBreakdown[0].winRatePct, 100);
    assert.equal(analytics.arenaBreakdown[1].id, 'CHRONO');
    assert.equal(analytics.arenaBreakdown[1].winRatePct, 0);

    // 3 new achievements award cleanly & block farming
    const st = createDefaultState();
    const got1 = evaluateMatchAchievements(st, {
        mode: 'BOSS_RUSH',
        arena: 'CHRONO',
        blueWon: true,
        bossRushWonTournament: true,
        bossRushHeatLevel: 2
    });
    assert.ok(got1.includes('CHRONO_MASTER'), 'Winning on CHRONO unlocks CHRONO_MASTER');
    assert.ok(got1.includes('HEAT_SURVIVOR'), 'Boss Rush Heat >= 2 unlocks HEAT_SURVIVOR');

    const gotSoloCup = evaluateMatchAchievements(st, {
        mode: 'TOURNAMENT',
        tournamentSummary: {
            cupFormat: 'SOLO_CUP',
            champion: 'P1',
            bracket: { championIsBot: false }
        }
    });
    assert.ok(gotSoloCup.includes('SOLO_CUP_CHAMP'), 'Human Solo Cup champion unlocks SOLO_CUP_CHAMP');

    // Couch 2P tournament still earns ZERO achievements
    const stCouch = createDefaultState();
    const gotCouch = evaluateMatchAchievements(stCouch, {
        mode: 'TOURNAMENT',
        tournamentSummary: {
            cupFormat: 'COUCH_2P',
            champion: 'P1',
            bracket: { championIsBot: false }
        }
    });
    assert.deepEqual(gotCouch, [], 'Couch 2P tournament cannot farm SOLO_CUP_CHAMP');
});
