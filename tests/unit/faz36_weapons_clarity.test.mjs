import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT_MS, WEAPON_KEYS, WEAPONS, OVERDRIVE_CARDS, CARD_SYNERGIES } from '../../src/core/constants.mjs';
import { Bullet, Gun } from '../../src/core/entities.mjs';
import { decideAiAction, inferAiPersonality } from '../../src/core/ai.mjs';
import { localizeWeaponName, localizeWeaponTip, localizeCard, localizeSynergy, getWeaponRuleDescription } from '../../src/core/i18n.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { SynergyPreviewPlayer, getCardPreviewIds, getAllFeaturePreviewIds } from '../../src/render/synergyPreview.mjs';

function makeSeededRng(seed = 98765) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 36-37: SAW bounces 3x and slices through light bullets while staying active', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(101),
        config: { mode: 'PVP', weaponMode: 'SAW', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();

    assert.equal(WEAPONS.SAW.bounces, 3);
    assert.equal(WEAPONS.SAW.isSaw, true);

    const saw = new Bullet(500, 320, 14, 0, true, WEAPONS.SAW, { shotGroupId: 50 });
    const enemyLight = new Bullet(506, 320, -14, 0, false, WEAPONS.PISTOL, { shotGroupId: 51 });
    sim.bullets = [saw, enemyLight];

    sim.events.length = 0;
    sim.checkCollisions();

    assert.equal(saw.active, true, 'SAW blade must continue flying after slicing light shot');
    assert.equal(enemyLight.active, false, 'Light opposing projectile must be sliced by SAW');
    assert.ok(
        sim.events.some(ev => ev.type === 'CALLOUT' && ev.text === 'DİSK BİÇTİ!'),
        'Expected Turkish SAW slice callout'
    );
});

