import { GameSimulation } from '../src/core/simulation.mjs';
import {
    FIXED_DT_MS,
    OVERDRIVE_CARDS,
    SURVIVAL_ARENAS,
    WEAPONS,
    WEAPON_KEYS
} from '../src/core/constants.mjs';
import { decideAiAction, decideAiHold, inferAiPersonality, pickAiCard } from '../src/core/ai.mjs';

function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function createNoopStorage() {
    const store = new Map();
    return {
        getItem(k) { return store.has(k) ? store.get(k) : null; },
        setItem(k, v) { store.set(k, String(v)); },
        removeItem(k) { store.delete(k); }
    };
}

function stepSymmetricBlueAi(sim) {
    if (sim.gameState !== 'PLAYING' || sim.hitStopTimer > 0 || sim.roundFreeze > 0) return;
    const bounds = sim.getArenaBounds();
    const gravity = sim.getArenaGravity();
    const effectiveMutator = sim.getEffectiveMutator();
    const personality = inferAiPersonality({
        arena: sim.getEffectiveArena(),
        mutatorId: effectiveMutator,
        weaponId: sim.blueGun.weapon.id,
        blueScore: sim.redScore,
        redScore: sim.blueScore
    });
    const shouldHoldBlue = decideAiHold({
        gun: sim.blueGun,
        target: sim.redGun,
        bullets: sim.bullets,
        arenaZones: sim.arenaZones,
        bounds,
        simTimeMs: sim.simTimeMs,
        difficulty: sim.getEffectiveDifficulty(),
        mutatorId: effectiveMutator
    });
    sim.setHoldInput(true, shouldHoldBlue, true);
    const shouldShoot = decideAiAction({
        gun: sim.blueGun,
        target: sim.redGun,
        bullets: sim.bullets,
        supplyCrates: sim.supplyCrates,
        arenaObstacles: sim.arenaObstacles,
        arenaZones: sim.arenaZones,
        bounds,
        gravity,
        simTimeMs: sim.simTimeMs,
        difficulty: sim.getEffectiveDifficulty(),
        mutatorId: effectiveMutator,
        roundElapsedMs: sim.roundElapsedMs,
        personality,
        rng: sim.rng,
        allowBlue: true
    });
    if (shouldShoot) sim.shootGun(true);
}

function runHeadlessMatch(sim, { wBlue, wRed, arena, ruleMode, winScore, mutator = 'NONE', maxFrames = 3600, draftMode = 'random' }) {
    sim.config.mode = 'AI';
    sim.config.ruleMode = ruleMode;
    sim.config.aiDifficulty = 'SMART';
    sim.config.mutator = mutator;
    sim.config.arena = arena;
    sim.config.winScore = winScore;
    sim.config.weaponMode = ruleMode === 'CARDS' ? 'MIRROR' : 'PISTOL';

    sim.restartMatch(true);
    if (wBlue && wRed) {
        sim.blueGun.assignWeapon(wBlue, mutator);
        sim.redGun.assignWeapon(wRed, mutator);
        sim.blueGun.vx = sim.blueGun.facing * sim.blueGun.weapon.cruiseVx * sim.blueGun.mods.cruiseMult;
        sim.redGun.vx = sim.redGun.facing * sim.redGun.weapon.cruiseVx * sim.redGun.mods.cruiseMult;
    }

    let frames = 0;
    let totalDurationMs = 0;
    let suddenDeathTriggered = false;
    sim.events.length = 0;

    while (sim.gameState !== 'GAMEOVER' && frames < maxFrames) {
        if (sim.gameState === 'CARD_DRAFT' && sim.pendingCardDraft?.cards?.length) {
            const draftCards = sim.pendingCardDraft.cards;
            let idx = 0;
            if (draftMode === 'ai') {
                const picked = pickAiCard(draftCards, sim.blueGun.cards, inferAiPersonality({
                    arena: sim.getEffectiveArena(),
                    mutatorId: sim.getEffectiveMutator(),
                    weaponId: sim.blueGun.weapon.id,
                    blueScore: sim.redScore,
                    redScore: sim.blueScore
                }));
                idx = Math.max(0, draftCards.findIndex(c => c.id === picked?.id));
            } else if (draftMode === 'mirror') {
                idx = 0;
            } else {
                idx = Math.floor(sim.rng() * draftCards.length);
            }
            sim.pickDraftCard(idx);
        } else {
            stepSymmetricBlueAi(sim);
            sim.stepFixed(FIXED_DT_MS);
            if (sim.roundElapsedMs >= 20000) suddenDeathTriggered = true;
            if (sim.gameState === 'PLAYING') {
                totalDurationMs += FIXED_DT_MS;
            }
        }
        sim.events.length = 0;
        frames++;
    }

    const winner =
        sim.blueScore > sim.redScore ? 'BLUE' :
        sim.redScore > sim.blueScore ? 'RED' : 'DRAW';

    return {
        winner,
        frames,
        durationMs: totalDurationMs,
        suddenDeathTriggered,
        blueCards: [...sim.blueGun.cards],
        redCards: [...sim.redGun.cards]
    };
}

