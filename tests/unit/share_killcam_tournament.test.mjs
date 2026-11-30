import test from 'node:test';
import assert from 'node:assert/strict';

import {
    VALID_SHARE_MODES,
    createTournamentBracket,
    encodeMatchShareHash,
    getCurrentTournamentMatch,
    parseMatchShareParams,
    recordTournamentMatchResult
} from '../../src/core/modes.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { Bullet } from '../../src/core/entities.mjs';
import { ReplayRecorder } from '../../src/render/replayRecorder.mjs';
import { getModeDescription, localizeModeButton, uiStr } from '../../src/core/i18n.mjs';
import { loadPersistedState, evaluateMatchAchievements } from '../../src/core/persistence.mjs';

test('Shareable URL encoder/decoder roundtrips config, numeric/string seeds, room codes, and PW1 offers safely', () => {
    const hash = encodeMatchShareHash(
        {
            mode: 'TOURNAMENT',
            ruleMode: 'CLASSIC',
            aiDifficulty: 'GOD',
            mutator: 'FAST_SUDDEN',
            weaponMode: 'MAGNUM',
            arena: 'FOUNDRY',
            winScore: 3
        },
        4242,
        { tournamentSize: 4, tournamentPlayersRaw: 'Ali, Veli, Ayse, Can' }
    );
    assert.ok(hash.startsWith('#'), 'Share hash starts with #');

    const parsed = parseMatchShareParams(hash);
    assert.equal(parsed.hasConfigParams, true);
    assert.deepEqual(parsed.configPatch, {
        mode: 'TOURNAMENT',
        ruleMode: 'CLASSIC',
        aiDifficulty: 'GOD',
        mutator: 'FAST_SUDDEN',
        weaponMode: 'MAGNUM',
        p2WeaponMode: 'SAME',
        arena: 'FOUNDRY',
        winScore: 3,
        customRules: {
            gravityScale: 1,
            bulletSpeedScale: 1,
            extraBounces: 0,
            startShield: false
        }
    });
    assert.equal(parsed.matchSeed, 4242);
    assert.equal(parsed.tournamentSize, 4);
    assert.equal(parsed.tournamentPlayersRaw, 'Ali, Veli, Ayse, Can');

    // Invalid params are safely rejected
    const bad = parseMatchShareParams('?mode=HACKED&arena=FAKE&weapon=NUKE&win=999');
    assert.equal(bad.hasConfigParams, false);
    assert.deepEqual(bad.configPatch, {});

    // WebRTC PW1 offer deep-link auto-selects P2P mode and preserves token
    const offerHash = encodeMatchShareHash(
        { mode: 'P2P', ruleMode: 'CARDS', aiDifficulty: 'SMART', mutator: 'NONE', weaponMode: 'DYNAMIC', arena: 'CYBER', winScore: 5 },
        1337,
        { offerCode: 'PW1:eyJ0eXBlIjoib2ZmZXIiLCJzZHAiOiJ2PTBcclxuIn0=' }
    );
    const offerParsed = parseMatchShareParams(offerHash);
    assert.equal(offerParsed.configPatch.mode, 'P2P');
    assert.equal(offerParsed.offerCode, 'PW1:eyJ0eXBlIjoib2ZmZXIiLCJzZHAiOiJ2PTBcclxuIn0=');
    assert.equal(offerParsed.matchSeed, 1337);

    // String seed normalizes deterministically
    const s1 = parseMatchShareParams('#seed=PISTOL99');
    const s2 = parseMatchShareParams('#seed=PISTOL99');
    assert.ok(Number.isInteger(s1.matchSeed) && s1.matchSeed > 0);
    assert.equal(s1.matchSeed, s2.matchSeed);
});

test('Deterministic matchSeed reproduces identical random weapon, roulette mutator, and card draft rolls', () => {
    const cfg = {
        mode: 'AI',
        arena: 'PORTAL_LAB',
        weaponMode: 'DYNAMIC',
        mutator: 'CHAOS_ROULETTE',
        ruleMode: 'CARDS',
        winScore: 5
    };
    const simA = new GameSimulation({ config: cfg, matchSeed: 98765 });
    const simB = new GameSimulation({ config: cfg, matchSeed: 98765 });
    assert.equal(simA.activeMatchSeed, 98765);
    assert.equal(simA.blueGun.weapon.id, simB.blueGun.weapon.id);
    assert.equal(simA.redGun.weapon.id, simB.redGun.weapon.id);
    assert.equal(simA.currentRoundMutator, simB.currentRoundMutator);

    // Trigger card draft on both and confirm identical 3 offered cards
    simA.startFromReady();
    simB.startFromReady();
    simA.lastRoundWinner = 'red';
    simB.lastRoundWinner = 'red';
    simA.advanceAfterRoundOver();
    simB.advanceAfterRoundOver();
    assert.deepEqual(
        simA.pendingCardDraft.cards.map(c => c.id),
        simB.pendingCardDraft.cards.map(c => c.id)
    );
});

