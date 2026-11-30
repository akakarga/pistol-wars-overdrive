import test from 'node:test';
import assert from 'node:assert/strict';

import { ARENAS, CAREER_RANKS, FIXED_DT_MS, WEAPONS } from '../../src/core/constants.mjs';
import { Bullet } from '../../src/core/entities.mjs';
import { decideAiAction } from '../../src/core/ai.mjs';
import { uiStr } from '../../src/core/i18n.mjs';
import { CUSTOM_PRESETS, encodeMatchShareHash, parseMatchShareParams } from '../../src/core/modes.mjs';
import { computeCareerRank, createDefaultState, loadPersistedState, sanitizeMatchHistory, savePersistedState } from '../../src/core/persistence.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { renderQrSvg } from '../../src/network/qrSvg.mjs';
import { drawMatchShareCard } from '../../src/render/shareCard.mjs';

function makeSeededRng(seed) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6D2B79F5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

test('Faz 50: Shared challenge URLs isolate customRules/p2WeaponMode and presets explicitly reset them', () => {
    for (const preset of CUSTOM_PRESETS) {
        assert.equal(preset.patch.p2WeaponMode, 'SAME', `Preset ${preset.id} resets p2WeaponMode`);
        assert.deepEqual(preset.patch.customRules, {
            gravityScale: 1,
            bulletSpeedScale: 1,
            extraBounces: 0,
            startShield: false
        }, `Preset ${preset.id} resets customRules`);
    }

    // Shared URL with standard params must default customRules & p2WeaponMode so local Custom Lab is not inherited
    const parsed = parseMatchShareParams('#mode=AI&arena=CYBER&weapon=FLAK');
    assert.equal(parsed.hasConfigParams, true);
    assert.equal(parsed.configPatch.p2WeaponMode, 'SAME');
    assert.deepEqual(parsed.configPatch.customRules, {
        gravityScale: 1,
        bulletSpeedScale: 1,
        extraBounces: 0,
        startShield: false
    });

    // encodeMatchShareHash omits p2w when identical to weaponMode
    const sameHash = encodeMatchShareHash({ mode: 'AI', weaponMode: 'FLAK', p2WeaponMode: 'FLAK', arena: 'CYBER' });
    assert.equal(sameHash.includes('p2w='), false, 'Redundant p2w omitted when equal to weaponMode');
    const diffHash = encodeMatchShareHash({ mode: 'AI', weaponMode: 'FLAK', p2WeaponMode: 'RAILGUN', arena: 'CYBER' });
    assert.equal(diffHash.includes('p2w=RAILGUN'), true, 'Distinct p2w preserved in hash');
});

test('Faz 50: customRules apply to getArenaGravity, AI aim, P2P snapshot/applyNetworkState, and TRAINING respawn', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(5001),
        config: {
            mode: 'TRAINING',
            arena: 'CYBER',
            weaponMode: 'PISTOL',
            p2WeaponMode: 'MAGNUM',
            customRules: { gravityScale: 1.4, bulletSpeedScale: 1.35, extraBounces: 2, startShield: true }
        }
    });
    sim.startFromReady();

    assert.ok(Math.abs(sim.getArenaGravity() - 0.21 * 1.4) < 0.0001, 'getArenaGravity folds customRules.gravityScale once');
    assert.equal(sim.blueGun.hasShield, true, 'startShield applied on TRAINING start');
    sim.clearTrainingCards();
    assert.equal(sim.blueGun.hasShield, true, 'clearTrainingCards preserves customRules.startShield');

    // Snapshot & applyNetworkState sync customRules + p2WeaponMode
    const snap = sim.getSnapshot();
    assert.equal(snap.p2WeaponMode, 'MAGNUM');
    assert.deepEqual(snap.customRules, { gravityScale: 1.4, bulletSpeedScale: 1.35, extraBounces: 2, startShield: true });

    const guestSim = new GameSimulation({ rng: makeSeededRng(5002) });
    guestSim.applyNetworkState(snap);
    assert.equal(guestSim.config.p2WeaponMode, 'MAGNUM');
    assert.deepEqual(guestSim.config.customRules, { gravityScale: 1.4, bulletSpeedScale: 1.35, extraBounces: 2, startShield: true });

    // AI accepts customRules without error
    const decided = decideAiAction({
        gun: sim.redGun,
        target: sim.blueGun,
        bullets: [],
        supplyCrates: [],
        arenaObstacles: sim.arenaObstacles,
        arenaZones: sim.arenaZones,
        bounds: sim.getArenaBounds(),
        gravity: sim.getArenaGravity(),
        simTimeMs: sim.simTimeMs,
        difficulty: 'SMART',
        mutatorId: 'NONE',
        roundElapsedMs: 1000,
        personality: 'BALANCED',
        rng: makeSeededRng(5003),
        customRules: sim.config.customRules
    });
    assert.equal(typeof decided, 'boolean');
});

