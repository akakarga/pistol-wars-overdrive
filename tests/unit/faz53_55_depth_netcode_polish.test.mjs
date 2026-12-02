import test from 'node:test';
import assert from 'node:assert/strict';

import { GameSimulation } from '../../src/core/simulation.mjs';
import { Bullet, createArenaLayout } from '../../src/core/entities.mjs';
import { BOSS_RUSH_HEAT_MODS, WEAPONS } from '../../src/core/constants.mjs';
import { buildSurvivalEnemyCards } from '../../src/core/modes.mjs';
import { decideAiAction, drawVictoryDraftCards, inferAiPersonality } from '../../src/core/ai.mjs';
import { InputManager } from '../../src/input/inputManager.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { P2PSession } from '../../src/network/p2pSession.mjs';

function makeRng(seed = 5355) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 53: Live finishMatch unlocks CHRONO_MASTER, HEAT_SURVIVOR, SOLO_CUP_CHAMP & constructor keeps Boss Heat mods', () => {
    // 1. Constructor bossRushHeatMods array filter works with BOSS_RUSH_HEAT_MODS
    const heatSim = new GameSimulation({
        rng: makeRng(101),
        config: { mode: 'BOSS_RUSH', ruleMode: 'CLASSIC' },
        bossRushHeatMods: ['NO_SHIELD', 'HYPER_BOSS', 'INVALID_MOD']
    });
    assert.deepEqual(heatSim.bossRushHeatMods, ['NO_SHIELD', 'HYPER_BOSS']);

    // Finish final Boss Rush stage with Heat >= 2 -> unlocks HEAT_SURVIVOR live
    heatSim.bossRushIndex = 4;
    heatSim.restartMatch(true, { keepBossRushStage: true, bossRushIndex: 4 });
    heatSim.blueScore = heatSim.getEffectiveWinScore();
    heatSim.finishMatch();
    assert.ok(heatSim.achievements.includes('HEAT_SURVIVOR'), 'Live Boss Rush finish unlocks HEAT_SURVIVOR');

    // 2. Live CHRONO victory unlocks CHRONO_MASTER
    const chronoSim = new GameSimulation({
        rng: makeRng(102),
        config: { mode: 'AI', arena: 'CHRONO', ruleMode: 'CLASSIC', winScore: 3 }
    });
    chronoSim.restartMatch(true);
    chronoSim.blueScore = 3;
    chronoSim.finishMatch();
    assert.ok(chronoSim.achievements.includes('CHRONO_MASTER'), 'Live CHRONO AI win unlocks CHRONO_MASTER');

    // 3. Live SOLO_CUP Tournament champion unlocks SOLO_CUP_CHAMP
    const cupSim = new GameSimulation({
        rng: makeRng(103),
        config: { mode: 'TOURNAMENT', ruleMode: 'CLASSIC', winScore: 1 },
        tournamentSize: 4,
        tournamentCupFormat: 'SOLO_CUP',
        tournamentPlayersRaw: 'ALFA, BOT2, BOT3, BOT4'
    });
    cupSim.restartMatch(true, {
        tournamentSize: 4,
        tournamentCupFormat: 'SOLO_CUP',
        tournamentPlayersRaw: 'ALFA, BOT2, BOT3, BOT4'
    });
    let guard = 0;
    while (cupSim.tournamentBracket && !cupSim.tournamentBracket.champion && guard < 10) {
        guard++;
        cupSim.blueScore = cupSim.getEffectiveWinScore();
        cupSim.finishMatch();
        if (!cupSim.tournamentBracket.champion) {
            cupSim.advanceTournamentMatch();
        }
    }
    assert.ok(cupSim.tournamentBracket?.champion, 'Solo Cup reaches champion');
    assert.ok(cupSim.achievements.includes('SOLO_CUP_CHAMP'), 'Live Solo Cup win unlocks SOLO_CUP_CHAMP');
});