test('4-player and 8-player tournament brackets advance cleanly through every round to Champion', () => {
    // 4-player bracket
    let b4 = createTournamentBracket('Ali, Veli, Ayse', 4, 'tr');
    assert.deepEqual(b4.players, ['Ali', 'Veli', 'Ayse', 'Oyuncu 4']);
    assert.equal(b4.rounds.length, 2);
    let cur = getCurrentTournamentMatch(b4);
    assert.equal(cur.match.blueName, 'Ali');
    assert.equal(cur.match.redName, 'Veli');

    let step = recordTournamentMatchResult(b4, true, { blueScore: 3, redScore: 1 }); // Ali wins SF1
    b4 = step.bracket;
    assert.equal(step.hasNextMatch, true);
    assert.equal(step.nextMatch.match.blueName, 'Ayse');
    assert.equal(step.nextMatch.match.redName, 'Oyuncu 4');

    step = recordTournamentMatchResult(b4, false, { blueScore: 0, redScore: 3 }); // Oyuncu 4 wins SF2
    b4 = step.bracket;
    assert.equal(step.hasNextMatch, true);
    assert.equal(step.nextMatch.roundIndex, 1);
    assert.equal(step.nextMatch.match.blueName, 'Ali');
    assert.equal(step.nextMatch.match.redName, 'Oyuncu 4');

    step = recordTournamentMatchResult(b4, false, { blueScore: 2, redScore: 3 }); // Oyuncu 4 champion
    b4 = step.bracket;
    assert.equal(step.hasNextMatch, false);
    assert.equal(step.champion, 'Oyuncu 4');
    assert.equal(getCurrentTournamentMatch(b4), null);

    // 8-player bracket: 4 QF + 2 SF + 1 Final = 7 matches
    let b8 = createTournamentBracket('', 8, 'en');
    assert.equal(b8.rounds.length, 3);
    assert.equal(b8.rounds[0].length, 4);
    assert.equal(b8.players[0], 'Player 1');
    assert.equal(b8.players[7], 'Player 8');
    let played = 0;
    while (getCurrentTournamentMatch(b8)) {
        const res = recordTournamentMatchResult(b8, played % 2 === 0, { blueScore: 2, redScore: 1 });
        b8 = res.bracket;
        played++;
    }
    assert.equal(played, 7);
    assert.ok(b8.champion);
});

test('GameSimulation TOURNAMENT mode tracks live fighter names, advances bracket, and isolates career stats', () => {
    const sim = new GameSimulation({
        config: { mode: 'TOURNAMENT', arena: 'CYBER', weaponMode: 'PISTOL', ruleMode: 'CLASSIC', winScore: 2 },
        matchSeed: 555,
        tournamentSize: 4,
        tournamentPlayersRaw: 'Ece, Mert, Deniz, Bora',
        lang: 'tr'
    });
    assert.equal(sim.isLocalTwoPlayerMode(), true);
    let pair = sim.getCurrentTournamentPair();
    assert.equal(pair.blueName, 'Ece');
    assert.equal(pair.redName, 'Mert');
    assert.equal(sim.getRoundStageTitle().includes('Ece vs Mert'), true);

    // Finish Match 1 (Blue / Ece wins 2-0)
    sim.blueScore = 2;
    sim.redScore = 0;
    sim.finishMatch();
    assert.equal(sim.gameState, 'GAMEOVER');
    assert.equal(sim.careerStats.aiWins, 0);
    assert.equal(sim.lastMatchSummary.tournamentSummary.hasNextMatch, true);
    assert.equal(sim.lastMatchSummary.tournamentSummary.completedMatch.winnerName, 'Ece');

    // Advance to Match 2 (Deniz vs Bora)
    assert.equal(sim.advanceTournamentMatch(), true);
    pair = sim.getCurrentTournamentPair();
    assert.equal(pair.blueName, 'Deniz');
    assert.equal(pair.redName, 'Bora');

    // Career achievements are skipped in TOURNAMENT mode
    const achState = { careerStats: sim.careerStats, achievements: [] };
    const newly = evaluateMatchAchievements(achState, { mode: 'TOURNAMENT', blueWon: true, redScore: 0, winScore: 3 });
    assert.deepEqual(newly, []);

    // Sanitized persistence restores TOURNAMENT cleanly
    const mem = {
        data: {},
        getItem(k) { return this.data[k] ?? null; },
        setItem(k, v) { this.data[k] = String(v); }
    };
    mem.setItem('pistol_wars_overdrive_v2', JSON.stringify({ config: { mode: 'TOURNAMENT', winScore: 3 } }));
    const loaded = loadPersistedState(mem);
    assert.equal(loaded.config.mode, 'TOURNAMENT');

    // Bilingual i18n checks
    assert.equal(localizeModeButton('TOURNAMENT', 'TURNUVA', 'en'), 'TOURNAMENT');
    assert.ok(uiStr('btnExportKillcam', 'en').includes('CLIP'));
    assert.ok(uiStr('btnCopyRuleLink', 'tr').includes('LİNK'));
});