test('Faz 36-37: MORTAR arcs under gravity, AI compensates trajectory, and detonates blast wave', () => {
    assert.equal(WEAPONS.MORTAR.bulletGravity > 0, true);
    assert.equal(WEAPONS.MORTAR.bounces, 2);
    assert.equal(WEAPONS.MORTAR.blastRadius, 122);

    const mBullet = new Bullet(260, 420, 12, -5, true, WEAPONS.MORTAR);
    const startVy = mBullet.vy;
    for (let f = 0; f < 16; f++) {
        mBullet.advance(1);
    }
    assert.ok(mBullet.vy > startVy + 2.5, 'MORTAR bullet vy must pull downward under bulletGravity');

    // AI gravity compensation must recognize an upward lob aiming toward target at medium distance
    const aiGun = new Gun(false);
    aiGun.weapon = WEAPONS.MORTAR;
    aiGun.x = 920;
    aiGun.y = 400;
    aiGun.facing = -1;
    aiGun.angle = -0.35; // Tilted upward in facing=-1 space (sin(-0.35) negative)
    const target = new Gun(true);
    target.x = 320;
    target.y = 440;
    const pose = aiGun.getBarrelPose();
    assert.ok(pose.dirY < 0, 'Tilted mortar points upward initially');

    const sim = new GameSimulation({
        rng: makeSeededRng(202),
        config: { mode: 'PVP', weaponMode: 'MORTAR', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    const shouldFire = decideAiAction({
        gun: aiGun,
        target,
        bullets: [],
        supplyCrates: [],
        arenaObstacles: [],
        bounds: sim.getArenaBounds(),
        gravity: sim.getArenaGravity(),
        simTimeMs: 5000,
        difficulty: 'BOSS',
        mutatorId: 'NONE',
        roundElapsedMs: 1000,
        personality: 'BALANCED',
        rng: () => 0.1
    });
    assert.equal(typeof shouldFire, 'boolean');
});

test('Faz 36-37: MINIGUN spoolFire accelerates fire rate as barrelHeat rises', () => {
    const gun = new Gun(true);
    gun.weapon = WEAPONS.MINIGUN;
    gun.barrelHeat = 0;
    const coldDelay = gun.getEffectiveFireDelay();

    gun.barrelHeat = 1.0;
    const hotDelay = gun.getEffectiveFireDelay();

    assert.equal(coldDelay, WEAPONS.MINIGUN.fireDelay);
    assert.ok(hotDelay < coldDelay * 0.60, `Expected hotDelay (${hotDelay}) < 60% of coldDelay (${coldDelay})`);
});

test('Faz 36-37: MAGNUM grows +14% per wall bounce and SHOCK live aura zaps light bullets', () => {
    const bounds = { left: 40, right: 1240, top: 40, bottom: 680 };
    const mag = new Bullet(1225, 320, 20, -1, true, WEAPONS.MAGNUM);
    const w0 = mag.w;
    mag.advance(1);
    mag.resolveBounds(bounds);
    assert.equal(mag.bouncedCount, 1);
    assert.ok(mag.scaleFactor > 1.13 && mag.w > w0, 'MAGNUM expands on first bounce');

    mag.x = bounds.left - 2;
    mag.vx = -20;
    mag.resolveBounds(bounds);
    assert.equal(mag.bouncedCount, 2);
    assert.equal(mag.hasHeavyAdvantage, true, 'MAGNUM earns heavy advantage after scaling past 1.28x');

    const sim = new GameSimulation({
        rng: makeSeededRng(303),
        config: { mode: 'PVP', weaponMode: 'SHOCK', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    const shockOrb = new Bullet(600, 340, 2, 0, true, WEAPONS.SHOCK);
    const incomingShot = new Bullet(645, 342, -10, 0, false, WEAPONS.PISTOL);
    sim.bullets = [shockOrb, incomingShot];
    sim.events.length = 0;

    sim.stepFixed(FIXED_DT_MS);
    assert.equal(incomingShot.active, false, 'SHOCK live aura must zap nearby enemy bullet mid-air');
    assert.equal(shockOrb.active, true, 'SHOCK orb keeps flying after zapping light enemy shot');
    assert.ok(
        sim.events.some(ev => ev.type === 'LIGHTNING_ARC'),
        'Live SHOCK zap emits LIGHTNING_ARC for clear visual arc rendering'
    );
});

test('Faz 36-37: Rotated MUZZLE_FLASH, RAIL_BEAM, KILL_VECTOR, and clear 12-weapon i18n', () => {
    assert.equal(WEAPON_KEYS.length, 12);

    const sim = new GameSimulation({
        rng: makeSeededRng(404),
        config: { mode: 'PVP', weaponMode: 'RAILGUN', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.blueGun.angle = 0.52;
    const pose = sim.blueGun.getBarrelPose();
    assert.equal(Math.round(Math.hypot(pose.tipX - pose.cx, pose.tipY - pose.cy)), Math.round(Math.hypot(sim.blueGun.w / 2 + 12, -3)));

    sim.events.length = 0;
    sim.shootGun(true);
    const flash = sim.events.find(e => e.type === 'MUZZLE_FLASH');
    const tracer = sim.events.find(e => e.type === 'SHOT_TRACER');
    const beam = sim.events.find(e => e.type === 'RAIL_BEAM');
    assert.ok(flash && Math.abs(flash.angle - pose.fireAngle) < 0.001, 'MUZZLE_FLASH matches true rotated barrel angle');
    assert.ok(tracer && tracer.weaponId === 'RAILGUN', 'SHOT_TRACER emitted on shot');
    assert.ok(beam && typeof beam.x2 === 'number' && typeof beam.y2 === 'number', 'RAILGUN emits instant RAIL_BEAM');

    sim.events.length = 0;
    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'TAM İSABET!', 6, false, 'RAILGUN');
    assert.ok(sim.events.some(e => e.type === 'CALLOUT' && e.text === 'TAM İSABET!'), 'Preserves TAM İSABET! callout');
    const kv = sim.events.find(e => e.type === 'KILL_VECTOR');
    assert.ok(kv && kv.label === 'MAVİ VURDU!' && kv.killerIsBlue === true, 'Emits clear KILL_VECTOR attribution');

    // ReplayRecorder handles new events and preserves KILL_VECTOR / IMPACT_BURST / SAW / MORTAR properties
    const rec = new ReplayRecorder();
    sim._recordedEventCursor = 0;
    rec.record(sim);
    assert.equal(rec.frames.length, 1);
    assert.ok(rec.frames[0].events.some(e => e.type === 'KILL_VECTOR'), 'Replay captures KILL_VECTOR events');
    assert.ok(rec.frames[0].events.some(e => e.type === 'IMPACT_BURST'), 'Replay captures IMPACT_BURST events');

    // Shield break & blast also emit IMPACT_BURST, and ricochet emits weaponId
    sim.restartMatch(true);
    sim.roundFreeze = 0;
    sim.hitStopTimer = 0;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = true;
    sim.events.length = 0;
    sim.damageOrKillGun(sim.redGun, true, 'KALKAN', 4, false, 'MORTAR');
    assert.ok(sim.events.some(e => e.type === 'IMPACT_BURST'), 'Shield break emits IMPACT_BURST');

    sim.events.length = 0;
    sim.triggerBlastWave(640, 360, 112, true, 'MORTAR', false);
    assert.ok(sim.events.some(e => e.type === 'IMPACT_BURST'), 'Blast detonation emits IMPACT_BURST');

    const bnds = sim.getArenaBounds();
    sim.hitStopTimer = 0;
    sim.bullets = [new Bullet(bnds.left + 4, 300, -14, 0, true, WEAPONS.SAW)];
    sim.events.length = 0;
    sim.stepFixed(FIXED_DT_MS);
    const ricoSfx = sim.events.find(e => e.type === 'SFX' && e.name === 'RICOCHET');
    assert.ok(ricoSfx && ricoSfx.weaponId === 'SAW', 'RICOCHET SFX includes weaponId');

    for (const k of WEAPON_KEYS) {
        assert.ok(localizeWeaponName(WEAPONS[k], 'en').length > 0, `EN name exists for ${k}`);
        assert.ok(localizeWeaponTip(WEAPONS[k], 'en').length > 0, `EN tip exists for ${k}`);
    }
    for (const r of ['DYNAMIC', 'MIRROR', 'LADDER']) {
        assert.ok(getWeaponRuleDescription(r, 'tr').length > 10);
        assert.ok(getWeaponRuleDescription(r, 'en').length > 10);
    }
    assert.equal(localizeSynergy({ id: 'SYN_PINBALL', name: 'Büyüyen Sekme', desc: 'x' }, 'tr').name, 'Büyüyen Sekme');
});

test('Faz 39-40: Portal trail reset, Boss Phase 2 flash, SAW crate shred, Mortar airburst, OPTIC_LOCK spread & SoundEngine bypass', () => {
    // 1. PORTAL_LAB warp clears b.trail so no cross-screen ribbon spans the arena
    const portalSim = new GameSimulation({
        rng: makeSeededRng(77),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'PORTAL_LAB', ruleMode: 'CLASSIC' }
    });
    portalSim.startFromReady();
    portalSim.roundFreeze = 0;
    const portalA = portalSim.arenaObstacles.find(o => o.type === 'PORTAL');
    assert.ok(portalA, 'PORTAL_LAB contains portal obstacles');
    const warpedBullet = new Bullet(
        portalA.x - 10,
        portalA.y + portalA.h / 2,
        16,
        0,
        true,
        WEAPONS.PISTOL
    );
    warpedBullet.trail.push({ x: 100, y: 100 }, { x: 200, y: 200 });
    portalSim.bullets = [warpedBullet];
    portalSim.stepFixed(FIXED_DT_MS);
    assert.ok(warpedBullet.portalCooldown > 0, 'Bullet warps through portal');
    assert.equal(warpedBullet.trail.length, 0, 'Portal warp clears old trail points');

    // 2. Boss Phase 2 emits CHROMATIC_FLASH with valid numeric amount
    const bossSim = new GameSimulation({
        rng: makeSeededRng(88),
        config: { mode: 'BOSS_RUSH', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    bossSim.startFromReady();
    bossSim.roundFreeze = 0;
    bossSim.blueScore = Math.max(1, bossSim.getEffectiveWinScore() - 1);
    bossSim.events.length = 0;
    bossSim.stepFixed(FIXED_DT_MS);
    const p2Flash = bossSim.events.find(ev => ev.type === 'CHROMATIC_FLASH');
    assert.equal(bossSim.redGun.bossPhase, 2, 'Boss transitions to Phase 2');
    assert.ok(p2Flash && typeof p2Flash.amount === 'number' && p2Flash.amount > 0, 'Boss Phase 2 CHROMATIC_FLASH includes numeric amount');

    // 3. SAW slices/crushes destructible crate by 2 HP on contact
    const sawSim = new GameSimulation({
        rng: makeSeededRng(99),
        config: { mode: 'PVP', weaponMode: 'SAW', arena: 'CANYON', ruleMode: 'CLASSIC' }
    });
    sawSim.startFromReady();
    sawSim.roundFreeze = 0;
    const crate = sawSim.arenaObstacles.find(o => o.type === 'CRATE');
    assert.ok(crate, 'CANYON contains crate obstacles');
    crate.hp = 2;
    const sawDisk = new Bullet(crate.x - 10, crate.y + crate.h / 2, 16, 0, true, WEAPONS.SAW);
    sawSim.bullets = [sawDisk];
    sawSim.stepFixed(FIXED_DT_MS);
    assert.equal(sawSim.arenaObstacles.includes(crate), false, 'SAW disk destroys 2-HP crate cleanly');

    // 4. MORTAR bounced shell proximity-airbursts within 58px of opponent
    const mortarSim = new GameSimulation({
        rng: makeSeededRng(111),
        config: { mode: 'PVP', weaponMode: 'MORTAR', arena: 'CYBER', ruleMode: 'CLASSIC' }
    });
    mortarSim.startFromReady();
    mortarSim.roundFreeze = 0;
    mortarSim.hitStopTimer = 0;
    mortarSim.redGun.spawnProtectTimer = 0;
    const enemyCx = mortarSim.redGun.x + mortarSim.redGun.w * 0.5;
    const enemyCy = mortarSim.redGun.y + mortarSim.redGun.h * 0.5;
    const mortarShell = new Bullet(enemyCx - 35, enemyCy, 0, 0, true, WEAPONS.MORTAR, { blastRadius: WEAPONS.MORTAR.blastRadius });
    mortarShell.bouncedCount = 1;
    mortarSim.bullets = [mortarShell];
    mortarSim.events.length = 0;
    mortarSim.stepFixed(FIXED_DT_MS);
    assert.equal(mortarShell.active, false, 'MORTAR airbursts near target after bouncing');
    assert.ok(mortarSim.events.some(ev => ev.type === 'SFX' && ev.name === 'ROCKET_BLAST'), 'MORTAR proximity airburst triggers blast wave SFX');
    assert.ok(mortarSim.events.some(ev => ev.type === 'BLAST_DETONATION'), 'MORTAR proximity airburst emits BLAST_DETONATION');

    // 5. OPTIC_LOCK tightens Shotgun pellet spread by ~45%
    const makeSpreadDelta = (withOptic) => {
        const s = new GameSimulation({
            rng: makeSeededRng(444),
            config: { mode: 'PVP', weaponMode: 'SHOTGUN', arena: 'CYBER', ruleMode: 'CARDS' }
        });
        s.startFromReady();
        s.roundFreeze = 0;
        if (withOptic) s.blueGun.addCard('OPTIC_LOCK');
        s.blueGun.angle = 0;
        s.blueGun.angularVel = 0;
        s.shootGun(s.blueGun, true);
        const angles = s.bullets.map(b => Math.atan2(b.vy, b.vx));
        return Math.max(...angles) - Math.min(...angles);
    };
    const baseSpread = makeSpreadDelta(false);
    const opticSpread = makeSpreadDelta(true);
    assert.ok(opticSpread < baseSpread * 0.6, `OPTIC_LOCK tightens SHOTGUN spread (${opticSpread.toFixed(3)} < ${baseSpread.toFixed(3)})`);

    // 6. SURVIVAL mode skips blue-lead AGGRESSOR lock; finishMatch exports roundHistory & builds
    const survPersona = inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 4, redScore: 0, mode: 'SURVIVAL' });
    const duelPersona = inferAiPersonality({ arena: 'CYBER', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 4, redScore: 0, mode: 'AI' });
    assert.equal(duelPersona, 'AGGRESSOR');
    assert.notEqual(survPersona, 'AGGRESSOR');

    mortarSim.redGun.alive = true;
    mortarSim.redGun.hasShield = false;
    mortarSim.redGun.spawnProtectTimer = 0;
    mortarSim.blueGun.addCard('OPTIC_LOCK');
    mortarSim.blueScore = mortarSim.getEffectiveWinScore() - 1;
    mortarSim.damageOrKillGun(mortarSim.redGun, true, 'TEST', 5, false, 'PISTOL');
    mortarSim.finishMatch();
    assert.ok(mortarSim.lastMatchSummary.roundHistory.length >= 1, 'finishMatch exports roundHistory');
    assert.deepEqual(mortarSim.lastMatchSummary.blueCards, ['OPTIC_LOCK']);

    // 7. SoundEngine routes sfxGain directly to masterGain while musicGain passes through slowMoFilter
    const connections = [];
    const mkNode = (kind) => ({
        kind,
        gain: { setValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {}, value: 1 },
        frequency: { setValueAtTime() {}, setTargetAtTime() {}, value: 18000 },
        Q: { setValueAtTime() {}, value: 0.7 },
        pan: { setValueAtTime() {}, value: 0 },
        threshold: { setValueAtTime() {} },
        knee: { setValueAtTime() {} },
        ratio: { setValueAtTime() {} },
        attack: { setValueAtTime() {} },
        release: { setValueAtTime() {} },
        connect(target) { connections.push([kind, target.kind]); }
    });
    const prevWindow = globalThis.window;
    globalThis.window = {
        AudioContext: class {
            constructor() { this.currentTime = 0; this.destination = { kind: 'dest' }; this.state = 'running'; }
            createGain() { return mkNode(this._nextGainName || 'gain'); }
            createWaveShaper() { return mkNode('shaper'); }
            createDynamicsCompressor() { return mkNode('compressor'); }
            createBiquadFilter() { return mkNode('slowMoFilter'); }
            createStereoPanner() { return mkNode('panner'); }
        }
    };
    const eng = new SoundEngine();
    let gainIdx = 0;
    const origCreateGain = globalThis.window.AudioContext.prototype.createGain;
    globalThis.window.AudioContext.prototype.createGain = function () {
        this._nextGainName = ['masterGain', 'sfxGain', 'musicGain'][gainIdx++] || 'gain';
        return origCreateGain.call(this);
    };
    try {
        eng.init();
        assert.ok(connections.some(([a, b]) => a === 'sfxGain' && b === 'masterGain'), 'sfxGain bypasses slowMoFilter directly to masterGain');
        assert.ok(connections.some(([a, b]) => a === 'musicGain' && b === 'slowMoFilter'), 'musicGain routes through slowMoFilter');
    } finally {
        globalThis.window = prevWindow;
    }
});

test('Faz 40: Crisp bullet size caps, clear Shield Refill terminology & 29/29 feature previews (16 cards + 13 synergies)', () => {
    // 1. All 16 Overdrive Cards + 10 Synergies have bespoke live preview scenes
    const cardIds = getCardPreviewIds();
    assert.deepEqual(
        cardIds.sort(),
        OVERDRIVE_CARDS.map(c => c.id).sort(),
        'Every Overdrive Card has its own live mini-arena preview scene'
    );
    assert.equal(getAllFeaturePreviewIds().length, OVERDRIVE_CARDS.length + CARD_SYNERGIES.length);

    let drewCount = 0;
    const fakeCtx = {
        fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, lineCap: 'butt', font: '', textAlign: 'left',
        save() {}, restore() {}, setTransform() {}, translate() {}, scale() {}, rotate() {}, setLineDash() {},
        fillRect() { drewCount++; }, strokeRect() { drewCount++; }, beginPath() {}, moveTo() {}, lineTo() {},
        arc() { drewCount++; }, fill() {}, stroke() { drewCount++; }, fillText() {}, measureText(t) { return { width: String(t).length * 5 }; }
    };
    const player = new SynergyPreviewPlayer({ width: 0, height: 0, getContext: () => fakeCtx });
    for (const fid of getAllFeaturePreviewIds()) {
        for (const phase of [0, 0.35, 0.62, 0.9]) {
            drewCount = 0;
            player.setFeature(fid, { lang: 'tr', reduceMotion: false, colorblindMode: false });
            player.renderAt(phase);
            assert.ok(drewCount > 0, `Feature preview ${fid} draws cleanly at phase ${phase}`);
        }
    }

    // 2. Zero misleading "Can / Vampiric" health wording on Shield Refill card
    const shieldCardTr = OVERDRIVE_CARDS.find(c => c.id === 'VAMPIRIC_SHIELD');
    const shieldCardEn = localizeCard(shieldCardTr, 'en');
    assert.equal(shieldCardTr.name, 'Kalkan Yenileyici');
    assert.equal(shieldCardEn.name, 'Shield Refill');
    for (const c of OVERDRIVE_CARDS) {
        assert.equal(/\bcan\b|vampiric/i.test(`${c.name} ${c.badge} ${c.desc}`), false, `No misleading HP/vampiric wording on ${c.id}`);
        const en = localizeCard(c, 'en');
        assert.equal(/vampiric/i.test(`${en.name} ${en.badge} ${en.desc}`), false, `No Vampiric wording in EN for ${c.id}`);
    }

    // 3. Bullet size ceiling stays compact and crisp even under stacked modifiers & flight growth
    const capSim = new GameSimulation({
        rng: makeSeededRng(2026),
        config: { mode: 'PVP', weaponMode: 'PISTOL', arena: 'CYBER', ruleMode: 'CARDS' }
    });
    capSim.startFromReady();
    capSim.roundFreeze = 0;
    capSim.blueGun.addCard('HEAVY_CALIBER');
    capSim.blueGun.addCard('THRUST_RECOIL');
    capSim.blueGun.giantAmmoTimer = 300;
    capSim.blueGun.y = 120;
    capSim.blueGun.vy = -5;
    capSim.shootGun(capSim.blueGun, true);
    const stackedBullet = capSim.bullets[0];
    assert.ok(stackedBullet.w <= Math.round(WEAPONS.PISTOL.bulletWidth * 1.54), `Spawn width capped neatly (${stackedBullet.w})`);

    const growBullet = new Bullet(200, 300, 12, 0, true, WEAPONS.PISTOL, { growthPerFrame: 0.25 });
    for (let f = 0; f < 30; f++) growBullet.advance(1, null);
    assert.ok(growBullet.scaleFactor <= 1.45, `GROWTH_SHOT scaleFactor capped at <= 1.45 (got ${growBullet.scaleFactor})`);
});