test('Faz 53: InputManager 2P touch drag across screen midline preserves originating sideHalf and releases cleanly', () => {
    const actions = [];
    const listeners = new Map();
    const fakeCanvas = {
        width: 1280,
        height: 720,
        addEventListener(type, fn) { listeners.set(type, fn); },
        removeEventListener(type) { listeners.delete(type); }
    };
    const prevWin = globalThis.window;
    globalThis.window = {
        innerWidth: 1000,
        innerHeight: 600,
        addEventListener() {},
        removeEventListener() {}
    };
    try {
        const mgr = new InputManager({
            canvas: fakeCanvas,
            onAction: (act) => actions.push(act)
        });
        mgr.attach();

        // Touch starts on LEFT half (clientX = 200 -> sideHalf = 'left')
        listeners.get('touchstart')({
            preventDefault() {},
            changedTouches: [{ identifier: 7, clientX: 200, clientY: 300 }]
        });
        assert.equal(mgr.activeTouches.get(7)?.sideHalf, 'left');
        assert.equal(actions[0].type, 'POINTER_FIRE');
        assert.equal(actions[0].sideHalf, 'left');

        // Finger drags across center onto RIGHT half (clientX = 820)
        listeners.get('touchmove')({
            changedTouches: [{ identifier: 7, clientX: 820, clientY: 300 }]
        });
        assert.equal(mgr.activeTouches.get(7)?.sideHalf, 'left', 'Drag across midline must keep originating sideHalf');

        // Finger lifts on RIGHT half -> MUST release LEFT side (not RIGHT!)
        listeners.get('touchend')({
            changedTouches: [{ identifier: 7, clientX: 820, clientY: 300 }]
        });
        const releaseAct = actions.find(a => a.type === 'POINTER_UP');
        assert.ok(releaseAct, 'Emits POINTER_UP');
        assert.equal(releaseAct.sideHalf, 'left', 'Lifting dragged finger releases its originating left side');
        assert.equal(releaseAct.clientX, 200, 'Uses originating startClientX on release');
        assert.equal(mgr.activeTouches.size, 0);
    } finally {
        globalThis.window = prevWin;
    }
});

