import test from 'node:test';
import assert from 'node:assert/strict';

import {
    CARD_SYNERGIES,
    FIXED_DT_MS,
    WEAPONS
} from '../../src/core/constants.mjs';
import { uiStr } from '../../src/core/i18n.mjs';
import { Bullet } from '../../src/core/entities.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';
import { InputManager } from '../../src/input/inputManager.mjs';
import { SynergyPreviewPlayer, getSynergyPreviewIds } from '../../src/render/synergyPreview.mjs';

function makeSeededRng(seed = 3301) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

test('Faz 33: pre-wall swept RAILGUN hits wall-hugging target cleanly without false ricochet', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3301),
        lang: 'tr',
        config: { mode: 'AI', arena: 'STEEL', weaponMode: 'RAILGUN', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 3 }
    });
    sim.startFromReady();
    sim.consumeEvents();

    const bounds = sim.getArenaBounds();
    sim.redGun.x = bounds.right - sim.redGun.w - 1;
    sim.redGun.y = 320;
    sim.redGun.vx = 0;
    sim.redGun.vy = 0;
    sim.redGun.hasShield = false;
    sim.redGun.spawnProtectTimer = 0;

    // Crosses both wall-hugging redGun and bounds.right in the exact same tick
    const b = new Bullet(
        sim.redGun.x - 28,
        sim.redGun.y + sim.redGun.h / 2 - 4,
        38,
        0,
        true,
        WEAPONS.RAILGUN,
        { bounces: 1 }
    );
    b.justSpawned = false;
    sim.bullets = [b];

    sim.stepFixed(FIXED_DT_MS);
    const evs = sim.consumeEvents();
    assert.equal(sim.redGun.alive, false, 'Wall-hugging target is eliminated before wall bounce triggers');
    assert.ok(evs.some(e => e.type === 'CALLOUT' && e.text === 'TAM İSABET!'), 'Registers clean direct hit instead of false ricochet');
});

test('Faz 33: SYN_CARPET_BOMB & SYN_RAIL_CRUSHER stack on ROCKET blastRadius and Bumper ricochets BLAST_CORE while bouncesLeft > 0', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3302),
        config: { mode: 'TRAINING', arena: 'CANYON', weaponMode: 'ROCKET', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.setTrainingWeapon('ROCKET');
    sim.addTrainingCard('BLAST_CORE');
    sim.addTrainingCard('SPLIT_BARREL');
    sim.addTrainingCard('HEAVY_CALIBER');
    sim.consumeEvents();

    assert.ok(sim.blueGun.mods.activeSynergies.includes('SYN_CARPET_BOMB'));
    assert.ok(sim.blueGun.mods.activeSynergies.includes('SYN_RAIL_CRUSHER'));

    sim.bullets = [];
    sim.blueGun.facing = 1;
    sim.blueGun.angle = 0;
    sim.blueGun.isReloading = false;
    sim.blueGun.lastShotTime = -9999;
    sim.queueShotInput(true);
    sim.stepFixed(FIXED_DT_MS);

    const rocket = sim.bullets.find(b => b.isBlue && b.weapon.id === 'ROCKET');
    assert.ok(rocket, 'Fires ROCKET bullet');
    assert.equal(rocket.blastRadius, 140 + 40 + 18 + 24, 'Both splash synergies add onto ROCKET base + BLAST_CORE radius');

    // Verify BLAST_CORE + RICOCHET_PLUS bounces off Bumper obstacle while bouncesLeft > 0
    sim.setTrainingArena('ORBITAL');
    sim.startFromReady();
    sim.clearTrainingCards();
    sim.setTrainingWeapon('PISTOL');
    sim.addTrainingCard('BLAST_CORE');
    sim.addTrainingCard('RICOCHET_PLUS');
    const bumper = sim.arenaObstacles.find(o => o.type === 'BUMPER');
    assert.ok(bumper, 'ORBITAL arena includes a steel BUMPER obstacle');

    const b = new Bullet(
        bumper.x - 16,
        bumper.y + bumper.h / 2 - 4,
        24,
        0,
        true,
        WEAPONS.PISTOL,
        { bounces: 2, blastRadius: 48 }
    );
    b.prevX = b.x - 24;
    b.prevY = b.y;
    b.justSpawned = false;
    sim.bullets = [b];

    sim.checkCollisions();
    assert.equal(b.active, true, 'Blast round with bouncesLeft > 0 survives Bumper bounce');
    assert.equal(b.bouncedCount, 1, 'Bumper impact increments bouncedCount');
});