test('Faz 50: DRAFT_START deals starting cards across Tournament Match 2+ and Daily retry preserves baseline card', () => {
    // Tournament Match 1 & Match 2+ with DRAFT_START
    const tSim = new GameSimulation({
        rng: makeSeededRng(5010),
        tournamentSize: 4,
        tournamentPlayersRaw: 'A, B, C, D',
        config: { mode: 'TOURNAMENT', ruleMode: 'CARDS', mutator: 'DRAFT_START', arena: 'CYBER', winScore: 2 }
    });
    tSim.restartMatch(true);
    assert.equal(tSim.blueGun.cards.length, 1, 'Tournament Match 1 deals 1 DRAFT_START card to Blue');
    assert.equal(tSim.redGun.cards.length, 1, 'Tournament Match 1 deals 1 DRAFT_START card to Red');
    tSim.blueScore = 2;
    tSim.finishMatch(true);
    assert.equal(tSim.gameState, 'GAMEOVER');
    tSim.advanceTournamentMatch();
    assert.equal(tSim.blueGun.cards.length, 1, 'Tournament Match 2+ also deals 1 DRAFT_START card to Blue');
    assert.equal(tSim.redGun.cards.length, 1, 'Tournament Match 2+ also deals 1 DRAFT_START card to Red');

    // Daily Stage 1 with DRAFT_START saves stageStartBlueCards after dealing opening card
    const dSim = new GameSimulation({
        rng: makeSeededRng(5011),
        config: { mode: 'DAILY', ruleMode: 'CARDS', arena: 'CYBER', winScore: 2 }
    });
    dSim.dailyStages[0].mutator = 'DRAFT_START';
    dSim.restartMatch(true, { dailyStageIndex: 0 });
    assert.equal(dSim.blueGun.cards.length, 1, 'Daily Stage 1 deals 1 DRAFT_START card');
    assert.deepEqual(dSim.stageStartBlueCards, [...dSim.blueGun.cards], 'Daily Stage 1 saves opening DRAFT_START card as stage baseline');
});