test('ReplayRecorder.exportJson serializes killcam snapshots cleanly for download fallback', () => {
    const sim = new GameSimulation({ matchSeed: 321 });
    sim.startFromReady();
    const rec = new ReplayRecorder(20);
    for (let i = 0; i < 8; i++) {
        sim.stepFixed(1000 / 60);
        rec.record(sim);
    }
    assert.equal(rec.hasReplay(), true);
    const parsed = JSON.parse(rec.exportJson({ mode: 'AI', arena: 'CYBER', matchSeed: 321 }));
    assert.equal(parsed.format, 'pistol-wars-killcam-v1');
    assert.equal(parsed.frameCount, 8);
    assert.equal(parsed.meta.matchSeed, 321);
    assert.equal(parsed.frames.length, 8);
});

test('Combat feel telemetry emits FOCUS_SNAP coordinates, RICOCHET bounceCount, and NEAR_MISS SFX/sparks', () => {
    const sim = new GameSimulation({ mode: 'PVP', ruleMode: 'CLASSIC', arena: 'CYBER', weaponMode: 'PISTOL', matchSeed: 777 });
    sim.startFromReady();
    sim.consumeEvents();

    // 1. Focus Snap emits x + y coordinates for expanding gold halo
    sim.setHoldInput(true, true);
    for (let i = 0; i < 32; i++) sim.stepFixed(1000 / 60);
    sim.consumeEvents();
    sim.setHoldInput(true, false);
    const snapEvents = sim.consumeEvents();
    const snapSfx = snapEvents.find(ev => ev.type === 'SFX' && ev.name === 'FOCUS_SNAP');
    assert.ok(snapSfx, 'FOCUS_SNAP SFX event should emit');
    assert.equal(typeof snapSfx.y, 'number');

    // 2. Near-miss bullet graze emits both NEAR_MISS SFX and silver sparks
    sim.bullets = [];
    sim.redGun.vx = 0;
    sim.redGun.vy = 0;
    sim.redGun.spawnProtectTimer = 0;
    const grazeX = sim.redGun.x + sim.redGun.w / 2;
    const grazeY = sim.redGun.y - 24;
    const grazeBullet = new Bullet(grazeX - 10, grazeY, 20, 0, true, sim.blueGun.weapon, { bounces: 1 });
    sim.bullets.push(grazeBullet);
    sim.stepFixed(1000 / 60);
    const grazeEvents = sim.consumeEvents();
    assert.ok(grazeEvents.some(ev => ev.type === 'SFX' && ev.name === 'NEAR_MISS'), 'NEAR_MISS SFX should emit on close graze');
    assert.ok(grazeEvents.some(ev => ev.type === 'SPARKS' && ev.color === '#e2e8f0'), 'NEAR_MISS sparks should emit');

    // 3. Wall ricochet emits bounceCount >= 1
    const bounds = sim.getArenaBounds();
    const wallBullet = new Bullet(bounds.left + 8, 260, -20, 0, true, sim.blueGun.weapon, { bounces: 2 });
    sim.bullets.push(wallBullet);
    sim.stepFixed(1000 / 60);
    const ricEvents = sim.consumeEvents();
    const ricSfx = ricEvents.find(ev => ev.type === 'SFX' && ev.name === 'RICOCHET');
    assert.ok(ricSfx && ricSfx.bounceCount >= 1, 'RICOCHET SFX should carry bounceCount');
});

test('Menu summary descriptions and bilingual i18n labels cover every game mode cleanly', () => {
    for (const mode of VALID_SHARE_MODES) {
        const trDesc = getModeDescription(mode, 'tr');
        const enDesc = getModeDescription(mode, 'en');
        assert.ok(typeof trDesc === 'string' && trDesc.length >= 20, `Missing TR mode description for ${mode}`);
        assert.ok(typeof enDesc === 'string' && enDesc.length >= 20, `Missing EN mode description for ${mode}`);
        assert.notEqual(trDesc, enDesc, `Expected distinct TR/EN descriptions for ${mode}`);
    }
    for (const key of ['sectionQuickLaunch', 'customRulesTitle', 'summaryLockedTag', 'ptsWord', 'wavesWord']) {
        assert.ok(uiStr(key, 'tr').length > 0, `Missing TR key ${key}`);
        assert.ok(uiStr(key, 'en').length > 0, `Missing EN key ${key}`);
    }
});