test('Faz 33: Trial 2 requireRicochetKill blocks ROCKET blast KO unless bounced', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3303),
        lang: 'tr',
        config: { mode: 'TRIALS', arena: 'FOUNDRY', weaponMode: 'MAGNUM', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 2 }
    });
    sim.restartMatch(true, { keepTrialStage: true, trialIndex: 1 });
    sim.consumeEvents();

    sim.redGun.hasShield = false;
    sim.redGun.spawnProtectTimer = 0;
    const rx = sim.redGun.x + sim.redGun.w / 2;
    const ry = sim.redGun.y + sim.redGun.h / 2;

    sim.triggerBlastWave(rx, ry, 110, true, 'ROCKET', false);
    const blockedEvs = sim.consumeEvents();
    assert.equal(sim.redGun.alive, true, 'Unbounced ROCKET splash cannot KO in Trial 2');
    assert.equal(sim.blueScore, 0);
    assert.ok(blockedEvs.some(e => e.type === 'CALLOUT' && e.text === 'SEKTİRME ŞART!'));

    sim.triggerBlastWave(rx, ry, 110, true, 'ROCKET', true);
    assert.equal(sim.redGun.alive, false, 'Ricocheted ROCKET splash scores cleanly in Trial 2');
    assert.equal(sim.blueScore, 1);
});

test('Faz 33: multi-pellet cluster parry awards strictly 1 parry point per opposing shotGroupId pair', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(3304),
        config: { mode: 'PVP', arena: 'STEEL', weaponMode: 'SHOTGUN', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.consumeEvents();

    const pellets = [];
    for (let i = 0; i < 3; i++) {
        const b1 = new Bullet(500, 320 + i * 2, 16, 0, true, WEAPONS.SHOTGUN, { shotGroupId: 101 });
        b1.prevX = 480;
        b1.prevY = b1.y;
        b1.justSpawned = false;
        const b2 = new Bullet(490, 320 + i * 2, -16, 0, false, WEAPONS.SHOTGUN, { shotGroupId: 202 });
        b2.prevX = 510;
        b2.prevY = b2.y;
        b2.justSpawned = false;
        pellets.push(b1, b2);
    }
    sim.bullets = pellets;

    sim.checkCollisions();
    assert.equal(sim.matchStats.bulletParries, 1, 'Simultaneous 3x3 pellet clash grants 1 parry count');
    assert.equal(sim.parryCombo, 1, 'Prevents multi-pellet parryCombo farming');
});

