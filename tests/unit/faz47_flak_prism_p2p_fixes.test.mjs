import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ACHIEVEMENTS,
    FIXED_DT_MS,
    MUTATORS,
    TRIAL_STAGES,
    WEAPONS,
    WEAPON_KEYS,
    WEAPON_LADDER_ORDER
} from '../../src/core/constants.mjs';
import { Bullet, createArenaLayout, createArenaZones, isGunCritReady } from '../../src/core/entities.mjs';
import { traceMultiBounceRay } from '../../src/core/geometry.mjs';
import { BOSS_RUSH_STAGES, buildDailyChallengeStages } from '../../src/core/modes.mjs';
import { createDefaultState, evaluateMatchAchievements, loadPersistedState, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { InputManager } from '../../src/input/inputManager.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';
import { GameRenderer, WEAPON_SVGS } from '../../src/render/renderer.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { WebGLPostProcessor } from '../../src/render/webglPostProcessor.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';

function makeRng(seed = 4747) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeMemStorage(init = {}) {
    const map = new Map(Object.entries(init));
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v))
    };
}

test('Faz 47: FLAK 12th weapon shatters into 3 shards on 1st bounce and Focus Snap grants crate pierce', () => {
    assert.equal(WEAPON_KEYS.length, 12);
    assert.equal(WEAPON_LADDER_ORDER.length, 12);
    assert.ok(WEAPONS.FLAK && WEAPONS.FLAK.isFlak === true);
    assert.ok(typeof WEAPON_SVGS.FLAK === 'string' && WEAPON_SVGS.FLAK.includes('<svg'));

    const sim = new GameSimulation({
        rng: makeRng(101),
        config: { mode: 'PVP', weaponMode: 'FLAK', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.blueGun.focusHoldMs = 500;
    sim.blueGun.focusSnapHoldMs = 500;
    sim.blueGun.isHoldingFocus = true;
    sim.setHoldInput(true, false);
    sim.stepFixed(FIXED_DT_MS);

    assert.equal(sim.bullets.length, 1);
    const b = sim.bullets[0];
    assert.equal(b.isFlak, true);
    assert.equal(b.flakShattered, false);
    assert.equal(b.pierceCrates, true, 'FLAK Focus Snap grants crate pierce');
    assert.equal(b.hasHeavyAdvantage, true);

    // Move bullet to top wall so wall bounce triggers 3-shard airburst
    b.x = 600;
    b.y = sim.getArenaBounds().top - 2;
    b.prevX = 590;
    b.prevY = sim.getArenaBounds().top + 14;
    b.vx = 10;
    b.vy = -14;
    b.justSpawned = false;
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);

    const shards = sim.bullets.filter(x => x.active && x.isFlakShard);
    assert.equal(shards.length, 3, 'FLAK canister shatters into 3 sharp shards on 1st bounce');
    const evs = sim.consumeEvents();
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'FLAK_BURST'), 'FLAK shatter emits FLAK_BURST SFX');
});