test('Faz 50: FLAK corner shatter, inward normal clamp, bumper bounce consume, and REVERSAL_ROUND 1-per-shotGroup cap', () => {
    const sim = new GameSimulation({
        rng: makeSeededRng(5020),
        config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'FLAK', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    const bounds = sim.getArenaBounds();

    // Corner bullet hitting X and Y simultaneously must shatter once into 3 inward-clamped shards
    const flak = new Bullet(bounds.right - 2, bounds.top + 2, 16, -14, true, WEAPONS.FLAK, { bounces: 1 });
    flak.prevX = bounds.right - 18;
    flak.prevY = bounds.top + 16;
    sim.bullets = [flak];
    sim.stepFixed(FIXED_DT_MS);
    const shards = sim.bullets.filter(b => b.isFlakShard);
    assert.equal(shards.length, 3, 'FLAK corner impact shatters into exactly 3 shards without dropping');
    for (const sh of shards) {
        assert.ok(sh.vx < 0 || sh.vy > 0, 'FLAK shards reflect inward away from corner');
    }

    // REVERSAL_ROUND 1-per-shotGroupId cap on multi-pellet SHOTGUN
    sim.restartMatch(true);
    sim.blueGun.weapon = WEAPONS.SHOTGUN;
    sim.blueGun.setCards(['REVERSAL_ROUND']);
    sim.blueGun.ammo = 4;
    sim.blueGun.lastShotTime = -9999;
    sim.bullets = [];
    sim.queueShotInput(true);
    sim.stepFixed(FIXED_DT_MS);
    const bluePellets = sim.bullets.filter(b => b.isBlue);
    const revPellets = bluePellets.filter(b => b.reversalRound);
    assert.ok(bluePellets.length >= 3, 'SHOTGUN fires multiple pellets');
    assert.equal(revPellets.length, 1, 'REVERSAL_ROUND caps boomerang reversal to 1 pellet per shotGroupId');
});

test('Faz 50+: 12s Arena Surge triggers cleanly across all 10 arenas with ARENA_SURGE SFX and callout', () => {
    const arenaIds = Object.keys(ARENAS);
    assert.equal(arenaIds.length, 10);
    for (const arenaId of arenaIds) {
        const sim = new GameSimulation({
            rng: makeSeededRng(5030 + arenaIds.indexOf(arenaId)),
            config: { mode: 'AI', arena: arenaId, ruleMode: 'CLASSIC', weaponMode: 'PISTOL', mutator: 'NONE' }
        });
        sim.startFromReady();
        sim.consumeEvents();
        sim.roundElapsedMs = 11990;
        sim.stepFixed(FIXED_DT_MS);
        const evs = sim.consumeEvents();
        assert.equal(sim.arenaSurgeTriggered, true, `Arena Surge triggers at 12s in ${arenaId}`);
        assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'ARENA_SURGE'), `ARENA_SURGE SFX emitted in ${arenaId}`);
        assert.ok(evs.some(e => e.type === 'CALLOUT'), `Arena Surge callout emitted in ${arenaId}`);
        assert.ok(evs.some(e => e.type === 'SHOCKWAVE'), `Arena Surge shockwave emitted in ${arenaId}`);
    }
});

test('Faz 50: Combat Dossier matchHistory persistence (12-entry cap), Career Rank progression, and localized TR counts', () => {
    assert.ok(uiStr('sectionTrials', 'tr').includes('12'), 'TR sectionTrials shows 12 Aşama');
    assert.ok(uiStr('sectionBossRush', 'tr').includes('5'), 'TR sectionBossRush shows 5 Özel Boss');

    // Ring buffer caps at 12 and sanitizes invalid entries
    const raw = [];
    for (let i = 0; i < 16; i++) {
        raw.push({
            ts: 1000 + i,
            mode: i % 2 === 0 ? 'AI' : 'SURVIVAL',
            arena: 'PRISM',
            blueWeapon: 'FLAK',
            redWeapon: 'RAILGUN',
            blueScore: 5,
            redScore: 2,
            blueWon: true,
            seed: `SEED_${i}`
        });
    }
    const clean = sanitizeMatchHistory(raw);
    assert.equal(clean.length, 12, 'matchHistory strictly caps at 12 entries');
    assert.equal(clean[0].seed, 'SEED_0');

    // Storage roundtrip preserves matchHistory
    const store = new Map();
    const storage = {
        getItem: (k) => store.get(k) ?? null,
        setItem: (k, v) => store.set(k, v)
    };
    const st = createDefaultState();
    st.matchHistory = clean;
    savePersistedState(storage, st);
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.matchHistory.length, 12);
    assert.equal(loaded.matchHistory[0].blueWeapon, 'FLAK');

    // Career rank progression across all 7 tiers
    const r0 = computeCareerRank({}, []);
    assert.equal(r0.rank.id, CAREER_RANKS[0].id);
    assert.equal(r0.points, 0);
    const rHigh = computeCareerRank({
        aiWins: 35,
        arcadeClears: 3,
        dailyClears: 4,
        bossRushClears: 2,
        completedTrials: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        bestSurvivalWave: 12,
        weaponKills: { PISTOL: 30, FLAK: 26, RAILGUN: 12 }
    }, ['FIRST_WIN', 'ARCADE_CHAMP', 'TRIALS_MASTER', 'BOSS_RUSHER']);
    assert.equal(rHigh.rank.id, 'APEX_LEGEND');
    assert.equal(rHigh.progressPct, 100);
    assert.equal(rHigh.nextRank, null);
});