test('Faz 33: SHIELD_PIERCE, DRUM_MAG, FEATHER_FRAME, HEAVY_CALIBER, and CYBER Capacitor rules work accurately', () => {
    // 1. SHIELD_PIERCE (Faz 50 buffed): bypasses shields on all shots; standard non-pierce shield break grants 8 i-frames
    const sim = new GameSimulation({
        rng: makeSeededRng(3305),
        config: { mode: 'TRAINING', arena: 'CYBER', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.addTrainingCard('SHIELD_PIERCE');

    sim.redGun.hasShield = true;
    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'NORMAL', 4, false, 'PISTOL', false, { pierceShield: false, isCrit: false });
    assert.equal(sim.redGun.hasShield, false);
    assert.equal(sim.redGun.alive, true, 'Standard hit breaks shield');
    assert.equal(sim.redGun.spawnProtectTimer, 8, 'Standard shield break grants 8 i-frames');

    sim.redGun.hasShield = true;
    sim.redGun.spawnProtectTimer = 0;
    sim.damageOrKillGun(sim.redGun, true, 'PIERCE', 4, false, 'PISTOL', false, { pierceShield: true, isCrit: false });
    assert.equal(sim.redGun.alive, false, 'SHIELD_PIERCE bypasses active shield directly on any direct hit');

    // 2. DRUM_MAG + HEAVY_CALIBER + FEATHER_FRAME in TRAINING
    sim.restartMatch(true, { keepTrainingLoadout: false });
    sim.addTrainingCard('DRUM_MAG');
    sim.addTrainingCard('HEAVY_CALIBER');
    sim.addTrainingCard('FEATHER_FRAME');
    assert.equal(sim.blueGun.ammo, 8, 'DRUM_MAG raises PISTOL capacity to 8');

    // Shoot down to ammo=2 and assert DRUM_MAG triggers Crit on ammo <= 2
    sim.blueGun.ammo = 2;
    sim.blueGun.isReloading = false;
    sim.blueGun.lastShotTime = -9999;
    sim.bullets = [];
    sim.queueShotInput(true);
    sim.stepFixed(FIXED_DT_MS);
    const critShot = sim.bullets.find(b => b.isBlue);
    assert.equal(critShot?.isCrit, true, 'DRUM_MAG empowers ammo <= 2 as Critical rounds');

    // FEATHER_FRAME: 45ms fast Air-Brake & Near-Miss surge
    sim.setHoldInput(true, true);
    for (let s = 0; s < 3; s++) sim.stepFixed(FIXED_DT_MS); // 50ms
    assert.equal(sim.blueGun.isFocusBraking(), true, 'FEATHER_FRAME enables Air-Brake at 45ms');
    sim.setHoldInput(true, false);

    sim.blueGun.isReloading = true;
    sim.blueGun.ammo = 0;
    sim.blueGun.speedBoostTimer = 0;
    sim.blueGun.spawnProtectTimer = 0;
    const nearBullet = new Bullet(
        sim.blueGun.x + sim.blueGun.w / 2,
        sim.blueGun.y - 16,
        24,
        0,
        false,
        WEAPONS.PISTOL
    );
    nearBullet.prevX = nearBullet.x - 24;
    nearBullet.prevY = nearBullet.y;
    nearBullet.justSpawned = false;
    sim.bullets = [nearBullet];
    sim.checkCollisions();
    assert.ok(sim.blueGun.speedBoostTimer >= 55, 'Near-Miss grants FEATHER_FRAME speed boost');
    assert.equal(sim.blueGun.isReloading, false, 'Near-Miss instant-completes reload with FEATHER_FRAME');
    assert.equal(sim.blueGun.ammo, 8);

    // CYBER Capacitor overload: 2 hits for PISTOL vs 1 hit for RAILGUN/SHOCK/isCrit
    const cap = sim.arenaObstacles.find(o => o.type === 'CAPACITOR');
    assert.ok(cap, 'CYBER arena contains CAPACITOR');
    cap.hp = 2;
    const pistolShot = new Bullet(cap.x + cap.w / 2, cap.y + cap.h / 2, 16, 0, true, WEAPONS.PISTOL);
    pistolShot.prevX = cap.x - 16;
    pistolShot.prevY = pistolShot.y;
    pistolShot.justSpawned = false;
    sim.bullets = [pistolShot];
    sim.checkCollisions();
    assert.equal(cap.hp, 1, 'Standard PISTOL chips CAPACITOR by 1');

    cap.hp = 2;
    sim.consumeEvents();
    const railShot = new Bullet(cap.x + cap.w / 2, cap.y + cap.h / 2, 24, 0, true, WEAPONS.RAILGUN);
    railShot.prevX = cap.x - 24;
    railShot.prevY = railShot.y;
    railShot.justSpawned = false;
    sim.bullets = [railShot];
    sim.checkCollisions();
    const capEvs = sim.consumeEvents();
    assert.equal(cap.hp, 0, 'RAILGUN overloads CAPACITOR in 1 hit');
    assert.ok(capEvs.some(e => e.type === 'SFX' && e.name === 'CAPACITOR_ZAP'));

    // HEAVY_CALIBER crushes CANYON wooden CRATE in 1 hit
    sim.setTrainingArena('CANYON');
    sim.startFromReady();
    const crate = sim.arenaObstacles.find(o => o.type === 'CRATE');
    assert.ok(crate, 'CANYON has wooden CRATE');
    crate.hp = 2;
    const heavyShot = new Bullet(crate.x + crate.w / 2, crate.y + crate.h / 2, 16, 0, true, WEAPONS.PISTOL);
    heavyShot.prevX = crate.x - 16;
    heavyShot.prevY = heavyShot.y;
    heavyShot.justSpawned = false;
    sim.bullets = [heavyShot];
    sim.checkCollisions();
    assert.ok(!sim.arenaObstacles.includes(crate), 'HEAVY_CALIBER crushes wooden crate in 1 hit');
});

test('Faz 33: SoundEngine syncAllGains cancels scheduled duck ramps & plays FOCUS_ARMED / VENT_HEAT cleanly', () => {
    let cancelCalls = 0;
    let oscStarts = 0;
    const makeParam = (initVal = 0) => ({
        value: initVal,
        setValueAtTime(v) { this.value = v; },
        cancelScheduledValues() { cancelCalls++; },
        exponentialRampToValueAtTime() {},
        linearRampToValueAtTime() {}
    });
    const fakeCtx = {
        state: 'running',
        currentTime: 1.0,
        sampleRate: 44100,
        destination: {},
        createGain: () => ({ gain: makeParam(1), connect() { return this; } }),
        createWaveShaper: () => ({ curve: null, oversample: 'none', connect() {} }),
        createBiquadFilter: () => ({ type: 'lowpass', frequency: makeParam(20000), Q: makeParam(1), connect() {} }),
        createBuffer: (ch, len) => ({ getChannelData: () => new Float32Array(len) }),
        createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {} }),
        createOscillator: () => ({ type: 'sine', frequency: makeParam(440), connect() {}, start() { oscStarts++; }, stop() {} }),
        createStereoPanner: () => ({ pan: makeParam(0), connect() {} }),
        createDynamicsCompressor: () => ({
            threshold: makeParam(-14),
            knee: makeParam(12),
            ratio: makeParam(6),
            attack: makeParam(0.003),
            release: makeParam(0.15),
            connect() {}
        })
    };

    const prevWin = globalThis.window;
    globalThis.window = { AudioContext: function FakeAudioCtx() { return fakeCtx; } };
    let sfx = null;
    try {
        sfx = new SoundEngine();
        sfx.musicEnabled = true;
        sfx.init();
        cancelCalls = 0;
        sfx.duckMusic(0.4, 0.3);
        const cancelsAfterDuck = cancelCalls;
        sfx.syncAllGains();
        assert.ok(cancelCalls > cancelsAfterDuck, 'syncAllGains cancels in-flight duckMusic scheduled ramps');

        const prevOsc = oscStarts;
        sfx.handleEvents([
            { type: 'SFX', name: 'FOCUS_ARMED' },
            { type: 'SFX', name: 'VENT_HEAT', x: 640 }
        ]);
        assert.ok(oscStarts > prevOsc, 'FOCUS_ARMED and VENT_HEAT synthesize oscillator chimes');
    } finally {
        sfx?.stopMusicLoop();
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    }
});