function main() {
    const args = process.argv.slice(2);
    const totalArg = args.find(a => a.startsWith('--matches='));
    const seedArg = args.find(a => a.startsWith('--seed='));
    const draftArg = args.find(a => a.startsWith('--draft='));
    const totalMatches = totalArg ? Math.max(100, parseInt(totalArg.split('=')[1], 10) || 10000) : 10000;
    const baseSeed = seedArg ? (parseInt(seedArg.split('=')[1], 10) || 20261115) : 20261115;
    const draftModeRaw = draftArg ? draftArg.split('=')[1] : 'random';
    const draftMode = (draftModeRaw === 'ai' || draftModeRaw === 'mirror') ? draftModeRaw : 'random';

    const weaponCount = WEAPON_KEYS.length;
    const pairCount = weaponCount * weaponCount;
    const weaponMatchesTarget = Math.floor((totalMatches * 0.7168) / pairCount) * pairCount;
    const cardMatchesTarget = totalMatches - weaponMatchesTarget;

    const startTime = Date.now();
    const rng = mulberry32(baseSeed);
    const sim = new GameSimulation({ storage: createNoopStorage(), rng, silent: true });

    const weaponStats = {};
    for (const k of WEAPON_KEYS) {
        weaponStats[k] = { plays: 0, wins: 0, losses: 0, draws: 0, mirrorPlays: 0, totalMs: 0, suddenDeaths: 0 };
    }
    const cardStats = {};
    for (const c of OVERDRIVE_CARDS) {
        cardStats[c.id] = { picks: 0, wins: 0, losses: 0, draws: 0 };
    }

    let blueWins = 0;
    let redWins = 0;
    let draws = 0;
    let totalDurationMs = 0;
    let totalSuddenDeaths = 0;

    // 1. Cross-weapon round duels across all weapon pairs & 7 arenas
    let pairIdx = 0;
    for (let m = 0; m < weaponMatchesTarget; m++) {
        const wBlue = WEAPON_KEYS[Math.floor(pairIdx / weaponCount) % weaponCount];
        const wRed = WEAPON_KEYS[pairIdx % weaponCount];
        const arena = SURVIVAL_ARENAS[m % SURVIVAL_ARENAS.length];
        pairIdx++;

        const res = runHeadlessMatch(sim, {
            wBlue,
            wRed,
            arena,
            ruleMode: 'CLASSIC',
            winScore: 1,
            maxFrames: 2400
        });

        totalDurationMs += res.durationMs;
        if (res.suddenDeathTriggered) totalSuddenDeaths++;
        if (res.winner === 'BLUE') blueWins++;
        else if (res.winner === 'RED') redWins++;
        else draws++;

        if (wBlue === wRed) {
            weaponStats[wBlue].mirrorPlays++;
        } else {
            weaponStats[wBlue].plays++;
            weaponStats[wRed].plays++;
            weaponStats[wBlue].totalMs += res.durationMs;
            weaponStats[wRed].totalMs += res.durationMs;
            if (res.suddenDeathTriggered) {
                weaponStats[wBlue].suddenDeaths++;
                weaponStats[wRed].suddenDeaths++;
            }
            if (res.winner === 'BLUE') {
                weaponStats[wBlue].wins++;
                weaponStats[wRed].losses++;
            } else if (res.winner === 'RED') {
                weaponStats[wRed].wins++;
                weaponStats[wBlue].losses++;
            } else {
                weaponStats[wBlue].draws++;
                weaponStats[wRed].draws++;
            }
        }
    }

    // 2. Multi-round CARDS matches (winScore: 3) measuring card impact
    for (let m = 0; m < cardMatchesTarget; m++) {
        const arena = SURVIVAL_ARENAS[m % SURVIVAL_ARENAS.length];
        const res = runHeadlessMatch(sim, {
            wBlue: null,
            wRed: null,
            arena,
            ruleMode: 'CARDS',
            winScore: 3,
            maxFrames: 7200,
            draftMode
        });

        totalDurationMs += res.durationMs;
        if (res.suddenDeathTriggered) totalSuddenDeaths++;
        if (res.winner === 'BLUE') blueWins++;
        else if (res.winner === 'RED') redWins++;
        else draws++;

        for (const cid of res.blueCards) {
            const st = cardStats[cid];
            if (!st) continue;
            st.picks++;
            if (res.winner === 'BLUE') st.wins++;
            else if (res.winner === 'RED') st.losses++;
            else st.draws++;
        }
        for (const cid of res.redCards) {
            const st = cardStats[cid];
            if (!st) continue;
            st.picks++;
            if (res.winner === 'RED') st.wins++;
            else if (res.winner === 'BLUE') st.losses++;
            else st.draws++;
        }
    }

    const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`=== PISTOL WARS HEADLESS BALANCE SIM (${totalMatches} MATCHES, SEED=${baseSeed}, ${elapsedSec}s) ===`);
    console.log(`Scope: ${weaponMatchesTarget} Classic Weapon Duels (FT1, ${pairCount} ordered pairs x ${SURVIVAL_ARENAS.length} arenas) + ${cardMatchesTarget} Card Duels (FT3)`);
    console.log(`Side Symmetry: Blue=${((blueWins / totalMatches) * 100).toFixed(2)}% | Red=${((redWins / totalMatches) * 100).toFixed(2)}% | Draw=${((draws / totalMatches) * 100).toFixed(2)}% | Avg Playtime=${(totalDurationMs / totalMatches / 1000).toFixed(2)}s | SD Rate=${((totalSuddenDeaths / totalMatches) * 100).toFixed(2)}%`);

    console.log('\n--- NON-MIRROR WEAPON WIN RATES ---');
    const weaponRows = WEAPON_KEYS.map(k => {
        const st = weaponStats[k];
        const dec = st.wins + st.losses;
        const wr = dec > 0 ? (st.wins / dec) * 100 : 0;
        const avgS = st.plays > 0 ? st.totalMs / st.plays / 1000 : 0;
        return { id: k, name: WEAPONS[k].name, plays: st.plays, wr, draws: st.draws, avgS };
    }).sort((a, b) => b.wr - a.wr);

    for (const r of weaponRows) {
        const flag = r.wr > 60 ? ' [OUTLIER HIGH]' : (r.wr < 40 ? ' [OUTLIER LOW]' : '');
        console.log(`${r.id.padEnd(8)} | WR=${r.wr.toFixed(2)}% | N=${String(r.plays).padStart(4)} | Draws=${String(r.draws).padStart(3)} | Avg=${r.avgS.toFixed(2)}s${flag}`);
    }

    console.log('\n--- CARD HOLDER WIN RATES (FT3 CATCH-UP DRAFT) ---');
    const cardTotals = Object.values(cardStats).reduce((acc, s) => {
        acc.wins += s.wins;
        acc.dec += s.wins + s.losses;
        return acc;
    }, { wins: 0, dec: 0 });
    const cardBaseline = cardTotals.dec > 0 ? (cardTotals.wins / cardTotals.dec) * 100 : 0;
    const cardRows = Object.entries(cardStats).map(([id, st]) => {
        const dec = st.wins + st.losses;
        const wr = dec > 0 ? (st.wins / dec) * 100 : 0;
        const delta = wr - cardBaseline;
        return { id, picks: st.picks, wr, delta };
    }).sort((a, b) => b.wr - a.wr);

    console.log(`Catch-Up Holder Baseline WR=${cardBaseline.toFixed(2)}% (round-loser draft mechanism)`);
    for (const c of cardRows) {
        const sign = c.delta >= 0 ? '+' : '';
        console.log(`${c.id.padEnd(16)} | WR=${c.wr.toFixed(2)}% (${sign}${c.delta.toFixed(1)}pp vs avg) | Held=${String(c.picks).padStart(4)}`);
    }
}

main();