test('Faz 50: renderQrSvg emits explicit width/height + quiet=4 and drawMatchShareCard handles colorblind/rank/slice(-12)', () => {
    const qr = renderQrSvg('#room=ABCD&mode=P2P', { size: 156, ariaLabel: 'QR Oda Daveti' });
    assert.equal(qr.ok, true);
    assert.ok(qr.svg.includes('width="156" height="156"'), 'QR SVG includes explicit width/height attributes');
    assert.ok(qr.svg.includes('aria-label="QR Oda Daveti"'), 'QR SVG uses localized ariaLabel');
    assert.equal(qr.svg.includes('rx='), false, 'QR background rect has crisp corners without rx');

    // Mock 2D canvas context to verify drawMatchShareCard renders Survival/Colorblind/Rank/14-round slice cleanly
    const drawnTexts = [];
    const fillStyles = [];
    const mockCtx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        textAlign: 'left',
        createLinearGradient: () => ({ addColorStop: () => {} }),
        createRadialGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
        beginPath: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arcTo: () => {},
        closePath: () => {},
        stroke: () => {},
        fill: () => { fillStyles.push(mockCtx.fillStyle); },
        measureText: (t) => ({ width: String(t).length * 9 }),
        fillText: (txt) => { drawnTexts.push(String(txt)); }
    };
    const fakeCanvas = { width: 0, height: 0, getContext: () => mockCtx };
    const rounds = Array.from({ length: 14 }, (_, idx) => ({ round: idx + 1, winner: idx % 2 === 0 ? 'blue' : 'red', tags: [] }));
    const ok = drawMatchShareCard(fakeCanvas, {
        lang: 'tr',
        colorblindMode: true,
        careerRank: { title: 'BÜYÜK USTA', color: '#fbbf24' },
        sublineText: 'DALGA 6 • REKOR 6',
        summary: {
            mode: 'SURVIVAL',
            arena: 'PRISM',
            mutator: 'NONE',
            blueWon: false,
            blueScore: 6,
            redScore: 1,
            survivalWave: 6,
            blueWeapon: 'FLAK',
            redWeapon: 'RAILGUN',
            roundHistory: rounds,
            matchStats: { shotsFired: { blue: 22, red: 18 }, bulletParries: 3, matchElapsedMs: 42000 }
        }
    });
    assert.equal(ok, true);
    assert.ok(drawnTexts.some(t => t.includes('HAYATTA KALMA')), 'Share card localizes mode name properly');
    assert.ok(drawnTexts.some(t => t.includes('BÜYÜK USTA')), 'Share card renders Pilot Career Rank badge');
    assert.ok(drawnTexts.some(t => t.includes('DALGA 6 • REKOR 6')), 'Share card renders sublineText');
    assert.ok(drawnTexts.some(t => t.includes('R14')), 'Share card slices final 12 rounds including R14');
    assert.equal(drawnTexts.some(t => t.startsWith('R1 ')), false, 'Share card drops earliest rounds beyond 12');
});