test('Faz 33: P2PSession dcCtrl reliable routing, removeTrainingCardAt clamp, and InputManager multi-touch & gamepad nav', () => {
    // 1. P2PSession dual-channel dc vs dcCtrl routing
    const p2p = new P2PSession({ onStatus: () => {}, onMessage: () => {} });
    const sentUnreliable = [];
    const sentReliable = [];
    p2p.transport = 'WEBRTC';
    p2p.connected = true;
    p2p.dc = { readyState: 'open', send: (m) => sentUnreliable.push(JSON.parse(m)) };
    p2p.dcCtrl = { readyState: 'open', send: (m) => sentReliable.push(JSON.parse(m)) };

    p2p.send({ t: 'STATE', snap: { tick: 1 } });
    p2p.send({ t: 'STATE', snap: { tick: 2 }, reliable: true });
    p2p.send({ t: 'EVENTS', events: [] });

    assert.equal(sentUnreliable.length, 1);
    assert.equal(sentUnreliable[0].t, 'STATE');
    assert.equal(sentReliable.length, 2);
    assert.equal(sentReliable[0].reliable, true);
    assert.equal(sentReliable[1].t, 'EVENTS');

    // 2. removeTrainingCardAt ammo clamp + hasShield reset
    const sim = new GameSimulation({
        rng: makeSeededRng(3306),
        config: { mode: 'TRAINING', arena: 'STEEL', weaponMode: 'PISTOL', mutator: 'NONE', ruleMode: 'CLASSIC', winScore: 5 }
    });
    sim.startFromReady();
    sim.addTrainingCard('DRUM_MAG');
    sim.addTrainingCard('AEGIS_CORE');
    assert.equal(sim.blueGun.ammo, 8);
    assert.equal(sim.blueGun.hasShield, true);

    assert.equal(sim.removeTrainingCardAt(1), true);
    assert.equal(sim.blueGun.hasShield, false, 'Removing startShield card (AEGIS_CORE) revokes training shield');
    assert.equal(sim.removeTrainingCardAt(0), true);
    assert.equal(sim.blueGun.ammo, 6, 'Removing DRUM_MAG clamps excess training ammo down to base capacity');

    // 3. InputManager multi-touch tracking & D-pad decoupled from SELECT_CARD
    const actions = [];
    const fakeCanvas = {
        clientWidth: 1280,
        addEventListener() {},
        removeEventListener() {},
        getBoundingClientRect: () => ({ width: 1280, height: 720, left: 0, top: 0 })
    };
    let fakePads = [];
    const prevWin = globalThis.window;
    const prevNav = globalThis.navigator;
    globalThis.window = {
        innerWidth: 1280,
        innerHeight: 720,
        addEventListener() {},
        removeEventListener() {}
    };
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { getGamepads: () => fakePads }
    });
    try {
        const im = new InputManager({ canvas: fakeCanvas, onAction: (a) => actions.push(a) });
        const mkTouchEvent = (touches) => ({
            changedTouches: touches,
            preventDefault() {}
        });
        im.handleTouchStart(mkTouchEvent([
            { identifier: 1, clientX: 200 },
            { identifier: 2, clientX: 260 }
        ]));
        im.handleTouchEnd(mkTouchEvent([{ identifier: 2, clientX: 260 }]));
        const firstUp = actions.find(a => a.type === 'POINTER_UP');
        assert.equal(firstUp.remainingCount, 1);
        assert.equal(firstUp.remainingOnHalf, 1, 'First lifted finger on left half still sees second finger held');

        im.handleTouchEnd(mkTouchEvent([{ identifier: 1, clientX: 200 }]));
        const lastUp = actions.filter(a => a.type === 'POINTER_UP')[1];
        assert.equal(lastUp.remainingCount, 0);
        assert.equal(lastUp.remainingOnHalf, 0);

        actions.length = 0;
        const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
        buttons[14] = { pressed: true, value: 1 }; // D-pad Left
        buttons[3] = { pressed: true, value: 1 };  // Y button -> DRAFT_REROLL
        fakePads = [{ id: 'TestPad', index: 0, connected: true, buttons, axes: [0, 0, 0, 0] }];
        im.pollGamepads();

        assert.ok(actions.some(a => a.type === 'NAV_MOVE' && a.dir === 'LEFT'));
        assert.ok(actions.some(a => a.type === 'DRAFT_REROLL'));
        assert.equal(actions.some(a => a.type === 'SELECT_CARD'), false, 'D-pad navigation never emits accidental SELECT_CARD');
    } finally {
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
        if (prevNav === undefined) delete globalThis.navigator;
        else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    }
});