test('Faz 53: SoundEngine slow-mo pitch scaling, new SFX methods, replay combat music, and shaper stream tap', () => {
    const connectedPairs = [];
    const createdOscs = [];
    const makeNode = (name) => ({
        name,
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} },
        frequency: { value: 440, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
        Q: { value: 1, setValueAtTime() {} },
        pan: { value: 0, setValueAtTime() {} },
        connect(dest) { connectedPairs.push([name, dest?.name || 'dest']); return dest; }
    });
    const fakeCtx = {
        state: 'running',
        currentTime: 10,
        sampleRate: 44100,
        destination: makeNode('destination'),
        createGain: () => makeNode(`gain_${connectedPairs.length}`),
        createBiquadFilter: () => makeNode('filter'),
        createWaveShaper: () => ({ ...makeNode('shaper'), curve: null, oversample: 'none' }),
        createDynamicsCompressor: () => ({
            ...makeNode('compressor'),
            threshold: { setValueAtTime() {} },
            knee: { setValueAtTime() {} },
            ratio: { setValueAtTime() {} },
            attack: { setValueAtTime() {} },
            release: { setValueAtTime() {} }
        }),
        createOscillator: () => {
            const osc = {
                type: 'sine',
                started: false,
                stopped: false,
                frequency: {
                    values: [],
                    setValueAtTime(v) { this.values.push(v); },
                    exponentialRampToValueAtTime(v) { this.values.push(v); },
                    linearRampToValueAtTime(v) { this.values.push(v); }
                },
                connect() {},
                start() { this.started = true; },
                stop() { this.stopped = true; }
            };
            createdOscs.push(osc);
            return osc;
        },
        createBuffer: () => ({ getChannelData: () => new Float32Array(256) }),
        createBufferSource: () => ({ buffer: null, connect() {}, start() {}, stop() {} }),
        createMediaStreamDestination: () => ({ ...makeNode('streamDest'), stream: { id: 'mock-stream' } }),
        resume() {}
    };

    const se = new SoundEngine({ getContextState: () => ({ isPlaying: false, isReplay: true, isBoss: false, isSuddenDeath: false }) });
    se.ctx = fakeCtx;
    se.masterGain = makeNode('masterGain');
    se.sfxGain = makeNode('sfxGain');
    se.musicGain = makeNode('musicGain');
    se.slowMoFilter = makeNode('slowMoFilter');
    se.compressor = makeNode('compressor');
    se.shaper = makeNode('shaper');
    se.initialized = true;
    se.sfxEnabled = true;

    // 1. Slow-mo pitch factor lowers frequency during killcam slow-mo
    se.setSlowMoFactor(1.0);
    se.tone('sine', 1000, 500, 0.1, 0.1);
    const fullFreq = createdOscs[createdOscs.length - 1].frequency.values[0];
    se.setSlowMoFactor(0.45);
    se.tone('sine', 1000, 500, 0.1, 0.1);
    const slowFreq = createdOscs[createdOscs.length - 1].frequency.values[0];
    assert.equal(fullFreq, 1000);
    assert.ok(slowFreq < 880 && slowFreq > 800, `Expected slow-mo pitch ~846Hz, got ${slowFreq}`);

    // 2. Deflect, Perfect Reload & UI micro-SFX dispatch cleanly
    const beforeCount = createdOscs.length;
    se.handleEvents([
        { type: 'SFX', name: 'DEFLECT', rally: 2, x: 640 },
        { type: 'SFX', name: 'PERFECT_RELOAD', x: 300 }
    ]);
    se.playUiTick();
    se.playUiToggle(true);
    se.playUiConfirm();
    assert.ok(createdOscs.length >= beforeCount + 7, 'All new SFX methods synthesize oscillators cleanly');

    // 3. getAudioStream taps shaper (post-compressor/warmth) when available
    const stream = se.getAudioStream();
    assert.equal(stream?.id, 'mock-stream');
    assert.ok(connectedPairs.some(([a, b]) => a === 'shaper' && b === 'streamDest'), 'Audio stream taps shaper output');
});

test('Faz 54: Point-Blank Counter-Deflect launches escalating Bullet Rallies, respects cooldown & scores Replay highlight', () => {
    const sim = new GameSimulation({
        rng: makeRng(201),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true);
    sim.blueGun.spawnProtectTimer = 0;
    sim.redGun.spawnProtectTimer = 0;
    sim.blueGun.x = 220;
    sim.blueGun.y = 320;
    sim.redGun.x = 980;
    sim.redGun.y = 320;
    sim.consumeEvents();

    // Incoming enemy bullet (traveled: lifeFrames >= 5) approaching Blue
    const incoming = new Bullet(290, 332, -14, 0, false, WEAPONS.PISTOL, { shotGroupId: 10 });
    incoming.prevX = 304;
    incoming.prevY = 332;
    incoming.lifeFrames = 14;

    // Blue fires point-blank fresh counter-shot (lifeFrames <= 4, within 118px of blueGun)
    const counter = new Bullet(264, 332, 14, 0, true, WEAPONS.PISTOL, { shotGroupId: 11 });
    counter.prevX = 250;
    counter.prevY = 332;
    counter.lifeFrames = 1;

    sim.bullets = [incoming, counter];
    sim.stepFixed(16.6667);
    const evs = sim.consumeEvents();

    assert.equal(incoming.active, true, 'Incoming bullet survives as deflected rally projectile');
    assert.equal(counter.active, false, 'Counter bullet is consumed in the deflect');
    assert.equal(incoming.isBlue, true, 'Incoming bullet flips ownership to Blue');
    assert.equal(incoming.deflectCount, 1, 'Rally deflectCount increments to 1');
    assert.ok(incoming.vx > 16, `Deflected bullet reverses and speeds up (${incoming.vx})`);
    assert.ok(sim.blueGun.deflectCooldownMs >= 260, 'Deflect sets ~300ms cooldown on defender');
    assert.equal(sim.roundMaxDeflectRally, 1, 'Tracks roundMaxDeflectRally');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'DEFLECT' && e.rally === 1), 'Emits DEFLECT SFX with rally count');

    // ReplayRecorder awards +45 highlight score bonus for RALLY tag
    const rec = new ReplayRecorder(40);
    for (let k = 0; k < 14; k++) rec.record(sim);
    rec.archiveRoundCandidate({ round: 1, winner: 'blue', tags: ['RALLY'] });
    const meta = rec.getBestHighlightMeta();
    assert.ok(meta && meta.score >= 45 && meta.tags.includes('RALLY'), 'ReplayRecorder prioritizes RALLY clips');
});

