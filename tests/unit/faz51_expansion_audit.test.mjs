import test from 'node:test';
import assert from 'node:assert/strict';

import {
    ARENAS,
    BOSS_RUSH_HEAT_MODS,
    FIXED_DT_MS,
    PILOT_TITLES,
    WEAPONS
} from '../../src/core/constants.mjs';
import { createArenaLayout, createArenaZones } from '../../src/core/entities.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import {
    buildDailyChallengeStages,
    computeDailyMedalTargets,
    createTournamentBracket,
    encodeMatchShareHash,
    evaluateDailyMedal,
    getCurrentTournamentMatch,
    getRecentDateKeys,
    normalizeSeedValue,
    parseMatchShareParams
} from '../../src/core/modes.mjs';
import {
    computeCareerRank,
    computeCombatAnalytics,
    computeDailyMedalTier,
    createDefaultState,
    isTitleUnlocked,
    loadPersistedState,
    savePersistedState
} from '../../src/core/persistence.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { SoundEngine } from '../../src/audio/soundEngine.mjs';
import { localizeHeatMod, localizePilotTitle, uiStr } from '../../src/core/i18n.mjs';

function makeSeededRng(seed = 5101) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

function makeFakeAudioContext() {
    const nodes = [];
    const mkParam = (v = 0) => ({
        value: v,
        setValueAtTime() {},
        linearRampToValueAtTime() {},
        exponentialRampToValueAtTime() {},
        cancelScheduledValues() {}
    });
    const mkNode = (kind) => {
        const n = {
            kind,
            type: 'sine',
            frequency: mkParam(440),
            gain: mkParam(1),
            Q: mkParam(1),
            buffer: null,
            started: false,
            stopped: false,
            connect() { return this; },
            disconnect() {},
            start() { this.started = true; },
            stop() { this.stopped = true; }
        };
        nodes.push(n);
        return n;
    };
    return {
        state: 'running',
        currentTime: 1.0,
        sampleRate: 44100,
        destination: {},
        resume() { return Promise.resolve(); },
        createOscillator() { return mkNode('osc'); },
        createGain() { return mkNode('gain'); },
        createBiquadFilter() { return mkNode('filter'); },
        createBuffer(ch, len, sr) {
            return { getChannelData: () => new Float32Array(len), numberOfChannels: ch, length: len, sampleRate: sr };
        },
        createBufferSource() { return mkNode('buf'); },
        _nodes: nodes
    };
}