test('Faz 35: SynergyPreviewPlayer renders all 10 CARD_SYNERGIES cleanly across phases, reduceMotion & colorblind', () => {
    const previewIds = getSynergyPreviewIds();
    assert.deepEqual(
        previewIds.sort(),
        CARD_SYNERGIES.map(s => s.id).sort(),
        'Every synergy defined in CARD_SYNERGIES has a dedicated live micro-arena scene'
    );

    const strokeStyles = [];
    const fillTexts = [];
    let arcs = 0;
    const fakeCtx = {
        fillStyle: '',
        strokeStyle: '',
        globalAlpha: 1,
        lineWidth: 1,
        lineCap: 'butt',
        font: '',
        textAlign: 'left',
        save() {},
        restore() {},
        setTransform() {},
        translate() {},
        scale() {},
        rotate() {},
        setLineDash() {},
        fillRect() {},
        strokeRect() { strokeStyles.push(this.strokeStyle); },
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() { arcs++; },
        fill() {},
        stroke() { strokeStyles.push(this.strokeStyle); },
        fillText(txt) { fillTexts.push(String(txt)); },
        measureText(txt) { return { width: String(txt).length * 5 }; }
    };
    const fakeCanvas = { width: 0, height: 0, getContext: () => fakeCtx };
    const player = new SynergyPreviewPlayer(fakeCanvas);

    for (const syn of CARD_SYNERGIES) {
        for (const phase of [0, 0.35, 0.62, 0.9]) {
            arcs = 0;
            player.setSynergy(syn.id, { lang: 'tr', reduceMotion: false, colorblindMode: false });
            player.renderAt(phase);
            assert.ok(arcs > 0 || strokeStyles.length > 0, `${syn.id} draws geometry at phase ${phase}`);
        }
    }

    fillTexts.length = 0;
    player.setSynergy('SYN_AEGIS_NOVA', { lang: 'en', reduceMotion: true, colorblindMode: true });
    player.renderAt(0.5);
    assert.ok(fillTexts.includes('DIAGRAM'), 'reduceMotion renders DIAGRAM badge in EN');
    assert.ok(uiStr('synPreviewLabel', 'tr') && uiStr('synPreviewLabel', 'en'));
    assert.ok(uiStr('synFormulaPick', 'tr') && uiStr('synFormulaPick', 'en'));
});