test('Faz 47: PRISM_WEAVER 4th Boss, 12 Trials, 5-Boss Rush, Daily distinct arenas & RICOCHET_ONLY/DRAFT_START', () => {
    assert.equal(TRIAL_STAGES.length, 12);
    assert.equal(BOSS_RUSH_STAGES.length, 5);
    assert.equal(ACHIEVEMENTS.length, 20);
    assert.ok(MUTATORS.RICOCHET_ONLY && MUTATORS.DRAFT_START && MUTATORS.PARRY_OVERDRIVE);

    // Daily Challenge picks 3 distinct arenas
    for (const dateKey of ['2026-11-14', '2026-11-21', '2026-12-01', '2027-01-05']) {
        const stages = buildDailyChallengeStages(dateKey);
        const arenas = new Set(stages.map(s => s.arena));
        assert.equal(arenas.size, 3, `Daily ${dateKey} must produce 3 distinct arenas`);
    }

    // Boss Rush stage 4 spawns PRISM_WEAVER on PRISM and fires Prism Fan
    const sim = new GameSimulation({
        rng: makeRng(202),
        config: { mode: 'BOSS_RUSH', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true, { keepBossRushStage: true, bossRushIndex: 3 });
    assert.equal(sim.getEffectiveArena(), 'PRISM');
    assert.equal(sim.redGun.isBoss, true);
    assert.equal(sim.redGun.bossArchetype, 'PRISM_WEAVER');
    sim.redGun.bossAbilityCooldownMs = 10;
    sim.redGun.spawnProtectTimer = 0;
    sim.stepFixed(FIXED_DT_MS);
    const fanBullets = sim.bullets.filter(b => !b.isBlue && b.prismBoosted);
    assert.ok(fanBullets.length >= 2, 'PRISM_WEAVER fires emerald multi-beam Prism Fan');

    // Survival Wave 20 spawns PRISM_WEAVER
    const surv = new GameSimulation({ rng: makeRng(203), config: { mode: 'SURVIVAL' } });
    surv.survivalWave = 20;
    assert.equal(surv.resolveBossArchetype(), 'PRISM_WEAVER');

    // RICOCHET_ONLY blocks direct non-bounced hits & blasts symmetrically
    const ricoSim = new GameSimulation({
        rng: makeRng(204),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', mutator: 'RICOCHET_ONLY', ruleMode: 'CLASSIC' }
    });
    ricoSim.startFromReady();
    ricoSim.redGun.spawnProtectTimer = 0;
    ricoSim.redGun.hasShield = false;
    const direct = new Bullet(ricoSim.redGun.x + 8, ricoSim.redGun.y + 8, 16, 0, true, WEAPONS.PISTOL);
    direct.prevX = ricoSim.redGun.x - 16;
    direct.prevY = direct.y;
    ricoSim.bullets.push(direct);
    ricoSim.checkCollisions();
    assert.equal(ricoSim.redGun.alive, true, 'RICOCHET_ONLY rejects direct hit');

    const bounced = new Bullet(ricoSim.redGun.x + 8, ricoSim.redGun.y + 8, 16, 0, true, WEAPONS.PISTOL);
    bounced.bouncedCount = 1;
    bounced.prevX = ricoSim.redGun.x - 16;
    bounced.prevY = bounced.y;
    ricoSim.bullets.push(bounced);
    ricoSim.checkCollisions();
    assert.equal(ricoSim.redGun.alive, false, 'RICOCHET_ONLY allows bounced KO');

    // DRAFT_START deals 1 starting Overdrive Card to both players at Round 1
    const draftSim = new GameSimulation({
        rng: makeRng(205),
        config: { mode: 'AI', mutator: 'DRAFT_START', ruleMode: 'CARDS' }
    });
    draftSim.restartMatch(true);
    assert.equal(draftSim.blueGun.cards.length, 1, 'DRAFT_START deals 1 starting card to blue');
    assert.equal(draftSim.redGun.cards.length, 1, 'DRAFT_START deals 1 starting card to red');
});

test('Faz 47: Core audit fixes (PRISM full state copy, FOUNDRY clearance/ray, SHOCK mirror, CAPACITOR SAW/overlap, OPTIC_LOCK 280ms, ARCADE reset, SURVIVAL revive)', () => {
    // 1. FOUNDRY bumper clears HEAT_VENT & raycast stays straight through HEAT_VENT
    const fObs = createArenaLayout('FOUNDRY');
    const fZones = createArenaZones('FOUNDRY');
    const bumper = fObs.find(o => o.type === 'BUMPER');
    const vent = fZones.find(z => z.kind === 'HEAT_VENT');
    assert.ok(bumper && vent && bumper.y + bumper.h < vent.y - 20, 'FOUNDRY bumper clears HEAT_VENT top');

    const ray = traceMultiBounceRay(
        vent.x - 40, vent.y + vent.h * 0.5, 1, 0, 400, 0,
        { left: 60, right: 1220, top: 75, bottom: 655 }, [], [], fZones
    );
    assert.equal(ray.length, 1);
    assert.ok(Math.abs(ray[0].y2 - ray[0].y1) < 1e-6, 'HEAT_VENT does not bend aim ray vertically');

    // 2. PRISM child bullet copies full dimensions & modifiers; RAILGUN emits twin emerald split beams
    const pSim = new GameSimulation({ rng: makeRng(301), config: { mode: 'PVP', weaponMode: 'RAILGUN', arena: 'PRISM', ruleMode: 'CLASSIC' } });
    pSim.startFromReady();
    const prism = pSim.arenaObstacles.find(o => o.type === 'PRISM');
    assert.ok(prism);
    pSim.blueGun.x = prism.x - 200;
    pSim.blueGun.y = prism.y + prism.h * 0.5 - pSim.blueGun.h * 0.5;
    pSim.blueGun.facing = 1;
    pSim.blueGun.angle = 0;
    pSim.consumeEvents();
    pSim.shootGun(true);
    const beams = pSim.consumeEvents().filter(e => e.type === 'RAIL_BEAM');
    assert.ok(beams.length >= 3, 'RAILGUN hitting PRISM emits main beam + 2 emerald split beams');

    // 3. SHOCK mirror-match immunity + Focus Snap 78px contract
    const sSim = new GameSimulation({ rng: makeRng(302), config: { mode: 'PVP', weaponMode: 'SHOCK', arena: 'CYBER', ruleMode: 'CLASSIC' } });
    sSim.startFromReady();
    const blueOrb = new Bullet(500, 320, 12, 0, true, WEAPONS.SHOCK, { empRadius: 54, liveEmpRadius: 54 });
    const redOrb = new Bullet(525, 320, -12, 0, false, WEAPONS.SHOCK, { empRadius: 54, liveEmpRadius: 54 });
    const redRocket = new Bullet(525, 330, -12, 0, false, WEAPONS.ROCKET, { blastRadius: 112 });
    sSim.bullets.push(blueOrb, redOrb, redRocket);
    sSim.applyLiveEmpAura(blueOrb);
    assert.equal(redOrb.active, true, 'SHOCK orb live aura does not zap opposing SHOCK orbs');
    assert.equal(redRocket.active, true, 'SHOCK orb live aura does not zap heavy rockets');

    // 4. CYBER CAPACITOR: SAW does not ghost 2-HP capacitor & recharge delays while overlapped by gun
    const cSim = new GameSimulation({ rng: makeRng(303), config: { mode: 'PVP', weaponMode: 'SAW', arena: 'CYBER', ruleMode: 'CLASSIC' } });
    cSim.startFromReady();
    const cap = cSim.arenaObstacles.find(o => o.type === 'CAPACITOR');
    assert.ok(cap && cap.hp === 2);
    const saw = new Bullet(cap.x + 8, cap.y + 8, 14, 0, true, WEAPONS.SAW, { isSaw: true, bounces: 3 });
    saw.prevX = cap.x - 16;
    saw.prevY = cap.y + 8;
    saw.justSpawned = false;
    cSim.bullets.push(saw);
    cSim.checkCollisions();
    assert.equal(cap.hp, 1, 'SAW deals 1 HP to capacitor');
    assert.ok(saw.vx < 0 || saw.x + saw.w <= cap.x + 2, 'SAW reflects instead of ghosting through 2-HP capacitor');
    cap.hp = 0;
    cap.rechargeFrames = 1;
    cSim.blueGun.x = cap.x;
    cSim.blueGun.y = cap.y;
    cSim.stepFixed(FIXED_DT_MS);
    assert.equal(cap.hp, 0, 'Depleted capacitor waits until overlapping gun moves away before recharging');

    // 5. OPTIC_LOCK fast 280ms Focus Snap & isGunCritReady false-positive fix
    const optSim = new GameSimulation({ rng: makeRng(304), config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CARDS', mutator: 'ONE_CHAMBER' } });
    optSim.startFromReady();
    assert.equal(isGunCritReady(optSim.blueGun, 'ONE_CHAMBER'), false, 'ONE_CHAMBER maxAmmo=1 does not report crit ready');
    optSim.blueGun.setCards(['OPTIC_LOCK']);
    assert.equal(optSim.blueGun.mods.fastFocusCharge, true);
    optSim.blueGun.focusHoldMs = 300;
    optSim.blueGun.focusSnapHoldMs = 300;
    optSim.blueGun.isHoldingFocus = true;
    optSim.setHoldInput(true, false);
    optSim.stepFixed(FIXED_DT_MS);
    assert.equal(optSim.bullets[0].isFocusShot, true, 'OPTIC_LOCK arms Focus Snap at 280ms');

    // 6. ARCADE Play Again reset & SURVIVAL Portal Revive zero double-count
    const aSim = new GameSimulation({ rng: makeRng(305), config: { mode: 'ARCADE' } });
    aSim.arcadeStageIndex = 4;
    aSim.restartMatch(true, { keepArcadeStage: false, arcadeStageIndex: 4 });
    assert.equal(aSim.arcadeStageIndex, 0, 'keepArcadeStage: false resets arcadeStageIndex to 0');

    const revSim = new GameSimulation({ rng: makeRng(306), config: { mode: 'SURVIVAL' } });
    revSim.startFromReady();
    revSim.survivalLives = 0;
    revSim.finishMatch();
    assert.equal(revSim.careerStats.matches, 1);
    assert.equal(revSim.reviveSurvivalFromPortal(), true);
    revSim.survivalLives = 0;
    revSim.finishMatch();
    assert.equal(revSim.careerStats.matches, 1, 'Portal Revive does not double-count survival match in careerStats');
});

test('Faz 47: Per-weapon weaponKills persistence, ARSENAL_ACE achievement, InputManager blur release, P2P LEAVE & Renderer/Audio/WebGL fixes', () => {
    // 1. weaponKills persistence & ARSENAL_ACE unlock at 6 distinct weapons
    const storage = makeMemStorage();
    const st = createDefaultState();
    st.careerStats.weaponKills = { PISTOL: 4, SHOTGUN: 12, FLAK: 26, SAW: 3, RAILGUN: 1, MORTAR: 2 };
    savePersistedState(storage, st);
    const reloaded = loadPersistedState(storage);
    assert.deepEqual(reloaded.careerStats.weaponKills, { PISTOL: 4, SHOTGUN: 12, FLAK: 26, SAW: 3, RAILGUN: 1, MORTAR: 2 });
    const unlocked = evaluateMatchAchievements(reloaded, { mode: 'AI', blueWon: true, redScore: 0, winScore: 5 });
    assert.ok(unlocked.includes('ARSENAL_ACE'), '6 distinct weapons with solo KOs unlocks ARSENAL_ACE');

    // 2. InputManager.clearHeldKeys releases active mouse/touch pointers even with no keys held
    const actions = [];
    const im = new InputManager({ canvas: null, onAction: (a) => actions.push(a) });
    im.activeMouseButtons.set(0, { clientX: 200, clientY: 200, viewW: 1280, isRightClick: false });
    im.activeMouse = { clientX: 200, clientY: 200, viewW: 1280, isRightClick: false };
    im.clearHeldKeys();
    assert.ok(actions.some(a => a.type === 'POINTER_UP' && a.remainingCount === 0), 'Blur clears held pointer and emits POINTER_UP');

    // 3. P2PSession.close sends LEAVE packet before tearing down channel
    const sent = [];
    class FakeBC {
        constructor(name) { this.name = name; }
        postMessage(msg) { sent.push(msg); }
        close() {}
    }
    const p2p = new P2PSession({ BroadcastChannelCtor: FakeBC });
    p2p.openBroadcastRoom('TST47', 'HOST');
    p2p.connected = true;
    p2p.close();
    assert.ok(sent.some(m => m.t === 'LEAVE'), 'P2PSession.close sends LEAVE before closing transport');

    // 4. Renderer HIT_SILHOUETTE captures weaponId & ReplayRecorder copies portalCooldown + getTimecode()
    const fakeCtx = {
        setTransform() {}, save() {}, restore() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
        rect() {}, clip() {}, arc() {}, fill() {}, stroke() {}, roundRect() {}, fillRect() {}, strokeRect() {},
        fillText() {}, setLineDash() {}, createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} }), measureText: () => ({ width: 40 })
    };
    const fakeCanvas = { width: 1280, height: 720, getContext: () => fakeCtx };
    const renderer = new GameRenderer(fakeCanvas, null, { gfxMode: 'CLEAN', reduceMotion: true });
    renderer.processEvents([{ type: 'HIT_SILHOUETTE', side: 'red', x: 500, y: 300, w: 56, h: 28, angle: 0, facing: -1, weaponId: 'FLAK' }]);
    assert.equal(renderer.deathSilhouette?.weaponId, 'FLAK');
    // Live respawn ghost normalization handles both { template: { x, y, w, h, type } } and flat objects without throwing
    assert.doesNotThrow(() => {
        renderer.drawArena('REACTOR', { left: 60, right: 1220, top: 75, bottom: 655 }, [], 0, [
            { delayFrames: 180, totalFrames: 390, template: { type: 'BARREL', x: 500, y: 400, w: 36, h: 52 } }
        ]);
    });

    const rec = new ReplayRecorder(60);
    const rSim = new GameSimulation({ rng: makeRng(307), config: { mode: 'PVP', arena: 'PORTAL_LAB', weaponMode: 'FLAK' } });
    rSim.startFromReady();
    rSim.blueGun.portalCooldown = 40;
    for (let i = 0; i < 10; i++) {
        rSim.stepFixed(FIXED_DT_MS);
        rec.record(rSim);
    }
    const rv = rec.toRenderView(rec.frames[0]);
    assert.ok(rv.blueGun.portalCooldown > 0, 'ReplayRecorder copies portalCooldown');
    const tc = rec.getTimecode();
    assert.ok(tc.totalSec > 0.1, 'ReplayRecorder.getTimecode reports non-zero duration');

    // 5. WebGLPostProcessor caps railBeams/arcs and packs zones before bullets within 8 lights
    const pp = new WebGLPostProcessor(null, { mode: 'CLEAN' });
    const mockSim = {
        getEffectiveArena: () => 'PRISM',
        getEffectiveMutator: () => 'NONE',
        blueGun: { alive: false },
        redGun: { alive: false },
        arenaObstacles: [{ type: 'PRISM', x: 600, y: 320, w: 52, h: 52 }],
        arenaZones: [{ kind: 'SPEED_GATE', x: 580, y: 120, w: 80, h: 120 }],
        bullets: Array.from({ length: 10 }, (_, idx) => ({ active: true, x: 200 + idx * 10, y: 300, w: 12, h: 8, isBlue: true, weapon: WEAPONS.PISTOL }))
    };
    const mockRenderer = {
        viewW: 1280, viewH: 720, worldScale: 1, worldOffsetX: 0, worldOffsetY: 0,
        shockwaves: [], blastFlashes: [], muzzleFlashes: [],
        railBeams: Array.from({ length: 4 }, () => ({ life: 10, maxLife: 10, x1: 100, y1: 100, x2: 400, y2: 100, color: '#38bdf8' })),
        lightningArcs: Array.from({ length: 4 }, () => ({ life: 10, maxLife: 10, pts: [{ x: 300, y: 300 }], color: '#22d3ee' }))
    };
    pp.packSceneUniforms(mockRenderer, mockSim);
    // Slots: 2 railBeams + 2 lightningArcs + 1 PRISM + 1 SPEED_GATE + 2 bullets = 8 slots (SPEED_GATE preserved before bullets!)
    // SPEED_GATE is at slot index 5 -> lightColBuf[15..17] should be emerald (#10b981 -> g > 0.7)
    assert.ok(pp.lightColBuf[16] > 0.65, 'SPEED_GATE zone light is packed before bullets (not starved)');

    // 6. SoundEngine handles FLAK_BURST & rate-limits bursty PRISM_SPLIT calls
    const se = new SoundEngine();
    let splitCalls = 0;
    let flakCalls = 0;
    se.playPrismSplit = () => { splitCalls++; };
    se.playFlakBurst = () => { flakCalls++; };
    se.handleEvents([
        { type: 'SFX', name: 'PRISM_SPLIT', x: 640 },
        { type: 'SFX', name: 'PRISM_SPLIT', x: 640 },
        { type: 'SFX', name: 'PRISM_SPLIT', x: 640 },
        { type: 'SFX', name: 'FLAK_BURST', x: 640 }
    ]);
    assert.equal(splitCalls, 1, 'Same-frame burst PRISM_SPLIT events are rate-limited to 1');
    assert.equal(flakCalls, 1, 'FLAK_BURST SFX dispatches cleanly');
});