test('Faz 51: CHRONO arena layout, bullet time dilation, reload acceleration & Overclock Surge', () => {
    assert.ok(ARENAS.CHRONO, 'CHRONO arena exists in ARENAS');
    assert.equal(Object.keys(ARENAS).length, 10);

    const blocks = createArenaLayout('CHRONO');
    const zones = createArenaZones('CHRONO');
    assert.ok(blocks.length >= 2, 'CHRONO includes tactical bumper blocks');
    const chronoField = zones.find(z => z.kind === 'CHRONO_FIELD');
    assert.ok(chronoField, 'CHRONO has a central CHRONO_FIELD zone');
    assert.equal(chronoField.bulletTimeScale, 0.42);
    assert.equal(chronoField.overclocked, false);

    const sim = new GameSimulation({
        rng: makeSeededRng(5111),
        config: { mode: 'PVP', arena: 'CHRONO', weaponMode: 'PISTOL', ruleMode: 'CLASSIC' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;
    sim.consumeEvents();

    // Place a bullet inside CHRONO_FIELD and check slowed motion + CHRONO_TICK SFX
    const z = sim.arenaZones.find(a => a.kind === 'CHRONO_FIELD');
    sim.blueGun.x = z.cx - 180;
    sim.blueGun.y = z.cy;
    sim.blueGun.angle = 0;
    sim.shootGun(true);
    const b = sim.bullets[0];
    b.x = z.cx - 10;
    b.y = z.cy;
    b.prevX = b.x;
    b.prevY = b.y;
    b.vx = 10;
    b.vy = 0;
    b.justSpawned = false;
    sim.stepFixed(FIXED_DT_MS);
    const dxSlow = b.x - (z.cx - 10);
    assert.ok(dxSlow > 3.5 && dxSlow < 5.0, `CHRONO_FIELD dilates bullet step (~4.2px, got ${dxSlow.toFixed(2)})`);
    const evsSlow = sim.consumeEvents();
    assert.ok(evsSlow.some(e => e.type === 'SFX' && e.name === 'CHRONO_TICK'), 'Entering CHRONO_FIELD emits CHRONO_TICK SFX');

    // Trigger 12s CHRONO Surge -> flips zone to Overclock (1.45x)
    sim.roundElapsedMs = 11990;
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.arenaSurgeTriggered, true);
    assert.equal(z.overclocked, true, 'CHRONO Surge flips CHRONO_FIELD into overclocked mode');
    assert.equal(z.bulletTimeScale, 1.45, 'Overclocked CHRONO_FIELD accelerates bullets to 1.45x');

    // Reload speedup when gun stands inside CHRONO_FIELD
    sim.blueGun.x = z.cx;
    sim.blueGun.y = z.cy;
    sim.blueGun.isReloading = true;
    sim.blueGun.reloadStart = 1000;
    sim.simTimeMs = 1500;
    const prevReloadStart = sim.blueGun.reloadStart;
    sim.stepFixed(FIXED_DT_MS);
    assert.ok(sim.blueGun.reloadStart < prevReloadStart, 'CHRONO_FIELD accelerates reload while gun is inside field');
});

test('Faz 51: Card & weapon rebalances (OPTIC_LOCK Focus crit, THRUST_RECOIL airborne pierce, REVERSAL_ROUND heavy return, SHOCK 46px)', () => {
    assert.equal(WEAPONS.SHOCK.empRadius, 46);

    const sim = new GameSimulation({
        rng: makeSeededRng(5122),
        config: { mode: 'PVP', arena: 'CANYON', weaponMode: 'PISTOL', ruleMode: 'CARDS' }
    });
    sim.startFromReady();
    sim.roundFreeze = 0;

    // OPTIC_LOCK Focus shot -> guaranteed Gold Crit + crate pierce
    sim.blueGun.setCards(['OPTIC_LOCK']);
    sim.blueGun.focusSnapArmed = true;
    sim.bullets = [];
    sim.shootGun(true);
    assert.equal(sim.bullets[0].isCrit, true, 'OPTIC_LOCK Focus shot fires guaranteed Gold Crit');
    assert.equal(sim.bullets[0].pierceCrates, true, 'OPTIC_LOCK Focus shot pierces crates');

    // THRUST_RECOIL airborne shot -> crate pierce & heavy crush
    sim.restartMatch(true);
    sim.roundFreeze = 0;
    sim.blueGun.setCards(['THRUST_RECOIL']);
    sim.blueGun.y = 300;
    sim.blueGun.vy = -2.2;
    sim.bullets = [];
    sim.shootGun(true);
    assert.equal(sim.bullets[0].pierceCrates, true, 'THRUST_RECOIL airborne shot pierces crates');
    assert.equal(sim.bullets[0].hasHeavyAdvantage, true, 'THRUST_RECOIL airborne shot crushes light rounds');

    // REVERSAL_ROUND return leg upgrades to heavy advantage
    sim.restartMatch(true);
    sim.roundFreeze = 0;
    sim.blueGun.setCards(['REVERSAL_ROUND']);
    sim.bullets = [];
    sim.shootGun(true);
    const rb = sim.bullets[0];
    rb.x = sim.redGun.x + 150;
    rb.vx = 10;
    rb.lifeFrames = 20;
    rb.advance(1, sim.redGun);
    assert.equal(rb.hasReversed, true, 'REVERSAL_ROUND triggers return leg after overshooting enemy');
    assert.equal(rb.hasHeavyAdvantage, true, 'Returning boomerang upgrades to heavy advantage');
});

function advanceToGameOver(sim, maxSteps = 240) {
    const allEvents = [];
    for (let i = 0; i < maxSteps && sim.gameState !== 'GAMEOVER'; i++) {
        sim.stepFixed(FIXED_DT_MS);
        const evs = sim.consumeEvents();
        if (evs.length) allEvents.push(...evs);
    }
    return allEvents;
}

test('Faz 51: Arena Surge bugfixes (REACTOR barrel offset, CANYON TRIALS crate ban, PORTAL_LAB HUD_DIRTY, P2P Surge snapshot)', () => {
    // REACTOR barrel offset away from center piston
    const rSim = new GameSimulation({
        rng: makeSeededRng(5131),
        config: { mode: 'AI', arena: 'REACTOR', weaponMode: 'PISTOL' }
    });
    rSim.startFromReady();
    rSim.roundElapsedMs = 11990;
    rSim.stepFixed(FIXED_DT_MS);
    const piston = rSim.arenaObstacles.find(b => b.moveAxis === 'y');
    const barrels = rSim.arenaObstacles.filter(b => b.type === 'BARREL');
    assert.ok(barrels.length > 0 && piston, 'REACTOR has piston and barrels');
    for (const bar of barrels) {
        const overlapsPistonX = bar.x < piston.x + piston.w && bar.x + bar.w > piston.x;
        assert.equal(overlapsPistonX, false, 'REACTOR Surge barrels do not overlap the moving piston X-band');
    }

    // CANYON in TRIALS mode must NOT spawn supply crates on Surge
    const cSim = new GameSimulation({
        rng: makeSeededRng(5132),
        config: { mode: 'TRIALS', arena: 'CANYON', weaponMode: 'PISTOL' }
    });
    cSim.startFromReady();
    cSim.arenaObstacles = [];
    cSim.supplyCrates = [];
    cSim.roundElapsedMs = 11990;
    cSim.stepFixed(FIXED_DT_MS);
    assert.equal(cSim.supplyCrates.length, 0, 'CANYON Surge respects TRIALS supply crate ban');

    // PORTAL_LAB Surge emits HUD_DIRTY
    const pSim = new GameSimulation({
        rng: makeSeededRng(5133),
        config: { mode: 'AI', arena: 'PORTAL_LAB', weaponMode: 'PISTOL' }
    });
    pSim.startFromReady();
    pSim.consumeEvents();
    pSim.roundElapsedMs = 11990;
    pSim.stepFixed(FIXED_DT_MS);
    const pEvs = pSim.consumeEvents();
    assert.ok(pEvs.some(e => e.type === 'HUD_DIRTY'), 'PORTAL_LAB Surge emits HUD_DIRTY after ammo refill');

    // P2P Snapshot syncs Arena Surge state
    const snap = pSim.getSnapshot();
    assert.equal(snap.arenaSurgeTriggered, true);
    assert.ok(snap.arenaSurgeColor, 'Snapshot carries arenaSurgeColor');
    const guestSim = new GameSimulation({ rng: makeSeededRng(5134), config: { mode: 'P2P', arena: 'PORTAL_LAB' } });
    guestSim.queueNetworkSnapshot(snap);
    assert.equal(guestSim.arenaSurgeTriggered, true);
    assert.equal(guestSim.arenaSurgeColor, snap.arenaSurgeColor);
});

test('Faz 51: One-shot runSeed does not leak pinnedMatchSeed & matchSeed:null resets pin', () => {
    const sim = new GameSimulation({ rng: makeSeededRng(5141) });
    const expectedOneShot = normalizeSeedValue('SEED-ONE-SHOT');
    sim.restartMatch(true, { runSeed: 'SEED-ONE-SHOT' });
    assert.equal(sim.activeMatchSeed, expectedOneShot);
    assert.equal(sim.pinnedMatchSeed, null, 'One-shot runSeed must not set pinnedMatchSeed');

    sim.restartMatch(true);
    assert.notEqual(sim.activeMatchSeed, expectedOneShot, 'Next normal match uses a fresh seed');

    const expectedPin = normalizeSeedValue('PINNED-42');
    sim.restartMatch(true, { matchSeed: 'PINNED-42' });
    assert.equal(sim.pinnedMatchSeed, expectedPin);
    sim.restartMatch(true, { matchSeed: null });
    assert.equal(sim.pinnedMatchSeed, null, 'matchSeed:null explicitly clears pinnedMatchSeed');
});

test('Faz 51: Solo Cup / Mixed Tournament bot fill, headless CPU bracket sim & tcup URL roundtrip', () => {
    const soloBracket = createTournamentBracket('Gökhan', 4, 'tr', { cupFormat: 'SOLO_CUP' });
    assert.equal(soloBracket.cupFormat, 'SOLO_CUP');
    assert.equal(soloBracket.players.length, 4);
    assert.equal(soloBracket.players[0], 'Gökhan');
    assert.equal(soloBracket.participants[0].isBot, false);
    assert.equal(soloBracket.participants.slice(1).every(p => p.isBot), true, 'SOLO_CUP fills all non-P1 seats with AI bots');

    const sim = new GameSimulation({
        rng: makeSeededRng(5151),
        config: { mode: 'TOURNAMENT', arena: 'CYBER', weaponMode: 'PISTOL', winScore: 2, ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true, {
        tournamentSize: 4,
        tournamentPlayersRaw: 'Gökhan',
        tournamentCupFormat: 'SOLO_CUP'
    });
    assert.equal(sim.isLocalTwoPlayerMode(), false, 'Human vs Bot tournament match is AI-controlled (not local 2P)');
    const firstMatch = getCurrentTournamentMatch(sim.tournamentBracket);
    assert.ok(firstMatch && !firstMatch.match.blueIsBot && firstMatch.match.redIsBot);

    // Finish player's first match -> sibling Bot vs Bot semifinal auto-simulates cleanly!
    sim.blueScore = 1;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.damageOrKillGun(sim.redGun, true, 'DIRECT', 10, false, 'PISTOL');
    advanceToGameOver(sim);
    const botMatch = sim.tournamentBracket.rounds[0][1];
    assert.ok(botMatch.winnerSide === 'blue' || botMatch.winnerSide === 'red', 'Bot vs Bot semifinal auto-resolved headlessly');
    assert.equal(botMatch.simulated, true, 'Simulated bot match is flagged simulated=true');

    // URL share hash roundtrip for tcup
    const hash = encodeMatchShareHash(
        { mode: 'TOURNAMENT', arena: 'CHRONO', weaponMode: 'PISTOL', winScore: 3 },
        'CUP99',
        { tournamentSize: 8, tournamentPlayersRaw: 'Pilot', tournamentCupFormat: 'SOLO_CUP' }
    );
    const parsed = parseMatchShareParams(hash);
    assert.equal(parsed.tournamentCupFormat, 'SOLO_CUP');
    assert.equal(parsed.tournamentSize, 8);
    assert.equal(parsed.configPatch.arena, 'CHRONO');
});

test('Faz 51: Daily Medal targets, 14-day dailyLog PB preservation & recent date keys', () => {
    const stages = buildDailyChallengeStages('2026-11-24');
    assert.equal(stages.length, 3);
    const targets = computeDailyMedalTargets(stages);
    assert.ok(targets.goldMs > 0 && targets.silverMs > targets.goldMs);
    assert.equal(evaluateDailyMedal(targets.goldMs - 1000, targets), 'GOLD');
    assert.equal(evaluateDailyMedal(targets.silverMs - 1000, targets), 'SILVER');
    assert.equal(evaluateDailyMedal(targets.silverMs + 5000, targets), 'BRONZE');

    const keys = getRecentDateKeys(7, new Date('2026-11-24T12:00:00'));
    assert.equal(keys.length, 7);
    assert.equal(keys[6], '2026-11-24');

    // Complete a Daily Run and confirm dailyMedal + dailyLog persistence
    const sim = new GameSimulation({
        rng: makeSeededRng(5161),
        config: { mode: 'DAILY', ruleMode: 'CLASSIC' }
    });
    sim.restartMatch(true);
    sim.dailyStageIndex = 2;
    sim.dailyTotalElapsedMs = 20000;
    sim.blueScore = sim.getEffectiveWinScore() - 1;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.damageOrKillGun(sim.redGun, true, 'DIRECT', 10, false, 'PISTOL');
    advanceToGameOver(sim);
    const summary = sim.lastMatchSummary;
    assert.equal(summary.completedDaily, true);
    assert.equal(summary.dailyMedal, 'GOLD');
    assert.equal(sim.careerStats.dailyLog[sim.dailyDateKey]?.medal, 'GOLD');
    assert.equal(computeDailyMedalTier(sim.careerStats.dailyBestMs, sim.careerStats.dailyClears, sim.careerStats.dailyLog), 'GOLD');
});

test('Faz 51: Boss Rush Overclock Heat (HYPER_BOSS, NO_SHIELD, FAST_SURGE, IRON_DRAFT) & persistence', () => {
    assert.equal(BOSS_RUSH_HEAT_MODS.length, 4);
    const hyperMod = BOSS_RUSH_HEAT_MODS.find(m => m.id === 'HYPER_BOSS');
    assert.ok(localizeHeatMod(hyperMod, 'tr').label.length > 0);
    assert.ok(localizeHeatMod(hyperMod, 'en').label.length > 0);

    const sim = new GameSimulation({
        rng: makeSeededRng(5171),
        config: { mode: 'BOSS_RUSH', ruleMode: 'CARDS' }
    });
    sim.restartMatch(true, {
        bossRushHeatMods: ['HYPER_BOSS', 'NO_SHIELD', 'FAST_SURGE', 'IRON_DRAFT']
    });
    assert.equal(sim.getBossHeatLevel(), 4);
    assert.equal(sim.redGun.bossPhase, 2, 'HYPER_BOSS starts bosses already in Phase 2');
    assert.equal(sim.blueGun.hasShield, false, 'NO_SHIELD strips blue starting shield');
    assert.equal(sim.canGunGainShield(sim.blueGun), false, 'NO_SHIELD prevents blue shield acquisition');
    assert.equal(sim.canGunGainShield(sim.redGun), true, 'NO_SHIELD only restricts player side');

    // FAST_SURGE triggers Arena Surge at 6000ms
    sim.roundFreeze = 0;
    sim.roundElapsedMs = 5990;
    sim.stepFixed(FIXED_DT_MS);
    assert.equal(sim.arenaSurgeTriggered, true, 'FAST_SURGE triggers Arena Surge at 6s');

    // IRON_DRAFT offers 2 cards and 0 rerolls when human loses a round
    sim.blueGun.spawnProtectTimer = 0;
    sim.blueGun.hasShield = false;
    sim.damageOrKillGun(sim.blueGun, false, 'DIRECT', -10, false, 'PISTOL');
    for (let i = 0; i < 200 && sim.gameState !== 'CARD_DRAFT'; i++) {
        sim.stepFixed(FIXED_DT_MS);
    }
    assert.equal(sim.gameState, 'CARD_DRAFT');
    assert.equal(sim.pendingCardDraft.cards.length, 2, 'IRON_DRAFT narrows draft pool to 2 cards');
    assert.equal(sim.draftRerollsLeft, 0, 'IRON_DRAFT disables draft rerolls');
    sim.pickDraftCard(0);

    // Complete final boss (stage 5 / index 4) under Heat 4 -> saves bossRushBestHeat
    sim.gameState = 'PLAYING';
    sim.roundFreeze = 0;
    sim.bossRushIndex = 4;
    sim.blueScore = sim.getEffectiveWinScore() - 1;
    sim.redGun.alive = true;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.damageOrKillGun(sim.redGun, true, 'DIRECT', 10, false, 'PISTOL');
    advanceToGameOver(sim);
    assert.equal(sim.careerStats.bossRushBestHeat, 4);
    assert.equal(sim.lastMatchSummary.bossRushHeatLevel, 4);
});

test('Faz 51: Pilot Titles, Rank-Up detection, MATCH_FINISHER event & Combat Analytics', () => {
    assert.equal(Object.keys(PILOT_TITLES).length, 8);
    assert.equal(isTitleUnlocked('ROOKIE_PILOT', [], {}), true);
    assert.equal(isTitleUnlocked('ARENA_LEGEND', [], {}), false);
    assert.equal(isTitleUnlocked('ARENA_LEGEND', ['ARCADE_CHAMP'], {}), true);
    assert.ok(localizePilotTitle(PILOT_TITLES.APEX_PRIME, 'en').name.length > 0);
    assert.ok(uiStr('rankUpHeadline', 'tr').length > 0);

    // Persistence roundtrip for selectedTitle, bossRushBestHeat, tournamentCupsWon, dailyLog
    const mem = new Map();
    const storage = {
        getItem: (k) => mem.get(k) ?? null,
        setItem: (k, v) => mem.set(k, v)
    };
    const st = createDefaultState();
    st.achievements = ['ARCADE_CHAMP'];
    st.selectedTitle = 'ARENA_LEGEND';
    st.careerStats.bossRushBestHeat = 3;
    st.careerStats.tournamentCupsWon = 2;
    st.careerStats.dailyLog = { '2026-11-24': { bestMs: 32000, medal: 'GOLD' } };
    st.careerStats.weaponKills = { PISTOL: 14, RAILGUN: 28, SAW: 5 };
    savePersistedState(storage, st);
    const loaded = loadPersistedState(storage);
    assert.equal(loaded.selectedTitle, 'ARENA_LEGEND');
    assert.equal(loaded.careerStats.bossRushBestHeat, 3);
    assert.equal(loaded.careerStats.tournamentCupsWon, 2);
    assert.equal(loaded.careerStats.dailyLog['2026-11-24'].medal, 'GOLD');

    // Combat analytics
    const analytics = computeCombatAnalytics(loaded.careerStats, [
        { mode: 'AI', arena: 'CHRONO', blueWon: true, blueScore: 5, redScore: 2 },
        { mode: 'SURVIVAL', arena: 'CYBER', blueWon: false, survivalWave: 4, blueScore: 3, redScore: 0 }
    ]);
    assert.equal(analytics.topWeapons[0].id, 'RAILGUN');
    assert.equal(analytics.topWeapons[0].tier, 'gold');
    assert.equal(analytics.recentWinRatePct, 100);
    assert.equal(analytics.dailyMedal, 'GOLD');

    // MATCH_FINISHER event & RANK_UP promotion detection
    const sim = new GameSimulation({
        rng: makeSeededRng(5181),
        config: { mode: 'AI', arena: 'CHRONO', weaponMode: 'PISTOL', winScore: 2, ruleMode: 'CLASSIC' }
    });
    sim.careerStats.aiWins = 4; // 16 XP (just under 20 XP tier 1 threshold!)
    const preRank = computeCareerRank(sim.careerStats, sim.achievements);
    assert.equal(preRank.tierIndex, 0);
    sim.startFromReady();
    sim.consumeEvents();
    sim.blueScore = 1;
    sim.redGun.spawnProtectTimer = 0;
    sim.redGun.hasShield = false;
    sim.damageOrKillGun(sim.redGun, true, 'DIRECT', 10, false, 'PISTOL');
    const evs = [...sim.consumeEvents(), ...advanceToGameOver(sim)];
    assert.ok(evs.some(e => e.type === 'MATCH_FINISHER'), 'Match-winning blow emits MATCH_FINISHER event');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'MATCH_FINISHER'), 'Match-winning blow emits MATCH_FINISHER SFX');
    assert.equal(sim.lastMatchSummary.rankProgress?.promoted, true, 'Crossing XP threshold flags rankProgress.promoted');
    assert.ok(evs.some(e => e.type === 'SFX' && e.name === 'RANK_UP'), 'Rank promotion emits RANK_UP SFX');
});

test('Faz 51: ReplayRecorder Play of the Match dual-clip scoring & SoundEngine 9-motif / new SFX synthesis', () => {
    const rec = new ReplayRecorder(20);
    const sim = new GameSimulation({
        rng: makeSeededRng(5191),
        config: { mode: 'AI', arena: 'CHRONO', weaponMode: 'PISTOL' }
    });
    sim.startFromReady();
    for (let i = 0; i < 16; i++) {
        rec.record(sim, { events: i === 10 ? [{ type: 'MATCH_FINISHER', x: 640, y: 360, killerIsBlue: true }] : [] });
    }
    assert.equal(rec.archiveRoundCandidate({ round: 1, tags: ['RICOCHET', 'AIR', 'CRIT'] }), true);
    assert.equal(rec.hasBestHighlight(), true);
    assert.equal(rec.getBestHighlightMeta().round, 1);

    // Lower-scoring round does NOT overwrite higher-scoring Play of the Match
    rec.clear();
    for (let i = 0; i < 14; i++) rec.record(sim, { events: [] });
    assert.equal(rec.archiveRoundCandidate({ round: 2, tags: [] }), false);
    assert.equal(rec.getBestHighlightMeta().round, 1);

    // Dual-clip playback switches cleanly between LAST and BEST
    assert.equal(rec.startPlayback(() => {}, { clip: 'BEST' }), true);
    assert.equal(rec.activeClip, 'BEST');
    const view = rec.toRenderView();
    assert.equal(typeof view.getArenaSurgeState, 'function');
    assert.equal(typeof view.getEffectiveCustomRules, 'function');
    assert.equal(view.replayClip, 'BEST');

    // SoundEngine 9-arena motifs & new Faz 51 SFX hooks run cleanly without throwing
    const fakeCtx = makeFakeAudioContext();
    const audio = new SoundEngine();
    audio.ctx = fakeCtx;
    audio.sfxGain = fakeCtx.createGain();
    audio.musicGain = fakeCtx.createGain();
    audio.sfxEnabled = true;
    audio.musicEnabled = true;

    for (const arenaId of Object.keys(ARENAS)) {
        audio.scheduleBeatStep(2, 1.0, false, false, false, arenaId, 1, true);
        audio.playArenaSurge(arenaId);
    }
    audio.scheduleAmbientMenuStep(0, 1.0);
    audio.scheduleAmbientMenuStep(6, 1.5);
    audio.handleEvents([
        { type: 'SFX', name: 'SHOT', weaponId: 'RAILGUN', isCrit: true },
        { type: 'SFX', name: 'SHOT', weaponId: 'ROCKET', isCrit: true },
        { type: 'SFX', name: 'SHOT', weaponId: 'SHOTGUN', isCrit: true },
        { type: 'SFX', name: 'SHOT', weaponId: 'SAW', isCrit: true },
        { type: 'SFX', name: 'SHOT', weaponId: 'PISTOL', isCrit: true },
        { type: 'SFX', name: 'CHRONO_TICK', overclocked: false },
        { type: 'SFX', name: 'CHRONO_TICK', overclocked: true },
        { type: 'SFX', name: 'RANK_UP' },
        { type: 'SFX', name: 'MATCH_FINISHER', killerIsBlue: true },
        { type: 'SFX', name: 'ARENA_SURGE', arenaId: 'CHRONO' }
    ]);
    assert.ok(fakeCtx._nodes.length > 40, 'SoundEngine synthesized oscillators/buffers across all 9 motifs and Faz 51 SFX');
});