test('Faz 54: Gold-Lock Precision Active Reload awards Crit on clean tap & locks gold window on early mash', () => {
    const sim = new GameSimulation({
        rng: makeRng(202),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true);
    sim.blueGun.spawnProtectTimer = 0;

    // Case 1: Clean tap directly in Gold window [rSweet .. rSweet + 0.14]
    const reloadDur = sim.blueGun.getEffectiveReloadTime('NONE');
    sim.blueGun.isReloading = true;
    sim.blueGun.ammo = 0;
    sim.blueGun.reloadStart = 1000;
    sim.blueGun.reloadGoldLocked = false;
    sim.simTimeMs = 1000 + reloadDur * 0.66; // inside [0.62 .. 0.76]
    sim.bullets = [];
    sim.consumeEvents();

    assert.equal(sim.shootGun(true), true, 'Fast reload shot fires cleanly');
    const evs1 = sim.consumeEvents();
    assert.ok(evs1.some(e => e.type === 'SFX' && e.name === 'PERFECT_RELOAD'), 'Gold-Lock emits PERFECT_RELOAD SFX');
    assert.ok(sim.bullets.some(b => b.isCrit), 'Gold-Lock shot is guaranteed Crit');

    // Case 2: Early mash (< 52%) locks gold window, but green Fast Reload still completes without Gold Crit
    sim.blueGun.isReloading = true;
    sim.blueGun.ammo = 0;
    sim.blueGun.reloadStart = 3000;
    sim.blueGun.reloadGoldLocked = false;
    sim.blueGun.nextShotCrit = false;
    sim.simTimeMs = 3000 + reloadDur * 0.30; // early mash -> locks Gold
    sim.queueShotInput(true);
    assert.equal(sim.blueGun.reloadGoldLocked, true, 'Early tap sets reloadGoldLocked');

    sim.bullets = [];
    sim.consumeEvents();
    sim.simTimeMs = 3000 + reloadDur * 0.66; // now in gold band, but locked
    assert.equal(sim.shootGun(true), true, 'Green Fast Reload still fires');
    const evs2 = sim.consumeEvents();
    assert.ok(evs2.some(e => e.type === 'SFX' && e.name === 'FAST_RELOAD'), 'Locked tap falls back to regular FAST_RELOAD');
    assert.equal(evs2.some(e => e.type === 'SFX' && e.name === 'PERFECT_RELOAD'), false, 'Locked tap does NOT grant PERFECT_RELOAD');
});

test('Faz 54: Remaining 4 Focus Shot signature perks (MAGNUM, RAILGUN, BURST, ROCKET) & Mirror Vault exact AI', () => {
    const sim = new GameSimulation({
        rng: makeRng(203),
        config: { mode: 'AI', arena: 'MIRROR_VAULT', weaponMode: 'MAGNUM', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true);

    // 1. MAGNUM Focus Shot: +1 bounce & larger caliber
    sim.blueGun.assignWeapon('MAGNUM', 'NONE');
    sim.bullets = [];
    sim.simTimeMs = 2000;
    sim.blueGun.focusSnapArmed = false;
    sim.shootGun(true);
    const magBase = sim.bullets[0];
    sim.bullets = [];
    sim.blueGun.ammo = sim.blueGun.weapon.maxAmmo;
    sim.simTimeMs = 4000;
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    const magFocus = sim.bullets[0];
    assert.equal(magFocus.bouncesLeft, magBase.bouncesLeft + 1, 'MAGNUM Focus adds +1 bounce');
    assert.ok(magFocus.w > magBase.w && magFocus.h > magBase.h, 'MAGNUM Focus increases caliber');

    // 2. RAILGUN Focus Shot: +1 bounce
    sim.blueGun.assignWeapon('RAILGUN', 'NONE');
    sim.bullets = [];
    sim.simTimeMs = 6000;
    sim.blueGun.focusSnapArmed = false;
    sim.shootGun(true);
    const railBase = sim.bullets[0];
    sim.bullets = [];
    sim.blueGun.ammo = sim.blueGun.weapon.maxAmmo;
    sim.simTimeMs = 9000;
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    const railFocus = sim.bullets[0];
    assert.equal(railFocus.bouncesLeft, railBase.bouncesLeft + 1, 'RAILGUN Focus adds +1 bounce');

    // 3. BURST Focus Shot: 0.5x burst interval
    sim.blueGun.assignWeapon('BURST', 'NONE');
    sim.bullets = [];
    sim.simTimeMs = 12000;
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    assert.ok(sim.blueGun.burstShotsRemaining >= 2, 'BURST queues follow-up shots');
    assert.ok(sim.blueGun.burstTimerMs < WEAPONS.BURST.burstIntervalMs, 'BURST Focus tightens burst interval');

    // 4. ROCKET Focus Shot: faster rocket, larger blast, interceptHp 4
    sim.blueGun.assignWeapon('ROCKET', 'NONE');
    sim.bullets = [];
    sim.simTimeMs = 15000;
    sim.blueGun.focusSnapArmed = false;
    sim.shootGun(true);
    const rocBase = sim.bullets[0];
    sim.bullets = [];
    sim.blueGun.ammo = sim.blueGun.weapon.maxAmmo;
    sim.simTimeMs = 19000;
    sim.blueGun.focusSnapArmed = true;
    sim.shootGun(true);
    const rocFocus = sim.bullets[0];
    assert.ok(rocFocus.blastRadius >= rocBase.blastRadius + 20, 'ROCKET Focus enlarges blast radius');
    assert.equal(rocFocus.interceptHp, 4, 'ROCKET Focus reinforces warhead interceptHp');

    // 5. Mirror Vault & Chrono AI personalities
    assert.equal(inferAiPersonality({ arena: 'MIRROR_VAULT', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 0, redScore: 0 }), 'TRICKSHOT');
    assert.equal(inferAiPersonality({ arena: 'CHRONO', mutatorId: 'NONE', weaponId: 'PISTOL', blueScore: 0, redScore: 0 }), 'SNIPER');

    // 6. AI does NOT fire blindly into Mirror Vault mirrors when no bounce path hits target
    const mirrorObs = createArenaLayout('MIRROR_VAULT');
    const firstMirror = mirrorObs.find(o => o.type === 'MIRROR');
    assert.ok(firstMirror);
    sim.redGun.assignWeapon('PISTOL', 'NONE');
    sim.redGun.x = firstMirror.x + firstMirror.w + 30;
    sim.redGun.y = firstMirror.y + firstMirror.h / 2 - sim.redGun.h / 2;
    sim.redGun.angle = Math.PI; // pointing directly into mirror
    sim.blueGun.x = 120;
    sim.blueGun.y = 650; // far away from reflected line
    const shouldFire = decideAiAction({
        gun: sim.redGun,
        target: sim.blueGun,
        bullets: [],
        supplyCrates: [],
        obstacles: mirrorObs,
        bounds: sim.getArenaBounds(),
        simTimeMs: 25000,
        difficulty: 'GOD',
        mutatorId: 'NONE',
        personality: 'TRICKSHOT',
        rng: makeRng(5)
    });
    assert.equal(shouldFire, false, 'AI suppresses wasted shots straight into mirrors when bounce misses target');
});

test('Faz 55: Arcade card carry + Stage-Clear Victory Draft (Flawless Rare+ & Reroll) + Survival Archetypes & Pivot', () => {
    // 1. Arcade carries cards & opens Stage-Clear Victory Draft with Flawless bonus
    const arcSim = new GameSimulation({
        rng: makeRng(301),
        config: { mode: 'ARCADE', ruleMode: 'CARDS' }
    });
    arcSim.restartMatch(true);
    arcSim.blueGun.setCards(['RICOCHET_PLUS']);
    arcSim.blueScore = arcSim.getEffectiveWinScore();
    arcSim.redScore = 0; // Flawless clear!
    arcSim.finishMatch();

    assert.equal(arcSim.advanceArcadeStage({ withVictoryDraft: true }), true);
    assert.equal(arcSim.arcadeStageIndex, 1);
    assert.deepEqual(arcSim.blueGun.cards, ['RICOCHET_PLUS'], 'Arcade carries cards into Stage 2');
    assert.equal(arcSim.gameState, 'CARD_DRAFT', 'Victory Draft opens cleanly');
    assert.equal(arcSim.pendingCardDraft.kind, 'STAGE_CLEAR');
    assert.equal(arcSim.pendingCardDraft.flawlessBonus, true);
    assert.equal(arcSim.pendingCardDraft.rerollsLeft, 2, 'Flawless clear awards +1 bonus reroll');
    assert.ok(
        arcSim.pendingCardDraft.cards.some(c => c.tier === 'rare' || c.tier === 'overdrive'),
        'Flawless Victory Draft guarantees at least 1 Rare/Overdrive card'
    );

    const chosenId = arcSim.pendingCardDraft.cards[0].id;
    assert.equal(arcSim.pickDraftCard(0), true);
    assert.equal(arcSim.gameState, 'PLAYING', 'Stage Clear pick transitions directly to PLAYING');
    assert.equal(arcSim.currentRound, 1, 'Stage Clear pick keeps currentRound at 1');
    assert.ok(arcSim.blueGun.cards.includes(chosenId));
    assert.deepEqual(arcSim.stageStartBlueCards, [...arcSim.blueGun.cards], 'stageStartBlueCards snapshots post-victory-draft build');

    // 2. Survival thematic archetypes & Wave 3 tactical pivot (LIFE when <3, SHIELD when 3)
    const w3 = buildSurvivalEnemyCards(3);
    assert.ok(w3.archetypeId && w3.archetypeLabelTr && w3.archetypeLabelEn);
    assert.equal(w3.isBoss, false);
    const w5 = buildSurvivalEnemyCards(5);
    assert.equal(w5.isBoss, true);
    assert.ok(w5.enemyCards.includes('OPTIC_LOCK'));

    const survSim = new GameSimulation({
        rng: makeRng(302),
        config: { mode: 'SURVIVAL', ruleMode: 'CARDS' }
    });
    survSim.restartMatch(true);
    survSim.survivalWave = 2;
    survSim.survivalLives = 2;
    survSim.lastRoundWinner = 'blue';
    survSim.advanceAfterRoundOver();
    assert.equal(survSim.survivalWave, 3);
    assert.equal(survSim.gameState, 'CARD_DRAFT');
    assert.equal(survSim.pendingCardDraft.survivalPivot, 'LIFE', 'Wave 3 with <3 lives offers LIFE pivot');
    assert.equal(survSim.claimSurvivalDraftPivot(), true);
    assert.equal(survSim.survivalLives, 3, 'LIFE pivot restores +1 life');
    assert.equal(survSim.gameState, 'PLAYING');

    // Wave 6 at full 3 lives -> offers SHIELD + REROLL pivot
    survSim.survivalWave = 5;
    survSim.survivalLives = 3;
    survSim.lastRoundWinner = 'blue';
    const prevRerolls = survSim.draftRerollsBySide.blue;
    survSim.advanceAfterRoundOver();
    assert.equal(survSim.survivalWave, 6);
    assert.equal(survSim.pendingCardDraft.survivalPivot, 'SHIELD', 'Wave 6 at full lives offers SHIELD pivot');
    assert.equal(survSim.claimSurvivalDraftPivot(), true);
    assert.equal(survSim.blueGun.hasShield, true, 'SHIELD pivot equips start shield AFTER round reset');
    assert.equal(survSim.draftRerollsBySide.blue, prevRerolls + 1, 'SHIELD pivot grants +1 reroll');

    // 3. drawVictoryDraftCards works deterministically
    const vCards = drawVictoryDraftCards(3, ['RICOCHET_PLUS'], makeRng(99), 'NONE', { guaranteeRare: true });
    assert.equal(vCards.length, 3);
    assert.ok(vCards.some(c => c.tier === 'rare' || c.tier === 'overdrive'));
});

test('Faz 55: Compact getNetworkSnapshot strips trails, drops stale monotonic seq, rebuilds Guest trails & retries dcCtrl HELLO', () => {
    const host = new GameSimulation({ rng: makeRng(401), config: { mode: 'P2P', arena: 'CYBER', weaponMode: 'SHOTGUN' } });
    const guest = new GameSimulation({ rng: makeRng(402), config: { mode: 'P2P', arena: 'CYBER', weaponMode: 'SHOTGUN' } });
    host.restartMatch(true);
    guest.restartMatch(true);

    // Spawn a cluster of bullets with trails on Host
    host.blueGun.spawnProtectTimer = 0;
    host.queueShotInput(true);
    for (let i = 0; i < 6; i++) host.stepFixed(16.6667);
    assert.ok(host.bullets.length >= 3);

    const fullJson = JSON.stringify(host.getSnapshot());
    const compact1 = host.getNetworkSnapshot(10);
    const compactJson = JSON.stringify(compact1);
    assert.equal(compact1.seq, 10);
    assert.equal(compact1.bullets[0].trail, undefined, 'Compact network snapshot omits bullet trails');
    assert.ok(compactJson.length < fullJson.length * 0.72, `Compact snapshot (${compactJson.length}B) should be significantly smaller than full (${fullJson.length}B)`);

    // Guest accepts seq 10, builds local trail, and rejects stale seq 9
    assert.equal(guest.queueNetworkSnapshot(compact1), true);
    assert.ok(Array.isArray(guest.bullets[0].trail) && guest.bullets[0].trail.length >= 1, 'Guest builds local bullet trail');
    host.stepFixed(16.6667);
    const compactStale = host.getNetworkSnapshot(9);
    assert.equal(guest.queueNetworkSnapshot(compactStale), false, 'Stale seq <= lastNetSeq is dropped cleanly');
    const compact11 = host.getNetworkSnapshot(11);
    assert.equal(guest.queueNetworkSnapshot(compact11), true, 'Newer seq > lastNetSeq is applied');
    assert.ok(guest.bullets[0].trail.length >= 2, 'Guest appends to existing local bullet trail across snapshots');

    // P2PSession dcCtrl.onopen triggers reliable HELLO and WELCOME stops retry timer
    const sent = [];
    const sess = new P2PSession();
    sess.transport = 'WEBRTC';
    sess.role = 'GUEST';
    const fakeCtrl = {
        readyState: 'open',
        send(raw) { sent.push(JSON.parse(raw)); },
        close() {}
    };
    sess.attachCtrlChannel(fakeCtrl);
    fakeCtrl.onopen();
    assert.ok(sent.some(m => m.t === 'HELLO' && m.reliable === true), 'dcCtrl.onopen sends reliable HELLO');
    assert.ok(sess.helloRetryTimer !== null, 'HELLO retry timer armed while waiting for WELCOME');
    sess.handleIncoming({ t: 'WELCOME', senderId: 'host-id' });
    assert.equal(sess.welcomeReceived, true);
    assert.equal(sess.helloRetryTimer, null, 'WELCOME clears HELLO retry timer immediately');
    sess.close();
});
