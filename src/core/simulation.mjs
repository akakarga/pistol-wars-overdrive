import {
    ARCADE_STAGES,
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    ARENAS,
    BOSS_RUSH_HEAT_MODS,
    CHAOS_ROULETTE_POOL,
    CRATE_POWER_WEAPONS,
    DEFAULT_CONFIG,
    DEFAULT_CUSTOM_RULES,
    FIXED_DT_MS,
    MUTATORS,
    OVERDRIVE_CARDS,
    SUDDEN_DEATH_MAX_INSET,
    SUDDEN_DEATH_RAMP_MS,
    SUDDEN_DEATH_START_MS,
    SURVIVAL_ARENAS,
    TRIAL_STAGES,
    WEAPONS,
    WEAPON_KEYS,
    WEAPON_LADDER_ORDER,
    WORLD_W
} from './constants.mjs';
import { clampValue, raycastArena, segmentDistSq, segmentHitsRect, traceMultiBounceRay } from './geometry.mjs';
import { Bullet, Gun, SupplyCrate, createArenaLayout, createArenaZones } from './entities.mjs';
import { decideAiAction, decideAiHold, drawRandomCards, drawVictoryDraftCards, inferAiPersonality, pickAiCard } from './ai.mjs';
import { computeCareerRank, evaluateMatchAchievements } from './persistence.mjs';
import {
    BOSS_RUSH_STAGES,
    buildDailyChallengeStages,
    buildSurvivalEnemyCards,
    computeDailyMedalTargets,
    computeNextDailyStreak,
    createSeededPrng,
    createTournamentBracket,
    evaluateDailyMedal,
    getCurrentTournamentMatch,
    getLocalDateKey,
    getTournamentRoundLabel,
    normalizeSeedValue,
    recordTournamentMatchResult,
    resolveModeSnapshot
} from './modes.mjs';
import {
    localizeArcadeStage,
    localizeCard,
    localizeMutator,
    localizeTrial,
    localizeWeaponName,
    uiStr
} from './i18n.mjs';

export class GameSimulation {
    constructor(options = {}) {
        this._externalRng = typeof options.rng === 'function' ? options.rng : null;
        this.silentMode = Boolean(options.silent);
        this.pinnedMatchSeed = normalizeSeedValue(options.matchSeed);
        this.activeMatchSeed = this.pinnedMatchSeed || (Math.floor(Math.random() * 2147483646) + 1);
        this.rng = this._externalRng || createSeededPrng(this.activeMatchSeed);
        this.onPersist = this.silentMode ? (() => {}) : (options.onPersist || (() => {}));
        this.careerStats = options.careerStats || {
            matches: 0,
            aiWins: 0,
            currentAiStreak: 0,
            bestAiStreak: 0,
            totalParries: 0,
            totalKills: 0,
            totalShots: 0,
            totalRicochetKills: 0,
            totalAirKills: 0,
            totalFastReloads: 0,
            arcadeClears: 0,
            arcadeBestStage: 0,
            bestSurvivalWave: 0,
            completedTrials: [],
            dailyClears: 0,
            dailyStreak: 0,
            lastDailyDate: '',
            dailyBestMs: 0,
            dailyLog: {},
            bossRushClears: 0,
            bossRushBestMs: 0,
            bossRushBestHeat: 0,
            bossRushHeatBestMs: {},
            tournamentCupsWon: 0,
            weaponKills: {}
        };
        if (!Array.isArray(this.careerStats.completedTrials)) {
            this.careerStats.completedTrials = [];
        }
        if (!this.careerStats.weaponKills || typeof this.careerStats.weaponKills !== 'object') {
            this.careerStats.weaponKills = {};
        }
        if (!this.careerStats.dailyLog || typeof this.careerStats.dailyLog !== 'object') {
            this.careerStats.dailyLog = {};
        }
        if (!this.careerStats.bossRushHeatBestMs || typeof this.careerStats.bossRushHeatBestMs !== 'object') {
            this.careerStats.bossRushHeatBestMs = {};
        }
        this.achievements = options.achievements || [];
        this.matchHistory = Array.isArray(options.matchHistory) ? options.matchHistory : [];
        this.config = {
            ...DEFAULT_CONFIG,
            ...(options.config || {}),
            customRules: { ...DEFAULT_CUSTOM_RULES, ...(options.config?.customRules || {}) }
        };
        this.lang = options.lang === 'en' ? 'en' : 'tr';
        this.maxDeficit = { blue: 0, red: 0 };
        this.comebackAnnounced = { blue: false, red: false };
        this.roundBestParryCombo = 0;
        this.roundMaxDeflectRally = 0;
        this.arenaSurgeTriggered = false;
        this.arenaSurgeElapsedMs = 0;
        this.arenaSurgeColor = '#38bdf8';
        this._historyPushedThisMatch = false;

        this.gameState = 'READY';
        this.stateBeforeMenu = 'READY';
        this.arcadeStageIndex = 0;
        this.trialIndex = 0;
        this.dailyDateKey = options.dailyDateKey || getLocalDateKey();
        this.dailyStages = buildDailyChallengeStages(this.dailyDateKey);
        this.dailyStageIndex = 0;
        this.dailyTotalElapsedMs = 0;
        this.bossRushIndex = 0;
        this.bossRushTotalElapsedMs = 0;
        this.bossRushHeatMods = Array.isArray(options.bossRushHeatMods)
            ? options.bossRushHeatMods.filter(id => BOSS_RUSH_HEAT_MODS.some(m => m.id === id))
            : [];
        this.stageStartBlueCards = [];
        this.tournamentSize = options.tournamentSize === 8 ? 8 : 4;
        this.tournamentPlayersRaw = typeof options.tournamentPlayersRaw === 'string' ? options.tournamentPlayersRaw : '';
        this.tournamentCupFormat = ['COUCH_2P', 'SOLO_CUP', 'MIXED'].includes(options.tournamentCupFormat)
            ? options.tournamentCupFormat
            : 'COUCH_2P';
        this.tournamentBracket = null;
        this.survivalWave = 1;
        this.survivalLives = 3;
        this.survivalReviveUsed = false;
        this.survivalMutator = null;
        this.survivalWaveArchetype = null;
        this.trainingDummyActive = false;
        this.trainingDummyMode = 'OFF';
        this.trainingDummyWeapon = 'PISTOL';
        this.trainingDummyShield = false;
        this.trainingContinuousMode = false;
        this.trainingRespawnTimerMs = 0;
        this.trainingManualWeapon = null;
        this.netTargetSnapshot = null;
        this.lastNetSeq = -1;
        this.blueScore = 0;
        this.redScore = 0;
        this.currentRound = 1;
        this.lastRoundWinner = null; // 'blue' | 'red'
        this.pendingCardDraft = null;

        this.blueGun = new Gun(true);
        this.redGun = new Gun(false);
        this.bullets = [];
        this.supplyCrates = [];
        this.arenaObstacles = [];
        this.arenaZones = [];
        this.events = [];

        this.currentRoundMutator = null;
        this.draftRerollsBySide = { blue: 1, red: 1 };
        this.trainingFastCooldown = false;
        this.sessionSetScore = { blue: 0, red: 0 };
        this.shotBufferMs = { blue: 0, red: 0 };
        this.lastDryFireAtMs = { blue: -1e9, red: -1e9 };
        this.nextShotGroupId = 1;
        this.nextBulletId = 1;

        this.crateSpawnTimer = 280;
        this.roundEndCountdownMs = 0;
        this.roundElapsedMs = 0;
        this.simTimeMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.suddenDeathLastTick = 3;
        this.timeScale = 1.0;
        this.slowMoTimer = 0;
        this.hitStopTimer = 0;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.bossPhaseTriggered = false;
        this.pendingObstacleRespawns = [];
        this.matchElapsedMs = 0;

        this.matchStats = this.createEmptyMatchStats();
        this.trainingTelemetry = this.createEmptyTrainingTelemetry();
        this.lastMatchSummary = null;
        this.restartMatch(false);
    }

    createEmptyTrainingTelemetry() {
        return {
            shots: 0,
            hits: 0,
            trickShots: 0,
            parries: 0,
            fastReloads: 0,
            lastSpeedPx: 0
        };
    }

    createEmptyMatchStats() {
        return {
            shotsFired: { blue: 0, red: 0 },
            killsByBlue: 0,
            bulletParries: 0,
            bestParryCombo: 0,
            nearMisses: { blue: 0, red: 0 },
            cratesCollected: { blue: 0, red: 0 },
            fastReloads: { blue: 0, red: 0 },
            ricochetKills: { blue: 0, red: 0 },
            airKills: { blue: 0, red: 0 },
            styleReloads: { blue: 0, red: 0 },
            shieldsBroken: { blue: 0, red: 0 },
            cratesDestroyed: 0,
            selfHits: { blue: 0, red: 0 },
            ricochetKillByBlue: false,
            heavyArsenalRoundWinByBlue: false,
            barrelKillByBlue: false,
            barrelDetonations: 0,
            capacitorOverloads: 0,
            weaponKillsByBlue: {}
        };
    }

    consumeEvents() {
        if (this.events.length === 0) return [];
        const out = this.events;
        this.events = [];
        this._recordedEventCursor = 0;
        return out;
    }

    emit(event) {
        this.events.push(event);
    }

    setLanguage(lang) {
        this.lang = lang === 'en' ? 'en' : 'tr';
        this.emit({ type: 'HUD_DIRTY' });
    }

    getModeInfo() {
        return resolveModeSnapshot({
            config: this.config,
            arcadeStageIndex: this.arcadeStageIndex,
            trialIndex: this.trialIndex,
            dailyStageIndex: this.dailyStageIndex,
            dailyStages: this.dailyStages,
            bossRushIndex: this.bossRushIndex,
            survivalWave: this.survivalWave,
            trainingManualWeapon: this.trainingManualWeapon
        });
    }

    getCurrentTrial() {
        if (this.config.mode !== 'TRIALS') return null;
        return TRIAL_STAGES[this.trialIndex] || TRIAL_STAGES[0];
    }

    getCurrentDailyStage() {
        if (this.config.mode !== 'DAILY') return null;
        return this.dailyStages[this.dailyStageIndex] || this.dailyStages[0];
    }

    get draftRerollsLeft() {
        const side = this.pendingCardDraft?.recipientSide === 'red' ? 'red' : 'blue';
        return this.draftRerollsBySide[side] ?? 0;
    }

    set draftRerollsLeft(val) {
        if (typeof val === 'number' && Number.isFinite(val)) {
            this.draftRerollsBySide = { blue: val, red: val };
        } else if (val && typeof val === 'object') {
            this.draftRerollsBySide = {
                blue: Number.isFinite(val.blue) ? val.blue : 1,
                red: Number.isFinite(val.red) ? val.red : 1
            };
        }
    }

    getCurrentBossRushStage() {
        if (this.config.mode !== 'BOSS_RUSH') return null;
        return BOSS_RUSH_STAGES[this.bossRushIndex] || BOSS_RUSH_STAGES[0];
    }

    hasBossHeatMod(modId) {
        return this.config.mode === 'BOSS_RUSH'
            && Array.isArray(this.bossRushHeatMods)
            && this.bossRushHeatMods.includes(modId);
    }

    getBossHeatLevel() {
        if (this.config.mode !== 'BOSS_RUSH' || !Array.isArray(this.bossRushHeatMods)) return 0;
        return this.bossRushHeatMods.length;
    }

    canGunGainShield(gun) {
        if (!gun) return false;
        if (gun.isBlue && this.hasBossHeatMod('NO_SHIELD')) return false;
        return true;
    }

    getArenaSurgeState() {
        if (this.config.mode === 'TRAINING') {
            return { enabled: false, triggered: false, remainingMs: 0, surgeAtMs: 12000, elapsedMs: 0, color: this.arenaSurgeColor || '#38bdf8' };
        }
        const fastTiming = this.getEffectiveMutator() === 'FAST_SUDDEN' || this.hasBossHeatMod('FAST_SURGE');
        const surgeAtMs = fastTiming ? 6000 : 12000;
        const remainingMs = this.arenaSurgeTriggered ? 0 : Math.max(0, surgeAtMs - this.roundElapsedMs);
        return {
            enabled: true,
            triggered: Boolean(this.arenaSurgeTriggered),
            remainingMs,
            surgeAtMs,
            elapsedMs: this.arenaSurgeElapsedMs || 0,
            color: this.arenaSurgeColor || '#38bdf8'
        };
    }

    getCurrentTournamentPair() {
        if (this.config.mode !== 'TOURNAMENT' || !this.tournamentBracket) return null;
        const cur = getCurrentTournamentMatch(this.tournamentBracket);
        if (!cur) return null;
        const rLabel = getTournamentRoundLabel(cur.roundIndex, cur.roundTotal, this.lang);
        const rawBlueIsBot = Boolean(cur.match.blueIsBot);
        const rawRedIsBot = Boolean(cur.match.redIsBot);
        // When a single human faces a bot on the lower bracket slot, map the human onto blueGun so controls stay on Blue
        const swappedForHuman = rawBlueIsBot && !rawRedIsBot;
        const blueName = swappedForHuman
            ? (cur.match.redName || uiStr('bluePlayerName', this.lang))
            : (cur.match.blueName || uiStr('bluePlayerName', this.lang));
        const redName = swappedForHuman
            ? (cur.match.blueName || uiStr('redPlayerName', this.lang))
            : (cur.match.redName || uiStr('redPlayerName', this.lang));
        const blueIsBot = swappedForHuman ? rawRedIsBot : rawBlueIsBot;
        const redIsBot = swappedForHuman ? rawBlueIsBot : rawRedIsBot;
        const botDiff = swappedForHuman
            ? (cur.match.blueBotDiff || 'SMART')
            : (cur.match.redBotDiff || 'SMART');
        return {
            ...cur,
            roundLabel: rLabel,
            blueName,
            redName,
            blueIsBot,
            redIsBot,
            swappedForHuman,
            botDiff,
            isHumanVsBot: !blueIsBot && redIsBot,
            isCpuVsCpu: blueIsBot && redIsBot
        };
    }

    isLocalTwoPlayerMode() {
        if (this.config.mode === 'PVP') return true;
        if (this.config.mode === 'TOURNAMENT') {
            const pair = this.getCurrentTournamentPair();
            if (pair && (pair.isHumanVsBot || pair.isCpuVsCpu)) return false;
            return true;
        }
        return false;
    }

    simulateBotBracketMatch(curNode) {
        const match = curNode?.match;
        if (!match) {
            return { blueWon: true, blueScore: 3, redScore: 0, mvpWeapon: 'PISTOL' };
        }
        const seedBase = ((this.activeMatchSeed || 1337) + (curNode.matchNumberOverall || 1) * 7919) >>> 0;
        const subSim = new GameSimulation({
            silent: true,
            lang: this.lang,
            matchSeed: seedBase || 1337,
            config: {
                ...this.config,
                mode: 'AI',
                winScore: this.config.winScore || 3,
                arena: this.config.arena || 'CYBER',
                mutator: this.config.mutator || 'NONE',
                ruleMode: this.config.ruleMode || 'CARDS',
                weaponMode: this.config.weaponMode || 'DYNAMIC',
                p2WeaponMode: this.config.p2WeaponMode || 'SAME',
                aiDifficulty: match.redBotDiff || 'SMART',
                customRules: { ...this.getEffectiveCustomRules() }
            }
        });
        const blueDiff = match.blueBotDiff || 'SMART';
        const redDiff = match.redBotDiff || 'SMART';
        subSim.restartMatch(true, { matchSeed: seedBase || 1337 });

        const maxSteps = 18000;
        for (let step = 0; step < maxSteps && subSim.gameState !== 'GAMEOVER'; step++) {
            if (subSim.gameState === 'CARD_DRAFT' && subSim.pendingCardDraft) {
                const draft = subSim.pendingCardDraft;
                const isBlueDraft = draft.recipientSide === 'blue';
                const recGun = isBlueDraft ? subSim.blueGun : subSim.redGun;
                const foeGun = isBlueDraft ? subSim.redGun : subSim.blueGun;
                const pers = inferAiPersonality({
                    arena: subSim.getEffectiveArena(),
                    mutatorId: subSim.getEffectiveMutator(),
                    weaponId: recGun.weapon.id,
                    blueScore: subSim.blueScore,
                    redScore: subSim.redScore,
                    mode: 'AI'
                });
                const pick = pickAiCard(draft.cards, recGun.cards, pers, {
                    hasShieldBuild: Boolean(foeGun.hasShield || foeGun.cards.includes('AEGIS_CORE') || foeGun.cards.includes('VAMPIRIC_SHIELD'))
                });
                const pickIdx = Math.max(0, draft.cards.findIndex(c => c && pick && c.id === pick.id));
                subSim.pickDraftCard(pickIdx);
            } else if (subSim.gameState === 'PLAYING') {
                const bounds = subSim.getArenaBounds();
                const gravity = subSim.getArenaGravity();
                const effMut = subSim.getEffectiveMutator();
                const blueHold = decideAiHold({
                    gun: subSim.blueGun,
                    target: subSim.redGun,
                    bullets: subSim.bullets,
                    arenaZones: subSim.arenaZones,
                    bounds,
                    simTimeMs: subSim.simTimeMs,
                    difficulty: blueDiff,
                    mutatorId: effMut
                });
                subSim.setHoldInput(true, blueHold, true);
                const bluePers = inferAiPersonality({
                    arena: subSim.getEffectiveArena(),
                    mutatorId: effMut,
                    weaponId: subSim.blueGun.weapon.id,
                    blueScore: subSim.redScore,
                    redScore: subSim.blueScore,
                    mode: 'AI'
                });
                if (decideAiAction({
                    gun: subSim.blueGun,
                    target: subSim.redGun,
                    bullets: subSim.bullets,
                    supplyCrates: subSim.supplyCrates,
                    arenaObstacles: subSim.arenaObstacles,
                    arenaZones: subSim.arenaZones,
                    bounds,
                    gravity,
                    simTimeMs: subSim.simTimeMs,
                    difficulty: blueDiff,
                    mutatorId: effMut,
                    roundElapsedMs: subSim.roundElapsedMs,
                    personality: bluePers,
                    rng: subSim.rng,
                    allowBlue: true,
                    customRules: subSim.getEffectiveCustomRules()
                })) {
                    subSim.shootGun(true);
                }
                subSim.config.aiDifficulty = redDiff;
            }
            subSim.stepFixed(FIXED_DT_MS);
            if (subSim.events.length > 64) subSim.events.length = 0;
        }
        const winTarget = subSim.getEffectiveWinScore();
        let blueWon;
        if (subSim.blueScore !== subSim.redScore) {
            blueWon = subSim.blueScore > subSim.redScore;
        } else {
            blueWon = subSim.rng() >= 0.5;
        }
        const blueScore = blueWon ? Math.max(winTarget, subSim.blueScore) : Math.min(winTarget - 1, subSim.blueScore);
        const redScore = !blueWon ? Math.max(winTarget, subSim.redScore) : Math.min(winTarget - 1, subSim.redScore);
        const mvpWeapon = blueWon ? subSim.blueGun.weapon.id : subSim.redGun.weapon.id;
        return { blueWon, blueScore, redScore, mvpWeapon };
    }

    autoResolveCpuTournamentMatches() {
        const simulatedMatches = [];
        if (this.config.mode !== 'TOURNAMENT' || !this.tournamentBracket) return simulatedMatches;
        let guard = 0;
        while (guard < 16 && this.tournamentBracket && !this.tournamentBracket.champion) {
            const cur = getCurrentTournamentMatch(this.tournamentBracket);
            if (!cur || !cur.match.blueIsBot || !cur.match.redIsBot) break;
            const res = this.simulateBotBracketMatch(cur);
            const rec = recordTournamentMatchResult(this.tournamentBracket, res.blueWon, {
                blueScore: res.blueScore,
                redScore: res.redScore,
                simulated: true,
                mvpWeapon: res.mvpWeapon
            });
            this.tournamentBracket = rec.bracket;
            simulatedMatches.push({
                ...rec.completedMatch,
                roundLabel: getTournamentRoundLabel(cur.roundIndex, cur.roundTotal, this.lang)
            });
            guard++;
        }
        return simulatedMatches;
    }

    setMatchSeed(seedInput) {
        this.pinnedMatchSeed = normalizeSeedValue(seedInput);
        if (this.pinnedMatchSeed) {
            this.activeMatchSeed = this.pinnedMatchSeed;
            if (!this._externalRng) {
                this.rng = createSeededPrng(this.activeMatchSeed);
            }
        }
        return this.pinnedMatchSeed;
    }

    getBaseMutator() {
        if (this.config.mode === 'SURVIVAL' && this.survivalWave >= 6) {
            return this.survivalMutator || 'NONE';
        }
        return this.getModeInfo().mutator;
    }

    getEffectiveMutator() {
        const base = this.getBaseMutator();
        if (base === 'CHAOS_ROULETTE') {
            return this.currentRoundMutator || 'NONE';
        }
        return base;
    }

    rollRoundMutator() {
        if (this.getBaseMutator() === 'CHAOS_ROULETTE') {
            const prev = this.currentRoundMutator;
            const pool = (CHAOS_ROULETTE_POOL.length > 1 && prev)
                ? CHAOS_ROULETTE_POOL.filter(m => m !== prev)
                : CHAOS_ROULETTE_POOL;
            this.currentRoundMutator = pool[Math.floor(this.rng() * pool.length)];
        } else {
            this.currentRoundMutator = null;
        }
    }

    getEffectiveArena() {
        return this.getModeInfo().arena;
    }

    getEffectiveWinScore() {
        return this.getModeInfo().winScore;
    }

    getEffectiveDifficulty() {
        if (this.config.mode === 'TOURNAMENT') {
            const pair = this.getCurrentTournamentPair();
            if (pair && pair.isHumanVsBot && pair.botDiff) {
                return pair.botDiff;
            }
        }
        return this.getModeInfo().difficulty;
    }

    getEffectiveWeaponMode() {
        return this.getModeInfo().weaponMode;
    }

    isBossEncounter() {
        return this.getModeInfo().isBoss;
    }

    resolveBossArchetype() {
        if (!this.isBossEncounter()) return '';
        const modeInfo = this.getModeInfo();
        if (modeInfo.stageObj?.bossArchetype) return modeInfo.stageObj.bossArchetype;
        if (this.config.mode === 'BOSS_RUSH') {
            if (this.bossRushIndex === 0) return 'IRON_TURTLE';
            if (this.bossRushIndex === 1) return 'VOLT_PHANTOM';
            if (this.bossRushIndex === 2) return 'OMEGA_AEGIS';
            if (this.bossRushIndex === 3) return 'PRISM_WEAVER';
            return 'CHRONO_WARDEN';
        }
        if (this.config.mode === 'SURVIVAL') {
            const tier = Math.floor(this.survivalWave / 5);
            const cycle = ((tier - 1) % 5 + 5) % 5;
            if (cycle === 0) return 'IRON_TURTLE';
            if (cycle === 1) return 'VOLT_PHANTOM';
            if (cycle === 2) return 'OMEGA_AEGIS';
            if (cycle === 3) return 'PRISM_WEAVER';
            return 'CHRONO_WARDEN';
        }
        return 'OMEGA_AEGIS';
    }

    syncBossState() {
        this.redGun.bossArchetype = this.redGun.isBoss ? this.resolveBossArchetype() : '';
        this.redGun.bossPhase = (this.redGun.isBoss && this.bossPhaseTriggered) ? 2 : 1;
    }

    applySurvivalWaveEnemySetup() {
        const { isBoss, enemyCards, archetypeId, archetypeLabelTr, archetypeLabelEn } = buildSurvivalEnemyCards(this.survivalWave);
        this.survivalWaveArchetype = {
            id: archetypeId || 'STANDARD',
            tr: archetypeLabelTr || '',
            en: archetypeLabelEn || ''
        };
        this.redGun.isBoss = isBoss;
        this.bossPhaseTriggered = false;
        if (this.survivalWave >= 6) {
            if (this.survivalWave === 6 || (this.survivalWave - 6) % 3 === 0 || !this.survivalMutator) {
                const prev = this.survivalMutator;
                const pool = (CHAOS_ROULETTE_POOL.length > 1 && prev)
                    ? CHAOS_ROULETTE_POOL.filter(m => m !== prev)
                    : CHAOS_ROULETTE_POOL;
                this.survivalMutator = pool[Math.floor(this.rng() * pool.length)];
            }
        } else {
            this.survivalMutator = null;
        }
        this.redGun.setCards(enemyCards);
        this.syncBossState();
    }

    getArenaGravity() {
        let g = this.getEffectiveArena() === 'ORBITAL' ? 0.13 : 0.21;
        if (this.getEffectiveMutator() === 'LOW_GRAV') g *= 0.62;
        g *= this.getEffectiveCustomRules().gravityScale;
        return g;
    }

    getArenaBounds() {
        if (this.config.mode === 'TRAINING') {
            return {
                left: ARENA_LEFT,
                right: ARENA_RIGHT,
                top: ARENA_TOP,
                bottom: ARENA_BOTTOM,
                inset: 0,
                isSuddenDeath: false
            };
        }
        const mutator = this.getEffectiveMutator();
        const fastTiming = mutator === 'FAST_SUDDEN' || this.hasBossHeatMod('FAST_SURGE');
        const startMs = fastTiming ? 10000 : SUDDEN_DEATH_START_MS;
        const rampMs = fastTiming ? 9000 : SUDDEN_DEATH_RAMP_MS;
        const over = Math.max(0, this.roundElapsedMs - startMs);
        const progress = clampValue(over / rampMs, 0, 1);
        const inset = progress * SUDDEN_DEATH_MAX_INSET;
        return {
            left: ARENA_LEFT + inset,
            right: ARENA_RIGHT - inset,
            top: ARENA_TOP,
            bottom: ARENA_BOTTOM,
            inset,
            isSuddenDeath: over > 0
        };
    }

    getEffectiveCustomRules() {
        const allowCustom = ['AI', 'PVP', 'TOURNAMENT', 'P2P', 'TRAINING'].includes(this.config.mode);
        if (!allowCustom || !this.config.customRules || typeof this.config.customRules !== 'object') {
            return DEFAULT_CUSTOM_RULES;
        }
        const cr = this.config.customRules;
        return {
            gravityScale: Number.isFinite(cr.gravityScale) ? clampValue(cr.gravityScale, 0.5, 1.5) : 1,
            bulletSpeedScale: Number.isFinite(cr.bulletSpeedScale) ? clampValue(cr.bulletSpeedScale, 0.7, 1.4) : 1,
            extraBounces: Number.isFinite(cr.extraBounces) ? Math.min(3, Math.max(0, Math.floor(cr.extraBounces))) : 0,
            startShield: Boolean(cr.startShield)
        };
    }

    assignRoundWeapons() {
        const weaponMode = this.getEffectiveWeaponMode();
        const mutator = this.getEffectiveMutator();

        if (weaponMode === 'BOSS_ARSENAL') {
            const bossPool = ['RAILGUN', 'ROCKET', 'SHOCK', 'BURST', 'MAGNUM', 'SAW', 'MORTAR', 'FLAK'];
            const playerPool = WEAPON_KEYS;
            this.blueGun.assignWeapon(playerPool[Math.floor(this.rng() * playerPool.length)], mutator);
            this.redGun.assignWeapon(bossPool[Math.floor(this.rng() * bossPool.length)], mutator);
        } else if (weaponMode === 'DYNAMIC') {
            const blueKey = WEAPON_KEYS[Math.floor(this.rng() * WEAPON_KEYS.length)];
            const redKey = WEAPON_KEYS[Math.floor(this.rng() * WEAPON_KEYS.length)];
            this.blueGun.assignWeapon(blueKey, mutator);
            this.redGun.assignWeapon(redKey, mutator);
        } else if (weaponMode === 'MIRROR') {
            const sharedKey = WEAPON_KEYS[Math.floor(this.rng() * WEAPON_KEYS.length)];
            this.blueGun.assignWeapon(sharedKey, mutator);
            this.redGun.assignWeapon(sharedKey, mutator);
        } else if (weaponMode === 'LADDER') {
            const bIdx = Math.min(WEAPON_LADDER_ORDER.length - 1, Math.max(0, this.blueScore));
            const rStep = this.config.mode === 'SURVIVAL' ? Math.max(0, this.survivalWave - 1) : this.redScore;
            const rIdx = Math.min(WEAPON_LADDER_ORDER.length - 1, Math.max(0, rStep));
            this.blueGun.assignWeapon(WEAPON_LADDER_ORDER[bIdx], mutator);
            this.redGun.assignWeapon(WEAPON_LADDER_ORDER[rIdx], mutator);
        } else {
            this.blueGun.assignWeapon(weaponMode, mutator);
            const allowAsym = ['AI', 'PVP', 'TOURNAMENT', 'P2P'].includes(this.config.mode);
            const p2Choice = allowAsym && this.config.p2WeaponMode && this.config.p2WeaponMode !== 'SAME' && WEAPONS[this.config.p2WeaponMode]
                ? this.config.p2WeaponMode
                : weaponMode;
            this.redGun.assignWeapon(p2Choice, mutator);
        }
        if (this.config.mode === 'TRAINING') {
            if (this.trainingManualWeapon && WEAPONS[this.trainingManualWeapon]) {
                this.blueGun.assignWeapon(this.trainingManualWeapon, mutator);
            }
            if (this.trainingDummyWeapon && WEAPONS[this.trainingDummyWeapon]) {
                this.redGun.assignWeapon(this.trainingDummyWeapon, mutator);
            }
        }
    }

    restartMatch(startImmediately = true, options = {}) {
        const keepArcadeStage = Boolean(options.keepArcadeStage);
        if (typeof options.arcadeStageIndex === 'number' && options.keepArcadeStage !== false) {
            this.arcadeStageIndex = options.arcadeStageIndex;
        } else if (this.config.mode !== 'ARCADE' || !keepArcadeStage) {
            this.arcadeStageIndex = 0;
        }
        const keepTrialStage = Boolean(options.keepTrialStage);
        if (typeof options.trialIndex === 'number') {
            this.trialIndex = options.trialIndex;
        } else if (this.config.mode !== 'TRIALS' || !keepTrialStage) {
            this.trialIndex = 0;
        }
        const keepDailyStage = Boolean(options.keepDailyStage);
        if (options.dailyDateKey) {
            this.dailyDateKey = options.dailyDateKey;
            this.dailyStages = buildDailyChallengeStages(this.dailyDateKey);
        } else if (this.config.mode === 'DAILY' && !keepDailyStage) {
            const todayKey = getLocalDateKey();
            if (todayKey !== this.dailyDateKey) {
                this.dailyDateKey = todayKey;
                this.dailyStages = buildDailyChallengeStages(todayKey);
            }
        }
        if (typeof options.dailyStageIndex === 'number') {
            this.dailyStageIndex = options.dailyStageIndex;
        } else if (this.config.mode !== 'DAILY' || !keepDailyStage) {
            this.dailyStageIndex = 0;
        }
        if (this.config.mode !== 'DAILY' || (!keepDailyStage && this.dailyStageIndex === 0)) {
            this.dailyTotalElapsedMs = 0;
        }
        const keepBossRushStage = Boolean(options.keepBossRushStage);
        if (typeof options.bossRushIndex === 'number') {
            this.bossRushIndex = options.bossRushIndex;
        } else if (this.config.mode !== 'BOSS_RUSH' || !keepBossRushStage) {
            this.bossRushIndex = 0;
        }
        if (this.config.mode !== 'BOSS_RUSH' || (!keepBossRushStage && this.bossRushIndex === 0)) {
            this.bossRushTotalElapsedMs = 0;
        }

        const isContinuingStage = Boolean(
            keepArcadeStage ||
            keepTrialStage ||
            keepDailyStage ||
            keepBossRushStage ||
            options.keepTournamentBracket
        );
        if (Array.isArray(options.bossRushHeatMods)) {
            this.bossRushHeatMods = options.bossRushHeatMods.filter(id => BOSS_RUSH_HEAT_MODS.some(m => m.id === id));
        }
        if (options.matchSeed !== undefined) {
            this.pinnedMatchSeed = normalizeSeedValue(options.matchSeed);
        }
        const oneShotSeed = options.runSeed !== undefined ? normalizeSeedValue(options.runSeed) : null;
        if (!isContinuingStage) {
            this.activeMatchSeed = oneShotSeed || this.pinnedMatchSeed || (Math.floor(Math.random() * 2147483646) + 1);
            if (!this._externalRng) {
                this.rng = createSeededPrng(this.activeMatchSeed);
            }
        }

        if (this.config.mode === 'TOURNAMENT') {
            if (options.tournamentSize === 4 || options.tournamentSize === 8) {
                this.tournamentSize = options.tournamentSize;
            }
            if (typeof options.tournamentPlayersRaw === 'string') {
                this.tournamentPlayersRaw = options.tournamentPlayersRaw;
            }
            if (['COUCH_2P', 'SOLO_CUP', 'MIXED'].includes(options.tournamentCupFormat)) {
                this.tournamentCupFormat = options.tournamentCupFormat;
            }
            if (!options.keepTournamentBracket || !this.tournamentBracket || this.tournamentBracket.champion) {
                this.tournamentBracket = createTournamentBracket(
                    this.tournamentPlayersRaw,
                    this.tournamentSize,
                    this.lang,
                    { cupFormat: this.tournamentCupFormat }
                );
            }
            if (!this.silentMode) {
                this.autoResolveCpuTournamentMatches();
            }
        } else {
            this.tournamentBracket = null;
        }

        this.netTargetSnapshot = null;
        this.lastNetSeq = -1;
        this.survivalWave = 1;
        this.survivalLives = 3;
        this.survivalReviveUsed = false;
        this.survivalMutator = null;
        this.blueScore = 0;
        this.redScore = 0;
        this.currentRound = 1;
        this.lastRoundWinner = null;
        this.pendingCardDraft = null;
        this.roundEndCountdownMs = 0;
        this.roundElapsedMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.suddenDeathLastTick = 3;
        this.draftRerollsBySide = {
            blue: this.hasBossHeatMod('IRON_DRAFT') ? 0 : 1,
            red: 1
        };
        this.roundHistory = [];
        if (this.config.mode !== 'TRAINING') {
            this.trainingFastCooldown = false;
            this.trainingDummyActive = false;
            this.trainingDummyMode = 'OFF';
            this.trainingDummyWeapon = 'PISTOL';
            this.trainingDummyShield = false;
            this.trainingContinuousMode = false;
        }
        this.trainingRespawnTimerMs = 0;
        this.shotBufferMs = { blue: 0, red: 0 };
        this.lastDryFireAtMs = { blue: -1e9, red: -1e9 };
        this.nextShotGroupId = 1;
        this.nextBulletId = 1;
        this.hitStopTimer = 0;
        this.slowMoTimer = 0;
        this.timeScale = 1.0;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.roundBestParryCombo = 0;
        this.roundMaxDeflectRally = 0;
        this.arenaSurgeTriggered = false;
        this.arenaSurgeElapsedMs = 0;
        this.arenaSurgeColor = '#38bdf8';
        this.matchStats = this.createEmptyMatchStats();
        this._careerCommittedThisMatch = false;
        this._historyPushedThisMatch = false;
        this._survival5NewThisRun = false;
        if (!options.keepTrainingTelemetry) {
            this.trainingTelemetry = this.createEmptyTrainingTelemetry();
        }
        this.lastMatchSummary = null;

        if (this.config.mode !== 'PVP' && this.config.mode !== 'P2P') {
            this.sessionSetScore = { blue: 0, red: 0 };
        }

        this.bullets = [];
        this.supplyCrates = [];
        this.pendingObstacleRespawns = [];
        this.bossPhaseTriggered = this.hasBossHeatMod('HYPER_BOSS');
        this.matchElapsedMs = 0;
        this.crateSpawnTimer = 280;
        const effectiveArena = this.getEffectiveArena();
        this.arenaObstacles = createArenaLayout(effectiveArena);
        this.arenaZones = createArenaZones(effectiveArena);

        if (options.restoreStageCards) {
            this.blueGun.setCards([...this.stageStartBlueCards]);
        } else if (!options.keepStageCards && (this.config.mode !== 'TRAINING' || !options.keepTrainingLoadout)) {
            this.blueGun.setCards([]);
            this.stageStartBlueCards = [];
            if (this.config.mode !== 'TRAINING') {
                this.trainingManualWeapon = null;
            }
        } else if (options.keepStageCards) {
            this.blueGun.setCards([...this.blueGun.cards]);
            this.stageStartBlueCards = [...this.blueGun.cards];
        }
        this.blueGun.isBoss = false;

        this.rollRoundMutator();
        const modeInfo = this.getModeInfo();
        const effectiveMutator = this.getEffectiveMutator();
        if (this.config.mode === 'SURVIVAL') {
            this.applySurvivalWaveEnemySetup();
        } else if (modeInfo.stageObj && Array.isArray(modeInfo.stageObj.enemyCards)) {
            this.redGun.isBoss = Boolean(modeInfo.isBoss);
            const enemyCards = modeInfo.stageObj.enemyCards.map(id =>
                (effectiveMutator === 'ONE_CHAMBER' && id === 'DRUM_MAG') ? 'TURBO_CHAMBER' : id
            );
            this.redGun.setCards(enemyCards);
        } else {
            this.redGun.isBoss = false;
            this.redGun.setCards([]);
        }

        this.assignRoundWeapons();
        if (effectiveMutator === 'DRAFT_START' && this.config.mode !== 'TRAINING') {
            if (this.blueGun.cards.length === 0) {
                const startBlue = drawRandomCards(1, [], this.rng, effectiveMutator);
                if (startBlue[0]) this.blueGun.addCard(startBlue[0].id);
                if (!options.restoreStageCards) {
                    this.stageStartBlueCards = [...this.blueGun.cards];
                }
            }
            if (!modeInfo.stageObj && this.config.mode !== 'SURVIVAL' && this.redGun.cards.length === 0) {
                const startRed = drawRandomCards(1, [], this.rng, effectiveMutator);
                if (startRed[0]) this.redGun.addCard(startRed[0].id);
            }
        }
        this.syncBossState();
        this.maxDeficit = { blue: 0, red: 0 };
        this.comebackAnnounced = { blue: false, red: false };
        this.blueGun.resetState(this.simTimeMs, { mutator: effectiveMutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator: effectiveMutator, rng: this.rng });
        const customRules = this.getEffectiveCustomRules();
        if (customRules.startShield) {
            if (this.canGunGainShield(this.blueGun)) this.blueGun.hasShield = true;
            this.redGun.hasShield = true;
        }
        if (this.hasBossHeatMod('NO_SHIELD')) {
            this.blueGun.hasShield = false;
        }
        if (this.config.mode === 'TRAINING' && this.trainingDummyShield) {
            this.redGun.hasShield = true;
        }

        this.emit({ type: 'RESET_VISUALS', arena: effectiveArena });
        this.emit({ type: 'HUD_DIRTY' });

        const roundTitle = this.getRoundStageTitle();
        const trial = this.getCurrentTrial();
        const localizedTrial = trial ? localizeTrial(trial, this.lang) : null;
        const rouletteTag = this.getBaseMutator() === 'CHAOS_ROULETTE' && MUTATORS[effectiveMutator]
            ? ` • ${localizeMutator(MUTATORS[effectiveMutator], this.lang).label}`
            : '';
        const vsSub = `${localizeWeaponName(this.blueGun.weapon, this.lang)} vs ${localizeWeaponName(this.redGun.weapon, this.lang)}${rouletteTag}`;
        const activeSub = localizedTrial
            ? localizedTrial.desc
            : vsSub;

        if (startImmediately) {
            this.gameState = 'PLAYING';
            this.stateBeforeMenu = 'PLAYING';
            this.emit({
                type: 'BANNER',
                title: roundTitle,
                subtitle: activeSub,
                color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
                duration: trial ? 2200 : 1500
            });
            if (this.isBossEncounter()) {
                this.emit({ type: 'SFX', name: 'BOSS_INTRO' });
            }
        } else {
            this.gameState = 'READY';
            this.stateBeforeMenu = 'READY';
            this.emit({
                type: 'BANNER',
                title: roundTitle,
                subtitle: this.lang === 'en' ? 'CLICK OR PRESS FIRE TO START' : 'BAŞLAMAK İÇİN TIKLA VEYA ATEŞ TUŞUNA BAS',
                color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
                duration: null
            });
        }
    }

    getRoundStageTitle(startMode = false) {
        if (this.config.mode === 'ARCADE') {
            const stage = localizeArcadeStage(ARCADE_STAGES[this.arcadeStageIndex] || ARCADE_STAGES[0], this.lang);
            return stage.title;
        }
        if (this.config.mode === 'TRIALS') {
            const tr = localizeTrial(this.getCurrentTrial(), this.lang);
            return tr ? tr.title : `${uiStr('trialWord', this.lang)} 1`;
        }
        if (this.config.mode === 'DAILY') {
            const dl = this.getCurrentDailyStage();
            return this.lang === 'en' ? dl.titleEn : dl.title;
        }
        if (this.config.mode === 'BOSS_RUSH') {
            const br = this.getCurrentBossRushStage();
            return this.lang === 'en' ? br.titleEn : br.title;
        }
        if (this.config.mode === 'SURVIVAL') {
            const waveTxt = `${uiStr('waveWord', this.lang)} ${this.survivalWave}`;
            if (startMode && this.isBossEncounter()) {
                return `BOSS ${waveTxt}`;
            }
            return `${waveTxt} • ${this.lang === 'en' ? 'SURVIVAL' : 'HAYATTA KALMA'}`;
        }
        if (this.config.mode === 'TRAINING') {
            return this.lang === 'en' ? 'SHOOTING RANGE • FREE PLAY' : 'POLİGON • SERBEST ALAN';
        }
        if (this.config.mode === 'TOURNAMENT') {
            const pair = this.getCurrentTournamentPair();
            if (pair) {
                return `${pair.roundLabel} (${pair.matchNumberOverall}/${pair.totalMatches}) • ${pair.blueName} vs ${pair.redName}`;
            }
        }
        return `${uiStr('roundWord', this.lang)} ${this.currentRound}`;
    }

    startFromReady() {
        if (this.gameState !== 'READY') return false;
        this.gameState = 'PLAYING';
        this.stateBeforeMenu = 'PLAYING';
        const trial = this.getCurrentTrial();
        const localizedTrial = trial ? localizeTrial(trial, this.lang) : null;
        const effectiveMutator = this.getEffectiveMutator();
        const rouletteTag = this.getBaseMutator() === 'CHAOS_ROULETTE' && MUTATORS[effectiveMutator]
            ? ` • ${localizeMutator(MUTATORS[effectiveMutator], this.lang).label}`
            : '';
        const vsSub = `${localizeWeaponName(this.blueGun.weapon, this.lang)} vs ${localizeWeaponName(this.redGun.weapon, this.lang)}${rouletteTag}`;
        this.emit({
            type: 'BANNER',
            title: this.getRoundStageTitle(true),
            subtitle: localizedTrial ? localizedTrial.desc : vsSub,
            color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
            duration: trial ? 2000 : 1300
        });
        if (this.isBossEncounter()) {
            this.emit({ type: 'SFX', name: 'BOSS_INTRO' });
        }
        return true;
    }

    triggerHitStop(ms) {
        this.hitStopTimer = Math.max(this.hitStopTimer, ms);
    }

    triggerSlowMo(scale, durationMs) {
        this.timeScale = scale;
        this.slowMoTimer = Math.max(this.slowMoTimer, durationMs);
    }

    setHoldInput(isBlue, isHeld, suppressFocusSnap = false) {
        const gun = isBlue ? this.blueGun : this.redGun;
        if (!gun) return false;
        const nextHeld = Boolean(isHeld && this.gameState === 'PLAYING' && gun.alive);
        if (gun.isHoldingFocus && !isHeld) {
            const heldMs = gun.focusSnapHoldMs ?? gun.focusHoldMs ?? 0;
            gun.isHoldingFocus = false;
            gun.focusHoldMs = 0;
            gun.focusSnapHoldMs = 0;
            gun.shotFiredDuringHold = false;
            const focusNeedMs = gun.mods?.fastFocusCharge ? 280 : 420;
            if (!suppressFocusSnap && heldMs >= focusNeedMs && this.gameState === 'PLAYING' && gun.alive) {
                const canFireNow = gun.canShoot(this.simTimeMs, this.getEffectiveMutator());
                if (canFireNow) {
                    gun.focusSnapArmed = true;
                    this.queueShotInput(isBlue, 45);
                    this.emit({ type: 'SFX', name: 'FOCUS_SNAP', x: gun.x + gun.w / 2, y: gun.y + gun.h / 2, isBlue });
                    this.emit({
                        type: 'CALLOUT',
                        x: gun.x + gun.w / 2,
                        y: gun.y - 24,
                        text: this.lang === 'en' ? 'FOCUS SHOT!' : 'ODAK ATIŞI!',
                        color: '#fde047',
                        scale: 0.92
                    });
                    return true;
                }
            }
            gun.focusSnapArmed = false;
            return false;
        }
        if (!gun.isHoldingFocus && nextHeld) {
            gun.shotFiredDuringHold = false;
        }
        gun.isHoldingFocus = nextHeld;
        if (!nextHeld) {
            gun.focusHoldMs = 0;
            gun.focusSnapHoldMs = 0;
            gun.shotFiredDuringHold = false;
        }
        return nextHeld;
    }

    queueShotInput(isBlue, windowMs = 115) {
        if (this.gameState !== 'PLAYING') return false;
        const side = isBlue ? 'blue' : 'red';
        const gun = isBlue ? this.blueGun : this.redGun;
        if (!gun.alive) return false;
        const safeWindow = Math.max(16, windowMs);
        this.shotBufferMs[side] = Math.max(this.shotBufferMs[side], safeWindow);

        const mutator = this.getEffectiveMutator();
        if (gun.isReloading) {
            const rDur = Math.max(1, gun.getEffectiveReloadTime(mutator));
            const rProg = (this.simTimeMs - gun.reloadStart) / rDur;
            if (rProg < 0.52) {
                gun.reloadGoldLocked = true;
            }
        }
        if (!gun.canShoot(this.simTimeMs + safeWindow, mutator)) {
            if (this.simTimeMs - this.lastDryFireAtMs[side] >= 260) {
                this.lastDryFireAtMs[side] = this.simTimeMs;
                this.emit({ type: 'SFX', name: 'DRY_FIRE', side, x: gun.x + gun.w / 2, weaponId: gun.weapon.id });
                this.emit({
                    type: 'DRY_FIRE_RING',
                    x: gun.x + gun.w / 2,
                    y: gun.y + gun.h / 2,
                    color: gun.color
                });
            }
        }
        return true;
    }

    drainShotBuffers() {
        if (this.gameState !== 'PLAYING') return;
        const order = (this.currentRound % 2 === 1) ? [true, false] : [false, true];
        for (let i = 0; i < order.length; i++) {
            const isBlue = order[i];
            const side = isBlue ? 'blue' : 'red';
            if (this.shotBufferMs[side] > 0 && this.shootGun(isBlue)) {
                this.shotBufferMs[side] = 0;
            }
        }
    }

    triggerPhaseDodge(gun) {
        if (!gun || !gun.alive || !gun.mods?.phaseDodge) return false;
        if ((gun.phaseCooldownMs || 0) > 0) return false;
        gun.phaseCooldownMs = 1500;
        gun.spawnProtectTimer = Math.max(gun.spawnProtectTimer, 28);
        gun.spawnProtectKind = 'PHASE';
        gun.vy = Math.min(gun.vy, -5.8);
        gun.speedBoostTimer = Math.max(gun.speedBoostTimer, 48);
        if (gun.mods.temporalEcho) {
            gun.nextShotCrit = true;
        }
        const gcx = gun.x + gun.w * 0.5;
        const gcy = gun.y + gun.h * 0.5;
        this.emit({
            type: 'PHASE_AFTERIMAGE',
            x: gcx,
            y: gcy,
            w: gun.w,
            h: gun.h,
            angle: gun.angle,
            facing: gun.facing,
            weaponId: gun.weapon.id,
            color: '#818cf8'
        });
        this.emit({ type: 'SFX', name: 'PHASE_SHIFT', x: gcx });
        this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: gun.mods.chronoPhasePulse ? 88 : 54, color: '#818cf8' });
        this.emit({ type: 'SPARKS', x: gcx, y: gcy, count: 12, color: '#a5b4fc', speed: 5.5 });
        this.emit({
            type: 'CALLOUT',
            x: gcx,
            y: gun.y - 24,
            text: uiStr('phaseDodgeCallout', this.lang),
            color: '#a5b4fc',
            scale: 0.92
        });
        if (gun.mods.chronoPhasePulse) {
            const radSq = 85 * 85;
            for (let i = 0; i < this.bullets.length; i++) {
                const ob = this.bullets[i];
                if (!ob.active || ob.isBlue === gun.isBlue || ob.weapon.id === 'RAILGUN') continue;
                const dx = (ob.x + ob.w * 0.5) - gcx;
                const dy = (ob.y + ob.h * 0.5) - gcy;
                if (dx * dx + dy * dy <= radSq) {
                    ob.active = false;
                    this.emit({ type: 'SPARKS', x: ob.x + ob.w * 0.5, y: ob.y + ob.h * 0.5, count: 6, color: '#818cf8', speed: 4.5 });
                }
            }
        }
        return true;
    }

    shootGun(isBlue) {
        if (this.gameState !== 'PLAYING') return false;
        const side = isBlue ? 'blue' : 'red';
        const gun = isBlue ? this.blueGun : this.redGun;
        const mutator = this.getEffectiveMutator();
        if (!gun.canShoot(this.simTimeMs, mutator)) return false;

        this.shotBufferMs[side] = 0;

        const fastReloadUsed = gun.isReloading;
        let perfectGoldReload = false;
        if (fastReloadUsed) {
            const rDur = Math.max(1, gun.getEffectiveReloadTime(mutator));
            const rProg = clampValue((this.simTimeMs - gun.reloadStart) / rDur, 0, 1);
            const rSweet = gun.mods?.fastReloadThreshold ?? 0.62;
            perfectGoldReload = !gun.reloadGoldLocked && !gun.mods?.fastReloadCrit && rProg >= rSweet && rProg <= rSweet + 0.14;
            gun.isReloading = false;
            gun.reloadSweetSpotFired = false;
            gun.reloadGoldLocked = false;
            gun.ammo = gun.getEffectiveMaxAmmo(mutator);
            this.matchStats.fastReloads[side]++;
            if (isBlue && this.config.mode === 'TRAINING') {
                this.trainingTelemetry.fastReloads++;
            }
            const en = this.lang === 'en';
            this.emit({ type: 'SFX', name: perfectGoldReload ? 'PERFECT_RELOAD' : 'FAST_RELOAD', x: gun.x + gun.w / 2, weaponId: gun.weapon.id });
            if (perfectGoldReload) {
                this.emit({ type: 'SPARKS', x: gun.x + gun.w / 2, y: gun.y + gun.h / 2, count: 14, color: '#fde047', speed: 5.5 });
            }
            this.emit({
                type: 'CALLOUT',
                x: gun.x + gun.w / 2,
                y: gun.y - 22,
                text: perfectGoldReload ? (en ? 'PERFECT LOCK!' : 'ALTIN KİLİT!') : (en ? 'FAST RELOAD!' : 'HIZLI DOLUM!'),
                color: perfectGoldReload ? '#fde047' : '#10b981',
                scale: perfectGoldReload ? 1.04 : 0.92
            });
            if (gun.mods.fastReloadThreshold < 0.62) {
                gun.speedBoostTimer = Math.max(gun.speedBoostTimer, 78);
            }
            if (gun.mods.fastReloadOvercharge) {
                gun.overchargeTimer = Math.max(gun.overchargeTimer, 90);
                this.emit({
                    type: 'CALLOUT',
                    x: gun.x + gun.w / 2,
                    y: gun.y - 44,
                    text: en ? 'SYNERGY: RAPID FIRE!' : 'SİNERJİ: SERİ ATIŞ!',
                    color: '#34d399',
                    scale: 0.9
                });
            }
            if (gun.mods.hyperOverclock) {
                gun.speedBoostTimer = Math.max(gun.speedBoostTimer, 110);
                this.emit({
                    type: 'CALLOUT',
                    x: gun.x + gun.w / 2,
                    y: gun.y - 46,
                    text: en ? 'SYNERGY: OVERCLOCK!' : 'SİNERJİ: HİPER DOLUM!',
                    color: '#fde047',
                    scale: 0.9
                });
            }
            if (gun.mods.phaseDodge) {
                this.triggerPhaseDodge(gun);
            }
        }

        gun.lastShotTime = this.simTimeMs;
        if (gun.isHoldingFocus) gun.shotFiredDuringHold = true;
        this.matchStats.shotsFired[isBlue ? 'blue' : 'red']++;

        const effectiveMaxAmmo = gun.getEffectiveMaxAmmo(mutator);
        const critThreshold = gun.mods?.drumEarlyCrit ? 2 : 1;
        const prevAmmo = gun.ammo;
        const drumFirstShotCrit = Boolean(gun.mods?.drumEarlyCrit && effectiveMaxAmmo >= 2 && prevAmmo === effectiveMaxAmmo && gun.overchargeTimer <= 0);
        const queuedCrit = Boolean(gun.nextShotCrit);
        gun.nextShotCrit = Boolean(fastReloadUsed && gun.mods?.hyperOverclock);
        const isLastCrit =
            (gun.ammo <= critThreshold && effectiveMaxAmmo >= 2 && gun.overchargeTimer <= 0) ||
            drumFirstShotCrit ||
            queuedCrit ||
            perfectGoldReload ||
            Boolean(fastReloadUsed && gun.mods?.fastReloadCrit);

        if (gun.weapon.burstCount > 1) {
            gun.burstShotsRemaining = gun.weapon.burstCount - 1;
            gun.burstTimerMs = gun.focusSnapArmed
                ? Math.max(25, Math.round(gun.weapon.burstIntervalMs * 0.5))
                : gun.weapon.burstIntervalMs;
            gun.pendingBurstCrit = isLastCrit;
            this.spawnShotProjectiles(gun, isLastCrit, true);
        } else {
            this.spawnShotProjectiles(gun, isLastCrit, true);
            if (gun.overchargeTimer <= 0) {
                gun.ammo--;
                if (gun.ammo <= 0) {
                    gun.isReloading = true;
                    gun.reloadStart = this.simTimeMs;
                    gun.reloadSweetSpotFired = false;
                    gun.reloadGoldLocked = false;
                    if (gun.mods.phaseDodge) {
                        this.triggerPhaseDodge(gun);
                    }
                    if (gun.weapon.id === 'MINIGUN' && (gun.barrelHeat || 0) >= 0.65) {
                        this.emit({ type: 'SFX', name: 'VENT_HEAT', x: gun.x + gun.w / 2 });
                        this.emit({ type: 'SPARKS', x: gun.x + gun.w / 2, y: gun.y + gun.h / 2, count: 8, color: '#cbd5e1', speed: 3 });
                    }
                } else if (prevAmmo > critThreshold && gun.ammo <= critThreshold && effectiveMaxAmmo >= 2) {
                    this.emit({ type: 'SFX', name: 'CRIT_CHAMBERED', x: gun.x + gun.w / 2, isBlue: gun.isBlue });
                }
            }
        }

        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    spawnShotProjectiles(gun, isLastCrit, isPrimaryTrigger) {
        const shotDir = gun.facing;
        const pose = gun.getBarrelPose();
        const bossPhaseBonus = (gun.isBoss && gun.bossArchetype === 'OMEGA_AEGIS' && gun.bossPhase >= 2) ? 1 : 0;
        const isFocusShot = Boolean(gun.focusSnapArmed);
        if (gun.weapon.burstCount <= 1 || (!isPrimaryTrigger && gun.burstShotsRemaining <= 0)) {
            gun.focusSnapArmed = false;
        }
        const smgFocusExtra = (isFocusShot && gun.weapon.id === 'SMG') ? 1 : 0;
        const totalBullets = gun.weapon.bulletCount + gun.mods.bonusBullets + bossPhaseBonus + smgFocusExtra;
        const rawSpread = Math.max(0, gun.weapon.spread + gun.mods.spreadAdd + (bossPhaseBonus > 0 ? 0.08 : 0)) * (gun.mods.permanentLaser ? 0.55 : 1);
        const focusSpreadMult = gun.weapon.id === 'SHOTGUN' ? 0.2 : (gun.weapon.id === 'PISTOL' ? 0.15 : (gun.weapon.id === 'SMG' ? 0.18 : 0.35));
        const totalSpread = isFocusShot ? rawSpread * focusSpreadMult : rawSpread;
        const activeMut = this.getEffectiveMutator();
        const customRules = this.getEffectiveCustomRules();
        const chaosBonus = (activeMut === 'CHAOS_BOUNCE' || activeMut === 'RICOCHET_ONLY') ? 2 : 0;
        const firedHighAirborne = Boolean(gun.y < ARENA_TOP + 150 && gun.vy < 1.5);
        const focusBounceBonus = ((isFocusShot && (gun.weapon.id === 'SAW' || gun.weapon.id === 'MAGNUM' || gun.weapon.id === 'RAILGUN')) ? 1 : 0) + ((gun.mods.skyBreaker && firedHighAirborne) ? 1 : 0);
        if (isFocusShot && gun.weapon.id === 'MINIGUN') {
            gun.barrelHeat = Math.min(1, (gun.barrelHeat || 0) + 0.45);
        }
        const airborneHeavyTriggered = Boolean(gun.mods.airborneHeavy && (firedHighAirborne || Math.abs(gun.vy) > 1.8 || gun.y < ARENA_BOTTOM - 160));
        const effectiveCrit = Boolean(isLastCrit || (isFocusShot && gun.mods.fastFocusCharge));
        const magnumFocusCaliber = (isFocusShot && gun.weapon.id === 'MAGNUM') ? 1.20 : 1.0;
        const sizeMult = Math.min(1.52, gun.mods.bulletSizeMult * magnumFocusCaliber * (gun.giantAmmoTimer > 0 ? 1.28 : 1) * (airborneHeavyTriggered ? 1.12 : 1));
        const focusSpeedBonus = isFocusShot
            ? (gun.weapon.id === 'MORTAR' || gun.weapon.id === 'PISTOL' || gun.weapon.id === 'FLAK' ? 1.32 : (gun.weapon.id === 'ROCKET' ? 1.28 : (gun.mods.permanentLaser ? 1.26 : 1.22)))
            : 1.0;
        const mutSpeedMult = activeMut === 'MIRROR_BLAST' ? 0.9 : 1.0;
        const speedMult = (effectiveCrit ? 1.35 : 1.0) * focusSpeedBonus * gun.mods.bulletSpeedMult * (gun.giantAmmoTimer > 0 ? 1.1 : 1) * mutSpeedMult * customRules.bulletSpeedScale;
        const shotGroupId = this.nextShotGroupId++;

        for (let i = 0; i < totalBullets; i++) {
            const spreadAngle = (this.rng() - 0.5) * totalSpread;
            const spd = gun.weapon.bulletSpeed * speedMult;
            const fireAngle = pose.fireAngle + spreadAngle;
            const bvx = Math.cos(fireAngle) * spd;
            const bvy = Math.sin(fireAngle) * spd;

            const w = Math.round(gun.weapon.bulletWidth * sizeMult);
            const h = Math.round(gun.weapon.bulletHeight * sizeMult);

            const baseBlast = gun.weapon.blastRadius || 0;
            const bonusBlast = (gun.mods.bonusBlastRadius || 0) + ((isFocusShot && gun.weapon.id === 'ROCKET') ? 24 : 0);
            let effectiveBlast = baseBlast > 0
                ? baseBlast + (bonusBlast >= 105 ? 40 + (bonusBlast - 105) : bonusBlast)
                : bonusBlast;
            let isShockwaveOnly = false;
            if (activeMut === 'MIRROR_BLAST' && effectiveBlast <= 0) {
                effectiveBlast = 52;
                isShockwaveOnly = true;
            }

            const bullet = new Bullet(
                pose.tipX - w / 2,
                pose.tipY - h / 2,
                bvx,
                bvy,
                gun.isBlue,
                gun.weapon,
                {
                    id: this.nextBulletId++,
                    isCrit: effectiveCrit,
                    sizeMult,
                    bounces: (gun.weapon.bounces || 0) + gun.mods.bonusBounces + chaosBonus + focusBounceBonus + customRules.extraBounces,
                    bounceSpeedMult: gun.mods.bounceSpeedMult,
                    pierceCrates: gun.weapon.pierceCrates || gun.mods.pierceCrates || airborneHeavyTriggered || Boolean(isFocusShot && (gun.weapon.id === 'PISTOL' || gun.weapon.id === 'FLAK' || gun.mods.fastFocusCharge)),
                    pierceShield: Boolean(gun.mods.shieldBreaker),
                    shotGroupId,
                    blastRadius: effectiveBlast,
                    isShockwaveOnly,
                    hasHeavyAdvantage: Boolean(
                        gun.mods.bulletSizeMult > 1.15 ||
                        gun.giantAmmoTimer > 0 ||
                        gun.mods.bonusBlastRadius >= 105 ||
                        gun.mods.heavyParry ||
                        isFocusShot ||
                        airborneHeavyTriggered ||
                        (effectiveCrit && gun.mods.drumEarlyCrit)
                    ),
                    homingStrength: gun.mods.homingStrength,
                    reversalRound: Boolean(gun.mods.reversalRound && i === 0),
                    growthPerFrame: gun.mods.growthPerFrame,
                    pinballBounceShockwave: gun.mods.pinballBounceShockwave,
                    giantBoomerang: Boolean(gun.mods.giantBoomerang),
                    gravNova: Boolean(gun.mods.gravNova),
                    ricochetSplit: Boolean(gun.mods.ricochetSplit && i === 0),
                    shatterStorm: Boolean(gun.mods.shatterStorm),
                    mirrorBarrage: Boolean(gun.mods.mirrorBarrage),
                    bulletGravity: gun.weapon.bulletGravity || 0,
                    isSaw: Boolean(gun.weapon.isSaw),
                    isFlak: Boolean(gun.weapon.isFlak),
                    liveEmpRadius: gun.weapon.id === 'SHOCK' ? (isFocusShot ? 64 : 42) : 0
                }
            );
            bullet.prevX = pose.cx - bullet.w / 2;
            bullet.prevY = pose.cy - bullet.h / 2;
            bullet.justSpawned = true;
            bullet.isFocusShot = isFocusShot;
            bullet.firedHighAirborne = firedHighAirborne;
            if (isFocusShot && gun.weapon.id === 'ROCKET') {
                bullet.interceptHp = Math.max(bullet.interceptHp || 3, 4);
            }
            this.bullets.push(bullet);
        }

        if (gun.isBlue && isPrimaryTrigger && this.config.mode === 'TRAINING' && this.trainingTelemetry) {
            this.trainingTelemetry.shots++;
            this.trainingTelemetry.lastSpeedPx = Math.round(gun.weapon.bulletSpeed * speedMult * 60);
        }

        this.emit({
            type: 'MUZZLE_FLASH',
            x: pose.tipX,
            y: pose.tipY,
            dir: shotDir,
            angle: pose.fireAngle,
            weaponId: gun.weapon.id,
            color: isLastCrit ? '#f59e0b' : gun.weapon.color
        });
        this.emit({
            type: 'SHOT_TRACER',
            x: pose.tipX,
            y: pose.tipY,
            angle: pose.fireAngle,
            color: isLastCrit ? '#f59e0b' : gun.color,
            weaponId: gun.weapon.id
        });
        if (gun.weapon.id === 'RAILGUN') {
            const bounds = this.getArenaBounds();
            const enemyGun = gun.isBlue ? this.redGun : this.blueGun;
            const extra = (enemyGun && enemyGun.alive) ? [enemyGun] : [];
            const railObs = this.arenaObstacles.filter(o => o.type !== 'CRATE');
            const railBounces = Math.min(4, (gun.mods?.bonusBounces || 0) + chaosBonus + (customRules.extraBounces || 0));
            const segments = traceMultiBounceRay(pose.tipX, pose.tipY, pose.dirX, pose.dirY, 1500, railBounces, bounds, railObs, extra, this.arenaZones);
            const beamColor = isLastCrit ? '#fbbf24' : gun.color;
            for (let si = 0; si < segments.length; si++) {
                const seg = segments[si];
                this.emit({
                    type: 'RAIL_BEAM',
                    x1: seg.x1,
                    y1: seg.y1,
                    x2: seg.x2,
                    y2: seg.y2,
                    color: beamColor
                });
                if (seg.prismHit && seg.obs) {
                    const pcx = seg.obs.x + seg.obs.w * 0.5;
                    const pcy = seg.obs.y + seg.obs.h * 0.5;
                    const inAng = Math.atan2(seg.y2 - seg.y1, seg.x2 - seg.x1);
                    const noPrismObs = railObs.filter(o => o !== seg.obs);
                    for (const off of [-0.27, 0.27]) {
                        const a = inAng + off;
                        const dxS = Math.cos(a);
                        const dyS = Math.sin(a);
                        const splitSegs = traceMultiBounceRay(pcx + dxS * 30, pcy + dyS * 30, dxS, dyS, 900, 0, bounds, noPrismObs, extra, this.arenaZones);
                        for (let k = 0; k < splitSegs.length; k++) {
                            this.emit({
                                type: 'RAIL_BEAM',
                                x1: splitSegs[k].x1,
                                y1: splitSegs[k].y1,
                                x2: splitSegs[k].x2,
                                y2: splitSegs[k].y2,
                                color: '#34d399'
                            });
                        }
                    }
                }
            }
        }
        this.emit({
            type: 'SPARKS',
            x: pose.tipX,
            y: pose.tipY,
            count: totalBullets > 1 ? 12 : 6,
            color: '#fde047',
            speed: 5
        });

        if (isPrimaryTrigger) {
            const casingCount = gun.weapon.id === 'SHOTGUN' ? 2 : 1;
            for (let ci = 0; ci < casingCount; ci++) {
                this.emit({
                    type: 'CASING',
                    x: pose.cx,
                    y: gun.y + 4,
                    vx: -shotDir * (2.0 + ci * 0.9 + this.rng() * 2.5),
                    vy: -3.2 - ci * 0.7 - this.rng() * 2.2,
                    weaponId: gun.weapon.id,
                    isBlue: gun.isBlue
                });
            }
        } else if (gun.weapon.id === 'BURST') {
            this.emit({
                type: 'CASING',
                x: pose.cx,
                y: gun.y + 4,
                vx: -shotDir * (2.2 + this.rng() * 2.2),
                vy: -3.4 - this.rng() * 2.0,
                weaponId: gun.weapon.id,
                isBlue: gun.isBlue
            });
        }

        const kickScale = (gun.weapon.id === 'ROCKET' || gun.weapon.id === 'RAILGUN' || gun.weapon.id === 'MAGNUM' || gun.weapon.id === 'MORTAR')
            ? 1.3
            : ((gun.weapon.id === 'SMG' || gun.weapon.id === 'MINIGUN') ? 0.7 : 1.0);
        gun.slideKick = Math.round(10 * kickScale);
        gun.barrelHeat = Math.min(1.0, (gun.barrelHeat || 0) + 0.34);
        gun.scaleX = 1 + 0.24 * kickScale;
        gun.scaleY = Math.max(0.72, 1 - 0.18 * kickScale);

        // Burst weapons stay aimed forward until final burst shot, then flip cleanly
        const shouldFlipNow = gun.weapon.burstCount <= 1 || !isPrimaryTrigger && gun.burstShotsRemaining <= 0;
        const speedBoostMult = gun.speedBoostTimer > 0 ? 1.2 : 1;

        if (shouldFlipNow) {
            gun.facing *= -1;
            gun.vx = gun.facing * (gun.weapon.cruiseVx * gun.mods.cruiseMult + gun.weapon.recoilVxBoost * gun.mods.recoilMult) * speedBoostMult;
            gun.vy = gun.weapon.recoilVy * gun.mods.recoilMult;
            gun.angularVel = gun.weapon.torqueKick;
        } else {
            // Burst intermediate recoil pushes back without turning away from target yet
            gun.vx = -shotDir * 2.4;
            gun.vy = -3.8 * gun.mods.recoilMult;
            gun.angularVel = gun.weapon.torqueKick * 0.55;
        }

        this.emit({ type: 'SFX', name: 'SHOT', weaponId: gun.weapon.id, isCrit: isLastCrit, x: pose.tipX });
        this.emit({
            type: 'SHAKE',
            amount: gun.weapon.id === 'SHOTGUN' || gun.weapon.id === 'ROCKET' ? 7 : isLastCrit ? 5.5 : 3,
            dirX: -shotDir,
            dirY: -0.45
        });

        if (isPrimaryTrigger && isLastCrit) {
            this.emit({
                type: 'CALLOUT',
                x: gun.x + gun.w / 2,
                y: gun.y - 22,
                text: this.lang === 'en' ? 'CRIT ROUND!' : 'KRİTİK MERMİ!',
                color: '#f59e0b',
                scale: 0.95
            });
        }
    }

    updateGun(gun, dt, bounds, gravity) {
        if (!gun.alive) return;

        // Burst sequence queue
        if (gun.burstShotsRemaining > 0 && this.gameState === 'PLAYING') {
            gun.burstTimerMs -= dt * (1000 / 60);
            if (gun.burstTimerMs <= 0) {
                gun.burstShotsRemaining--;
                gun.burstTimerMs = gun.weapon.burstIntervalMs;
                this.spawnShotProjectiles(gun, gun.pendingBurstCrit, false);
                if (gun.burstShotsRemaining === 0) {
                    gun.pendingBurstCrit = false;
                    if (gun.overchargeTimer <= 0) {
                        gun.ammo--;
                        if (gun.ammo <= 0) {
                            gun.isReloading = true;
                            gun.reloadStart = this.simTimeMs;
                            gun.reloadSweetSpotFired = false;
                        }
                    }
                    this.emit({ type: 'HUD_DIRTY' });
                }
            }
        }

        if (gun.isReloading) {
            const mutator = this.getEffectiveMutator();
            const reloadDuration = gun.getEffectiveReloadTime(mutator);
            const reloadProgress = (this.simTimeMs - gun.reloadStart) / reloadDuration;
            const isHumanSide = gun.isBlue || this.isLocalTwoPlayerMode() || this.config.mode === 'P2P';
            if (isHumanSide && !gun.reloadSweetSpotFired && reloadProgress >= gun.mods.fastReloadThreshold && reloadProgress < 1) {
                gun.reloadSweetSpotFired = true;
                this.emit({ type: 'SFX', name: 'RELOAD_SWEET_SPOT', x: gun.x + gun.w / 2, isBlue: gun.isBlue });
            }
            if (reloadProgress >= 1) {
                gun.isReloading = false;
                gun.reloadSweetSpotFired = false;
                gun.ammo = gun.getEffectiveMaxAmmo(mutator);
                this.emit({ type: 'SFX', name: 'RELOAD_READY', x: gun.x + gun.w / 2, weaponId: gun.weapon.id });
                this.emit({
                    type: 'CALLOUT',
                    x: gun.x + gun.w / 2,
                    y: gun.y - 16,
                    text: this.lang === 'en' ? 'RELOADED' : 'ŞARJÖR DOLU',
                    color: gun.color,
                    scale: 0.85
                });
                this.emit({ type: 'HUD_DIRTY' });
            }
        }

        let buffExpired = false;
        const tickBuff = (field) => {
            if (gun[field] > 0) {
                gun[field] = Math.max(0, gun[field] - dt);
                if (gun[field] === 0) buffExpired = true;
            }
        };
        tickBuff('laserTimer');
        tickBuff('overchargeTimer');
        tickBuff('giantAmmoTimer');
        tickBuff('speedBoostTimer');
        tickBuff('empSlowTimer');
        if (buffExpired) this.emit({ type: 'HUD_DIRTY' });

        if (gun.spawnProtectTimer > 0) {
            gun.spawnProtectTimer = Math.max(0, gun.spawnProtectTimer - dt);
        }
        if (gun.spawnDeflectCooldown > 0) {
            gun.spawnDeflectCooldown = Math.max(0, gun.spawnDeflectCooldown - dt);
        }
        if (gun.portalCooldown > 0) {
            gun.portalCooldown = Math.max(0, gun.portalCooldown - dt);
        }
        if (gun._zoneFxTick > 0) {
            gun._zoneFxTick = Math.max(0, gun._zoneFxTick - dt);
        }

        // Boss Archetype abilities & Phase 2 Overdrive Enrage
        if (gun.isBoss && !gun.isBlue && this.gameState === 'PLAYING') {
            const stepMs = dt * (1000 / 60) * (this.hasBossHeatMod('HYPER_BOSS') ? 1.25 : 1.0);
            const en = this.lang === 'en';
            const winScore = this.getEffectiveWinScore();
            if (gun.bossPhase < 2 && ((winScore < 900 && this.blueScore >= Math.max(1, winScore - 1)) || (this.config.mode === 'SURVIVAL' && this.roundElapsedMs >= 8500))) {
                gun.bossPhase = 2;
                this.bossPhaseTriggered = true;
                gun.overchargeTimer = Math.max(gun.overchargeTimer, 180);
                this.emit({ type: 'SFX', name: 'BOSS_PHASE2', x: gun.x + gun.w / 2 });
                this.emit({ type: 'SHOCKWAVE', x: gun.x + gun.w / 2, y: gun.y + gun.h / 2, radius: 105, color: '#f43f5e' });
                this.emit({ type: 'CHROMATIC_FLASH', amount: 0.85, durationMs: 140 });
                this.emit({
                    type: 'CALLOUT',
                    x: gun.x + gun.w / 2,
                    y: gun.y - 26,
                    text: en ? 'PHASE 2: OVERDRIVE!' : 'FAZ 2: AŞIRI YÜK!',
                    color: '#f43f5e',
                    scale: 1.08
                });
            }
            if (gun.bossArchetype === 'IRON_TURTLE' && !gun.hasShield) {
                gun.bossShieldRegenMs -= stepMs;
                if (gun.bossShieldRegenMs <= 0) {
                    gun.hasShield = true;
                    gun.bossShieldRegenMs = gun.bossPhase >= 2 ? 4400 : 6800;
                    const rcx = gun.x + gun.w / 2;
                    const rcy = gun.y + gun.h / 2;
                    this.emit({ type: 'SFX', name: 'SHIELD_UP', x: rcx });
                    this.emit({ type: 'SHOCKWAVE', x: rcx, y: rcy, radius: 74, color: '#38bdf8' });
                    if (gun.bossPhase >= 2) {
                        const foeCx = this.blueGun.x + this.blueGun.w / 2;
                        const foeCy = this.blueGun.y + this.blueGun.h / 2;
                        const toFoe = Math.atan2(foeCy - rcy, foeCx - rcx);
                        for (const dyAngle of [-0.36, 0.36]) {
                            const sAngle = toFoe + dyAngle;
                            const shard = new Bullet(
                                rcx - 6,
                                rcy - 4,
                                Math.cos(sAngle) * 11,
                                Math.sin(sAngle) * 11,
                                false,
                                WEAPONS.PISTOL,
                                { id: this.nextBulletId++, bounces: 1 }
                            );
                            shard.w = 12;
                            shard.h = 8;
                            this.bullets.push(shard);
                        }
                    }
                    this.emit({
                        type: 'CALLOUT',
                        x: rcx,
                        y: gun.y - 22,
                        text: en ? 'AEGIS REBOOT!' : 'ZIRH YENİLENDİ!',
                        color: '#38bdf8',
                        scale: 0.92
                    });
                    this.emit({ type: 'HUD_DIRTY' });
                }
            } else if (gun.bossArchetype === 'VOLT_PHANTOM') {
                const executeBlink = (targetY) => {
                    const gcx = gun.x + gun.w / 2;
                    const gcy = gun.y + gun.h / 2;
                    this.emit({
                        type: 'PHASE_AFTERIMAGE',
                        x: gcx,
                        y: gcy,
                        w: gun.w,
                        h: gun.h,
                        angle: gun.angle,
                        facing: gun.facing,
                        weaponId: gun.weapon.id,
                        color: '#c084fc'
                    });
                    this.triggerEmpPulse(gcx, gcy, 58, false);
                    gun.vy = targetY > gun.y ? 1.5 : -3.5;
                    gun.y = targetY;
                    gun.bossBlinkTargetY = null;
                    gun.bossBlinkTelegraphMs = 0;
                    gun.bossAbilityCooldownMs = gun.bossPhase >= 2 ? 2900 : 4600;
                    this.emit({ type: 'SFX', name: 'PORTAL_WARP', x: gcx });
                    this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: 64, color: '#c084fc' });
                    this.emit({ type: 'SPARKS', x: gcx, y: gun.y + gun.h / 2, count: 12, color: '#22d3ee', speed: 5.5 });
                    this.emit({
                        type: 'CALLOUT',
                        x: gcx,
                        y: gun.y - 20,
                        text: en ? 'PHASE BLINK!' : 'FAZ SIÇRAMASI!',
                        color: '#c084fc',
                        scale: 0.92
                    });
                };
                const overlapsObsForBlink = (candY) => this.arenaObstacles.some(o =>
                    !(o.type === 'CAPACITOR' && (o.hp ?? 1) <= 0) &&
                    gun.x + gun.w + 4 > o.x &&
                    gun.x - 4 < o.x + o.w &&
                    candY + gun.h + 5 > o.y &&
                    candY - 5 < o.y + o.h
                );
                if (gun.bossBlinkTargetY !== null) {
                    gun.bossBlinkTelegraphMs = Math.max(0, (gun.bossBlinkTelegraphMs || 0) - stepMs);
                    const gcx = gun.x + gun.w / 2;
                    const gcy = gun.y + gun.h / 2;
                    const emergencyClose = this.bullets.some(b =>
                        b.active && b.isBlue &&
                        ((b.vx > 0 && b.x < gcx) || (b.vx < 0 && b.x > gcx)) &&
                        Math.abs(b.x - gcx) < 64 && Math.abs((b.y + b.h / 2) - gcy) < 44
                    );
                    if (gun.bossBlinkTelegraphMs <= 0 || emergencyClose) {
                        const minDestY = bounds.top + 16;
                        const maxDestY = bounds.bottom - gun.h - 16;
                        let safeY = clampValue(gun.bossBlinkTargetY, minDestY, maxDestY);
                        if (overlapsObsForBlink(safeY)) {
                            for (let step = 48; step <= 280; step += 48) {
                                const upY = clampValue(safeY - step, minDestY, maxDestY);
                                const dnY = clampValue(safeY + step, minDestY, maxDestY);
                                if (!overlapsObsForBlink(upY)) { safeY = upY; break; }
                                if (!overlapsObsForBlink(dnY)) { safeY = dnY; break; }
                            }
                        }
                        executeBlink(safeY);
                    }
                } else {
                    gun.bossAbilityCooldownMs = Math.max(0, gun.bossAbilityCooldownMs - stepMs);
                    if (gun.bossAbilityCooldownMs <= 0) {
                        const gcx = gun.x + gun.w / 2;
                        const gcy = gun.y + gun.h / 2;
                        for (let bIdx = 0; bIdx < this.bullets.length; bIdx++) {
                            const b = this.bullets[bIdx];
                            if (!b.active || !b.isBlue) continue;
                            const towardBoss = (b.vx > 0 && b.x < gcx) || (b.vx < 0 && b.x > gcx);
                            const distX = Math.abs(b.x - gcx);
                            if (towardBoss && distX < 235 && Math.abs((b.y + b.h / 2) - gcy) < 46) {
                                const midY = (bounds.top + bounds.bottom) * 0.5;
                                const shiftY = gcy < midY ? 128 : -128;
                                const minDestY = bounds.top + 16;
                                const maxDestY = bounds.bottom - gun.h - 16;
                                let destY = clampValue(gun.y + shiftY, minDestY, maxDestY);
                                if (overlapsObsForBlink(destY)) {
                                    const altY = clampValue(gun.y - shiftY, minDestY, maxDestY);
                                    if (!overlapsObsForBlink(altY)) {
                                        destY = altY;
                                    } else {
                                        for (let step = 48; step <= 280; step += 48) {
                                            const upY = clampValue(gun.y - step, minDestY, maxDestY);
                                            const dnY = clampValue(gun.y + step, minDestY, maxDestY);
                                            if (!overlapsObsForBlink(upY)) { destY = upY; break; }
                                            if (!overlapsObsForBlink(dnY)) { destY = dnY; break; }
                                        }
                                    }
                                }
                                if (distX < 80) {
                                    executeBlink(destY);
                                } else {
                                    gun.bossBlinkTargetY = destY;
                                    gun.bossBlinkTelegraphMs = gun.bossPhase >= 2 ? 240 : 320;
                                    this.emit({ type: 'SPARKS', x: gcx, y: destY + gun.h / 2, count: 8, color: '#c084fc', speed: 3.5 });
                                }
                                break;
                            }
                        }
                    }
                }
            } else if (gun.bossArchetype === 'PRISM_WEAVER') {
                gun.bossAbilityCooldownMs = Math.max(0, gun.bossAbilityCooldownMs - stepMs);
                if (gun.bossAbilityCooldownMs <= 0 && this.blueGun && this.blueGun.alive) {
                    const gcx = gun.x + gun.w / 2;
                    const gcy = gun.y + gun.h / 2;
                    const targetAng = Math.atan2(
                        (this.blueGun.y + this.blueGun.h / 2) - gcy,
                        (this.blueGun.x + this.blueGun.w / 2) - gcx
                    );
                    const offsets = gun.bossPhase >= 2 ? [-0.26, 0, 0.26] : [-0.22, 0.22];
                    const fanSpd = gun.bossPhase >= 2 ? 19.5 : 17.5;
                    const fanGroupId = this.nextShotGroupId++;
                    for (let k = 0; k < offsets.length; k++) {
                        if (this.bullets.length >= 44) break;
                        const a = targetAng + offsets[k];
                        const b = new Bullet(
                            gcx - 8,
                            gcy - 3,
                            Math.cos(a) * fanSpd,
                            Math.sin(a) * fanSpd,
                            false,
                            WEAPONS.PISTOL,
                            {
                                id: this.nextBulletId++,
                                bounces: 2,
                                shotGroupId: fanGroupId,
                                prismSplitDone: true,
                                prismBoosted: true
                            }
                        );
                        b.justSpawned = true;
                        this.bullets.push(b);
                    }
                    gun.speedBoostTimer = Math.max(gun.speedBoostTimer, 65);
                    this.emit({ type: 'SFX', name: 'PRISM_SPLIT', x: gcx });
                    this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: 64, color: '#10b981' });
                    this.emit({ type: 'SPARKS', x: gcx, y: gcy, count: 14, color: '#34d399', speed: 5.8 });
                    this.emit({
                        type: 'CALLOUT',
                        x: gcx,
                        y: gun.y - 22,
                        text: en ? 'PRISM FAN!' : 'PRİZMA YELPAZESİ!',
                        color: '#34d399',
                        scale: 0.94
                    });
                    gun.bossAbilityCooldownMs = gun.bossPhase >= 2 ? 3200 : 4400;
                }
            } else if (gun.bossArchetype === 'OMEGA_AEGIS') {
                gun.bossAbilityCooldownMs = Math.max(0, gun.bossAbilityCooldownMs - stepMs);
                if (gun.bossAbilityCooldownMs <= 0) {
                    const gcx = gun.x + gun.w / 2;
                    const gcy = gun.y + gun.h / 2;
                    const pulseRadius = gun.bossPhase >= 2 ? 120 : 88;
                    this.triggerEmpPulse(gcx, gcy, pulseRadius, false);
                    this.emit({ type: 'SFX', name: 'BOSS_ABILITY', x: gcx });
                    this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: pulseRadius + 16, color: '#38bdf8' });
                    this.emit({
                        type: 'CALLOUT',
                        x: gcx,
                        y: gun.y - 22,
                        text: en ? 'AEGIS PULSE!' : 'AEGİS NABZI!',
                        color: '#38bdf8',
                        scale: 0.94
                    });
                    const p = this.blueGun;
                    if (p.alive) {
                        const pcx = p.x + p.w / 2;
                        const pcy = p.y + p.h / 2;
                        const dist = Math.hypot(pcx - gcx, pcy - gcy);
                        if (dist > 1 && dist < 160) {
                            p.vx += ((pcx - gcx) / dist) * 4.5;
                            p.vy += ((pcy - gcy) / dist) * 2.5 - 1.5;
                        }
                    }
                    gun.bossAbilityCooldownMs = gun.bossPhase >= 2 ? 3600 : 4800;
                }
            } else if (gun.bossArchetype === 'CHRONO_WARDEN') {
                gun.bossAbilityCooldownMs = Math.max(0, gun.bossAbilityCooldownMs - stepMs);
                if (gun.bossAbilityCooldownMs <= 0) {
                    const gcx = gun.x + gun.w / 2;
                    const gcy = gun.y + gun.h / 2;
                    const stasisRad = gun.bossPhase >= 2 ? 310 : 250;
                    const stasisFrames = gun.bossPhase >= 2 ? 54 : 42;
                    let frozenAny = false;
                    for (let bi = 0; bi < this.bullets.length; bi++) {
                        const ob = this.bullets[bi];
                        if (!ob.active || ob.isBlue === gun.isBlue) continue;
                        const bx = ob.x + ob.w * 0.5;
                        const by = ob.y + ob.h * 0.5;
                        if (Math.hypot(bx - gcx, by - gcy) <= stasisRad) {
                            ob.stasisTimer = Math.max(ob.stasisTimer || 0, stasisFrames);
                            frozenAny = true;
                        }
                    }
                    if (gun.bossPhase >= 2 && this.blueGun && this.blueGun.alive) {
                        const tAng = Math.atan2((this.blueGun.y + this.blueGun.h * 0.5) - gcy, (this.blueGun.x + this.blueGun.w * 0.5) - gcx);
                        const cGroup = this.nextShotGroupId++;
                        for (const off of [-0.14, 0.14]) {
                            if (this.bullets.length >= 44) break;
                            const a = tAng + off;
                            const spd = 19.5;
                            const cb = new Bullet(
                                gcx - 8, gcy - 4,
                                Math.cos(a) * spd, Math.sin(a) * spd,
                                false, WEAPONS.PISTOL,
                                { id: this.nextBulletId++, bounces: 1, shotGroupId: cGroup }
                            );
                            cb.justSpawned = true;
                            this.bullets.push(cb);
                        }
                    }
                    this.emit({ type: 'SFX', name: 'BOSS_CHRONO_PULSE', x: gcx });
                    this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: stasisRad * 0.55, color: '#fbbf24' });
                    this.emit({ type: 'SHOCKWAVE', x: gcx, y: gcy, radius: stasisRad * 0.35, color: '#818cf8' });
                    this.emit({ type: 'SPARKS', x: gcx, y: gcy, count: frozenAny ? 18 : 12, color: '#fbbf24', speed: 5.5 });
                    this.emit({
                        type: 'CALLOUT',
                        x: gcx,
                        y: gun.y - 22,
                        text: uiStr('chronoPulseCallout', this.lang),
                        color: '#fbbf24',
                        scale: 0.96
                    });
                    const baseCd = gun.bossPhase >= 2 ? 3000 : 4200;
                    gun.bossAbilityCooldownMs = this.hasBossHeatMod('HYPER_BOSS') ? Math.round(baseCd * 0.8) : baseCd;
                }
            }
        }
        if ((gun.phaseCooldownMs || 0) > 0) {
            gun.phaseCooldownMs = Math.max(0, gun.phaseCooldownMs - dt * (1000 / 60));
        }
        if ((gun.deflectCooldownMs || 0) > 0) {
            gun.deflectCooldownMs = Math.max(0, gun.deflectCooldownMs - dt * (1000 / 60));
        }

        // Tap vs. Hold: Gyro Air-Brake & Focus Aim Sweep when fire button is held
        if (gun.isHoldingFocus && this.gameState === 'PLAYING') {
            const stepMs = dt * (1000 / 60);
            const prevSnapHold = gun.focusSnapHoldMs;
            gun.focusHoldMs += stepMs;
            if (gun.isReloading || gun.ammo <= 0 || !gun.alive) {
                gun.focusSnapHoldMs = 0;
            } else if (gun.canShoot(this.simTimeMs, this.getEffectiveMutator())) {
                gun.focusSnapHoldMs += gun.shotFiredDuringHold ? (stepMs * 0.4) : stepMs;
            }
            const focusReadyMs = gun.mods?.fastFocusCharge ? 280 : 420;
            if (prevSnapHold < focusReadyMs && gun.focusSnapHoldMs >= focusReadyMs) {
                this.emit({ type: 'SFX', name: 'FOCUS_ARMED', x: gun.x + gun.w / 2, isBlue: gun.isBlue });
            }
        } else {
            gun.focusHoldMs = 0;
            gun.focusSnapHoldMs = 0;
            gun.shotFiredDuringHold = false;
        }
        const focusBraking = gun.isFocusBraking();
        const gravScale = focusBraking ? 0.32 : 1.0;
        const gcxNow = gun.x + gun.w * 0.5;
        const gcyNow = gun.y + gun.h * 0.5;
        let inGravWell = false;
        let gravZoneRef = null;
        for (let z = 0; z < this.arenaZones.length; z++) {
            const zone = this.arenaZones[z];
            if (zone.kind === 'GRAV_WELL') {
                const dx = gcxNow - zone.cx;
                const dy = gcyNow - zone.cy;
                if (dx * dx + dy * dy <= (zone.radius * 1.05) * (zone.radius * 1.05)) {
                    inGravWell = true;
                    gravZoneRef = zone;
                    break;
                }
            }
        }

        gun.vy += gravity * gun.mods.gravityMult * gravScale * (inGravWell ? 0.35 : 1.0) * dt;
        if (focusBraking) {
            gun.vy *= Math.pow(0.86, dt);
        }

        for (let z = 0; z < this.arenaZones.length; z++) {
            const zone = this.arenaZones[z];
            if (zone.kind === 'GRAV_WELL' && zone === gravZoneRef) {
                const dx = zone.cx - gcxNow;
                const dy = zone.cy - gcyNow;
                const dist = Math.hypot(dx, dy);
                if (dist > 6) {
                    gun.vx += (dx / dist) * 0.22 * dt;
                    gun.vy += (dy / dist) * 0.22 * dt;
                }
                if ((gun._zoneFxTick || 0) <= 0) {
                    gun._zoneFxTick = 10;
                    this.emit({ type: 'SPARKS', x: gcxNow, y: gcyNow, count: 3, color: '#c084fc', speed: 2.8 });
                }
                continue;
            }
            if (zone.kind === 'CHRONO_FIELD') {
                const dx = gcxNow - zone.cx;
                const dy = gcyNow - zone.cy;
                if (dx * dx + dy * dy <= (zone.radius || 118) * (zone.radius || 118)) {
                    if (gun.isReloading) {
                        gun.reloadStart -= dt * (1000 / 60) * (zone.overclocked ? 0.72 : 0.5);
                    }
                    if ((gun._zoneFxTick || 0) <= 0) {
                        gun._zoneFxTick = 12;
                        this.emit({
                            type: 'SPARKS',
                            x: gcxNow,
                            y: gcyNow,
                            count: 3,
                            color: zone.overclocked ? '#fbbf24' : '#818cf8',
                            speed: 2.6
                        });
                    }
                }
                continue;
            }
            if (
                zone.kind === 'SPEED_GATE' &&
                gun.x + gun.w > zone.x &&
                gun.x < zone.x + zone.w &&
                gun.y + gun.h > zone.y &&
                gun.y < zone.y + zone.h
            ) {
                const hadBoost = gun.speedBoostTimer > 45;
                gun.speedBoostTimer = Math.max(gun.speedBoostTimer, 80);
                if (!hadBoost && (gun._zoneFxTick || 0) <= 0) {
                    gun._zoneFxTick = 26;
                    this.emit({ type: 'SFX', name: 'SPEED_GATE', x: gcxNow });
                    this.emit({ type: 'SHOCKWAVE', x: gcxNow, y: gcyNow, radius: 36, color: '#10b981' });
                    this.emit({ type: 'SPARKS', x: gcxNow, y: gcyNow, count: 8, color: '#34d399', speed: 4.8 });
                    this.emit({ type: 'HUD_DIRTY' });
                }
                continue;
            }
            if (
                (zone.kind === 'UPDRAFT' || zone.kind === 'HEAT_VENT') &&
                gun.x + gun.w > zone.x &&
                gun.x < zone.x + zone.w &&
                gun.y + gun.h > zone.y &&
                gun.y < zone.y + zone.h
            ) {
                gun.vy = Math.max(-8.8, gun.vy + (zone.liftY || -0.34) * dt);
                if ((gun._zoneFxTick || 0) <= 0) {
                    gun._zoneFxTick = 7;
                    this.emit({
                        type: 'SPARKS',
                        x: gcxNow,
                        y: gun.y + gun.h,
                        count: 3,
                        color: zone.kind === 'HEAT_VENT' ? '#fb923c' : '#67e8f9',
                        speed: 3.4
                    });
                }
            }
        }

        const speedMult = (gun.speedBoostTimer > 0 ? 1.24 : 1.0) * (focusBraking ? 0.42 : 1.0);
        const targetCruiseVx = gun.facing * gun.weapon.cruiseVx * gun.mods.cruiseMult * speedMult;
        gun.vx += (targetCruiseVx - gun.vx) * 0.065 * dt;

        gun.x += gun.vx * dt;
        gun.y += gun.vy * dt;

        if (focusBraking) {
            gun.aimSweepPhase += 0.078 * dt;
            const sweepPitch = Math.sin(gun.aimSweepPhase) * 0.68;
            gun.angularVel += (sweepPitch - gun.angle) * 0.28 * dt;
            gun.angularVel *= Math.pow(0.76, dt);
            gun.angle = clampValue(gun.angle + gun.angularVel * dt, -0.72, 0.72);
        } else {
            gun.aimSweepPhase = gun.angle;
            const targetPitch = clampValue(gun.vy * 0.036, -0.4, 0.4);
            const springForce = (targetPitch - gun.angle) * 0.18;
            gun.angularVel += springForce * dt;
            gun.angularVel *= Math.pow(0.82, dt);
            gun.angle = clampValue(gun.angle + gun.angularVel * dt, -0.48, 0.48);
        }

        gun.slideKick *= Math.pow(0.75, dt);
        gun.barrelHeat = Math.max(0, (gun.barrelHeat || 0) - 0.0055 * dt);
        gun.scaleX += (1 - gun.scaleX) * 0.2 * dt;
        gun.scaleY += (1 - gun.scaleY) * 0.2 * dt;

        if (gun.x <= bounds.left) {
            gun.x = bounds.left;
            gun.vx = Math.abs(gun.vx);
            if (gun.burstShotsRemaining <= 0) gun.facing = 1;
            gun.scaleX = 0.82;
            gun.scaleY = 1.18;
            this.emit({ type: 'SPARKS', x: gun.x, y: gun.y + gun.h / 2, count: 5, color: gun.color, speed: 3.5 });
        } else if (gun.x + gun.w >= bounds.right) {
            gun.x = bounds.right - gun.w;
            gun.vx = -Math.abs(gun.vx);
            if (gun.burstShotsRemaining <= 0) gun.facing = -1;
            gun.scaleX = 0.82;
            gun.scaleY = 1.18;
            this.emit({ type: 'SPARKS', x: gun.x + gun.w, y: gun.y + gun.h / 2, count: 5, color: gun.color, speed: 3.5 });
        }

        if (gun.y <= bounds.top) {
            gun.y = bounds.top;
            gun.vy = Math.abs(gun.vy) * 0.55;
            gun.scaleX = 1.15;
            gun.scaleY = 0.85;
        }
        if (gun.y + gun.h >= bounds.bottom) {
            gun.y = bounds.bottom - gun.h;
            gun.vy = -Math.max(4.5, Math.abs(gun.vy) * 0.82);
            gun.scaleX = 1.22;
            gun.scaleY = 0.78;
            this.emit({ type: 'SPARKS', x: gun.x + gun.w / 2, y: gun.y + gun.h, count: 6, color: '#94a3b8', speed: 3 });
        }

        for (let i = 0; i < this.arenaObstacles.length; i++) {
            const obs = this.arenaObstacles[i];
            if (obs.type === 'CAPACITOR' && (obs.hp ?? 1) <= 0) continue;
            const overlapX = Math.min(gun.x + gun.w, obs.x + obs.w) - Math.max(gun.x, obs.x);
            const overlapY = Math.min(gun.y + gun.h, obs.y + obs.h) - Math.max(gun.y, obs.y);
            if (overlapX > 0 && overlapY > 0) {
                if (obs.type === 'PORTAL') {
                    if ((gun.portalCooldown || 0) <= 0) {
                        const pair = (typeof obs.pairIndex === 'number' && this.arenaObstacles[obs.pairIndex]?.type === 'PORTAL')
                            ? this.arenaObstacles[obs.pairIndex]
                            : this.arenaObstacles.find(o => o.type === 'PORTAL' && o !== obs);
                        if (pair) {
                            const entryCx = obs.x + obs.w / 2;
                            const entryCy = obs.y + obs.h / 2;
                            const pairCx = pair.x + pair.w / 2;
                            const pairCy = pair.y + pair.h / 2;
                            const spd = Math.hypot(gun.vx, gun.vy);
                            const dirX = spd > 0.4 ? (gun.vx / spd) : gun.facing;
                            const dirY = spd > 0.4 ? (gun.vy / spd) : 0;
                            const exitCx = clampValue(
                                pairCx + dirX * (pair.w * 0.5 + gun.w * 0.5 + 10),
                                bounds.left + gun.w * 0.5 + 4,
                                bounds.right - gun.w * 0.5 - 4
                            );
                            const exitCy = clampValue(
                                pairCy + dirY * (pair.h * 0.5 + gun.h * 0.5 + 8),
                                bounds.top + gun.h * 0.5 + 4,
                                bounds.bottom - gun.h * 0.5 - 4
                            );
                            gun.x = exitCx - gun.w / 2;
                            gun.y = exitCy - gun.h / 2;
                            gun.vx = clampValue(gun.vx * 1.12, -13, 13);
                            gun.vy = clampValue(gun.vy * 1.08, -11, 11);
                            gun.portalCooldown = 48;
                            gun.bossBlinkTargetY = null;
                            gun.bossBlinkTelegraphMs = 0;
                            gun.scaleX = 1.24;
                            gun.scaleY = 0.78;
                            this.emit({ type: 'SFX', name: 'PORTAL_WARP', x: exitCx });
                            this.emit({ type: 'LIGHTNING_ARC', x1: entryCx, y1: entryCy, x2: pairCx, y2: pairCy, color: pair.color || '#c084fc' });
                            this.emit({ type: 'SHOCKWAVE', x: entryCx, y: entryCy, radius: 46, color: obs.color || '#22d3ee' });
                            this.emit({ type: 'SHOCKWAVE', x: exitCx, y: exitCy, radius: 52, color: pair.color || '#c084fc' });
                            this.emit({ type: 'SPARKS', x: exitCx, y: exitCy, count: 14, color: pair.color || '#c084fc', speed: 6 });
                            this.emit({
                                type: 'CALLOUT',
                                x: exitCx,
                                y: gun.y - 16,
                                text: this.lang === 'en' ? 'WARP!' : 'IŞINLANDI!',
                                color: pair.color || '#c084fc',
                                scale: 0.92
                            });
                            break;
                        }
                    }
                    continue;
                }
                const centerX = gun.x + gun.w / 2;
                const centerY = gun.y + gun.h / 2;
                const obsCenterX = obs.x + obs.w / 2;
                const obsCenterY = obs.y + obs.h / 2;

                if (overlapX < overlapY) {
                    if (centerX < obsCenterX) {
                        gun.x = obs.x - gun.w - 1;
                        if (gun.burstShotsRemaining <= 0) gun.facing = -1;
                        gun.vx = -Math.max(2.2, Math.abs(gun.vx) * 1.12);
                    } else {
                        gun.x = obs.x + obs.w + 1;
                        if (gun.burstShotsRemaining <= 0) gun.facing = 1;
                        gun.vx = Math.max(2.2, Math.abs(gun.vx) * 1.12);
                    }
                    gun.vy = -3.6;
                } else {
                    if (centerY < obsCenterY) {
                        gun.y = obs.y - gun.h - 1;
                        gun.vy = -Math.max(4.2, Math.abs(gun.vy) * 0.75);
                    } else {
                        gun.y = obs.y + obs.h + 1;
                        gun.vy = Math.max(1.5, Math.abs(gun.vy) * 0.65);
                    }
                }
                this.emit({ type: 'SPARKS', x: centerX, y: centerY, count: 7, color: obs.color, speed: 4.2 });
            }
        }
    }

    applyCrateBuff(gun, crate) {
        const side = gun.isBlue ? 'blue' : 'red';
        this.matchStats.cratesCollected[side]++;
        const crateX = crate.x + crate.w / 2;
        this.emit({ type: 'SHOCKWAVE', x: crateX, y: crate.y + crate.h / 2, radius: 70, color: gun.color });

        const en = this.lang === 'en';
        let effectiveCrateType = crate.type;
        if (effectiveCrateType === 'SHIELD' && !this.canGunGainShield(gun)) {
            effectiveCrateType = 'OVERCHARGE';
        }
        if (effectiveCrateType === 'SHIELD') {
            gun.hasShield = true;
            this.emit({ type: 'SFX', name: 'SHIELD_UP', x: crateX });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+SHIELD' : '+KALKAN', color: '#38bdf8', scale: 1.05 });
        } else if (effectiveCrateType === 'LASER') {
            gun.laserTimer = 420;
            this.emit({ type: 'SFX', name: 'POWERUP', x: crateX });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? 'LASER SIGHT' : 'LAZER NİŞAN', color: '#10b981', scale: 1.05 });
        } else if (effectiveCrateType === 'OVERCHARGE') {
            gun.overchargeTimer = 260;
            gun.isReloading = false;
            gun.ammo = gun.getEffectiveMaxAmmo(this.getEffectiveMutator());
            this.emit({ type: 'SFX', name: 'POWERUP', x: crateX });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? 'RAPID FIRE!' : 'SERİ ATEŞ!', color: '#f43f5e', scale: 1.05 });
        } else if (effectiveCrateType === 'GIANT_AMMO') {
            gun.giantAmmoTimer = 360;
            this.emit({ type: 'SFX', name: 'POWERUP', x: crateX });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? 'GIANT SHOT!' : 'DEV MERMİ!', color: '#f59e0b', scale: 1.05 });
        } else if (effectiveCrateType === 'SPEED_BOOST') {
            gun.speedBoostTimer = 360;
            this.emit({ type: 'SFX', name: 'POWERUP', x: crateX });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+SPEED BOOST' : '+HIZ ARTIŞI', color: '#22d3ee', scale: 1.05 });
        } else {
            let chosen = crate.weaponId || CRATE_POWER_WEAPONS[Math.floor(this.rng() * CRATE_POWER_WEAPONS.length)];
            if (chosen === gun.weapon.id) {
                const others = CRATE_POWER_WEAPONS.filter(w => w !== gun.weapon.id);
                if (others.length > 0) chosen = others[Math.floor(this.rng() * others.length)];
            }
            gun.assignWeapon(chosen, this.getEffectiveMutator());
            this.emit({ type: 'SFX', name: 'WEAPON_PICKUP', x: crateX, weaponId: gun.weapon.id });
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: localizeWeaponName(gun.weapon, this.lang), color: '#f59e0b', scale: 1.1 });
        }
        this.emit({ type: 'HUD_DIRTY' });
    }

    isBlastBlockedByBumper(originX, originY, targetX, targetY) {
        const dx = targetX - originX;
        const dy = targetY - originY;
        const dist = Math.hypot(dx, dy);
        if (dist <= 8) return false;
        const hit = raycastArena(
            originX,
            originY,
            dx / dist,
            dy / dist,
            dist,
            this.getArenaBounds(),
            this.arenaObstacles
        );
        return hit.hitType === 'BUMPER' && Math.hypot(hit.x - originX, hit.y - originY) < dist - 6;
    }

    queueObstacleRespawn(obs) {
        if (!obs) return;
        const arena = this.getEffectiveArena();
        if (obs.type === 'BARREL' && arena === 'REACTOR') {
            this.pendingObstacleRespawns.push({
                template: { ...obs, hp: obs.maxHp || 1 },
                delayFrames: 390,
                totalFrames: 390
            });
        } else if (obs.type === 'CRATE' && (arena === 'CANYON' || arena === 'PORTAL_LAB' || arena === 'SLIPSTREAM')) {
            const delay = arena === 'CANYON' ? 330 : 420;
            this.pendingObstacleRespawns.push({
                template: { ...obs, hp: obs.maxHp || 2 },
                delayFrames: delay,
                totalFrames: delay
            });
        }
    }

    spawnCrateSafely(crate) {
        if (!crate) return;
        const bounds = this.getArenaBounds();
        for (let attempt = 0; attempt < 6; attempt++) {
            const blocked = this.arenaObstacles.some(o =>
                crate.x < o.x + o.w + 4 &&
                crate.x + crate.w + 4 > o.x &&
                crate.targetY < o.y + o.h + 4 &&
                crate.targetY + crate.h + 4 > o.y
            );
            if (!blocked) break;
            const shift = (attempt % 2 === 0 ? 1 : -1) * (66 + attempt * 38);
            crate.x = clampValue(crate.x + shift, bounds.left + 64, bounds.right - 64 - crate.w);
        }
        this.supplyCrates.push(crate);
    }

    triggerBlastWave(x, y, radius, shooterIsBlue, sourceWeaponId, isRicochet = false, skipDirectTarget = false, depth = 0, isBarrelBlast = false, isShockwaveOnly = false) {
        if (depth > 4) return;
        this.emit({ type: 'BLAST_DETONATION', x, y, radius });
        this.emit({ type: 'IMPACT_BURST', x, y, color: isBarrelBlast ? '#ef4444' : '#fb923c', radius: Math.min(82, radius * 0.72) });
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: isBarrelBlast ? '#ef4444' : '#f97316' });
        this.emit({ type: 'SHOCKWAVE', x, y, radius: radius * 0.6, color: '#fef08a' });
        this.emit({ type: 'SPARKS', x, y, count: isBarrelBlast ? 30 : (isShockwaveOnly ? 14 : 24), color: isBarrelBlast ? '#ef4444' : '#f97316', speed: 8.5 });
        this.emit({ type: 'SHAKE', amount: isBarrelBlast ? 13 : (isShockwaveOnly ? 6 : 11) });
        this.emit({ type: 'SFX', name: isBarrelBlast ? 'BARREL_BLAST' : (isShockwaveOnly ? 'MINI_BLAST' : 'ROCKET_BLAST'), x });

        // Damage nearby crates and queue chained explosive barrels without index aliasing
        const triggeredBarrels = [];
        for (let i = this.arenaObstacles.length - 1; i >= 0; i--) {
            const obs = this.arenaObstacles[i];
            if (obs.type !== 'CRATE' && obs.type !== 'BARREL') continue;
            const ocx = obs.x + obs.w / 2;
            const ocy = obs.y + obs.h / 2;
            const d = Math.hypot(ocx - x, ocy - y);
            if (d <= radius + obs.w * 0.5) {
                if (isShockwaveOnly && obs.type === 'CRATE') {
                    obs.hp = Math.max(0, (obs.hp || 1) - 1);
                    if (obs.hp <= 0) {
                        this.arenaObstacles.splice(i, 1);
                        this.queueObstacleRespawn(obs);
                        this.matchStats.cratesDestroyed++;
                    }
                    this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 8, color: '#f59e0b', speed: 5 });
                } else {
                    this.arenaObstacles.splice(i, 1);
                    this.queueObstacleRespawn(obs);
                    if (obs.type === 'BARREL') {
                        this.matchStats.barrelDetonations++;
                        triggeredBarrels.push({ x: ocx, y: ocy, radius: obs.blastRadius || 122 });
                    } else {
                        this.matchStats.cratesDestroyed++;
                        this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 12, color: '#f59e0b', speed: 6 });
                    }
                }
            }
        }

        // Splash vs enemy (occluded by steel bumpers)
        const en = this.lang === 'en';
        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        const attacker = shooterIsBlue ? this.blueGun : this.redGun;
        const knockMult = attacker?.mods?.heavyKnockback ? 1.35 : 1.0;
        if (!skipDirectTarget && this.gameState === 'PLAYING' && enemy.alive && enemy.spawnProtectTimer <= 0) {
            const ecx = enemy.x + enemy.w / 2;
            const ecy = enemy.y + enemy.h / 2;
            const dist = Math.hypot(ecx - x, ecy - y);
            if (dist <= radius && !this.isBlastBlockedByBumper(x, y, ecx, ecy)) {
                const trial = this.getCurrentTrial();
                const ricochetRequired = Boolean(
                    (trial && trial.requireRicochetKill && shooterIsBlue) ||
                    this.getEffectiveMutator() === 'RICOCHET_ONLY'
                );
                const blockedByRicochetRule = Boolean(ricochetRequired && !isRicochet && !isBarrelBlast);
                if (!isShockwaveOnly && dist <= radius * 0.68 && !blockedByRicochetRule) {
                    const label = isBarrelBlast
                        ? (en ? 'BARREL BLAST!' : 'VARİL PATLAMASI!')
                        : (en ? 'BLAST KO!' : 'PATLAMA İMHASI!');
                    this.damageOrKillGun(enemy, shooterIsBlue, label, (ecx >= x ? 1 : -1) * 7 * knockMult, isRicochet, sourceWeaponId, isBarrelBlast);
                } else {
                    const angle = Math.atan2(ecy - y, ecx - x);
                    const impulse = (isShockwaveOnly ? 6.0 : 7.5) * knockMult;
                    enemy.vx += Math.cos(angle) * impulse;
                    enemy.vy += Math.sin(angle) * impulse - 3;
                    this.emit({
                        type: 'CALLOUT',
                        x: ecx,
                        y: enemy.y - 18,
                        text: blockedByRicochetRule ? (en ? 'RICOCHET ONLY!' : 'SEKTİRME ŞART!') : (en ? 'SHOCKWAVE!' : 'ŞOK DALGASI!'),
                        color: blockedByRicochetRule ? '#fbbf24' : '#fb923c',
                        scale: 0.92
                    });
                }
            }
        }

        // Fair close-quarters self-splash (knockback + shield break if hugging blast core)
        const self = shooterIsBlue ? this.blueGun : this.redGun;
        if (self.alive && self.spawnProtectTimer <= 0) {
            const scx = self.x + self.w / 2;
            const scy = self.y + self.h / 2;
            const selfDist = Math.hypot(scx - x, scy - y);
            if (selfDist <= radius * 0.72 && !this.isBlastBlockedByBumper(x, y, scx, scy)) {
                const angle = Math.atan2(scy - y, scx - x);
                self.vx += Math.cos(angle) * (isShockwaveOnly ? 5.2 : 7.0);
                self.vy += Math.sin(angle) * (isShockwaveOnly ? 5.2 : 7.0) - 2.5;
                const selfShieldFrac = (isBarrelBlast || sourceWeaponId === 'ROCKET') ? 0.38 : 0.22;
                if (!skipDirectTarget && !isShockwaveOnly && selfDist <= radius * selfShieldFrac && self.hasShield) {
                    self.hasShield = false;
                    self.spawnProtectTimer = Math.max(self.spawnProtectTimer, 18);
                    this.matchStats.selfHits[shooterIsBlue ? 'blue' : 'red']++;
                    this.emit({ type: 'SFX', name: 'SHIELD_BREAK', x: scx });
                    this.emit({ type: 'HIT_SILHOUETTE', side: shooterIsBlue ? 'blue' : 'red', durationMs: 42 });
                    this.emit({ type: 'CALLOUT', x: scx, y: self.y - 18, text: en ? 'SELF SHOCK!' : 'KENDİ ŞOKUN!', color: '#fb923c', scale: 0.9 });
                    this.emit({ type: 'HUD_DIRTY' });
                }
            }
        }

        for (let bIdx = 0; bIdx < triggeredBarrels.length; bIdx++) {
            const tb = triggeredBarrels[bIdx];
            this.triggerBlastWave(tb.x, tb.y, tb.radius, shooterIsBlue, sourceWeaponId, isRicochet, false, depth + 1, true);
        }
    }

    triggerEmpPulse(x, y, radius, shooterIsBlue, options = {}) {
        const isCapacitor = Boolean(options.isCapacitor);
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: '#22d3ee' });
        this.emit({ type: 'SPARKS', x, y, count: isCapacitor ? 22 : 16, color: '#22d3ee', speed: isCapacitor ? 7.5 : 6.5 });
        if (!isCapacitor) {
            this.emit({ type: 'SFX', name: 'EMP_ZAP', x });
        }

        for (let i = 0; i < this.bullets.length; i++) {
            const ob = this.bullets[i];
            if (!ob.active || ob.isBlue === shooterIsBlue || ob.weapon.id === 'RAILGUN') continue;
            const bx = ob.x + ob.w / 2;
            const by = ob.y + ob.h / 2;
            const d = Math.hypot(bx - x, by - y);
            if (d <= radius) {
                ob.active = false;
                if (isCapacitor) {
                    this.emit({ type: 'LIGHTNING_ARC', x1: x, y1: y, x2: bx, y2: by, color: '#22d3ee' });
                }
                this.emit({ type: 'SPARKS', x: bx, y: by, count: 6, color: '#22d3ee', speed: 4 });
            }
        }

        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        if (enemy.alive && enemy.spawnProtectTimer <= 0) {
            const ecx = enemy.x + enemy.w / 2;
            const ecy = enemy.y + enemy.h / 2;
            const d = Math.hypot(ecx - x, ecy - y);
            if (d <= radius) {
                enemy.empSlowTimer = Math.max(enemy.empSlowTimer || 0, isCapacitor ? 180 : 110);
                if (isCapacitor) {
                    const en = this.lang === 'en';
                    this.emit({ type: 'LIGHTNING_ARC', x1: x, y1: y, x2: ecx, y2: ecy, color: '#67e8f9' });
                    const ang = Math.atan2(ecy - y, ecx - x);
                    enemy.vx += Math.cos(ang) * 5.2;
                    enemy.vy += Math.sin(ang) * 4.4 - 2.2;
                    if (enemy.hasShield && d <= radius * 0.78) {
                        enemy.hasShield = false;
                        enemy.spawnProtectTimer = Math.max(enemy.spawnProtectTimer, 18);
                        enemy.spawnProtectKind = 'SHIELD_BREAK';
                        this.matchStats.shieldsBroken[shooterIsBlue ? 'blue' : 'red']++;
                        this.emit({ type: 'SFX', name: 'SHIELD_BREAK', x: ecx });
                        this.emit({ type: 'SHOCKWAVE', x: ecx, y: ecy, radius: 52, color: '#22d3ee' });
                        if (enemy.mods?.shieldBreakPulse) {
                            this.triggerEmpPulse(ecx, ecy, 115, enemy.isBlue);
                        }
                        const attacker = shooterIsBlue ? this.blueGun : this.redGun;
                        if (attacker?.alive && attacker.mods?.vampiricShield && !attacker.hasShield && this.canGunGainShield(attacker)) {
                            attacker.hasShield = true;
                            this.emit({ type: 'SFX', name: 'SHIELD_UP', x: attacker.x + attacker.w / 2 });
                            this.emit({ type: 'CALLOUT', x: attacker.x + attacker.w / 2, y: attacker.y - 26, text: en ? '+SHIELD REFILL!' : '+KALKAN YENİLENDİ!', color: '#34d399', scale: 0.92 });
                        }
                        if (attacker?.alive && attacker.mods?.vampDrum) {
                            const effMax = attacker.getEffectiveMaxAmmo(this.getEffectiveMutator());
                            attacker.isReloading = false;
                            attacker.reloadSweetSpotFired = false;
                            attacker.ammo = Math.min(effMax, attacker.ammo + 2);
                            attacker.nextShotCrit = true;
                            this.emit({ type: 'SFX', name: 'CRIT_CHAMBERED', x: attacker.x + attacker.w / 2, isBlue: attacker.isBlue });
                        }
                    }
                    this.emit({
                        type: 'CALLOUT',
                        x: ecx,
                        y: enemy.y - 20,
                        text: en ? 'EMP STUN!' : 'EMP ŞOK!',
                        color: '#67e8f9',
                        scale: 0.96
                    });
                }
                this.emit({ type: 'HUD_DIRTY' });
            }
        }
    }

    triggerPinballShockwave(x, y, shooterIsBlue) {
        const radius = 82;
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: '#fb923c' });
        this.emit({ type: 'SPARKS', x, y, count: 10, color: '#fb923c', speed: 5.8 });
        this.emit({ type: 'SHAKE', amount: 3 });

        // Damage nearby crates inside Pinball Shockwave
        for (let i = this.arenaObstacles.length - 1; i >= 0; i--) {
            const obs = this.arenaObstacles[i];
            if (obs.type !== 'CRATE') continue;
            const ocx = obs.x + obs.w / 2;
            const ocy = obs.y + obs.h / 2;
            if (Math.hypot(ocx - x, ocy - y) <= radius + obs.w * 0.4) {
                obs.hp--;
                if (obs.hp <= 0) {
                    this.arenaObstacles.splice(i, 1);
                    this.queueObstacleRespawn(obs);
                    this.matchStats.cratesDestroyed++;
                    this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 8, color: '#f59e0b', speed: 5 });
                }
            }
        }

        // Physical impulse push on enemy gun within Pinball Shockwave radius
        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        if (enemy && enemy.alive && enemy.spawnProtectTimer <= 0) {
            const ecx = enemy.x + enemy.w / 2;
            const ecy = enemy.y + enemy.h / 2;
            const d = Math.hypot(ecx - x, ecy - y);
            if (d <= radius) {
                const ang = Math.atan2(ecy - y, ecx - x);
                enemy.vx += Math.cos(ang) * 5.2;
                enemy.vy += Math.sin(ang) * 5.2 - 2.4;
                this.emit({
                    type: 'CALLOUT',
                    x: ecx,
                    y: enemy.y - 16,
                    text: this.lang === 'en' ? 'PINBALL WAVE!' : 'PİNGBALL DALGASI!',
                    color: '#fb923c',
                    scale: 0.86
                });
            }
        }
    }

    damageOrKillGun(target, killerIsBlue, calloutText, pushVx, isRicochet, sourceWeaponId, isBarrelBlast = false, styleMeta = {}) {
        if (this.gameState !== 'PLAYING' || !target.alive || target.spawnProtectTimer > 0) return;

        if (killerIsBlue && this.config.mode === 'TRAINING' && this.trainingTelemetry) {
            this.trainingTelemetry.hits++;
        }

        const bypassShield = Boolean(styleMeta?.pierceShield);
        if (target.hasShield && !bypassShield) {
            const en = this.lang === 'en';
            target.hasShield = false;
            target.vx = pushVx;
            target.vy = -5.0;
            const shieldIFrames = 8;
            target.spawnProtectTimer = Math.max(target.spawnProtectTimer, shieldIFrames);
            target.spawnProtectKind = 'SHIELD_BREAK';
            this.matchStats.shieldsBroken[killerIsBlue ? 'blue' : 'red']++;
            this.emit({ type: 'SFX', name: 'SHIELD_BREAK', x: target.x + target.w / 2 });
            this.emit({
                type: 'HIT_SILHOUETTE',
                side: target.isBlue ? 'blue' : 'red',
                durationMs: 42,
                fatal: false,
                x: target.x,
                y: target.y,
                w: target.w,
                h: target.h,
                angle: target.angle,
                facing: target.facing,
                weaponId: target.weapon.id
            });
            this.triggerHitStop(55);
            this.emit({ type: 'SHAKE', amount: 8 });
            this.emit({ type: 'SHOCKWAVE', x: target.x + target.w / 2, y: target.y + target.h / 2, radius: 75, color: '#38bdf8' });
            this.emit({ type: 'IMPACT_BURST', x: target.x + target.w / 2, y: target.y + target.h / 2, color: '#38bdf8', radius: 52 });
            this.emit({ type: 'CALLOUT', x: target.x + target.w / 2, y: target.y - 20, text: en ? 'SHIELD BROKEN!' : 'KALKAN KIRILDI!', color: '#38bdf8', scale: 1.05 });

            if (target.mods.shieldBreakPulse) {
                this.triggerEmpPulse(target.x + target.w / 2, target.y + target.h / 2, 115, target.isBlue);
                this.emit({
                    type: 'CALLOUT',
                    x: target.x + target.w / 2,
                    y: target.y - 42,
                    text: en ? 'SYNERGY: AEGIS NOVA!' : 'SİNERJİ: AEGİS NOVA!',
                    color: '#34d399',
                    scale: 0.92
                });
            }

            const attacker = killerIsBlue ? this.blueGun : this.redGun;
            if (attacker.alive && attacker.mods.vampiricShield && !attacker.hasShield && this.canGunGainShield(attacker)) {
                attacker.hasShield = true;
                this.emit({ type: 'SFX', name: 'SHIELD_UP', x: attacker.x + attacker.w / 2 });
                this.emit({ type: 'CALLOUT', x: attacker.x + attacker.w / 2, y: attacker.y - 26, text: en ? '+SHIELD REFILL!' : '+KALKAN YENİLENDİ!', color: '#34d399', scale: 0.92 });
            }
            if (attacker.alive && attacker.mods.vampDrum) {
                const effMax = attacker.getEffectiveMaxAmmo(this.getEffectiveMutator());
                attacker.isReloading = false;
                attacker.reloadSweetSpotFired = false;
                attacker.ammo = Math.min(effMax, attacker.ammo + 2);
                attacker.nextShotCrit = true;
                this.emit({ type: 'SFX', name: 'CRIT_CHAMBERED', x: attacker.x + attacker.w / 2, isBlue: attacker.isBlue });
                this.emit({ type: 'CALLOUT', x: attacker.x + attacker.w / 2, y: attacker.y - 44, text: en ? 'PARRY REFILL + CRIT!' : 'ŞARJÖR +2 & KRİTİK!', color: '#fde047', scale: 0.94 });
            }
            this.emit({ type: 'HUD_DIRTY' });
            return;
        }

        target.hasShield = false;
        target.alive = false;
        this.emit({
            type: 'HIT_SILHOUETTE',
            side: target.isBlue ? 'blue' : 'red',
            durationMs: 55,
            x: target.x,
            y: target.y,
            w: target.w,
            h: target.h,
            angle: target.angle,
            facing: target.facing,
            weaponId: target.weapon.id
        });
        this.emit({ type: 'SHATTER_GUN', x: target.x + target.w / 2, y: target.y + target.h / 2, color: target.color });
        this.emit({ type: 'IMPACT_BURST', x: target.x + target.w / 2, y: target.y + target.h / 2, color: killerIsBlue ? '#38bdf8' : '#f43f5e', radius: 66 });
        this.emit({ type: 'SFX', name: 'KILL_EXPLOSION', x: target.x + target.w / 2 });
        this.triggerHitStop(this.config.mode === 'TRAINING' && this.trainingContinuousMode ? 48 : 95);
        this.triggerSlowMo(
            this.config.mode === 'TRAINING' && this.trainingContinuousMode ? 0.55 : 0.24,
            this.config.mode === 'TRAINING' && this.trainingContinuousMode ? 240 : 900
        );
        this.emit({ type: 'SHAKE', amount: 18, dirX: Math.sign(pushVx || 1), dirY: -0.32 });
        this.emit({ type: 'CHROMATIC_FLASH', amount: 1.0 });
        this.emit({ type: 'KILL_FOCUS', x: target.x + target.w / 2, y: target.y + target.h / 2 });

        if (isRicochet) {
            this.matchStats.ricochetKills[killerIsBlue ? 'blue' : 'red']++;
        }
        if (styleMeta && styleMeta.isAirHit) {
            this.matchStats.airKills[killerIsBlue ? 'blue' : 'red']++;
        }

        if (killerIsBlue) {
            this.blueScore++;
            this.matchStats.killsByBlue++;
            if (sourceWeaponId && WEAPONS[sourceWeaponId]) {
                this.matchStats.weaponKillsByBlue[sourceWeaponId] = (this.matchStats.weaponKillsByBlue[sourceWeaponId] || 0) + 1;
            }
            if (isRicochet) this.matchStats.ricochetKillByBlue = true;
            if (isBarrelBlast) this.matchStats.barrelKillByBlue = true;
            if (['ROCKET', 'BURST', 'SHOCK', 'FLAK', 'SAW', 'MORTAR', 'MINIGUN'].includes(sourceWeaponId)) {
                this.matchStats.heavyArsenalRoundWinByBlue = true;
            }
        } else {
            this.redScore++;
            if (this.config.mode === 'SURVIVAL') {
                this.survivalLives = Math.max(0, this.survivalLives - 1);
            }
        }

        this.lastRoundWinner = killerIsBlue ? 'blue' : 'red';
        const roundTags = [];
        if (isRicochet) roundTags.push('RICOCHET');
        if (styleMeta && styleMeta.isAirHit) roundTags.push('AIR');
        if (styleMeta && styleMeta.isCrit) roundTags.push('CRIT');
        if (isBarrelBlast) roundTags.push('BARREL');
        if (this.roundBestParryCombo >= 2 || this.parryCombo >= 2) roundTags.push('PARRY');
        if ((this.roundMaxDeflectRally || 0) >= 1) roundTags.push('RALLY');
        if (this.roundElapsedMs < 4000) roundTags.push('FAST');
        if (this.config.mode !== 'SURVIVAL' && this.config.mode !== 'TRAINING') {
            const winTarget = this.getEffectiveWinScore();
            const blueDef = this.redScore - this.blueScore;
            const redDef = this.blueScore - this.redScore;
            if (blueDef > this.maxDeficit.blue) this.maxDeficit.blue = blueDef;
            if (redDef > this.maxDeficit.red) this.maxDeficit.red = redDef;
            const winnerSide = this.lastRoundWinner;
            const winnerScore = killerIsBlue ? this.blueScore : this.redScore;
            const loserScore = killerIsBlue ? this.redScore : this.blueScore;
            const isComeback = this.maxDeficit[winnerSide] >= 2 && winnerScore >= loserScore && !this.comebackAnnounced[winnerSide];
            const isClutch = winTarget >= 3 && loserScore === winTarget - 1 && winnerScore < winTarget;
            if (isComeback) roundTags.push('COMEBACK');
            if (isClutch) roundTags.push('CLUTCH');
            const isHumanWinner = winnerSide === 'blue' || this.isLocalTwoPlayerMode() || this.config.mode === 'P2P';
            if ((isComeback || isClutch) && isHumanWinner) {
                if (isComeback) this.comebackAnnounced[winnerSide] = true;
                const callKey = isComeback ? 'comebackCallout' : 'clutchCallout';
                this.emit({ type: 'SFX', name: 'CLUTCH', x: WORLD_W * 0.5 });
                this.emit({
                    type: 'CALLOUT',
                    x: WORLD_W * 0.5,
                    y: ARENA_TOP + 54,
                    text: uiStr(callKey, this.lang),
                    color: '#fde047',
                    scale: 1.15
                });
            }
        }
        this.roundHistory.push({
            round: this.currentRound,
            winner: this.lastRoundWinner,
            blueWeapon: this.blueGun.weapon.id,
            redWeapon: this.redGun.weapon.id,
            killerWeapon: sourceWeaponId || (killerIsBlue ? this.blueGun.weapon.id : this.redGun.weapon.id),
            tags: roundTags,
            durationSec: Math.round((this.roundElapsedMs / 1000) * 10) / 10
        });
        if (this.config.mode === 'TRAINING' && this.roundHistory.length > 30) {
            this.roundHistory.splice(0, this.roundHistory.length - 30);
        }
        const attackerGun = killerIsBlue ? this.blueGun : this.redGun;
        const enKill = this.lang === 'en';
        this.emit({
            type: 'KILL_VECTOR',
            x1: attackerGun.x + attackerGun.w / 2,
            y1: attackerGun.y + attackerGun.h / 2,
            x2: target.x + target.w / 2,
            y2: target.y + target.h / 2,
            killerIsBlue,
            color: killerIsBlue ? '#38bdf8' : '#f43f5e',
            label: enKill
                ? (killerIsBlue ? 'BLUE SCORED!' : 'RED SCORED!')
                : (killerIsBlue ? 'MAVİ VURDU!' : 'KIRMIZI VURDU!')
        });
        this.emit({
            type: 'SCORE_UPDATED',
            blueScore: this.blueScore,
            redScore: this.redScore,
            survivalWave: this.survivalWave,
            survivalLives: this.survivalLives
        });
        this.emit({
            type: 'CALLOUT',
            x: target.x + target.w / 2,
            y: target.y - 15,
            text: calloutText,
            color: killerIsBlue ? '#38bdf8' : '#f43f5e',
            scale: 1.25
        });

        const winTargetFin = this.getEffectiveWinScore();
        const isMatchFinisher = this.config.mode !== 'TRAINING' && (
            this.config.mode === 'SURVIVAL'
                ? this.survivalLives <= 0
                : (this.blueScore >= winTargetFin || this.redScore >= winTargetFin)
        );
        if (isMatchFinisher) {
            this.emit({
                type: 'MATCH_FINISHER',
                x: target.x + target.w / 2,
                y: target.y + target.h / 2,
                killerIsBlue,
                weaponId: sourceWeaponId || attackerGun.weapon.id,
                styleTag: roundTags[0] || ''
            });
            this.emit({ type: 'SFX', name: 'MATCH_FINISHER', x: target.x + target.w / 2, killerIsBlue });
        }

        this.handleRoundPointScored(killerIsBlue);
    }

    shatterFlakBullet(b, x, y, nx = 0, ny = 0) {
        if (!b || !b.isFlak || b.flakShattered || !b.active) return false;
        b.flakShattered = true;
        b.isFlakShard = true;
        const spd = Math.min(36, Math.max(10.5, Math.hypot(b.vx, b.vy) * 0.74));
        const baseAng = Math.atan2(b.vy, b.vx);
        const shardW = Math.max(8, Math.round(b.baseW * 0.68));
        const shardH = Math.max(5, Math.round(b.baseH * 0.56));
        const clampShardVec = (ang) => {
            let vx = Math.cos(ang) * spd;
            let vy = Math.sin(ang) * spd;
            if (nx !== 0 && vx * nx < spd * 0.16) vx = nx * spd * 0.24;
            if (ny !== 0 && vy * ny < spd * 0.16) vy = ny * spd * 0.24;
            const curSpd = Math.hypot(vx, vy) || 1;
            return {
                vx: clampValue((vx / curSpd) * spd, -40, 40),
                vy: clampValue((vy / curSpd) * spd, -26, 26)
            };
        };
        const centerVec = clampShardVec(baseAng);
        const shardHeavy = Boolean(b.isCrit || b.pierceShield);
        b.w = shardW;
        b.h = shardH;
        b.baseW = shardW;
        b.baseH = shardH;
        b.scaleFactor = 1;
        b.blastRadius = 0;
        b.isShockwaveOnly = false;
        b.reversalRound = false;
        b.growthPerFrame = 0;
        b.pinballBounceShockwave = false;
        b.hasHeavyAdvantage = shardHeavy;
        b.bouncesLeft = Math.min(1, b.bouncesLeft || 0);
        b.vx = centerVec.vx;
        b.vy = centerVec.vy;
        b.x = x - shardW * 0.5 + nx * 2;
        b.y = y - shardH * 0.5 + ny * 2;
        b.prevX = b.x;
        b.prevY = b.y;
        b.trail.length = 0;

        for (const off of [-0.31, 0.31]) {
            if (this.bullets.length >= 44) break;
            const sv = clampShardVec(baseAng + off);
            const shard = new Bullet(
                x - shardW * 0.5 + nx * 2,
                y - shardH * 0.5 + ny * 2,
                sv.vx,
                sv.vy,
                b.isBlue,
                b.weapon,
                {
                    id: this.nextBulletId++,
                    isCrit: b.isCrit,
                    bounces: Math.min(1, b.bouncesLeft || 0),
                    blastRadius: 0,
                    isShockwaveOnly: false,
                    empRadius: 0,
                    pierceCrates: b.pierceCrates,
                    pierceShield: b.pierceShield,
                    bounceSpeedMult: b.bounceSpeedMult,
                    hasHeavyAdvantage: shardHeavy,
                    homingStrength: b.homingStrength,
                    reversalRound: false,
                    growthPerFrame: 0,
                    shotGroupId: b.shotGroupId,
                    isFocusShot: b.isFocusShot,
                    firedHighAirborne: b.firedHighAirborne,
                    isFlak: true,
                    flakShattered: true,
                    isFlakShard: true,
                    prismSplitDone: b.prismSplitDone,
                    prismBoosted: b.prismBoosted
                }
            );
            shard.w = shardW;
            shard.h = shardH;
            shard.baseW = shardW;
            shard.baseH = shardH;
            shard.scaleFactor = 1;
            shard.bouncedCount = Math.max(1, b.bouncedCount);
            shard.wallOrBumperBounces = Math.max(1, b.wallOrBumperBounces);
            shard.heatedByVent = b.heatedByVent;
            shard.orbitalBoosted = b.orbitalBoosted;
            shard.portalBoosted = b.portalBoosted;
            shard.gateBoosted = b.gateBoosted;
            shard.justSpawned = true;
            this.bullets.push(shard);
        }

        this.emit({ type: 'SFX', name: 'FLAK_BURST', x });
        this.emit({ type: 'SHOCKWAVE', x, y, radius: 42, color: '#34d399' });
        this.emit({ type: 'SPARKS', x, y, count: 14, color: '#6ee7b7', speed: 6.4 });
        return true;
    }

    triggerRicochetSplit(b, x, y, nx = 0, ny = 0) {
        if (!b || !b.active || !b.ricochetSplit || b.ricochetSplitDone || b.isFlakShard) return false;
        b.ricochetSplitDone = true;
        const speedBoost = b.shatterStorm ? 1.08 : 0.96;
        const spd = Math.min(42, Math.max(10, Math.hypot(b.vx, b.vy) * speedBoost));
        const shardSpd = spd * (b.shatterStorm ? 0.98 : 0.80);
        const baseAng = Math.atan2(b.vy, b.vx);
        const angA = baseAng - 0.28;
        const angB = baseAng + 0.28;
        b.vx = clampValue(Math.cos(angA) * spd, -44, 44);
        b.vy = clampValue(Math.sin(angA) * spd, -28, 28);
        if (b.shatterStorm) b.bouncesLeft = Math.min(6, (b.bouncesLeft || 0) + 1);

        if (this.bullets.length < 44) {
            const shardW = Math.max(8, Math.round(b.baseW * 0.76));
            const shardH = Math.max(5, Math.round(b.baseH * 0.72));
            const child = new Bullet(
                x - shardW * 0.5 + nx * 2,
                y - shardH * 0.5 + ny * 2,
                clampValue(Math.cos(angB) * shardSpd, -44, 44),
                clampValue(Math.sin(angB) * shardSpd, -28, 28),
                b.isBlue,
                b.weapon,
                {
                    id: this.nextBulletId++,
                    isCrit: false,
                    bounces: b.shatterStorm ? 1 : 0,
                    blastRadius: 0,
                    isShockwaveOnly: false,
                    empRadius: 0,
                    pierceCrates: b.pierceCrates,
                    pierceShield: false,
                    bounceSpeedMult: b.bounceSpeedMult,
                    hasHeavyAdvantage: Boolean(b.shatterStorm),
                    homingStrength: (b.homingStrength || 0) + (b.mirrorBarrage ? 0.16 : 0),
                    reversalRound: false,
                    growthPerFrame: 0,
                    shotGroupId: b.shotGroupId,
                    isFocusShot: b.isFocusShot,
                    firedHighAirborne: b.firedHighAirborne,
                    ricochetSplit: false,
                    ricochetSplitDone: true,
                    shatterStorm: b.shatterStorm,
                    mirrorBarrage: b.mirrorBarrage
                }
            );
            child.w = shardW;
            child.h = shardH;
            child.baseW = shardW;
            child.baseH = shardH;
            child.bouncedCount = Math.max(1, b.bouncedCount);
            child.wallOrBumperBounces = Math.max(1, b.wallOrBumperBounces);
            child.mirrorCooldown = Math.max(b.mirrorCooldown || 0, 6);
            child.justSpawned = true;
            this.bullets.push(child);
        }
        this.emit({ type: 'SFX', name: 'PRISM_SPLIT', x });
        this.emit({ type: 'SHOCKWAVE', x, y, radius: 34, color: '#06b6d4' });
        this.emit({ type: 'SPARKS', x, y, count: 10, color: '#67e8f9', speed: 5.5 });
        return true;
    }

    getBulletParryPower(b) {
        if (b.weapon.id === 'RAILGUN') return 3;
        if (b.isSaw || b.hasHeavyAdvantage || b.weapon.id === 'ROCKET') return 2;
        return 1;
    }

    checkCollisions() {
        // 1. Continuous Swept Bullet vs Bullet Mid-Air Parry Clash & Point-Blank Counter-Deflect
        const parriedGroupPairs = new Set();
        const deflectedShotGroups = new Set();
        for (let i = 0; i < this.bullets.length; i++) {
            if (this.gameState !== 'PLAYING') break;
            const b1 = this.bullets[i];
            if (!b1.active) continue;
            const b1PrevCx = b1.prevX + b1.w / 2;
            const b1PrevCy = b1.prevY + b1.h / 2;
            const b1Cx = b1.x + b1.w / 2;
            const b1Cy = b1.y + b1.h / 2;

            for (let j = i + 1; j < this.bullets.length; j++) {
                if (this.gameState !== 'PLAYING') break;
                const b2 = this.bullets[j];
                if (!b2.active || b1.isBlue === b2.isBlue) continue;

                const parry = segmentDistSq(
                    b1PrevCx, b1PrevCy, b1Cx, b1Cy,
                    b2.prevX + b2.w / 2, b2.prevY + b2.h / 2,
                    b2.x + b2.w / 2, b2.y + b2.h / 2
                );
                if (parry.distSq <= 18 * 18) {
                    const clashX = (b1PrevCx + (b1Cx - b1PrevCx) * parry.t + b2.prevX + b2.w / 2 + ((b2.x - b2.prevX) * parry.t)) * 0.5;
                    const clashY = (b1PrevCy + (b1Cy - b1PrevCy) * parry.t + b2.prevY + b2.h / 2 + ((b2.y - b2.prevY) * parry.t)) * 0.5;

                    // Point-Blank Counter-Deflect: freshly fired shot (<=4f, <=118px from gun) intercepts traveled enemy shot (>=5f)
                    const tryDeflect = (defBullet, inBullet) => {
                        const defGun = defBullet.isBlue ? this.blueGun : this.redGun;
                        if (!defGun || !defGun.alive || (defGun.deflectCooldownMs || 0) > 0) return false;
                        if ((defBullet.lifeFrames || 0) > 4 || (inBullet.lifeFrames || 0) < 5) return false;
                        if ((inBullet.weapon.id === 'RAILGUN' || inBullet.weapon.id === 'ROCKET') && !defBullet.isCrit && !defBullet.isFocusShot && !defBullet.hasHeavyAdvantage && defBullet.weapon.id !== inBullet.weapon.id) return false;
                        const dKey = defBullet.shotGroupId || (defBullet.isBlue ? -1 : -2);
                        if (deflectedShotGroups.has(dKey)) return false;
                        const gcx = defGun.x + defGun.w * 0.5;
                        const gcy = defGun.y + defGun.h * 0.5;
                        if (Math.hypot(clashX - gcx, clashY - gcy) > 118) return false;

                        deflectedShotGroups.add(dKey);
                        defGun.deflectCooldownMs = 300;
                        defBullet.active = false;
                        const pose = defGun.getBarrelPose();
                        const prevSpd = Math.hypot(inBullet.vx, inBullet.vy) || 14;
                        const nextRally = (inBullet.deflectCount || 0) + 1;
                        const nextSpd = Math.min(44, Math.max(15, prevSpd * (nextRally === 1 ? 1.24 : 1.14)));
                        inBullet.isBlue = defBullet.isBlue;
                        inBullet.vx = clampValue(pose.dirX * nextSpd, -44, 44);
                        inBullet.vy = clampValue(pose.dirY * nextSpd, -28, 28);
                        inBullet.deflectCount = nextRally;
                        inBullet.bouncedCount = (inBullet.bouncedCount || 0) + 1;
                        inBullet.wallOrBumperBounces = (inBullet.wallOrBumperBounces || 0) + 1;
                        inBullet.hasHeavyAdvantage = true;
                        inBullet.prevX = clashX - inBullet.w * 0.5;
                        inBullet.prevY = clashY - inBullet.h * 0.5;
                        inBullet.x = inBullet.prevX;
                        inBullet.y = inBullet.prevY;
                        inBullet.justSpawned = true;
                        inBullet.lifeFrames = 5;
                        inBullet.trail = [];
                        inBullet.hitObstacles.clear();

                        this.matchStats.bulletParries++;
                        this.careerStats.totalParries++;
                        this.parryCombo++;
                        this.parryComboTimerMs = 2800;
                        this.roundBestParryCombo = Math.max(this.roundBestParryCombo, this.parryCombo);
                        this.matchStats.bestParryCombo = Math.max(this.matchStats.bestParryCombo, this.parryCombo);
                        this.roundMaxDeflectRally = Math.max(this.roundMaxDeflectRally || 0, nextRally);

                        const en = this.lang === 'en';
                        const rallyLabel = nextRally >= 3
                            ? (en ? `${nextRally}x SUPER RALLY!` : `${nextRally}x SÜPER RALLİ!`)
                            : (nextRally === 2
                                ? (en ? '2x RALLY DEFLECT!' : '2x RALLİ SAPTIRMA!')
                                : (en ? 'COUNTER DEFLECT!' : 'REFLEKS SAPTIRMA!'));
                        this.emit({ type: 'SFX', name: 'DEFLECT', rally: nextRally, x: clashX });
                        this.triggerHitStop(55 + Math.min(55, (nextRally - 1) * 20));
                        this.emit({ type: 'SHAKE', amount: 8 + Math.min(8, nextRally * 2.5) });
                        this.emit({ type: 'SPARKS', x: clashX, y: clashY, count: 22 + nextRally * 4, color: nextRally >= 2 ? '#fde047' : '#67e8f9', speed: 8.5 });
                        this.emit({ type: 'SHOCKWAVE', x: clashX, y: clashY, radius: 74 + nextRally * 16, color: nextRally >= 2 ? '#fde047' : '#38bdf8' });
                        this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 18, text: rallyLabel, color: nextRally >= 2 ? '#fde047' : '#67e8f9', scale: 1.12 + Math.min(0.24, (nextRally - 1) * 0.08) });
                        this.emit({ type: 'HUD_DIRTY' });
                        return true;
                    };

                    if (tryDeflect(b1, b2) || tryDeflect(b2, b1)) {
                        if (!b1.active) break;
                        continue;
                    }

                    const p1 = this.getBulletParryPower(b1);
                    const p2 = this.getBulletParryPower(b2);
                    let crushWinner = false;
                    let interceptLabel = false;
                    if (b1.interceptHp > 0 && b2.interceptHp === 0 && !b2.hasHeavyAdvantage && b2.weapon.id !== 'RAILGUN') {
                        b1.interceptHp--;
                        b2.active = false;
                        crushWinner = true;
                        if (b1.interceptHp <= 0) {
                            b1.active = false;
                            b1._interceptDetonation = true;
                            interceptLabel = true;
                        }
                    } else if (b2.interceptHp > 0 && b1.interceptHp === 0 && !b1.hasHeavyAdvantage && b1.weapon.id !== 'RAILGUN') {
                        b2.interceptHp--;
                        b1.active = false;
                        crushWinner = true;
                        if (b2.interceptHp <= 0) {
                            b2.active = false;
                            b2._interceptDetonation = true;
                            interceptLabel = true;
                        }
                    } else if (p1 > p2) {
                        b2.active = false;
                        crushWinner = true;
                    } else if (p2 > p1) {
                        b1.active = false;
                        crushWinner = true;
                    } else {
                        b1.active = false;
                        b2.active = false;
                    }

                    const gA = b1.shotGroupId || i + 1;
                    const gB = b2.shotGroupId || j + 1;
                    const pairKey = gA < gB ? `${gA}:${gB}` : `${gB}:${gA}`;
                    const firstPairParry = !parriedGroupPairs.has(pairKey);
                    parriedGroupPairs.add(pairKey);

                    if (firstPairParry) {
                        this.matchStats.bulletParries++;
                        this.careerStats.totalParries++;
                        if (this.config.mode === 'TRAINING' && this.trainingTelemetry) {
                            this.trainingTelemetry.parries++;
                        }
                        this.parryCombo++;
                        this.parryComboTimerMs = 2600;
                        this.roundBestParryCombo = Math.max(this.roundBestParryCombo, this.parryCombo);
                        this.matchStats.bestParryCombo = Math.max(this.matchStats.bestParryCombo, this.parryCombo);

                        const en = this.lang === 'en';
                        this.emit({ type: 'SFX', name: 'PARRY', combo: this.parryCombo, x: clashX, isCrush: crushWinner });
                        this.triggerHitStop(45);
                        this.emit({ type: 'SHAKE', amount: 6 + Math.min(6, this.parryCombo * 2) });
                        this.emit({ type: 'SPARKS', x: clashX, y: clashY, count: 18 + this.parryCombo * 3, color: '#fde047', speed: 7 });
                        this.emit({ type: 'SHOCKWAVE', x: clashX, y: clashY, radius: 58 + this.parryCombo * 12, color: '#fde047' });
                        const sawSlice = crushWinner && ((p1 > p2 && b1.isSaw) || (p2 > p1 && b2.isSaw));
                        const label = interceptLabel
                            ? (en ? 'INTERCEPT!' : 'HAVADA İMHA!')
                            : (sawSlice
                                ? (en ? 'SAW SLICED!' : 'DİSK BİÇTİ!')
                                : (crushWinner
                                    ? (en ? 'CRUSHING CLASH!' : 'EZİCİ ÇARPIŞMA!')
                                    : (this.parryCombo >= 2
                                        ? (en ? `${this.parryCombo}x PARRY STREAK!` : `${this.parryCombo}x PARRY SERİSİ!`)
                                        : (en ? 'BULLET CLASH!' : 'MERMİ ÇARPIŞMASI!'))));
                        this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 14, text: label, color: interceptLabel ? '#fb923c' : '#fde047', scale: (this.parryCombo >= 2 || interceptLabel) ? 1.15 : 1.0 });

                        if (this.parryCombo >= 2) {
                            this.emit({ type: 'HUD_DIRTY' });
                        }
                        if (this.parryCombo >= 2 && this.getEffectiveMutator() !== 'ONE_CHAMBER') {
                            const mutatorNow = this.getEffectiveMutator();
                            let ammoBoosted = false;
                            const guns = [this.blueGun, this.redGun];
                            for (let gi = 0; gi < guns.length; gi++) {
                                const g = guns[gi];
                                if (g && g.alive && !g.isReloading) {
                                    const effMax = g.getEffectiveMaxAmmo(mutatorNow);
                                    if (g.ammo < effMax) {
                                        g.ammo = Math.min(effMax, g.ammo + 1);
                                        ammoBoosted = true;
                                    }
                                }
                            }
                            if (ammoBoosted) {
                                this.emit({ type: 'SFX', name: 'STYLE_COMBO', x: clashX });
                                this.emit({ type: 'HUD_DIRTY' });
                            }
                        }
                        if (this.getEffectiveMutator() === 'PARRY_OVERDRIVE') {
                            const guns = [this.blueGun, this.redGun];
                            for (let gi = 0; gi < guns.length; gi++) {
                                const g = guns[gi];
                                if (g && g.alive) {
                                    g.nextShotCrit = true;
                                }
                            }
                            if (this.supplyCrates.length === 0 && this.config.mode !== 'TRIALS') {
                                const bonusCrate = new SupplyCrate(this.getArenaBounds(), this.rng);
                                bonusCrate.x = (ARENA_LEFT + ARENA_RIGHT - bonusCrate.w) * 0.5;
                                this.spawnCrateSafely(bonusCrate);
                            }
                            this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 34, text: en ? 'PARRY CRIT!' : 'PARRY KRİTİK!', color: '#fde047', scale: 0.98 });
                            this.emit({ type: 'HUD_DIRTY' });
                        }
                        if (this.parryCombo >= 3) {
                            const guns = [this.blueGun, this.redGun];
                            for (let gi = 0; gi < guns.length; gi++) {
                                if (guns[gi]?.alive) {
                                    guns[gi].speedBoostTimer = Math.max(guns[gi].speedBoostTimer, 50);
                                }
                            }
                            this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 38, text: en ? 'PARRY SURGE!' : 'PARRY PATLAMASI!', color: '#22d3ee', scale: 0.96 });
                            this.emit({ type: 'HUD_DIRTY' });
                        }

                        const mutNowVamp = this.getEffectiveMutator();
                        for (const vampGun of [this.blueGun, this.redGun]) {
                            if (!vampGun.alive) continue;
                            if (vampGun.mods.vampiricShield && !vampGun.hasShield && this.canGunGainShield(vampGun)) {
                                vampGun.hasShield = true;
                                this.emit({ type: 'CALLOUT', x: vampGun.x + vampGun.w / 2, y: vampGun.y - 26, text: en ? '+SHIELD REFILL!' : '+KALKAN YENİLENDİ!', color: '#34d399', scale: 0.9 });
                                this.emit({ type: 'HUD_DIRTY' });
                            }
                            if (vampGun.mods.vampDrum) {
                                const effMax = vampGun.getEffectiveMaxAmmo(mutNowVamp);
                                vampGun.isReloading = false;
                                vampGun.reloadSweetSpotFired = false;
                                vampGun.ammo = Math.min(effMax, vampGun.ammo + 2);
                                vampGun.nextShotCrit = true;
                                this.emit({ type: 'SFX', name: 'CRIT_CHAMBERED', x: vampGun.x + vampGun.w / 2, isBlue: vampGun.isBlue });
                                this.emit({ type: 'CALLOUT', x: vampGun.x + vampGun.w / 2, y: vampGun.y - 44, text: en ? 'PARRY REFILL + CRIT!' : 'ŞARJÖR +2 & KRİTİK!', color: '#fde047', scale: 0.92 });
                                this.emit({ type: 'HUD_DIRTY' });
                            }
                        }
                    } else {
                        this.emit({ type: 'SPARKS', x: clashX, y: clashY, count: 6, color: '#fde047', speed: 5 });
                    }

                    if (!b1.active && b1.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b1.empRadius, b1.isBlue);
                    if (!b2.active && b2.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b2.empRadius, b2.isBlue);
                    if (!b1.active && b1.blastRadius > 0 && !b1.isShockwaveOnly) {
                        this.triggerBlastWave(clashX, clashY, b1._interceptDetonation ? Math.round(b1.blastRadius * 0.72) : b1.blastRadius, b1.isBlue, b1.weapon.id, b1.bouncedCount > 0);
                    }
                    if (!b2.active && b2.blastRadius > 0 && !b2.isShockwaveOnly) {
                        this.triggerBlastWave(clashX, clashY, b2._interceptDetonation ? Math.round(b2.blastRadius * 0.72) : b2.blastRadius, b2.isBlue, b2.weapon.id, b2.bouncedCount > 0);
                    }

                    if (!b1.active) break;
                }
            }
        }

        // 2. Gun vs Supply Crate Touch (alternating priority by round parity)
        for (let i = 0; i < this.supplyCrates.length; i++) {
            const crate = this.supplyCrates[i];
            if (!crate.active) continue;
            const guns = (this.currentRound % 2 === 1) ? [this.blueGun, this.redGun] : [this.redGun, this.blueGun];
            for (let g = 0; g < guns.length; g++) {
                const gun = guns[g];
                if (!gun.alive) continue;
                if (
                    gun.x < crate.x + crate.w &&
                    gun.x + gun.w > crate.x &&
                    gun.y < crate.y + crate.h &&
                    gun.y + gun.h > crate.y
                ) {
                    crate.active = false;
                    this.applyCrateBuff(gun, crate);
                    break;
                }
            }
        }

        // 3. Swept Bullet vs Supply Crates, Obstacles & Target
        for (let i = 0; i < this.bullets.length; i++) {
            if (this.gameState !== 'PLAYING') break;
            const b = this.bullets[i];
            if (!b.active) continue;

            const hits = [];

            for (let c = 0; c < this.supplyCrates.length; c++) {
                const crate = this.supplyCrates[c];
                if (!crate.active) continue;
                const hit = segmentHitsRect(
                    b.prevX, b.prevY, b.x, b.y,
                    crate.x - b.w, crate.y - b.h, crate.w + b.w, crate.h + b.h
                );
                if (hit) hits.push({ kind: 'SUPPLY', obj: crate, ...hit });
            }

            for (let o = 0; o < this.arenaObstacles.length; o++) {
                const obs = this.arenaObstacles[o];
                if (obs.type === 'CRATE' && b.hitObstacles.has(obs)) continue;
                if (obs.type === 'CAPACITOR' && (obs.hp ?? 1) <= 0) continue;
                if (obs.type === 'PORTAL' && b.portalCooldown > 0) continue;
                if (obs.type === 'MIRROR' && b.mirrorCooldown > 0) continue;
                if (obs.type === 'PRISM' && b.prismSplitDone) continue;
                const hit = segmentHitsRect(
                    b.prevX, b.prevY, b.x, b.y,
                    obs.x - b.w, obs.y - b.h, obs.w + b.w, obs.h + b.h
                );
                if (hit) hits.push({ kind: obs.type, obj: obs, ...hit });
            }

            const target = b.isBlue ? this.redGun : this.blueGun;
            if (target.alive) {
                const hit = segmentHitsRect(
                    b.prevX, b.prevY, b.x, b.y,
                    target.x - b.w, target.y - b.h, target.w + b.w, target.h + b.h
                );
                if (hit) {
                    hits.push({ kind: target.spawnProtectTimer > 0 ? 'PROTECTED_TARGET' : 'TARGET', obj: target, ...hit });
                }
            }

            hits.sort((a, c) => a.t - c.t);

            for (let hIdx = 0; hIdx < hits.length; hIdx++) {
                if (this.gameState !== 'PLAYING') break;
                const h = hits[hIdx];
                const hitX = b.prevX + (b.x - b.prevX) * h.t + b.w / 2;
                const hitY = b.prevY + (b.y - b.prevY) * h.t + b.h / 2;

                if (h.kind === 'PROTECTED_TARGET') {
                    if ((target.spawnDeflectCooldown || 0) <= 0) {
                        target.spawnDeflectCooldown = 8;
                        this.emit({ type: 'SFX', name: 'SPAWN_SHIELD', x: hitX });
                        this.emit({ type: 'SHOCKWAVE', x: hitX, y: hitY, radius: 34, color: target.isBlue ? '#7dd3fc' : '#fda4af' });
                        this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 6, color: '#e2e8f0', speed: 4.5 });
                    }
                    continue;
                }

                if (h.kind === 'SUPPLY') {
                    if (!h.obj.active) continue;
                    h.obj.active = false;
                    b.active = false;
                    this.applyCrateBuff(b.isBlue ? this.blueGun : this.redGun, h.obj);
                    if (b.empRadius > 0) this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    if (b.blastRadius > 0 && !b.blastDetonated) {
                        b.blastDetonated = true;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0, false, 0, false, Boolean(b.isShockwaveOnly));
                    }
                    break;
                }

                if (h.kind === 'PORTAL') {
                    const entry = h.obj;
                    const pair = (typeof entry.pairIndex === 'number' && this.arenaObstacles[entry.pairIndex]?.type === 'PORTAL')
                        ? this.arenaObstacles[entry.pairIndex]
                        : this.arenaObstacles.find(o => o.type === 'PORTAL' && o !== entry);
                    if (!pair) continue;
                    const bounds = this.getArenaBounds();
                    const spd = Math.hypot(b.vx, b.vy) || 1;
                    const dirX = b.vx / spd;
                    const dirY = b.vy / spd;
                    const exitCx = clampValue(
                        pair.x + pair.w / 2 + dirX * (pair.w * 0.55 + b.w * 0.5 + 4),
                        bounds.left + b.w,
                        bounds.right - b.w
                    );
                    const exitCy = clampValue(
                        pair.y + pair.h / 2 + dirY * (pair.h * 0.55 + b.h * 0.5 + 4),
                        bounds.top + b.h,
                        bounds.bottom - b.h
                    );
                    b.x = exitCx - b.w / 2;
                    b.y = exitCy - b.h / 2;
                    b.prevX = b.x;
                    b.prevY = b.y;
                    b.trail.length = 0;
                    b.portalCooldown = 14;
                    b.bouncedCount++;
                    if (!b.portalBoosted) {
                        b.portalBoosted = true;
                        b.vx = clampValue(b.vx * 1.2, -44, 44);
                        b.vy = clampValue(b.vy * 1.2, -28, 28);
                    }
                    const entryCx = entry.x + entry.w / 2;
                    const entryCy = entry.y + entry.h / 2;
                    const pairCx = pair.x + pair.w / 2;
                    const pairCy = pair.y + pair.h / 2;
                    this.emit({ type: 'SFX', name: 'PORTAL_WARP', x: exitCx });
                    this.emit({ type: 'LIGHTNING_ARC', x1: entryCx, y1: entryCy, x2: pairCx, y2: pairCy, color: pair.color || '#c084fc' });
                    this.emit({ type: 'SHOCKWAVE', x: hitX, y: hitY, radius: 42, color: entry.color });
                    this.emit({ type: 'SHOCKWAVE', x: exitCx, y: exitCy, radius: 48, color: pair.color });
                    this.emit({ type: 'SPARKS', x: exitCx, y: exitCy, count: 12, color: pair.color, speed: 6 });
                    break;
                }

                if (h.kind === 'MIRROR') {
                    const obs = h.obj;
                    const slope = obs.mirrorSlope >= 0 ? 1 : -1;
                    const boost = obs.overcharged ? 1.28 : 1.15;
                    const prevVx = b.vx;
                    const prevVy = b.vy;
                    if (slope >= 0) {
                        b.vx = clampValue(prevVy * boost, -44, 44);
                        b.vy = clampValue(prevVx * boost, -28, 28);
                    } else {
                        b.vx = clampValue(-prevVy * boost, -44, 44);
                        b.vy = clampValue(-prevVx * boost, -28, 28);
                    }
                    const mcx = obs.x + obs.w * 0.5;
                    const mcy = obs.y + obs.h * 0.5;
                    const outSpd = Math.hypot(b.vx, b.vy) || 1;
                    const outNx = b.vx / outSpd;
                    const outNy = b.vy / outSpd;
                    const bounds = this.getArenaBounds();
                    b.x = clampValue(mcx + outNx * (obs.w * 0.55 + b.w * 0.5 + 3) - b.w * 0.5, bounds.left + 2, bounds.right - b.w - 2);
                    b.y = clampValue(mcy + outNy * (obs.h * 0.55 + b.h * 0.5 + 3) - b.h * 0.5, bounds.top + 2, bounds.bottom - b.h - 2);
                    b.prevX = b.x;
                    b.prevY = b.y;
                    b.mirrorCooldown = 8;
                    b.bouncedCount++;
                    b.wallOrBumperBounces++;
                    b.bouncesLeft = Math.min(6, Math.max(1, (b.bouncesLeft || 0) + 1));
                    b.applyRicochetGrowth();
                    if (b.isFlak && !b.flakShattered) {
                        this.shatterFlakBullet(b, mcx, mcy, outNx, outNy);
                    }
                    if (b.ricochetSplit && !b.ricochetSplitDone) {
                        this.triggerRicochetSplit(b, mcx, mcy, outNx, outNy);
                    }
                    this.emit({ type: 'SFX', name: 'MIRROR_PING', x: mcx, overcharged: Boolean(obs.overcharged) });
                    this.emit({ type: 'SHOCKWAVE', x: mcx, y: mcy, radius: obs.overcharged ? 52 : 34, color: obs.overcharged ? '#fde047' : '#38bdf8' });
                    this.emit({ type: 'SPARKS', x: mcx, y: mcy, count: obs.overcharged ? 14 : 9, color: obs.overcharged ? '#fde047' : '#67e8f9', speed: 6.2 });
                    if (b.pinballBounceShockwave) {
                        this.triggerPinballShockwave(mcx, mcy, b.isBlue);
                    }
                    break;
                }

                if (h.kind === 'PRISM') {
                    const obs = h.obj;
                    if (b.prismSplitDone) continue;
                    const bounds = this.getArenaBounds();
                    const ocx = obs.x + obs.w * 0.5;
                    const ocy = obs.y + obs.h * 0.5;
                    const spd = Math.min(44, Math.max(10, Math.hypot(b.vx, b.vy) * 1.12));
                    const baseAng = Math.atan2(b.vy, b.vx);
                    const dirX = Math.cos(baseAng);
                    const dirY = Math.sin(baseAng);
                    const exitX = clampValue(ocx + dirX * (obs.w * 0.55 + b.w * 0.5 + 4), bounds.left + b.w, bounds.right - b.w);
                    const exitY = clampValue(ocy + dirY * (obs.h * 0.55 + b.h * 0.5 + 4), bounds.top + b.h, bounds.bottom - b.h);
                    const splitOffset = 0.27;
                    const angA = baseAng - splitOffset;
                    const angB = baseAng + splitOffset;

                    b.prismSplitDone = true;
                    b.prismBoosted = true;
                    b.bouncedCount++;
                    b.bouncesLeft = Math.min(6, (b.bouncesLeft || 0) + 1);
                    b.x = exitX - b.w * 0.5;
                    b.y = exitY - b.h * 0.5;
                    b.prevX = b.x;
                    b.prevY = b.y;
                    b.trail.length = 0;
                    b.vx = clampValue(Math.cos(angA) * spd, -44, 44);
                    b.vy = clampValue(Math.sin(angA) * spd, -28, 28);

                    if (this.bullets.length < 44) {
                        const child = new Bullet(
                            exitX - b.w * 0.5,
                            exitY - b.h * 0.5,
                            clampValue(Math.cos(angB) * spd, -44, 44),
                            clampValue(Math.sin(angB) * spd, -28, 28),
                            b.isBlue,
                            b.weapon,
                            {
                                id: this.nextBulletId++,
                                isCrit: b.isCrit,
                                bounces: b.bouncesLeft,
                                blastRadius: b.blastRadius,
                                isShockwaveOnly: b.isShockwaveOnly,
                                empRadius: b.empRadius,
                                pierceCrates: b.pierceCrates,
                                pierceShield: b.pierceShield,
                                bounceSpeedMult: b.bounceSpeedMult,
                                hasHeavyAdvantage: b.hasHeavyAdvantage,
                                homingStrength: b.homingStrength,
                                reversalRound: b.reversalRound,
                                growthPerFrame: b.growthPerFrame,
                                pinballBounceShockwave: b.pinballBounceShockwave,
                                bulletGravity: b.bulletGravity,
                                isSaw: b.isSaw,
                                isFlak: b.isFlak,
                                flakShattered: b.flakShattered,
                                isFlakShard: b.isFlakShard,
                                liveEmpRadius: b.liveEmpRadius,
                                shotGroupId: b.shotGroupId,
                                isFocusShot: b.isFocusShot,
                                firedHighAirborne: b.firedHighAirborne,
                                giantBoomerang: b.giantBoomerang,
                                gravNova: b.gravNova,
                                prismSplitDone: true,
                                prismBoosted: true
                            }
                        );
                        child.w = b.w;
                        child.h = b.h;
                        child.baseW = b.baseW;
                        child.baseH = b.baseH;
                        child.scaleFactor = b.scaleFactor;
                        child.x = exitX - child.w * 0.5;
                        child.y = exitY - child.h * 0.5;
                        child.prevX = child.x;
                        child.prevY = child.y;
                        child.bouncedCount = b.bouncedCount;
                        child.wallOrBumperBounces = b.wallOrBumperBounces;
                        child.hasReversed = b.hasReversed;
                        child.lifeFrames = b.lifeFrames;
                        child.novaApplied = b.novaApplied;
                        child.interceptHp = b.interceptHp;
                        child.heatedByVent = b.heatedByVent;
                        child.orbitalBoosted = b.orbitalBoosted;
                        child.portalBoosted = b.portalBoosted;
                        child.gateBoosted = b.gateBoosted;
                        child.justSpawned = true;
                        this.bullets.push(child);
                    }

                    this.emit({ type: 'SFX', name: 'PRISM_SPLIT', x: ocx });
                    this.emit({ type: 'SHOCKWAVE', x: ocx, y: ocy, radius: 46, color: '#10b981' });
                    this.emit({ type: 'SHOCKWAVE', x: ocx, y: ocy, radius: 30, color: '#22d3ee' });
                    this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 14, color: '#34d399', speed: 6.2 });
                    this.emit({
                        type: 'CALLOUT',
                        x: ocx,
                        y: obs.y - 16,
                        text: this.lang === 'en' ? 'PRISM x2!' : 'PRİZMA x2!',
                        color: '#34d399',
                        scale: 0.92
                    });
                    break;
                }

                if (h.kind === 'BARREL') {
                    const obs = h.obj;
                    const obsIdx = this.arenaObstacles.indexOf(obs);
                    if (obsIdx !== -1) this.arenaObstacles.splice(obsIdx, 1);
                    this.queueObstacleRespawn(obs);
                    this.matchStats.barrelDetonations++;
                    b.active = false;
                    this.triggerBlastWave(
                        obs.x + obs.w / 2,
                        obs.y + obs.h / 2,
                        obs.blastRadius || 122,
                        b.isBlue,
                        b.weapon.id,
                        b.bouncedCount > 0,
                        false,
                        0,
                        true
                    );
                    break;
                }

                if (h.kind === 'BUMPER') {
                    const obs = h.obj;
                    const isTrueExplosive = b.blastRadius > 0 && !b.isShockwaveOnly;
                    if (isTrueExplosive && b.bouncesLeft <= 0) {
                        b.active = false;
                        if (!b.blastDetonated) {
                            b.blastDetonated = true;
                            this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0, false, 0, false, false);
                        }
                        break;
                    }
                    if ((isTrueExplosive || (b.isFlak && !b.flakShattered)) && b.bouncesLeft > 0) {
                        b.bouncesLeft--;
                    }
                    b.bouncedCount++;
                    b.wallOrBumperBounces++;
                    b.applyRicochetGrowth();
                    const bsm = (b.bounceSpeedMult || 1) * (obs.moveAxis ? 1.12 : 1);
                    if (h.nx !== 0) {
                        b.vx = clampValue(h.nx * Math.abs(b.vx) * bsm, -44, 44);
                        b.x = h.nx < 0 ? obs.x - b.w - 1 : obs.x + obs.w + 1;
                    }
                    if (h.ny !== 0) {
                        b.vy = clampValue(h.ny * Math.abs(b.vy) * bsm, -28, 28);
                        b.y = h.ny < 0 ? obs.y - b.h - 1 : obs.y + obs.h + 1;
                    }
                    b.prevX = b.x;
                    b.prevY = b.y;
                    if (b.isSaw) {
                        b.vx = clampValue(b.vx * 1.08, -26, 26);
                        b.vy = clampValue(b.vy * 1.08, -22, 22);
                    }
                    if (b.isFlak && !b.flakShattered) {
                        this.shatterFlakBullet(b, b.x + b.w * 0.5, b.y + b.h * 0.5, h.nx, h.ny);
                    }
                    if (b.ricochetSplit && !b.ricochetSplitDone) {
                        this.triggerRicochetSplit(b, b.x + b.w * 0.5, b.y + b.h * 0.5, h.nx, h.ny);
                    }
                    this.emit({ type: 'SFX', name: 'RICOCHET', x: hitX, bounceCount: b.bouncedCount, weaponId: b.weapon?.id });
                    this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: b.isSaw ? 11 : (obs.moveAxis ? 10 : 7), color: b.isSaw ? '#fb923c' : obs.color, speed: obs.moveAxis ? 6.2 : 5.5 });
                    if (obs.moveAxis) {
                        this.emit({ type: 'SHOCKWAVE', x: hitX, y: hitY, radius: 28, color: obs.color });
                    }
                    if (b.pinballBounceShockwave) {
                        this.triggerPinballShockwave(hitX, hitY, b.isBlue);
                    }
                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    }
                    break;
                }

                if (h.kind === 'CRATE') {
                    const obs = h.obj;
                    if (b.hitObstacles.has(obs)) continue;
                    b.hitObstacles.add(obs);
                    const shooter = b.isBlue ? this.blueGun : this.redGun;
                    obs.hp = (shooter?.mods?.crushCrates || b.isSaw) ? 0 : obs.hp - 1;
                    this.emit({ type: 'SFX', name: 'CRATE_HIT', x: hitX });
                    this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 10, color: '#f59e0b', speed: 5.5 });

                    if (obs.hp <= 0) {
                        const obsIdx = this.arenaObstacles.indexOf(obs);
                        if (obsIdx !== -1) this.arenaObstacles.splice(obsIdx, 1);
                        this.queueObstacleRespawn(obs);
                        this.matchStats.cratesDestroyed++;
                        this.emit({ type: 'SHOCKWAVE', x: obs.x + obs.w / 2, y: obs.y + obs.h / 2, radius: 34, color: '#f59e0b' });
                        this.emit({ type: 'SPARKS', x: obs.x + obs.w / 2, y: obs.y + obs.h / 2, count: 16, color: '#fbbf24', speed: 6.5 });
                        this.emit({ type: 'SHAKE', amount: 4.5 });
                    }
                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    }
                    const willContinueCrate = Boolean(b.pierceCrates || b.isCrit || b.isSaw);
                    if (b.blastRadius > 0 && !b.blastDetonated && !willContinueCrate) {
                        b.blastDetonated = true;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0, false, 0, false, Boolean(b.isShockwaveOnly));
                    }
                    if (!willContinueCrate) {
                        b.active = false;
                        break;
                    }
                    continue;
                }

                if (h.kind === 'CAPACITOR') {
                    const obs = h.obj;
                    if (b.hitObstacles.has(obs) || (obs.hp ?? 0) <= 0) continue;
                    const capDmg = (b.weapon.id === 'RAILGUN' || b.weapon.id === 'SHOCK' || b.isCrit) ? 2 : 1;
                    obs.hp = Math.max(0, (obs.hp ?? 2) - capDmg);
                    const ocx = obs.x + obs.w / 2;
                    const ocy = obs.y + obs.h / 2;
                    this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 10, color: '#22d3ee', speed: 5.5 });
                    if (obs.hp <= 0) {
                        b.hitObstacles.add(obs);
                        obs.rechargeTimer = 320;
                        this.matchStats.capacitorOverloads++;
                        this.emit({ type: 'SFX', name: 'CAPACITOR_ZAP', x: ocx });
                        this.emit({ type: 'SHAKE', amount: 9 });
                        this.triggerEmpPulse(ocx, ocy, obs.empRadius || 265, b.isBlue, { isCapacitor: true });
                        this.emit({
                            type: 'CALLOUT',
                            x: ocx,
                            y: obs.y - 16,
                            text: this.lang === 'en' ? 'EMP OVERLOAD!' : 'EMP AŞIRI YÜK!',
                            color: '#22d3ee',
                            scale: 1.04
                        });
                    } else {
                        this.emit({ type: 'SFX', name: 'EMP_ZAP', x: hitX });
                        this.emit({ type: 'SHOCKWAVE', x: ocx, y: ocy, radius: 42, color: '#fde047' });
                        this.emit({
                            type: 'CALLOUT',
                            x: ocx,
                            y: obs.y - 14,
                            text: this.lang === 'en' ? 'EMP PRIMED!' : 'EMP %50!',
                            color: '#fde047',
                            scale: 0.84
                        });
                        if (b.isSaw && b.bouncedCount < 6) {
                            b.bouncedCount++;
                            if (Math.abs((hitX - ocx) / Math.max(1, obs.w)) >= Math.abs((hitY - ocy) / Math.max(1, obs.h))) {
                                b.vx = -b.vx;
                                b.x = hitX < ocx ? obs.x - b.w - 1 : obs.x + obs.w + 1;
                            } else {
                                b.vy = -b.vy;
                                b.y = hitY < ocy ? obs.y - b.h - 1 : obs.y + obs.h + 1;
                            }
                            b.prevX = b.x;
                            b.prevY = b.y;
                            this.emit({ type: 'SFX', name: 'RICOCHET', x: hitX, bounceCount: b.bouncedCount, weaponId: b.weapon?.id });
                            break;
                        }
                        b.hitObstacles.add(obs);
                    }
                    const willContinueCap = Boolean(b.pierceCrates || b.isCrit || b.isSaw);
                    if (b.blastRadius > 0 && !b.blastDetonated && !willContinueCap) {
                        b.blastDetonated = true;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0, false, 0, false, Boolean(b.isShockwaveOnly));
                    }
                    if (!willContinueCap) {
                        b.active = false;
                        break;
                    }
                    continue;
                }

                if (h.kind === 'TARGET') {
                    if (!target.alive || target.spawnProtectTimer > 0) continue;
                    const isRicochet = b.bouncedCount > 0;
                    const isTrickShot = b.bouncedCount >= 2;
                    const isAirHit = Boolean(b.firedHighAirborne);
                    const trial = this.getCurrentTrial();
                    const ricochetOnlyHit = Boolean(
                        (trial && trial.requireRicochetKill && b.isBlue) ||
                        this.getEffectiveMutator() === 'RICOCHET_ONLY'
                    );
                    if (ricochetOnlyHit && !isRicochet) {
                        b.active = false;
                        this.emit({ type: 'SFX', name: 'RICOCHET', x: hitX });
                        this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 8, color: '#94a3b8', speed: 4.5 });
                        this.emit({
                            type: 'CALLOUT',
                            x: target.x + target.w / 2,
                            y: target.y - 22,
                            text: this.lang === 'en' ? 'RICOCHET ONLY!' : 'SEKTİRME ŞART!',
                            color: '#fbbf24',
                            scale: 0.95
                        });
                        break;
                    }

                    b.active = false;
                    const en = this.lang === 'en';
                    const wasIronTurtleShielded = Boolean(
                        target.isBoss &&
                        target.bossArchetype === 'IRON_TURTLE' &&
                        target.hasShield &&
                        b.isBlue
                    );
                    if (isTrickShot && b.isBlue && this.config.mode === 'TRAINING' && this.trainingTelemetry) {
                        this.trainingTelemetry.trickShots++;
                    }
                    const attackerGun = b.isBlue ? this.blueGun : this.redGun;
                    if (isTrickShot && attackerGun && attackerGun.alive) {
                        const effMax = attackerGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
                        attackerGun.isReloading = false;
                        attackerGun.ammo = effMax;
                        this.matchStats.styleReloads[b.isBlue ? 'blue' : 'red']++;
                        this.emit({ type: 'SFX', name: 'STYLE_COMBO', x: attackerGun.x + attackerGun.w / 2 });
                        this.emit({
                            type: 'CALLOUT',
                            x: attackerGun.x + attackerGun.w / 2,
                            y: attackerGun.y - 28,
                            text: en ? 'TRICK BANK! +RELOAD' : 'USTA SEKME! +ŞARJÖR',
                            color: '#fde047',
                            scale: 0.94
                        });
                        this.emit({ type: 'HUD_DIRTY' });
                    }
                    const callout = b.isCrit
                        ? (en ? 'CRITICAL HIT!' : 'KRİTİK İMHA!')
                        : (isAirHit && !isRicochet
                            ? (en ? 'AIR SUPERIORITY!' : 'HAVA HAKİMİYETİ!')
                            : (isRicochet ? (en ? 'RICOCHET HIT!' : 'SEKMELİ İSABET!') : (en ? 'DIRECT HIT!' : 'TAM İSABET!')));

                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    }
                    const directPush = (b.vx >= 0 ? 1 : -1) * 6.5 * (attackerGun?.mods?.heavyKnockback ? 1.38 : 1.0);
                    this.damageOrKillGun(
                        target,
                        b.isBlue,
                        callout,
                        directPush,
                        isRicochet,
                        b.weapon.id,
                        false,
                        { isAirHit, pierceShield: b.pierceShield, isCrit: b.isCrit }
                    );
                    if (wasIronTurtleShielded && target.alive) {
                        const defVx = clampValue(-b.vx * 0.74, -22, 22);
                        const defVy = clampValue(-b.vy * 0.65 - 1.2, -12, 12);
                        const shard = new Bullet(
                            target.x + (defVx < 0 ? -18 : target.w + 4),
                            target.y + target.h * 0.35,
                            defVx,
                            defVy,
                            false,
                            WEAPONS.PISTOL,
                            { id: this.nextBulletId++, bounces: 1, bounceSpeedMult: 1.0 }
                        );
                        shard.bouncedCount = 1;
                        this.bullets.push(shard);
                        this.emit({ type: 'SFX', name: 'AEGIS_DEFLECT', x: target.x + target.w / 2 });
                        this.emit({
                            type: 'CALLOUT',
                            x: target.x + target.w / 2,
                            y: target.y - 38,
                            text: en ? 'AEGIS DEFLECT!' : 'ZIRH YANSITMASI!',
                            color: '#38bdf8',
                            scale: 0.96
                        });
                    }
                    if (b.blastRadius > 0 && !b.blastDetonated) {
                        b.blastDetonated = true;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, isRicochet, true, 0, false, Boolean(b.isShockwaveOnly));
                    }
                    break;
                }
            }

            if (b.active && target.alive && !b.nearMissTriggered && target.spawnProtectTimer <= 0) {
                const tcx = target.x + target.w / 2;
                const tcy = target.y + target.h / 2;
                const near = segmentDistSq(
                    b.prevX + b.w / 2, b.prevY + b.h / 2,
                    b.x + b.w / 2, b.y + b.h / 2,
                    tcx, tcy, tcx, tcy
                );
                if (near.distSq < 42 * 42) {
                    b.nearMissTriggered = true;
                    this.matchStats.nearMisses[target.isBlue ? 'blue' : 'red']++;
                    this.triggerSlowMo(0.42, 190);
                    if (target.isReloading) {
                        target.reloadStart -= 120;
                    }
                    this.emit({
                        type: 'GRAZE_ARC',
                        x: tcx,
                        y: tcy,
                        angle: Math.atan2((b.y + b.h / 2) - tcy, (b.x + b.w / 2) - tcx),
                        color: '#e2e8f0'
                    });
                    if (target.mods?.phaseDodge) {
                        this.triggerPhaseDodge(target);
                    }
                    if (target.mods?.nearMissSurge) {
                        target.speedBoostTimer = Math.max(target.speedBoostTimer, 55);
                        if (target.isReloading) {
                            target.isReloading = false;
                            target.reloadSweetSpotFired = false;
                            target.ammo = target.getEffectiveMaxAmmo(this.getEffectiveMutator());
                            this.emit({ type: 'SFX', name: 'RELOAD_READY', x: tcx, weaponId: target.weapon.id });
                            this.emit({ type: 'CALLOUT', x: tcx, y: target.y - 42, text: this.lang === 'en' ? 'REFLEX RELOAD!' : 'REFLEKS DOLUM!', color: '#38bdf8', scale: 0.92 });
                        }
                        this.emit({ type: 'HUD_DIRTY' });
                    }
                    if (target.mods?.reflexAegis && !target.hasShield && this.canGunGainShield(target)) {
                        target.hasShield = true;
                        this.emit({ type: 'SFX', name: 'SHIELD_UP', x: tcx });
                        this.emit({ type: 'SHOCKWAVE', x: tcx, y: tcy, radius: 52, color: '#22d3ee' });
                        this.emit({ type: 'CALLOUT', x: tcx, y: target.y - 54, text: this.lang === 'en' ? 'REFLEX AEGIS!' : 'REFLEKS KALKAN!', color: '#22d3ee', scale: 0.92 });
                        this.emit({ type: 'HUD_DIRTY' });
                    }
                    this.emit({ type: 'SFX', name: 'NEAR_MISS', x: tcx, intensity: clampValue(Math.hypot(b.vx, b.vy) / 14, 0.9, 1.35) });
                    this.emit({ type: 'SPARKS', x: tcx, y: tcy, count: 5, color: '#e2e8f0', speed: 3.6 });
                    this.emit({ type: 'CALLOUT', x: tcx, y: target.y - 22, text: this.lang === 'en' ? 'NEAR MISS!' : 'KIL PAYI!', color: '#e2e8f0', scale: 0.88 });
                }
            }
        }
    }

    handleRoundPointScored(blueWonRound) {
        const en = this.lang === 'en';
        if (this.config.mode === 'TRAINING') {
            if (this.trainingContinuousMode) {
                this.trainingRespawnTimerMs = 420;
                this.emit({
                    type: 'CALLOUT',
                    x: WORLD_W * 0.5,
                    y: ARENA_TOP + 34,
                    text: blueWonRound ? (en ? 'TARGET DOWN • RESPAWNING' : 'HEDEF DÜŞTÜ • YENİLENİYOR') : (en ? 'HIT • RESPAWNING' : 'İSABET • YENİLENİYOR'),
                    color: blueWonRound ? '#38bdf8' : '#f43f5e',
                    scale: 0.96
                });
                return;
            }
            this.gameState = 'ROUND_OVER';
            this.roundEndCountdownMs = 750;
            this.emit({
                type: 'BANNER',
                title: blueWonRound ? (en ? 'TARGET HIT' : 'HEDEF VURULDU') : (en ? 'SMOKE HIT' : 'DUMANLI İSABET'),
                subtitle: en ? 'RESETTING RANGE...' : 'POLİGON YENİLENİYOR...',
                color: blueWonRound ? '#38bdf8' : '#f43f5e',
                duration: 750
            });
            return;
        }

        const winScore = this.getEffectiveWinScore();
        const isMatchEnding = this.config.mode === 'SURVIVAL'
            ? this.survivalLives <= 0
            : (this.blueScore >= winScore || this.redScore >= winScore);

        this.gameState = 'ROUND_OVER';
        this.roundEndCountdownMs = isMatchEnding ? 1520 : 1150;
        this.onPersist();

        if (this.config.mode === 'SURVIVAL') {
            if (blueWonRound) {
                const clearedBossWave = this.survivalWave % 5 === 0;
                const lifeBonusNote = clearedBossWave && this.survivalLives < 3
                    ? (en ? ' • BOSS BONUS +1 LIFE' : ' • BOSS BONUSU +1 CAN')
                    : '';
                this.emit({
                    type: 'BANNER',
                    title: en ? `WAVE ${this.survivalWave} CLEARED!` : `DALGA ${this.survivalWave} TEMİZLENDİ!`,
                    subtitle: (en ? `LIVES LEFT: ${this.survivalLives}` : `KALAN CAN: ${this.survivalLives}`) + lifeBonusNote,
                    color: '#10b981',
                    duration: 1100
                });
            } else {
                this.emit({
                    type: 'BANNER',
                    title: this.survivalLives > 0
                        ? (en ? 'YOU WERE HIT!' : 'İSABET ALDIN!')
                        : (en ? 'LAST LIFE LOST' : 'SON CAN KAYBEDİLDİ'),
                    subtitle: this.survivalLives > 0
                        ? (en ? `LIVES LEFT: ${this.survivalLives}` : `KALAN CAN: ${this.survivalLives}`)
                        : (en ? `FELL AT WAVE ${this.survivalWave}` : `${this.survivalWave}. DALGADA DÜŞTÜN`),
                    color: '#f43f5e',
                    duration: 1100
                });
            }
            return;
        }

        if (this.blueScore < winScore && this.redScore < winScore) {
            const tourPair = this.getCurrentTournamentPair();
            const scorerName = tourPair
                ? `${blueWonRound ? tourPair.blueName : tourPair.redName} ${en ? 'SCORED' : 'PUAN ALDI'}`
                : (blueWonRound
                    ? (en ? 'BLUE DUELIST SCORED' : 'MAVİ NİŞANCI PUAN ALDI')
                    : ((this.config.mode === 'PVP' || this.config.mode === 'P2P')
                        ? (en ? 'RED DUELIST SCORED' : 'KIRMIZI NİŞANCI PUAN ALDI')
                        : (en ? 'AI OPPONENT SCORED' : 'YAPAY ZEKA PUAN ALDI')));
            this.emit({
                type: 'BANNER',
                title: `${this.blueScore} - ${this.redScore}`,
                subtitle: scorerName,
                color: blueWonRound ? '#38bdf8' : '#f43f5e',
                duration: 1100
            });
        } else {
            this.emit({
                type: 'BANNER',
                title: en ? 'MATCH POINT DECIDED!' : 'FİNAL VURUŞU!',
                subtitle: `${this.blueScore} - ${this.redScore}`,
                color: blueWonRound ? '#38bdf8' : '#f43f5e',
                duration: 1400
            });
        }
    }

    advanceAfterRoundOver() {
        const en = this.lang === 'en';
        if (this.config.mode === 'TRAINING') {
            this.startNextRound(en ? 'RANGE READY' : 'POLİGON HAZIR');
            return;
        }

        if (this.config.mode === 'SURVIVAL') {
            if (this.survivalLives <= 0) {
                this.finishMatch();
                return;
            }
            if (this.lastRoundWinner === 'blue') {
                const clearedBossWave = this.survivalWave % 5 === 0;
                let lifeGranted = false;
                if (clearedBossWave && this.survivalLives < 3) {
                    this.survivalLives++;
                    lifeGranted = true;
                }
                this.survivalWave++;
                if (this.survivalWave > (this.careerStats.bestSurvivalWave || 0)) {
                    this.careerStats.bestSurvivalWave = this.survivalWave;
                }
                if (this.survivalWave >= 5 && !this.achievements.includes('SURVIVAL_5')) {
                    this.achievements = [...this.achievements, 'SURVIVAL_5'];
                    this._survival5NewThisRun = true;
                }
                this.onPersist();
                this.applySurvivalWaveEnemySetup();
                this.emit({
                    type: 'SCORE_UPDATED',
                    blueScore: this.blueScore,
                    redScore: this.redScore,
                    survivalWave: this.survivalWave,
                    survivalLives: this.survivalLives
                });
                this.emit({ type: 'HUD_DIRTY' });
                const archLbl = en ? (this.survivalWaveArchetype?.en || '') : (this.survivalWaveArchetype?.tr || '');
                if (this.config.ruleMode === 'CARDS') {
                    const cards = drawRandomCards(3, this.blueGun.cards, this.rng, this.getEffectiveMutator());
                    const isPivotWave = this.survivalWave % 3 === 0;
                    const survivalPivot = isPivotWave ? (this.survivalLives < 3 ? 'LIFE' : 'SHIELD') : null;
                    this.pendingCardDraft = {
                        kind: 'SURVIVAL_WAVE',
                        recipientSide: 'blue',
                        recipientLabel: en ? `WAVE ${this.survivalWave} REWARD` : `DALGA ${this.survivalWave} ÖDÜLÜ`,
                        archetypeLabel: archLbl,
                        survivalPivot,
                        cards,
                        rerollsLeft: this.draftRerollsBySide.blue
                    };
                    this.gameState = 'CARD_DRAFT';
                    this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                    return;
                }
                const waveSubBase = lifeGranted
                    ? (en ? `WAVE ${this.survivalWave} • +1 LIFE` : `DALGA ${this.survivalWave} • +1 CAN`)
                    : (en ? `WAVE ${this.survivalWave}` : `DALGA ${this.survivalWave}`);
                const waveSub = archLbl ? `${waveSubBase} • ${archLbl}` : waveSubBase;
                this.startNextRound(waveSub);
                return;
            }
            this.bossPhaseTriggered = false;
            this.syncBossState();
            this.startNextRound(en ? `RETRY • LIVES LEFT: ${this.survivalLives}` : `TEKRAR • KALAN CAN: ${this.survivalLives}`);
            return;
        }

        const winScore = this.getEffectiveWinScore();
        if (this.blueScore >= winScore || this.redScore >= winScore) {
            this.finishMatch();
            return;
        }

        if (this.config.ruleMode === 'CARDS' && this.config.mode !== 'TRIALS') {
            const loserSide = this.lastRoundWinner === 'blue' ? 'red' : 'blue';
            const recipientGun = loserSide === 'blue' ? this.blueGun : this.redGun;
            const draftCount = (loserSide === 'blue' && this.hasBossHeatMod('IRON_DRAFT')) ? 2 : 3;
            const cards = drawRandomCards(draftCount, recipientGun.cards, this.rng, this.getEffectiveMutator());

            if (!this.isLocalTwoPlayerMode() && this.config.mode !== 'P2P' && loserSide === 'red') {
                const personality = inferAiPersonality({
                    arena: this.getEffectiveArena(),
                    mutatorId: this.getEffectiveMutator(),
                    weaponId: recipientGun.weapon.id,
                    blueScore: this.blueScore,
                    redScore: this.redScore,
                    mode: this.config.mode
                });
                const aiChoice = pickAiCard(cards, recipientGun.cards, personality, {
                    hasShieldBuild: Boolean(
                        this.blueGun.hasShield ||
                        this.blueGun.cards.includes('AEGIS_CORE') ||
                        this.blueGun.cards.includes('VAMPIRIC_SHIELD')
                    )
                });
                if (aiChoice) {
                    const prevSynCount = recipientGun.mods.activeSynergies.length;
                    recipientGun.addCard(aiChoice.id);
                    if (recipientGun.mods.activeSynergies.length > prevSynCount) {
                        this.emit({ type: 'SFX', name: 'SYNERGY_UNLOCK' });
                    }
                    const locAiCard = localizeCard(aiChoice, this.lang);
                    const locale = this.lang === 'en' ? 'en-US' : 'tr-TR';
                    this.startNextRound(`${this.lang === 'en' ? 'AI PICKED' : 'AI KART SEÇTİ'}: ${locAiCard.name.toLocaleUpperCase(locale)}`);
                    return;
                }
            } else {
                const tourPair = this.getCurrentTournamentPair();
                this.pendingCardDraft = {
                    recipientSide: loserSide,
                    recipientLabel: tourPair
                        ? (loserSide === 'blue' ? tourPair.blueName : tourPair.redName)
                        : (loserSide === 'blue'
                            ? ((this.config.mode === 'PVP' || this.config.mode === 'P2P') ? uiStr('bluePlayerName', this.lang) : uiStr('draftHeadline', this.lang))
                            : uiStr('redPlayerName', this.lang)),
                    cards,
                    rerollsLeft: this.draftRerollsBySide[loserSide] ?? 1
                };
                this.gameState = 'CARD_DRAFT';
                this.emit({ type: 'HUD_DIRTY' });
                this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                return;
            }
        }

        this.startNextRound();
    }

    rerollDraftCards() {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        const side = this.pendingCardDraft.recipientSide === 'red' ? 'red' : 'blue';
        if ((this.draftRerollsBySide[side] || 0) <= 0) return false;
        this.draftRerollsBySide[side]--;
        const targetGun = side === 'blue' ? this.blueGun : this.redGun;
        const excludeIds = new Set(this.pendingCardDraft.cards.map(c => c.id));
        const mutator = this.getEffectiveMutator();
        const desiredCount = (side === 'blue' && this.hasBossHeatMod('IRON_DRAFT')) ? 2 : 3;
        let fresh = drawRandomCards(desiredCount, [...targetGun.cards, ...excludeIds], this.rng, mutator);
        if (fresh.length < desiredCount) {
            const fill = drawRandomCards(desiredCount, targetGun.cards, this.rng, mutator);
            const seen = new Set(fresh.map(c => c.id));
            for (let i = 0; i < fill.length && fresh.length < desiredCount; i++) {
                if (!seen.has(fill[i].id)) {
                    fresh.push(fill[i]);
                    seen.add(fill[i].id);
                }
            }
        }
        this.pendingCardDraft = {
            ...this.pendingCardDraft,
            cards: fresh,
            rerollsLeft: this.draftRerollsBySide[side]
        };
        this.emit({ type: 'SFX', name: 'CARD_PICK' });
        this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
        return true;
    }

    pickDraftCard(index) {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        const card = this.pendingCardDraft.cards[index];
        if (!card) return false;

        const isStageClear = this.pendingCardDraft.kind === 'STAGE_CLEAR';
        const stageLabel = this.pendingCardDraft.stageLabel || '';
        const targetGun = this.pendingCardDraft.recipientSide === 'blue' ? this.blueGun : this.redGun;
        const prevSynCount = targetGun.mods.activeSynergies.length;
        targetGun.addCard(card.id);
        const synergyUnlocked = targetGun.mods.activeSynergies.length > prevSynCount;
        const locCard = localizeCard(card, this.lang);
        this.pendingCardDraft = null;
        this.emit({ type: 'SFX', name: synergyUnlocked ? 'SYNERGY_UNLOCK' : 'CARD_PICK' });
        this.emit({ type: 'CARD_DRAFT_CLOSE' });
        const synPrefix = this.lang === 'en' ? 'SYNERGY UNLOCKED + ' : 'SİNERJİ AÇILDI + ';
        const activeSuffix = this.lang === 'en' ? ' ACTIVE!' : ' AKTİF!';
        const locale = this.lang === 'en' ? 'en-US' : 'tr-TR';
        const cardTitle = locCard.name.toLocaleUpperCase(locale);
        const subtitle = synergyUnlocked ? `${synPrefix}${cardTitle}!` : `${cardTitle}${activeSuffix}`;

        if (isStageClear) {
            this.stageStartBlueCards = [...this.blueGun.cards];
            const mutator = this.getEffectiveMutator();
            targetGun.isReloading = false;
            targetGun.ammo = targetGun.getEffectiveMaxAmmo(mutator);
            if (targetGun.mods.startShield && this.canGunGainShield(targetGun)) {
                targetGun.hasShield = true;
            }
            this.gameState = 'PLAYING';
            this.emit({ type: 'HUD_DIRTY' });
            this.emit({
                type: 'BANNER',
                title: stageLabel || (this.lang === 'en' ? 'STAGE READY' : 'AŞAMA HAZIR'),
                sub: subtitle,
                durationMs: 1450
            });
            return true;
        }

        this.startNextRound(subtitle);
        return true;
    }

    claimSurvivalDraftPivot() {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        const pivot = this.pendingCardDraft.survivalPivot;
        if (!pivot || this.config.mode !== 'SURVIVAL') return false;
        const en = this.lang === 'en';
        this.pendingCardDraft = null;
        this.emit({ type: 'SFX', name: 'SYNERGY_UNLOCK' });
        this.emit({ type: 'CARD_DRAFT_CLOSE' });
        if (pivot === 'LIFE') {
            this.survivalLives = Math.min(3, this.survivalLives + 1);
            this.emit({
                type: 'SCORE_UPDATED',
                blueScore: this.blueScore,
                redScore: this.redScore,
                survivalWave: this.survivalWave,
                survivalLives: this.survivalLives
            });
            this.startNextRound(en ? `WAVE ${this.survivalWave} • +1 LIFE RECOVERED!` : `DALGA ${this.survivalWave} • +1 CAN KAZANILDI!`);
            return true;
        }
        this.draftRerollsBySide.blue = (this.draftRerollsBySide.blue || 0) + 1;
        this.startNextRound(en ? `WAVE ${this.survivalWave} • SHIELD + REROLL!` : `DALGA ${this.survivalWave} • KALKAN + YENİLEME!`);
        if (this.canGunGainShield(this.blueGun)) {
            this.blueGun.hasShield = true;
        }
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    openStageVictoryDraft({ flawless = false, stageLabel = '' } = {}) {
        if (this.config.ruleMode !== 'CARDS') return false;
        const en = this.lang === 'en';
        if (flawless) {
            this.draftRerollsBySide.blue = (this.draftRerollsBySide.blue || 0) + 1;
        }
        const draftCount = this.hasBossHeatMod('IRON_DRAFT') ? 2 : 3;
        const cards = drawVictoryDraftCards(
            draftCount,
            this.blueGun.cards,
            this.rng,
            this.getEffectiveMutator(),
            { guaranteeRare: flawless }
        );
        this.pendingCardDraft = {
            kind: 'STAGE_CLEAR',
            flawlessBonus: Boolean(flawless),
            stageLabel,
            recipientSide: 'blue',
            recipientLabel: flawless
                ? (en ? 'FLAWLESS STAGE VICTORY BONUS' : 'KUSURSUZ AŞAMA ZAFERİ ÖDÜLÜ')
                : (en ? 'STAGE CLEAR VICTORY DRAFT' : 'AŞAMA ZAFERİ KART ÖDÜLÜ'),
            cards,
            rerollsLeft: this.draftRerollsBySide.blue
        };
        this.gameState = 'CARD_DRAFT';
        this.emit({ type: 'HUD_DIRTY' });
        this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
        return true;
    }

    startNextRound(extraSubtitle = null) {
        this.currentRound++;
        this.roundElapsedMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.suddenDeathLastTick = 3;
        this.shotBufferMs = { blue: 0, red: 0 };
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.roundBestParryCombo = 0;
        this.roundMaxDeflectRally = 0;
        this.arenaSurgeTriggered = false;
        this.arenaSurgeElapsedMs = 0;
        this.arenaSurgeColor = '#38bdf8';
        this.pendingObstacleRespawns = [];
        this.crateSpawnTimer = 280;
        this.hitStopTimer = 0;
        this.slowMoTimer = 0;
        this.timeScale = 1.0;
        this.bullets = [];
        this.supplyCrates = [];
        const effectiveArena = this.getEffectiveArena();
        this.arenaObstacles = createArenaLayout(effectiveArena);
        this.arenaZones = createArenaZones(effectiveArena);
        this.rollRoundMutator();
        const mutator = this.getEffectiveMutator();
        this.assignRoundWeapons();
        if (this.hasBossHeatMod('HYPER_BOSS')) {
            this.bossPhaseTriggered = true;
        }
        this.syncBossState();
        this.blueGun.resetState(this.simTimeMs, { mutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator, rng: this.rng });
        const customRules = this.getEffectiveCustomRules();
        if (customRules.startShield) {
            if (this.canGunGainShield(this.blueGun)) this.blueGun.hasShield = true;
            this.redGun.hasShield = true;
        }
        if (this.hasBossHeatMod('NO_SHIELD')) {
            this.blueGun.hasShield = false;
        }
        if (this.config.mode === 'TRAINING' && this.trainingDummyShield) {
            this.redGun.hasShield = true;
        }
        this.gameState = 'PLAYING';
        this.stateBeforeMenu = 'PLAYING';
        this.emit({ type: 'CLEAR_KILL_FOCUS' });
        this.emit({ type: 'RESET_VISUALS', arena: effectiveArena });
        this.emit({ type: 'HUD_DIRTY' });
        const rouletteTag = this.getBaseMutator() === 'CHAOS_ROULETTE' && MUTATORS[mutator]
            ? ` • ${localizeMutator(MUTATORS[mutator], this.lang).label}`
            : (this.config.mode === 'SURVIVAL' && this.survivalWave >= 6 && this.survivalMutator && MUTATORS[this.survivalMutator]
                ? ` • ${localizeMutator(MUTATORS[this.survivalMutator], this.lang).label}`
                : '');
        const winTarget = this.getEffectiveWinScore();
        const isFiniteGoal = winTarget < 900 && this.config.mode !== 'TRAINING' && this.config.mode !== 'SURVIVAL';
        const blueMp = isFiniteGoal && this.blueScore === winTarget - 1;
        const redMp = isFiniteGoal && this.redScore === winTarget - 1;
        const isMatchPoint = blueMp || redMp;
        const isTiebreaker = blueMp && redMp;
        const mpTag = isMatchPoint
            ? ` • ${this.lang === 'en' ? (isTiebreaker ? 'FINAL TIEBREAKER' : 'MATCH POINT') : (isTiebreaker ? 'SON SAYI FİNALİ' : 'MAÇ SAYISI')}`
            : '';
        const defaultSub = `${localizeWeaponName(this.blueGun.weapon, this.lang)} vs ${localizeWeaponName(this.redGun.weapon, this.lang)}${rouletteTag}${mpTag}`;
        const finalSub = extraSubtitle ? `${extraSubtitle}${rouletteTag}${mpTag}` : defaultSub;
        this.emit({
            type: 'BANNER',
            title: isTiebreaker ? (this.lang === 'en' ? 'FINAL ROUND!' : 'FİNAL RAUNDU!') : this.getRoundStageTitle(true),
            subtitle: finalSub,
            color: this.isBossEncounter() ? '#f43f5e' : (isMatchPoint ? '#fbbf24' : '#f8fafc'),
            duration: 1200
        });
        if (isMatchPoint) {
            this.emit({ type: 'SFX', name: 'MATCH_POINT', isTiebreaker, x: WORLD_W / 2 });
        }
        if (this.isBossEncounter()) {
            this.emit({ type: 'SFX', name: 'BOSS_INTRO' });
        }
    }

    finishMatch() {
        if (this.config.mode === 'TRAINING') return;
        this.gameState = 'GAMEOVER';
        const isSurvival = this.config.mode === 'SURVIVAL';
        const winScore = this.getEffectiveWinScore();
        const blueWon = isSurvival ? false : this.blueScore >= winScore;
        const preRank = computeCareerRank(this.careerStats, this.achievements);

        if (!this.silentMode) {
            this.careerStats.matches++;
        }
        if (!this.silentMode && !this._careerCommittedThisMatch && this.config.mode !== 'PVP' && this.config.mode !== 'TOURNAMENT' && this.config.mode !== 'P2P') {
            this._careerCommittedThisMatch = true;
            this.careerStats.totalKills = (this.careerStats.totalKills || 0) + (this.matchStats.killsByBlue || 0);
            this.careerStats.totalShots = (this.careerStats.totalShots || 0) + (this.matchStats.shotsFired?.blue || 0);
            this.careerStats.totalRicochetKills = (this.careerStats.totalRicochetKills || 0) + (this.matchStats.ricochetKills?.blue || 0);
            this.careerStats.totalAirKills = (this.careerStats.totalAirKills || 0) + (this.matchStats.airKills?.blue || 0);
            this.careerStats.totalFastReloads = (this.careerStats.totalFastReloads || 0) + (this.matchStats.fastReloads?.blue || 0);
            if (!this.careerStats.weaponKills || typeof this.careerStats.weaponKills !== 'object') {
                this.careerStats.weaponKills = {};
            }
            for (const [wk, cnt] of Object.entries(this.matchStats.weaponKillsByBlue || {})) {
                if (WEAPONS[wk] && cnt > 0) {
                    this.careerStats.weaponKills[wk] = (this.careerStats.weaponKills[wk] || 0) + cnt;
                }
            }
        }
        if (!this.silentMode) {
            if (isSurvival) {
                this.careerStats.bestSurvivalWave = Math.max(this.careerStats.bestSurvivalWave || 0, this.survivalWave);
            } else if (!this.isLocalTwoPlayerMode() && this.config.mode !== 'P2P' && this.config.mode !== 'TOURNAMENT') {
                if (blueWon) {
                    this.careerStats.aiWins++;
                    this.careerStats.currentAiStreak++;
                    this.careerStats.bestAiStreak = Math.max(this.careerStats.bestAiStreak, this.careerStats.currentAiStreak);
                } else {
                    this.careerStats.currentAiStreak = 0;
                }
            }
        }

        let arcadeHasNextStage = false;
        let arcadeWonTournament = false;
        if (this.config.mode === 'ARCADE' && blueWon) {
            const stageNum = this.arcadeStageIndex + 1;
            this.careerStats.arcadeBestStage = Math.max(this.careerStats.arcadeBestStage || 0, stageNum);
            if (this.arcadeStageIndex < ARCADE_STAGES.length - 1) {
                arcadeHasNextStage = true;
            } else {
                arcadeWonTournament = true;
                this.careerStats.arcadeClears = (this.careerStats.arcadeClears || 0) + 1;
            }
        }

        let trialHasNext = false;
        let completedAllTrials = false;
        if (this.config.mode === 'TRIALS' && blueWon) {
            const trial = this.getCurrentTrial();
            const prevCompletedCount = this.careerStats.completedTrials.length;
            if (trial && !this.careerStats.completedTrials.includes(trial.trial)) {
                this.careerStats.completedTrials.push(trial.trial);
                this.careerStats.completedTrials.sort((a, b) => a - b);
            }
            if (this.trialIndex < TRIAL_STAGES.length - 1) {
                trialHasNext = true;
            }
            if (this.careerStats.completedTrials.length >= TRIAL_STAGES.length &&
                (prevCompletedCount < TRIAL_STAGES.length || this.trialIndex === TRIAL_STAGES.length - 1)) {
                completedAllTrials = true;
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        let dailyHasNext = false;
        let completedDaily = false;
        let dailyMedal = 'NONE';
        const dailyMedalTargets = this.config.mode === 'DAILY'
            ? computeDailyMedalTargets(this.dailyStages)
            : null;
        if (this.config.mode === 'DAILY' && blueWon) {
            if (this.dailyStageIndex < this.dailyStages.length - 1) {
                dailyHasNext = true;
            } else {
                completedDaily = true;
                this.careerStats.dailyClears = (this.careerStats.dailyClears || 0) + 1;
                this.careerStats.dailyStreak = computeNextDailyStreak(
                    this.careerStats.lastDailyDate,
                    this.careerStats.dailyStreak,
                    this.dailyDateKey
                );
                this.careerStats.lastDailyDate = this.dailyDateKey;
                const runMs = Math.max(1, Math.round(this.dailyTotalElapsedMs));
                if (!this.careerStats.dailyBestMs || runMs < this.careerStats.dailyBestMs) {
                    this.careerStats.dailyBestMs = runMs;
                }
                dailyMedal = evaluateDailyMedal(runMs, dailyMedalTargets);
                if (!this.careerStats.dailyLog || typeof this.careerStats.dailyLog !== 'object') {
                    this.careerStats.dailyLog = {};
                }
                const prevDay = this.careerStats.dailyLog[this.dailyDateKey];
                const medalRank = { NONE: 0, BRONZE: 1, SILVER: 2, GOLD: 3 };
                const prevBestMs = prevDay && prevDay.bestMs > 0 ? prevDay.bestMs : 0;
                const nextBestMs = prevBestMs > 0 ? Math.min(prevBestMs, runMs) : runMs;
                const prevMedal = prevDay?.medal || 'NONE';
                const nextMedal = (medalRank[dailyMedal] || 0) >= (medalRank[prevMedal] || 0) ? dailyMedal : prevMedal;
                this.careerStats.dailyLog[this.dailyDateKey] = {
                    bestMs: nextBestMs,
                    medal: nextMedal,
                    clears: (prevDay?.clears || 0) + 1
                };
                const logKeys = Object.keys(this.careerStats.dailyLog).sort().slice(-14);
                const prunedLog = {};
                for (let k = 0; k < logKeys.length; k++) {
                    prunedLog[logKeys[k]] = this.careerStats.dailyLog[logKeys[k]];
                }
                this.careerStats.dailyLog = prunedLog;
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        let bossRushHasNext = false;
        let bossRushWonTournament = false;
        const activeHeatLevel = this.getBossHeatLevel();
        if (this.config.mode === 'BOSS_RUSH' && blueWon) {
            if (this.bossRushIndex < BOSS_RUSH_STAGES.length - 1) {
                bossRushHasNext = true;
            } else {
                bossRushWonTournament = true;
                this.careerStats.bossRushClears = (this.careerStats.bossRushClears || 0) + 1;
                const bossRunMs = Math.max(1, Math.round(this.bossRushTotalElapsedMs));
                if (!this.careerStats.bossRushBestMs || bossRunMs < this.careerStats.bossRushBestMs) {
                    this.careerStats.bossRushBestMs = bossRunMs;
                }
                if (activeHeatLevel > 0) {
                    this.careerStats.bossRushBestHeat = Math.max(this.careerStats.bossRushBestHeat || 0, activeHeatLevel);
                    if (!this.careerStats.bossRushHeatBestMs || typeof this.careerStats.bossRushHeatBestMs !== 'object') {
                        this.careerStats.bossRushHeatBestMs = {};
                    }
                    const hk = String(activeHeatLevel);
                    const prevH = this.careerStats.bossRushHeatBestMs[hk] || 0;
                    if (!prevH || bossRunMs < prevH) {
                        this.careerStats.bossRushHeatBestMs[hk] = bossRunMs;
                    }
                }
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        let tournamentSummary = null;
        let tournamentChampion = '';
        let tournamentMatchup = '';
        if (this.config.mode === 'TOURNAMENT' && this.tournamentBracket) {
            const pairBefore = this.getCurrentTournamentPair();
            const swapped = Boolean(pairBefore?.swappedForHuman);
            const matchBlueWon = swapped ? !blueWon : blueWon;
            const matchBlueScore = swapped ? this.redScore : this.blueScore;
            const matchRedScore = swapped ? this.blueScore : this.redScore;
            const mvpWeapon = blueWon ? this.blueGun.weapon.id : this.redGun.weapon.id;
            const tourRes = recordTournamentMatchResult(this.tournamentBracket, matchBlueWon, {
                blueScore: matchBlueScore,
                redScore: matchRedScore,
                simulated: false,
                mvpWeapon
            });
            this.tournamentBracket = tourRes.bracket;
            const simulatedCpuMatches = this.silentMode ? [] : this.autoResolveCpuTournamentMatches();
            const nextAfterSim = this.tournamentBracket.champion ? null : getCurrentTournamentMatch(this.tournamentBracket);
            const finalChampion = this.tournamentBracket.champion || tourRes.champion || null;
            if (!this.silentMode && finalChampion && this.tournamentBracket.cupFormat === 'SOLO_CUP' && !this.tournamentBracket.championIsBot) {
                this.careerStats.tournamentCupsWon = (this.careerStats.tournamentCupsWon || 0) + 1;
            }
            tournamentChampion = finalChampion || '';
            if (pairBefore) {
                tournamentMatchup = `${pairBefore.blueName} vs ${pairBefore.redName}`;
            }
            tournamentSummary = {
                size: this.tournamentBracket.size,
                cupFormat: this.tournamentBracket.cupFormat || this.tournamentCupFormat,
                bracket: this.tournamentBracket,
                completedMatch: tourRes.completedMatch,
                simulatedCpuMatches,
                hasNextMatch: Boolean(!finalChampion && nextAfterSim),
                nextMatch: nextAfterSim,
                champion: finalChampion,
                championIsBot: Boolean(this.tournamentBracket.championIsBot)
            };
        }

        const stateForAch = { careerStats: this.careerStats, achievements: this.achievements };
        const newlyUnlocked = this.silentMode ? [] : evaluateMatchAchievements(stateForAch, {
            mode: this.config.mode,
            arena: this.getEffectiveArena(),
            blueWon: isSurvival ? false : blueWon,
            redScore: this.redScore,
            winScore,
            bulletParries: this.matchStats.bulletParries,
            ricochetKillByBlue: this.matchStats.ricochetKillByBlue,
            heavyArsenalRoundWinByBlue: this.matchStats.heavyArsenalRoundWinByBlue,
            barrelKillByBlue: this.matchStats.barrelKillByBlue,
            ruleMode: this.config.mode === 'TRIALS' ? 'CLASSIC' : this.config.ruleMode,
            arcadeWonTournament,
            survivalWave: isSurvival ? this.survivalWave : 0,
            blueCardsCount: this.blueGun.cards.length,
            completedDaily,
            bossRushWonTournament,
            bossRushHeatLevel: activeHeatLevel,
            tournamentSummary,
            airKillsByBlue: this.matchStats.airKills?.blue || 0
        });
        if (!this.silentMode && this._survival5NewThisRun && !newlyUnlocked.includes('SURVIVAL_5')) {
            newlyUnlocked.push('SURVIVAL_5');
            this._survival5NewThisRun = false;
        }
        this.achievements = stateForAch.achievements;

        const postRank = computeCareerRank(this.careerStats, this.achievements);
        const rankProgress = {
            beforeTier: preRank.tierIndex,
            afterTier: postRank.tierIndex,
            promoted: !this.silentMode && postRank.tierIndex > preRank.tierIndex,
            pointsBefore: preRank.points,
            pointsAfter: postRank.points,
            pointsDelta: Math.max(0, postRank.points - preRank.points),
            rank: postRank
        };
        if (rankProgress.promoted) {
            this.emit({ type: 'SFX', name: 'RANK_UP', tierIndex: postRank.tierIndex });
        }

        if (this.config.mode === 'PVP' || this.config.mode === 'P2P') {
            this.sessionSetScore[blueWon ? 'blue' : 'red']++;
        }

        const statsSnapshot = {
            shotsFired: { ...this.matchStats.shotsFired },
            bulletParries: this.matchStats.bulletParries,
            bestParryCombo: this.matchStats.bestParryCombo,
            nearMisses: { ...this.matchStats.nearMisses },
            cratesCollected: { ...this.matchStats.cratesCollected },
            fastReloads: { ...this.matchStats.fastReloads },
            ricochetKills: { ...this.matchStats.ricochetKills },
            airKills: { ...this.matchStats.airKills },
            shieldsBroken: { ...this.matchStats.shieldsBroken },
            cratesDestroyed: this.matchStats.cratesDestroyed,
            selfHits: { ...this.matchStats.selfHits },
            barrelDetonations: this.matchStats.barrelDetonations,
            capacitorOverloads: this.matchStats.capacitorOverloads,
            matchElapsedMs: Math.round(this.matchElapsedMs)
        };

        const accolades = this.computeMatchAccolades(blueWon);
        const isMultiplayerMode = this.config.mode === 'PVP' || this.config.mode === 'TOURNAMENT' || this.config.mode === 'P2P';
        const bossStage = this.config.mode === 'BOSS_RUSH'
            ? this.getCurrentBossRushStage()
            : (this.config.mode === 'ARCADE' && this.isBossEncounter() ? ARCADE_STAGES[this.arcadeStageIndex] : null);
        const bossName = bossStage
            ? (this.lang === 'en' ? (bossStage.titleEn || bossStage.title || '') : (bossStage.title || ''))
            : (this.isBossEncounter() ? (this.redGun.bossArchetype || '') : '');
        const stageIdxForHist = this.config.mode === 'ARCADE'
            ? this.arcadeStageIndex
            : (this.config.mode === 'TRIALS'
                ? this.trialIndex
                : (this.config.mode === 'DAILY'
                    ? this.dailyStageIndex
                    : (this.config.mode === 'BOSS_RUSH' ? this.bossRushIndex : 0)));

        const historyEntry = {
            ts: Date.now(),
            mode: this.config.mode,
            ruleMode: this.config.ruleMode,
            aiDifficulty: this.config.aiDifficulty,
            arena: this.getEffectiveArena(),
            mutator: this.config.mutator,
            weaponMode: this.config.weaponMode,
            p2WeaponMode: this.config.p2WeaponMode || 'SAME',
            winScore: isSurvival ? (this.config.winScore || 3) : winScore,
            customRules: { ...this.getEffectiveCustomRules() },
            blueScore: this.blueScore,
            redScore: this.redScore,
            blueWon,
            survivalWave: this.survivalWave,
            blueWeapon: this.blueGun.weapon.id,
            redWeapon: this.redGun.weapon.id,
            seed: String(this.activeMatchSeed || ''),
            durationSec: Math.round(this.matchElapsedMs / 1000),
            bulletParries: this.matchStats.bulletParries || 0,
            styleKillsBlue: (this.matchStats.ricochetKills?.blue || 0) + (this.matchStats.airKills?.blue || 0),
            shotsBlue: this.matchStats.shotsFired?.blue || 0,
            shotsRed: this.matchStats.shotsFired?.red || 0,
            stageIndex: stageIdxForHist,
            heatLevel: activeHeatLevel,
            dailyMedal,
            cupFormat: this.config.mode === 'TOURNAMENT' ? (this.tournamentBracket?.cupFormat || this.tournamentCupFormat) : '',
            blueCards: [...this.blueGun.cards],
            redCards: [...this.redGun.cards],
            accolades: accolades.slice(0, 6),
            roundHistory: this.roundHistory.slice(-12)
        };
        if (!this.silentMode) {
            if (!Array.isArray(this.matchHistory)) this.matchHistory = [];
            this.matchHistory.unshift(historyEntry);
            if (this.matchHistory.length > 12) this.matchHistory.length = 12;
            this._historyPushedThisMatch = true;
            this.onPersist();
        }

        this.lastMatchSummary = {
            blueWon,
            blueScore: this.blueScore,
            redScore: this.redScore,
            mode: this.config.mode,
            arena: this.getEffectiveArena(),
            mutator: this.getEffectiveMutator(),
            blueWeapon: this.blueGun.weapon.id,
            redWeapon: this.redGun.weapon.id,
            weaponKillsByBlue: isMultiplayerMode ? {} : { ...(this.matchStats.weaponKillsByBlue || {}) },
            survivalWave: this.survivalWave,
            survivalReviveUsed: Boolean(this.survivalReviveUsed),
            arcadeStageIndex: this.arcadeStageIndex,
            arcadeHasNextStage,
            arcadeWonTournament,
            trialIndex: this.trialIndex,
            trialHasNext,
            completedAllTrials,
            dailyDateKey: this.dailyDateKey,
            dailyStageIndex: this.dailyStageIndex,
            dailyHasNext,
            completedDaily,
            dailyTotalElapsedMs: Math.round(this.dailyTotalElapsedMs),
            dailyMedal,
            dailyMedalTargets,
            bossRushIndex: this.bossRushIndex,
            bossRushHasNext,
            bossRushWonTournament,
            bossRushTotalElapsedMs: Math.round(this.bossRushTotalElapsedMs),
            bossRushHeatLevel: activeHeatLevel,
            bossRushHeatMods: [...this.bossRushHeatMods],
            bossName,
            tournamentSummary,
            tournamentChampion,
            tournamentMatchup,
            rankProgress,
            matchSeed: this.activeMatchSeed,
            newlyUnlocked,
            matchStats: statsSnapshot,
            roundHistory: [...this.roundHistory],
            blueCards: [...this.blueGun.cards],
            redCards: [...this.redGun.cards],
            blueSynergies: [...(this.blueGun.mods?.activeSynergies || [])],
            redSynergies: [...(this.redGun.mods?.activeSynergies || [])],
            accolades,
            sessionSetScore: { ...this.sessionSetScore }
        };

        this.emit({ type: 'SFX', name: 'MATCH_WIN', blueWon });
        this.emit({ type: 'GAME_OVER', summary: this.lastMatchSummary });
    }

    computeMatchAccolades(blueWon) {
        const list = [];
        const isSurvival = this.config.mode === 'SURVIVAL';
        if (!isSurvival && ((blueWon && this.redScore === 0 && this.blueScore >= 2) || (!blueWon && this.blueScore === 0 && this.redScore >= 2))) {
            list.push('FLAWLESS');
        }
        if ((this.matchStats.styleReloads.blue + this.matchStats.styleReloads.red) > 0) {
            list.push('TRICK_ACE');
        }
        if ((this.matchStats.airKills.blue + this.matchStats.airKills.red) > 0) {
            list.push('SKY_DUELIST');
        }
        if (this.matchStats.bestParryCombo >= 2 || this.matchStats.bulletParries >= 3) {
            list.push('PARRY_MASTER');
        }
        if ((this.matchStats.ricochetKills.blue + this.matchStats.ricochetKills.red) > 0) {
            list.push('RICOCHET_ACE');
        }
        if ((this.matchStats.fastReloads.blue + this.matchStats.fastReloads.red) >= 3) {
            list.push('SPEED_RELOADER');
        }
        if (this.matchStats.barrelDetonations >= 2 || this.matchStats.barrelKillByBlue) {
            list.push('CHAIN_BLASTER');
        }
        if ((this.matchStats.cratesCollected.blue + this.matchStats.cratesCollected.red) >= 2) {
            list.push('SUPPLY_HUNTER');
        }
        if (list.length === 0 && (this.matchStats.shotsFired.blue + this.matchStats.shotsFired.red) >= 8) {
            list.push('TRIGGER_HAPPY');
        }
        return list.slice(0, 3);
    }

    triggerRematch({ randomArena = false } = {}) {
        if (randomArena && (this.config.mode === 'AI' || this.config.mode === 'PVP' || this.config.mode === 'P2P')) {
            const keys = Object.keys(ARENAS);
            const others = keys.filter(k => k !== this.config.arena);
            const pool = others.length > 0 ? others : keys;
            this.config.arena = pool[Math.floor(this.rng() * pool.length)];
            this.emit({ type: 'CONFIG_SYNC', config: { ...this.config } });
        }
        this.restartMatch(true, { matchSeed: null });
        return true;
    }

    advanceArcadeStage(options = {}) {
        if (this.config.mode !== 'ARCADE') return false;
        if (this.arcadeStageIndex < ARCADE_STAGES.length - 1) {
            const wasFlawless = this.redScore === 0;
            this.arcadeStageIndex++;
            this.restartMatch(true, {
                keepArcadeStage: true,
                arcadeStageIndex: this.arcadeStageIndex,
                keepStageCards: true
            });
            if (options.withVictoryDraft && this.config.ruleMode === 'CARDS') {
                const st = ARCADE_STAGES[this.arcadeStageIndex];
                const locSt = st ? localizeArcadeStage(st, this.lang) : null;
                const stageLabel = this.lang === 'en'
                    ? `STAGE ${this.arcadeStageIndex + 1} • ${locSt?.name || ''}`
                    : `AŞAMA ${this.arcadeStageIndex + 1} • ${locSt?.name || ''}`;
                this.openStageVictoryDraft({ flawless: wasFlawless, stageLabel });
            }
            return true;
        }
        return false;
    }

    advanceTrialStage() {
        if (this.config.mode !== 'TRIALS') return false;
        if (this.trialIndex < TRIAL_STAGES.length - 1) {
            this.trialIndex++;
            this.restartMatch(true, { keepTrialStage: true, trialIndex: this.trialIndex });
            return true;
        }
        return false;
    }

    advanceDailyStage(options = {}) {
        if (this.config.mode !== 'DAILY') return false;
        if (this.dailyStageIndex < this.dailyStages.length - 1) {
            const wasFlawless = this.redScore === 0;
            this.dailyStageIndex++;
            this.restartMatch(true, {
                keepDailyStage: true,
                dailyStageIndex: this.dailyStageIndex,
                dailyDateKey: this.dailyDateKey,
                keepStageCards: true
            });
            if (options.withVictoryDraft && this.config.ruleMode === 'CARDS') {
                const stageLabel = this.lang === 'en'
                    ? `DAILY ${this.dailyStageIndex + 1}/${this.dailyStages.length}`
                    : `GÜNLÜK ${this.dailyStageIndex + 1}/${this.dailyStages.length}`;
                this.openStageVictoryDraft({ flawless: wasFlawless, stageLabel });
            }
            return true;
        }
        return false;
    }

    advanceBossRushStage(options = {}) {
        if (this.config.mode !== 'BOSS_RUSH') return false;
        if (this.bossRushIndex < BOSS_RUSH_STAGES.length - 1) {
            const wasFlawless = this.redScore === 0;
            this.bossRushIndex++;
            this.restartMatch(true, {
                keepBossRushStage: true,
                bossRushIndex: this.bossRushIndex,
                keepStageCards: true
            });
            if (options.withVictoryDraft && this.config.ruleMode === 'CARDS') {
                const st = BOSS_RUSH_STAGES[this.bossRushIndex];
                const stageLabel = this.lang === 'en'
                    ? `BOSS ${this.bossRushIndex + 1}/${BOSS_RUSH_STAGES.length} • ${st?.nameEn || st?.name || ''}`
                    : `BOSS ${this.bossRushIndex + 1}/${BOSS_RUSH_STAGES.length} • ${st?.name || ''}`;
                this.openStageVictoryDraft({ flawless: wasFlawless, stageLabel });
            }
            return true;
        }
        return false;
    }

    advanceTournamentMatch() {
        if (this.config.mode !== 'TOURNAMENT' || !this.tournamentBracket || this.tournamentBracket.champion) {
            return false;
        }
        this.restartMatch(true, { keepTournamentBracket: true });
        return true;
    }

    setTrainingWeapon(weaponKey) {
        if (this.config.mode !== 'TRAINING' || !WEAPONS[weaponKey]) return false;
        this.trainingManualWeapon = weaponKey;
        const mutator = this.getEffectiveMutator();
        this.blueGun.assignWeapon(weaponKey, mutator);
        this.emit({ type: 'HUD_DIRTY' });
        this.emit({
            type: 'CALLOUT',
            x: this.blueGun.x + this.blueGun.w / 2,
            y: this.blueGun.y - 24,
            text: this.blueGun.weapon.name,
            color: '#38bdf8',
            scale: 1.0
        });
        return true;
    }

    addTrainingCard(cardId) {
        if (this.config.mode !== 'TRAINING') return false;
        const valid = OVERDRIVE_CARDS.some(c => c.id === cardId);
        if (!valid) return false;
        const prevSynCount = this.blueGun.mods.activeSynergies.length;
        this.blueGun.addCard(cardId);
        this.blueGun.isReloading = false;
        this.blueGun.ammo = this.blueGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
        if (this.blueGun.mods.startShield) this.blueGun.hasShield = true;
        if (this.blueGun.mods.activeSynergies.length > prevSynCount) {
            this.emit({ type: 'SFX', name: 'SYNERGY_UNLOCK' });
        } else {
            this.emit({ type: 'SFX', name: 'CARD_PICK' });
        }
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    clearTrainingCards() {
        if (this.config.mode !== 'TRAINING') return false;
        this.blueGun.setCards([]);
        this.blueGun.hasShield = Boolean(this.getEffectiveCustomRules().startShield);
        this.blueGun.isReloading = false;
        this.blueGun.ammo = this.blueGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    toggleTrainingDummyAi(forceState = null) {
        const en = this.lang === 'en';
        let nextMode;
        if (forceState === null) {
            nextMode = this.trainingDummyMode === 'OFF'
                ? 'FIGHT'
                : (this.trainingDummyMode === 'FIGHT' ? 'DODGE' : 'OFF');
        } else if (forceState === 'OFF' || forceState === 'FIGHT' || forceState === 'DODGE') {
            nextMode = forceState;
        } else {
            nextMode = forceState ? 'FIGHT' : 'OFF';
        }
        this.trainingDummyMode = nextMode;
        this.trainingDummyActive = nextMode !== 'OFF';
        const label = nextMode === 'DODGE'
            ? (en ? 'BOT: DODGE ONLY' : 'BOT: KAÇIN')
            : (nextMode === 'FIGHT'
                ? (en ? 'BOT FIRE: ON' : 'BOT ATIŞ: AÇIK')
                : (en ? 'BOT FIRE: OFF' : 'BOT ATIŞ: PASİF'));
        const color = nextMode === 'DODGE'
            ? '#38bdf8'
            : (nextMode === 'FIGHT' ? '#f43f5e' : '#94a3b8');
        this.emit({
            type: 'CALLOUT',
            x: this.redGun.x + this.redGun.w / 2,
            y: this.redGun.y - 24,
            text: label,
            color,
            scale: 0.95
        });
        this.emit({ type: 'HUD_DIRTY' });
        return this.trainingDummyActive;
    }

    setTrainingDummyWeapon(weaponKey) {
        if (!weaponKey || !WEAPONS[weaponKey]) return false;
        this.trainingDummyWeapon = weaponKey;
        if (this.config.mode === 'TRAINING' && this.redGun) {
            this.redGun.assignWeapon(weaponKey, this.getEffectiveMutator());
            this.emit({ type: 'HUD_DIRTY' });
        }
        return true;
    }

    toggleTrainingDummyShield(forceState = null) {
        const en = this.lang === 'en';
        this.trainingDummyShield = forceState === null ? !this.trainingDummyShield : Boolean(forceState);
        if (this.config.mode === 'TRAINING' && this.redGun) {
            this.redGun.hasShield = this.trainingDummyShield;
            this.emit({
                type: 'CALLOUT',
                x: this.redGun.x + this.redGun.w / 2,
                y: this.redGun.y - 24,
                text: this.trainingDummyShield
                    ? (en ? 'DUMMY SHIELD: ON' : 'BOT KALKAN: AÇIK')
                    : (en ? 'DUMMY SHIELD: OFF' : 'BOT KALKAN: PASİF'),
                color: this.trainingDummyShield ? '#38bdf8' : '#94a3b8',
                scale: 0.95
            });
            this.emit({ type: 'HUD_DIRTY' });
        }
        return this.trainingDummyShield;
    }

    removeTrainingCardAt(index) {
        if (this.config.mode !== 'TRAINING' || !this.blueGun) return false;
        if (!Number.isInteger(index) || index < 0 || index >= this.blueGun.cards.length) return false;
        const nextCards = [...this.blueGun.cards];
        nextCards.splice(index, 1);
        this.blueGun.setCards(nextCards);
        const effMax = this.blueGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
        this.blueGun.ammo = Math.min(this.blueGun.ammo, effMax);
        this.blueGun.hasShield = Boolean(this.blueGun.mods.startShield || this.getEffectiveCustomRules().startShield);
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    resetTrainingTelemetry() {
        if (this.config.mode !== 'TRAINING') return false;
        this.trainingTelemetry = this.createEmptyTrainingTelemetry();
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    setTrainingArena(arenaId) {
        if (this.config.mode !== 'TRAINING' || !ARENAS[arenaId]) return false;
        this.config.arena = arenaId;
        this.restartMatch(true, { keepTrainingLoadout: true, keepTrainingTelemetry: true });
        return true;
    }

    setTrainingMutator(mutatorId) {
        if (this.config.mode !== 'TRAINING' || !MUTATORS[mutatorId]) return false;
        this.config.mutator = mutatorId;
        this.rollRoundMutator();
        const mut = this.getEffectiveMutator();
        if (this.blueGun) {
            this.blueGun.ammo = Math.min(this.blueGun.ammo, this.blueGun.getEffectiveMaxAmmo(mut));
            if (this.blueGun.ammo <= 0 && !this.blueGun.isReloading) this.blueGun.ammo = this.blueGun.getEffectiveMaxAmmo(mut);
        }
        if (this.redGun) {
            this.redGun.ammo = Math.min(this.redGun.ammo, this.redGun.getEffectiveMaxAmmo(mut));
            if (this.redGun.ammo <= 0 && !this.redGun.isReloading) this.redGun.ammo = this.redGun.getEffectiveMaxAmmo(mut);
        }
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    spawnTrainingCrate(forcedType = null) {
        if (this.config.mode !== 'TRAINING') return false;
        const bounds = this.getArenaBounds();
        const crate = new SupplyCrate(bounds, this.rng, forcedType ? { forcedType } : {});
        this.spawnCrateSafely(crate);
        this.emit({ type: 'SPARKS', x: crate.x + crate.w / 2, y: ARENA_TOP + 12, count: 8, color: '#fbbf24', speed: 4 });
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    toggleTrainingFastCooldown(forceState = null) {
        this.trainingFastCooldown = forceState === null ? !this.trainingFastCooldown : Boolean(forceState);
        this.emit({ type: 'HUD_DIRTY' });
        return this.trainingFastCooldown;
    }

    toggleTrainingContinuous(forceState = null) {
        this.trainingContinuousMode = forceState === null ? !this.trainingContinuousMode : Boolean(forceState);
        this.trainingRespawnTimerMs = 0;
        this.emit({ type: 'HUD_DIRTY' });
        return this.trainingContinuousMode;
    }

    setTrainingDummyCards(cardIds = []) {
        if (this.config.mode !== 'TRAINING' || !this.redGun) return false;
        const valid = (Array.isArray(cardIds) ? cardIds : []).filter(id => OVERDRIVE_CARDS.some(c => c.id === id));
        this.redGun.setCards(valid);
        if (this.redGun.mods.startShield) this.redGun.hasShield = true;
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    reviveSurvivalFromPortal() {
        if (this.config.mode !== 'SURVIVAL' || this.gameState !== 'GAMEOVER') return false;
        if (this.survivalLives > 0 || this.survivalReviveUsed) return false;
        this.survivalReviveUsed = true;
        this.careerStats.matches = Math.max(0, (this.careerStats.matches || 1) - 1);
        if (this._careerCommittedThisMatch) {
            this.careerStats.totalKills = Math.max(0, (this.careerStats.totalKills || 0) - (this.matchStats.killsByBlue || 0));
            this.careerStats.totalShots = Math.max(0, (this.careerStats.totalShots || 0) - (this.matchStats.shotsFired?.blue || 0));
            this.careerStats.totalRicochetKills = Math.max(0, (this.careerStats.totalRicochetKills || 0) - (this.matchStats.ricochetKills?.blue || 0));
            this.careerStats.totalAirKills = Math.max(0, (this.careerStats.totalAirKills || 0) - (this.matchStats.airKills?.blue || 0));
            this.careerStats.totalFastReloads = Math.max(0, (this.careerStats.totalFastReloads || 0) - (this.matchStats.fastReloads?.blue || 0));
            for (const [wk, cnt] of Object.entries(this.matchStats.weaponKillsByBlue || {})) {
                if (this.careerStats.weaponKills?.[wk]) {
                    this.careerStats.weaponKills[wk] = Math.max(0, this.careerStats.weaponKills[wk] - cnt);
                }
            }
            this._careerCommittedThisMatch = false;
        }
        if (this._historyPushedThisMatch && Array.isArray(this.matchHistory) && this.matchHistory.length > 0) {
            this.matchHistory.shift();
            this._historyPushedThisMatch = false;
        }
        this.survivalLives = 1;
        this.bossPhaseTriggered = false;
        this.syncBossState();
        this.startNextRound(this.lang === 'en' ? `LAST CHANCE • WAVE ${this.survivalWave}` : `SON ŞANS • DALGA ${this.survivalWave}`);
        return true;
    }

    getSnapshot() {
        const serializeGun = (g) => ({
            x: g.x,
            y: g.y,
            w: g.w,
            h: g.h,
            vx: g.vx,
            vy: g.vy,
            angle: g.angle,
            facing: g.facing,
            alive: g.alive,
            ammo: g.ammo,
            isReloading: g.isReloading,
            reloadStart: g.reloadStart,
            spawnProtectTimer: g.spawnProtectTimer,
            spawnProtectKind: g.spawnProtectKind || 'SPAWN',
            hasShield: g.hasShield,
            laserTimer: g.laserTimer,
            overchargeTimer: g.overchargeTimer,
            giantAmmoTimer: g.giantAmmoTimer,
            speedBoostTimer: g.speedBoostTimer,
            empSlowTimer: g.empSlowTimer,
            portalCooldown: g.portalCooldown || 0,
            slideKick: g.slideKick,
            scaleX: g.scaleX,
            scaleY: g.scaleY,
            isBoss: g.isBoss,
            bossArchetype: g.bossArchetype || '',
            bossPhase: g.bossPhase || 1,
            bossAbilityCooldownMs: g.bossAbilityCooldownMs || 0,
            bossShieldRegenMs: g.bossShieldRegenMs || 0,
            bossBlinkTargetY: g.bossBlinkTargetY ?? null,
            barrelHeat: g.barrelHeat || 0,
            isHoldingFocus: Boolean(g.isHoldingFocus),
            focusHoldMs: g.focusHoldMs || 0,
            focusSnapHoldMs: g.focusSnapHoldMs || 0,
            shotFiredDuringHold: Boolean(g.shotFiredDuringHold),
            nextShotCrit: Boolean(g.nextShotCrit),
            weaponId: g.weapon.id,
            cards: [...g.cards]
        });

        return {
            gameState: this.gameState,
            blueScore: this.blueScore,
            redScore: this.redScore,
            currentRound: this.currentRound,
            survivalWave: this.survivalWave,
            survivalLives: this.survivalLives,
            survivalReviveUsed: Boolean(this.survivalReviveUsed),
            arcadeStageIndex: this.arcadeStageIndex,
            trialIndex: this.trialIndex,
            dailyStageIndex: this.dailyStageIndex,
            bossRushIndex: this.bossRushIndex,
            roundElapsedMs: this.roundElapsedMs,
            simTimeMs: this.simTimeMs,
            parryCombo: this.parryCombo,
            arenaSurgeTriggered: Boolean(this.arenaSurgeTriggered),
            arenaSurgeElapsedMs: Math.round(this.arenaSurgeElapsedMs || 0),
            arenaSurgeColor: this.arenaSurgeColor || '#38bdf8',
            arena: this.getEffectiveArena(),
            mutator: this.getEffectiveMutator(),
            baseMutator: this.config.mutator,
            survivalMutator: this.survivalMutator,
            currentRoundMutator: this.currentRoundMutator,
            p2WeaponMode: this.config.p2WeaponMode || 'SAME',
            customRules: { ...this.getEffectiveCustomRules() },
            timeScale: this.timeScale,
            winScore: this.getEffectiveWinScore(),
            isBoss: this.isBossEncounter(),
            sessionSetScore: { ...this.sessionSetScore },
            draftRerollsBySide: { ...this.draftRerollsBySide },
            pendingCardDraft: this.pendingCardDraft
                ? {
                    recipientSide: this.pendingCardDraft.recipientSide,
                    recipientLabel: this.pendingCardDraft.recipientLabel,
                    rerollsLeft: this.pendingCardDraft.rerollsLeft ?? 0,
                    cards: (this.pendingCardDraft.cards || []).map(c => ({
                        id: c.id,
                        name: c.name,
                        tier: c.tier,
                        badge: c.badge,
                        desc: c.desc,
                        accent: c.accent
                    }))
                }
                : null,
            bounds: this.getArenaBounds(),
            blueGun: serializeGun(this.blueGun),
            redGun: serializeGun(this.redGun),
            bullets: this.bullets.map(b => ({
                id: b.id,
                x: b.x,
                y: b.y,
                prevX: b.prevX,
                prevY: b.prevY,
                w: b.w,
                h: b.h,
                vx: b.vx,
                vy: b.vy,
                isBlue: b.isBlue,
                weaponId: b.weapon.id,
                isCrit: b.isCrit,
                blastRadius: b.blastRadius,
                isShockwaveOnly: Boolean(b.isShockwaveOnly),
                empRadius: b.empRadius,
                scaleFactor: b.scaleFactor,
                lifeFrames: b.lifeFrames || 0,
                bouncesLeft: b.bouncesLeft || 0,
                reversalRound: Boolean(b.reversalRound),
                hasReversed: b.hasReversed,
                orbitalBoosted: Boolean(b.orbitalBoosted),
                portalBoosted: Boolean(b.portalBoosted),
                liftedByUpdraft: Boolean(b.liftedByUpdraft),
                prismBoosted: Boolean(b.prismBoosted),
                gateBoosted: Boolean(b.gateBoosted),
                hasHeavyAdvantage: Boolean(b.hasHeavyAdvantage),
                pierceCrates: Boolean(b.pierceCrates),
                pierceShield: Boolean(b.pierceShield),
                giantBoomerang: Boolean(b.giantBoomerang),
                gravNova: Boolean(b.gravNova),
                bouncedCount: b.bouncedCount,
                bulletGravity: b.bulletGravity || 0,
                isSaw: Boolean(b.isSaw),
                isFlak: Boolean(b.isFlak),
                isFlakShard: Boolean(b.isFlakShard),
                liveEmpRadius: b.liveEmpRadius || 0,
                isFocusShot: Boolean(b.isFocusShot),
                heatedByVent: Boolean(b.heatedByVent),
                stasisTimer: b.stasisTimer || 0,
                deflectCount: b.deflectCount || 0,
                trail: b.trail.slice(-8)
            })),
            arenaObstacles: this.arenaObstacles.map(o => ({
                x: o.x,
                y: o.y,
                w: o.w,
                h: o.h,
                type: o.type,
                hp: o.hp,
                maxHp: o.maxHp,
                rechargeTimer: o.rechargeTimer || 0,
                empRadius: o.empRadius || 0,
                blastRadius: o.blastRadius || 0,
                color: o.color,
                pairIndex: o.pairIndex,
                moveAxis: o.moveAxis,
                mirrorSlope: o.mirrorSlope,
                overcharged: Boolean(o.overcharged)
            })),
            arenaZones: this.arenaZones.map(z => ({ ...z })),
            pendingObstacleRespawns: this.pendingObstacleRespawns.map(r => ({
                x: r.template.x,
                y: r.template.y,
                w: r.template.w,
                h: r.template.h,
                type: r.template.type,
                delayFrames: Math.max(0, Math.round(r.delayFrames)),
                totalFrames: r.totalFrames || 540
            })),
            supplyCrates: this.supplyCrates.map(c => ({
                x: c.x,
                y: c.y,
                w: c.w,
                h: c.h,
                type: c.type,
                bobPhase: c.bobPhase || 0,
                weaponId: c.weaponId || null
            }))
        };
    }

    getNetworkSnapshot(seq = null) {
        const snap = this.getSnapshot();
        const r1 = (v) => Math.round((v || 0) * 10) / 10;
        const r3 = (v) => Math.round((v || 0) * 1000) / 1000;
        const compactGun = (g) => ({
            ...g,
            x: r1(g.x),
            y: r1(g.y),
            vx: r1(g.vx),
            vy: r1(g.vy),
            angle: r3(g.angle),
            slideKick: r1(g.slideKick),
            scaleX: r3(g.scaleX),
            scaleY: r3(g.scaleY),
            barrelHeat: r3(g.barrelHeat)
        });
        snap.compact = true;
        if (typeof seq === 'number') snap.seq = seq;
        snap.roundElapsedMs = Math.round(snap.roundElapsedMs || 0);
        snap.simTimeMs = Math.round(snap.simTimeMs || 0);
        snap.blueGun = compactGun(snap.blueGun);
        snap.redGun = compactGun(snap.redGun);
        if (snap.gameState !== 'CARD_DRAFT') {
            snap.pendingCardDraft = null;
        }
        snap.bullets = snap.bullets.map(b => {
            const out = {
                id: b.id,
                x: r1(b.x),
                y: r1(b.y),
                prevX: r1(b.prevX),
                prevY: r1(b.prevY),
                w: r1(b.w),
                h: r1(b.h),
                vx: r1(b.vx),
                vy: r1(b.vy),
                isBlue: b.isBlue,
                weaponId: b.weaponId,
                scaleFactor: r3(b.scaleFactor),
                lifeFrames: Math.round(b.lifeFrames || 0)
            };
            if (b.isCrit) out.isCrit = true;
            if (b.blastRadius) out.blastRadius = Math.round(b.blastRadius);
            if (b.isShockwaveOnly) out.isShockwaveOnly = true;
            if (b.empRadius) out.empRadius = Math.round(b.empRadius);
            if (b.bouncesLeft) out.bouncesLeft = b.bouncesLeft;
            if (b.reversalRound) out.reversalRound = true;
            if (b.hasReversed) out.hasReversed = true;
            if (b.orbitalBoosted) out.orbitalBoosted = true;
            if (b.portalBoosted) out.portalBoosted = true;
            if (b.liftedByUpdraft) out.liftedByUpdraft = true;
            if (b.prismBoosted) out.prismBoosted = true;
            if (b.gateBoosted) out.gateBoosted = true;
            if (b.hasHeavyAdvantage) out.hasHeavyAdvantage = true;
            if (b.pierceCrates) out.pierceCrates = true;
            if (b.pierceShield) out.pierceShield = true;
            if (b.giantBoomerang) out.giantBoomerang = true;
            if (b.gravNova) out.gravNova = true;
            if (b.bouncedCount) out.bouncedCount = b.bouncedCount;
            if (b.bulletGravity) out.bulletGravity = r3(b.bulletGravity);
            if (b.isSaw) out.isSaw = true;
            if (b.isFlak) out.isFlak = true;
            if (b.isFlakShard) out.isFlakShard = true;
            if (b.liveEmpRadius) out.liveEmpRadius = Math.round(b.liveEmpRadius);
            if (b.isFocusShot) out.isFocusShot = true;
            if (b.heatedByVent) out.heatedByVent = true;
            if (b.stasisTimer) out.stasisTimer = Math.round(b.stasisTimer);
            if (b.deflectCount) out.deflectCount = b.deflectCount;
            return out;
        });
        snap.arenaObstacles = snap.arenaObstacles.map(o => ({
            ...o,
            x: r1(o.x),
            y: r1(o.y)
        }));
        return snap;
    }

    applyNetworkState(snap, includeTransform = true) {
        if (!snap) return;
        const applyGun = (gun, src) => {
            if (!src) return;
            if (includeTransform) {
                gun.x = src.x;
                gun.y = src.y;
                gun.angle = src.angle;
            }
            if (typeof src.w === 'number' && src.w > 0) gun.w = src.w;
            if (typeof src.h === 'number' && src.h > 0) gun.h = src.h;
            gun.vx = src.vx;
            gun.vy = src.vy;
            gun.facing = src.facing;
            gun.alive = src.alive;
            gun.ammo = src.ammo;
            gun.isReloading = src.isReloading;
            gun.reloadStart = src.reloadStart;
            gun.spawnProtectTimer = src.spawnProtectTimer;
            gun.spawnProtectKind = src.spawnProtectKind || 'SPAWN';
            gun.hasShield = src.hasShield;
            gun.laserTimer = src.laserTimer;
            gun.overchargeTimer = src.overchargeTimer;
            gun.giantAmmoTimer = src.giantAmmoTimer;
            gun.speedBoostTimer = src.speedBoostTimer;
            gun.empSlowTimer = src.empSlowTimer;
            gun.portalCooldown = src.portalCooldown || 0;
            gun.slideKick = src.slideKick;
            gun.scaleX = src.scaleX;
            gun.scaleY = src.scaleY;
            gun.isBoss = Boolean(src.isBoss);
            gun.bossArchetype = src.bossArchetype || '';
            gun.bossPhase = src.bossPhase || 1;
            gun.bossAbilityCooldownMs = src.bossAbilityCooldownMs || 0;
            gun.bossShieldRegenMs = src.bossShieldRegenMs || 0;
            gun.bossBlinkTargetY = src.bossBlinkTargetY ?? null;
            gun.barrelHeat = src.barrelHeat || 0;
            gun.isHoldingFocus = Boolean(src.isHoldingFocus);
            gun.focusHoldMs = src.focusHoldMs || 0;
            gun.focusSnapHoldMs = src.focusSnapHoldMs ?? src.focusHoldMs ?? 0;
            gun.shotFiredDuringHold = Boolean(src.shotFiredDuringHold);
            gun.nextShotCrit = Boolean(src.nextShotCrit);
            if (src.weaponId && WEAPONS[src.weaponId]) gun.weapon = WEAPONS[src.weaponId];
            if (Array.isArray(src.cards) && src.cards.join(',') !== gun.cards.join(',')) {
                gun.setCards(src.cards);
            }
        };

        if (this.gameState === 'MENU') {
            this.stateBeforeMenu = snap.gameState;
        } else {
            this.gameState = snap.gameState;
        }
        this.blueScore = snap.blueScore;
        this.redScore = snap.redScore;
        this.currentRound = snap.currentRound;
        if (typeof snap.survivalWave === 'number') this.survivalWave = snap.survivalWave;
        if (typeof snap.survivalLives === 'number') this.survivalLives = snap.survivalLives;
        if (typeof snap.survivalReviveUsed === 'boolean') this.survivalReviveUsed = snap.survivalReviveUsed;
        if (typeof snap.arcadeStageIndex === 'number') this.arcadeStageIndex = snap.arcadeStageIndex;
        if (typeof snap.trialIndex === 'number') this.trialIndex = snap.trialIndex;
        if (typeof snap.dailyStageIndex === 'number') this.dailyStageIndex = snap.dailyStageIndex;
        if (typeof snap.bossRushIndex === 'number') this.bossRushIndex = snap.bossRushIndex;
        this.roundElapsedMs = snap.roundElapsedMs;
        this.simTimeMs = snap.simTimeMs;
        if (typeof snap.timeScale === 'number' && Number.isFinite(snap.timeScale)) {
            this.timeScale = clampValue(snap.timeScale, 0.1, 2.0);
        }
        this.parryCombo = snap.parryCombo || 0;
        if (typeof snap.arenaSurgeTriggered === 'boolean') this.arenaSurgeTriggered = snap.arenaSurgeTriggered;
        if (typeof snap.arenaSurgeElapsedMs === 'number') this.arenaSurgeElapsedMs = snap.arenaSurgeElapsedMs;
        if (typeof snap.arenaSurgeColor === 'string') this.arenaSurgeColor = snap.arenaSurgeColor;
        if (snap.arena && ARENAS[snap.arena]) this.config.arena = snap.arena;
        if (snap.baseMutator && MUTATORS[snap.baseMutator]) {
            this.config.mutator = snap.baseMutator;
        } else if (snap.mutator && MUTATORS[snap.mutator]) {
            this.config.mutator = snap.mutator;
        }
        if (snap.survivalMutator !== undefined) this.survivalMutator = snap.survivalMutator;
        if (typeof snap.winScore === 'number') this.config.winScore = snap.winScore;
        if (snap.p2WeaponMode && (snap.p2WeaponMode === 'SAME' || WEAPONS[snap.p2WeaponMode])) {
            this.config.p2WeaponMode = snap.p2WeaponMode;
        }
        if (snap.customRules && typeof snap.customRules === 'object') {
            this.config.customRules = {
                ...DEFAULT_CUSTOM_RULES,
                ...snap.customRules
            };
        }
        if (snap.currentRoundMutator !== undefined) this.currentRoundMutator = snap.currentRoundMutator;
        if (snap.sessionSetScore) this.sessionSetScore = { ...snap.sessionSetScore };
        if (snap.draftRerollsBySide) {
            this.draftRerollsBySide = {
                blue: Number.isFinite(snap.draftRerollsBySide.blue) ? snap.draftRerollsBySide.blue : 1,
                red: Number.isFinite(snap.draftRerollsBySide.red) ? snap.draftRerollsBySide.red : 1
            };
        }
        if (snap.gameState === 'CARD_DRAFT' && snap.pendingCardDraft) {
            this.pendingCardDraft = snap.pendingCardDraft;
        } else if (snap.gameState !== 'CARD_DRAFT') {
            this.pendingCardDraft = null;
        }
        applyGun(this.blueGun, snap.blueGun);
        applyGun(this.redGun, snap.redGun);
        const prevTrails = new Map();
        for (let i = 0; i < this.bullets.length; i++) {
            const pb = this.bullets[i];
            if (pb && pb.id !== undefined && Array.isArray(pb.trail)) {
                prevTrails.set(pb.id, pb.trail);
            }
        }
        this.bullets = (snap.bullets || []).map(b => {
            let trail;
            if (Array.isArray(b.trail)) {
                trail = b.trail;
            } else {
                const oldTrail = prevTrails.get(b.id) || [];
                const nextPt = { x: b.x, y: b.y };
                const lastPt = oldTrail[oldTrail.length - 1];
                if (!lastPt || Math.hypot(lastPt.x - nextPt.x, lastPt.y - nextPt.y) >= 1.5) {
                    trail = oldTrail.length >= 8 ? [...oldTrail.slice(-7), nextPt] : [...oldTrail, nextPt];
                } else {
                    trail = oldTrail;
                }
            }
            return {
                ...b,
                weapon: WEAPONS[b.weaponId] || WEAPONS.PISTOL,
                lifeFrames: b.lifeFrames || 0,
                bouncesLeft: b.bouncesLeft || 0,
                bouncedCount: b.bouncedCount || 0,
                deflectCount: b.deflectCount || 0,
                blastRadius: b.blastRadius || 0,
                empRadius: b.empRadius || 0,
                stasisTimer: b.stasisTimer || 0,
                isCrit: Boolean(b.isCrit),
                isFocusShot: Boolean(b.isFocusShot),
                reversalRound: Boolean(b.reversalRound),
                hasReversed: Boolean(b.hasReversed),
                orbitalBoosted: Boolean(b.orbitalBoosted),
                portalBoosted: Boolean(b.portalBoosted),
                liftedByUpdraft: Boolean(b.liftedByUpdraft),
                prismBoosted: Boolean(b.prismBoosted),
                gateBoosted: Boolean(b.gateBoosted),
                heatedByVent: Boolean(b.heatedByVent),
                hasHeavyAdvantage: Boolean(b.hasHeavyAdvantage),
                pierceCrates: Boolean(b.pierceCrates),
                pierceShield: Boolean(b.pierceShield),
                isShockwaveOnly: Boolean(b.isShockwaveOnly),
                giantBoomerang: Boolean(b.giantBoomerang),
                gravNova: Boolean(b.gravNova),
                bulletGravity: b.bulletGravity || 0,
                isSaw: Boolean(b.isSaw),
                isFlak: Boolean(b.isFlak),
                isFlakShard: Boolean(b.isFlakShard),
                liveEmpRadius: b.liveEmpRadius || 0,
                trail,
                active: true
            };
        });
        this.arenaObstacles = (snap.arenaObstacles || []).map(o => ({ ...o }));
        if (Array.isArray(snap.arenaZones)) {
            this.arenaZones = snap.arenaZones.map(z => ({ ...z }));
        }
        if (Array.isArray(snap.pendingObstacleRespawns)) {
            this.pendingObstacleRespawns = snap.pendingObstacleRespawns.map(r => ({
                template: { x: r.x, y: r.y, w: r.w, h: r.h, type: r.type },
                delayFrames: r.delayFrames,
                totalFrames: r.totalFrames || 540
            }));
        }
        this.supplyCrates = (snap.supplyCrates || []).map(c => ({
            ...c,
            bobPhase: c.bobPhase || 0,
            active: true
        }));
    }

    queueNetworkSnapshot(snap) {
        if (!snap) return false;
        if (typeof snap.seq === 'number') {
            if (snap.seq <= this.lastNetSeq) return false;
            this.lastNetSeq = snap.seq;
        }
        const distBlue = snap.blueGun ? Math.hypot(snap.blueGun.x - this.blueGun.x, snap.blueGun.y - this.blueGun.y) : 0;
        const distRed = snap.redGun ? Math.hypot(snap.redGun.x - this.redGun.x, snap.redGun.y - this.redGun.y) : 0;

        const forceSnap = !this.netTargetSnapshot
            || snap.currentRound !== this.currentRound
            || snap.gameState !== this.gameState
            || (this.blueGun.alive !== Boolean(snap.blueGun?.alive))
            || (this.redGun.alive !== Boolean(snap.redGun?.alive))
            || distBlue > 160
            || distRed > 160;

        this.netTargetSnapshot = snap;
        this.applyNetworkState(snap, forceSnap);
        return true;
    }

    interpolateNetworkState(alpha = 0.3, dt = 1) {
        const snap = this.netTargetSnapshot;
        if (!snap) return;
        const blend = clampValue(alpha, 0.05, 1.0);
        const dtStep = clampValue(dt, 0.1, 2.0);
        const lerpAngle = (a, b, t) => {
            const diff = Math.atan2(Math.sin(b - a), Math.cos(b - a));
            return a + diff * t;
        };
        const blendGun = (gun, target) => {
            if (!target) return;
            const d = Math.hypot(target.x - gun.x, target.y - gun.y);
            if (d > 160) {
                gun.x = target.x;
                gun.y = target.y;
                gun.angle = target.angle;
                return;
            }
            gun.x += (target.x - gun.x) * blend;
            gun.y += (target.y - gun.y) * blend;
            gun.angle = lerpAngle(gun.angle, target.angle, blend);
        };
        blendGun(this.blueGun, snap.blueGun);
        blendGun(this.redGun, snap.redGun);

        const effectiveNetState = this.gameState === 'MENU' ? this.stateBeforeMenu : this.gameState;
        if (effectiveNetState !== 'PLAYING') return;
        const bounds = snap.bounds || this.getArenaBounds();
        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            if (!b.active) continue;
            b.prevX = b.x;
            b.prevY = b.y;
            b.lifeFrames = (b.lifeFrames || 0) + dtStep * 0.85;
            b.vy = (b.vy || 0) + (b.bulletGravity || 0) * dtStep * 0.85;
            b.x = clampValue(b.x + (b.vx || 0) * dtStep * 0.85, bounds.left, bounds.right - b.w);
            b.y = clampValue(b.y + (b.vy || 0) * dtStep * 0.85, bounds.top, bounds.bottom - b.h);
            if (!Array.isArray(b.trail)) b.trail = [];
            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 8) b.trail.shift();
        }
    }

    updateObstacles(dt, bounds) {
        for (let i = 0; i < this.arenaObstacles.length; i++) {
            const obs = this.arenaObstacles[i];
            if (obs.type === 'CAPACITOR' && (obs.hp ?? 0) <= 0) {
                obs.rechargeTimer = Math.max(0, (obs.rechargeTimer || 0) - dt);
                if (obs.rechargeTimer <= 0) {
                    const overlapsGun = (g) => g && g.alive &&
                        g.x < obs.x + obs.w + 8 &&
                        g.x + g.w + 8 > obs.x &&
                        g.y < obs.y + obs.h + 8 &&
                        g.y + g.h + 8 > obs.y;
                    if (!overlapsGun(this.blueGun) && !overlapsGun(this.redGun)) {
                        obs.hp = obs.maxHp || 2;
                        this.emit({ type: 'SFX', name: 'CAPACITOR_READY', x: obs.x + obs.w / 2 });
                        this.emit({ type: 'SPARKS', x: obs.x + obs.w / 2, y: obs.y + obs.h / 2, count: 10, color: '#22d3ee', speed: 4.5 });
                        this.emit({ type: 'SHOCKWAVE', x: obs.x + obs.w / 2, y: obs.y + obs.h / 2, radius: 42, color: '#22d3ee' });
                    } else {
                        obs.rechargeTimer = 15;
                    }
                }
            } else if (obs.moveAxis === 'y' && obs.moveAmp) {
                obs.phase = (obs.phase || 0) + (obs.moveSpeed || 0.03) * dt;
                const minY = bounds.top + 16;
                const maxY = bounds.bottom - 16 - obs.h;
                obs.y = clampValue(obs.baseY + Math.sin(obs.phase) * obs.moveAmp, minY, maxY);
            } else if (obs.moveAxis === 'x' && obs.moveAmp) {
                obs.phase = (obs.phase || 0) + (obs.moveSpeed || 0.03) * dt;
                const minX = bounds.left + 80;
                const maxX = bounds.right - 80 - obs.w;
                obs.x = clampValue(obs.baseX + Math.sin(obs.phase) * obs.moveAmp, minX, maxX);
            }
        }
        for (let r = this.pendingObstacleRespawns.length - 1; r >= 0; r--) {
            const entry = this.pendingObstacleRespawns[r];
            entry.delayFrames -= dt;
            if (entry.delayFrames <= 0) {
                const tpl = entry.template;
                const overlapsGun = (g) => g && g.alive &&
                    g.x < tpl.x + tpl.w + 8 &&
                    g.x + g.w + 8 > tpl.x &&
                    g.y < tpl.y + tpl.h + 8 &&
                    g.y + g.h + 8 > tpl.y;
                if (!overlapsGun(this.blueGun) && !overlapsGun(this.redGun)) {
                    const restored = { ...tpl };
                    this.arenaObstacles.push(restored);
                    this.pendingObstacleRespawns.splice(r, 1);
                    const ocx = restored.x + restored.w / 2;
                    const ocy = restored.y + restored.h / 2;
                    this.emit({ type: 'SHOCKWAVE', x: ocx, y: ocy, radius: 44, color: restored.type === 'BARREL' ? '#ef4444' : '#f59e0b' });
                    this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 10, color: restored.type === 'BARREL' ? '#ef4444' : '#f59e0b', speed: 4.5 });
                } else {
                    entry.delayFrames = 15;
                }
            }
        }
    }

    applyLiveEmpAura(empBullet) {
        if (!empBullet.active || !empBullet.liveEmpRadius || empBullet.liveEmpCooldown > 0) return;
        const bcx = empBullet.x + empBullet.w / 2;
        const bcy = empBullet.y + empBullet.h / 2;
        const maxDistSq = empBullet.liveEmpRadius * empBullet.liveEmpRadius;
        for (let j = 0; j < this.bullets.length; j++) {
            const other = this.bullets[j];
            if (
                !other.active ||
                other === empBullet ||
                other.isBlue === empBullet.isBlue ||
                other.isSaw ||
                other.hasHeavyAdvantage ||
                (other.blastRadius > 0 && !other.isShockwaveOnly) ||
                other.weapon.id === 'RAILGUN' ||
                other.weapon.id === 'SHOCK'
            ) {
                continue;
            }
            const ocx = other.x + other.w / 2;
            const ocy = other.y + other.h / 2;
            const dSq = (ocx - bcx) * (ocx - bcx) + (ocy - bcy) * (ocy - bcy);
            if (dSq <= maxDistSq) {
                other.active = false;
                empBullet.liveEmpCooldown = 18;
                this.emit({ type: 'LIGHTNING_ARC', x1: bcx, y1: bcy, x2: ocx, y2: ocy, color: '#22d3ee' });
                this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 6, color: '#22d3ee', speed: 4.5 });
                this.emit({ type: 'SFX', name: 'EMP_ZAP', x: ocx });
                break;
            }
        }
    }

    triggerArenaSurge(bounds) {
        const arena = this.getEffectiveArena();
        const en = this.lang === 'en';
        const cx = (bounds.left + bounds.right) * 0.5;
        const cy = (bounds.top + bounds.bottom) * 0.5;
        const overlapsAnyGun = (rect) => [this.blueGun, this.redGun].some(g => g && g.alive &&
            g.x < rect.x + rect.w + 8 &&
            g.x + g.w + 8 > rect.x &&
            g.y < rect.y + rect.h + 8 &&
            g.y + g.h + 8 > rect.y
        );
        const overlapsAnyObstacle = (rect) => this.arenaObstacles.some(o =>
            !(o.type === 'CAPACITOR' && (o.hp ?? 1) <= 0) &&
            rect.x < o.x + o.w + 6 &&
            rect.x + rect.w + 6 > o.x &&
            rect.y < o.y + o.h + 6 &&
            rect.y + rect.h + 6 > o.y
        );
        let color = '#38bdf8';
        let detail = uiStr('arenaSurgeCallout', this.lang);

        if (arena === 'CYBER') {
            for (let i = 0; i < this.arenaObstacles.length; i++) {
                const o = this.arenaObstacles[i];
                if (o.type === 'CAPACITOR') {
                    if ((o.hp ?? 0) <= 0 && overlapsAnyGun(o)) {
                        o.rechargeTimer = Math.min(o.rechargeTimer || 18, 18);
                    } else {
                        o.hp = o.maxHp || 2;
                        o.rechargeTimer = 0;
                    }
                }
            }
            color = '#22d3ee';
            detail = en ? 'CAPACITORS OVERCHARGED!' : 'KAPASİTÖRLER DOLDU!';
        } else if (arena === 'FOUNDRY') {
            for (let i = 0; i < this.arenaZones.length; i++) {
                const z = this.arenaZones[i];
                if (z.kind === 'HEAT_VENT') z.liftY = -0.46;
            }
            color = '#f97316';
            detail = en ? 'THERMAL SURGE!' : 'TERMAL PATLAMA!';
        } else if (arena === 'ORBITAL') {
            for (let i = 0; i < this.arenaZones.length; i++) {
                const z = this.arenaZones[i];
                if (z.kind === 'GRAV_WELL') z.radius = Math.min(138, (z.radius || 108) + 22);
            }
            color = '#c084fc';
            detail = en ? 'GRAVITY WELL SURGE!' : 'ÇEKİM KUYUSU GENİŞLEDİ!';
        } else if (arena === 'PRISM') {
            for (let i = 0; i < this.arenaZones.length; i++) {
                const z = this.arenaZones[i];
                if (z.kind === 'SPEED_GATE') z.boostMult = 1.50;
            }
            color = '#34d399';
            detail = en ? 'PRISM HYPER-GATES!' : 'PRİZMA HİPER GEÇİTLERİ!';
        } else if (arena === 'SLIPSTREAM') {
            for (let i = 0; i < this.arenaZones.length; i++) {
                const z = this.arenaZones[i];
                if (z.kind === 'UPDRAFT') z.liftY = -0.46;
            }
            color = '#38bdf8';
            detail = en ? 'TURBINE OVERDRIVE!' : 'TÜRBİN TAM GÜÇ!';
        } else if (arena === 'PORTAL_LAB') {
            if (this.blueGun.alive) this.blueGun.speedBoostTimer = Math.max(this.blueGun.speedBoostTimer, 220);
            if (this.redGun.alive) this.redGun.speedBoostTimer = Math.max(this.redGun.speedBoostTimer, 220);
            this.emit({ type: 'HUD_DIRTY' });
            color = '#a855f7';
            detail = en ? 'PORTAL OVERDRIVE!' : 'GEÇİT HIZ DALGASI!';
        } else if (arena === 'REACTOR') {
            const offsets = [-150, 150, -210, 210];
            for (let k = 0; k < offsets.length; k++) {
                const bx = clampValue(cx + offsets[k] - 22, bounds.left + 84, bounds.right - 84 - 44);
                const cand = { x: bx, y: cy - 22, w: 44, h: 44 };
                if (!overlapsAnyObstacle(cand) && !overlapsAnyGun(cand)) {
                    this.arenaObstacles.push({
                        ...cand,
                        type: 'BARREL',
                        hp: 1,
                        maxHp: 1,
                        blastRadius: 156,
                        color: '#ef4444'
                    });
                    break;
                }
            }
            color = '#ef4444';
            detail = en ? 'REACTOR BARREL DROP!' : 'REAKTÖR VARİLİ DÜŞTÜ!';
        } else if (arena === 'CANYON') {
            if (this.config.mode === 'TRIALS') {
                for (let r = this.pendingObstacleRespawns.length - 1; r >= 0; r--) {
                    const tpl = this.pendingObstacleRespawns[r].template;
                    if (tpl.type === 'CRATE' && !overlapsAnyGun(tpl)) {
                        this.arenaObstacles.push({ ...tpl });
                        this.pendingObstacleRespawns.splice(r, 1);
                    }
                }
                detail = en ? 'CANYON COVER RESTORED!' : 'KANYON SİPERLERİ YENİLENDİ!';
            } else {
                if (this.supplyCrates.length < 2) {
                    const drop = new SupplyCrate(bounds, this.rng);
                    drop.x = cx - drop.w * 0.5;
                    drop.y = cy - drop.h * 0.5;
                    this.spawnCrateSafely(drop);
                }
                detail = en ? 'CANYON SUPPLY DROP!' : 'KANYON İKMAL DÜŞTÜ!';
            }
            color = '#f59e0b';
        } else if (arena === 'CHRONO') {
            for (let i = 0; i < this.arenaZones.length; i++) {
                const z = this.arenaZones[i];
                if (z.kind === 'CHRONO_FIELD') {
                    z.bulletTimeScale = 1.45;
                    z.overclocked = true;
                    z.color = '#fbbf24';
                }
            }
            for (const g of [this.blueGun, this.redGun]) {
                if (!g || !g.alive) continue;
                const gcx = g.x + g.w * 0.5;
                const gcy = g.y + g.h * 0.5;
                const dx = gcx - cx;
                const dy = gcy - cy;
                const d = Math.hypot(dx, dy);
                if (d > 2 && d < 170) {
                    g.vx += (dx / d) * 4.2;
                    g.vy += (dy / d) * 2.8 - 1.2;
                }
            }
            color = '#fbbf24';
            detail = uiStr('chronoSurgeCallout', this.lang);
        } else if (arena === 'MIRROR_VAULT') {
            for (let i = 0; i < this.arenaObstacles.length; i++) {
                const o = this.arenaObstacles[i];
                if (o.type === 'MIRROR') {
                    o.overcharged = true;
                    o.color = '#fde047';
                }
            }
            color = '#22d3ee';
            detail = uiStr('mirrorSurgeCallout', this.lang);
        }

        this.arenaSurgeColor = color;
        this.emit({ type: 'ARENA_SURGE', arena, color, x: cx, y: cy });
        this.emit({ type: 'SFX', name: 'ARENA_SURGE', arena, x: cx });
        this.emit({ type: 'SHOCKWAVE', x: cx, y: cy, radius: 130, color });
        this.emit({ type: 'SHAKE', amount: 5 });
        this.emit({
            type: 'CALLOUT',
            x: cx,
            y: ARENA_TOP + 62,
            text: detail,
            color,
            scale: 1.08
        });
        this.emit({ type: 'HUD_DIRTY' });
    }

    stepFixed(rawDeltaMs) {
        if (this.hitStopTimer > 0) {
            this.hitStopTimer = Math.max(0, this.hitStopTimer - rawDeltaMs);
            return;
        }

        if (this.slowMoTimer > 0) {
            this.slowMoTimer -= rawDeltaMs;
        } else {
            this.timeScale += (1.0 - this.timeScale) * 0.15;
        }

        const dt = (rawDeltaMs / (1000 / 60)) * this.timeScale;

        if (this.gameState === 'PLAYING' || this.gameState === 'ROUND_OVER') {
            this.simTimeMs += rawDeltaMs * this.timeScale;
        }

        if (this.parryComboTimerMs > 0 && this.gameState === 'PLAYING') {
            this.parryComboTimerMs -= rawDeltaMs * this.timeScale;
            if (this.parryComboTimerMs <= 0) {
                this.parryCombo = 0;
                this.emit({ type: 'HUD_DIRTY' });
            }
        }

        if (this.gameState === 'PLAYING' && this.config.mode !== 'TRAINING') {
            this.matchElapsedMs += rawDeltaMs * this.timeScale;
            this.roundElapsedMs += rawDeltaMs * this.timeScale;
            if (this.config.mode === 'DAILY') {
                this.dailyTotalElapsedMs += rawDeltaMs * this.timeScale;
            } else if (this.config.mode === 'BOSS_RUSH') {
                this.bossRushTotalElapsedMs += rawDeltaMs * this.timeScale;
            }
            const fastTiming = this.getEffectiveMutator() === 'FAST_SUDDEN' || this.hasBossHeatMod('FAST_SURGE');
            const sdStart = fastTiming ? 10000 : SUDDEN_DEATH_START_MS;
            const surgeAtMs = fastTiming ? 6000 : 12000;
            if (!this.arenaSurgeTriggered && this.roundElapsedMs >= surgeAtMs && this.roundElapsedMs < sdStart) {
                this.arenaSurgeTriggered = true;
                this.arenaSurgeElapsedMs = 0;
                this.triggerArenaSurge(this.getArenaBounds());
            } else if (this.arenaSurgeTriggered) {
                this.arenaSurgeElapsedMs += rawDeltaMs * this.timeScale;
            }
            if (this.roundElapsedMs >= sdStart - 2500 && this.roundElapsedMs < sdStart) {
                const remMs = Math.max(0, sdStart - this.roundElapsedMs);
                if (!this.suddenDeathWarningEmitted) {
                    this.suddenDeathWarningEmitted = true;
                    this.emit({ type: 'SD_WARNING', remainingMs: remMs });
                }
                const remSec = Math.ceil(remMs / 1000);
                if (remSec < this.suddenDeathLastTick) {
                    this.suddenDeathLastTick = remSec;
                    this.emit({ type: 'SFX', name: 'SD_TICK', remainingMs: remMs });
                }
            }
            if (!this.suddenDeathAnnounced && this.roundElapsedMs >= sdStart) {
                const en = this.lang === 'en';
                this.suddenDeathAnnounced = true;
                this.emit({ type: 'SFX', name: 'SD_START', x: WORLD_W / 2 });
                this.emit({ type: 'SHAKE', amount: 6 });
                this.emit({
                    type: 'BANNER',
                    title: en ? 'SHRINKING ARENA!' : 'DARALAN ALAN!',
                    subtitle: en ? 'WALLS CLOSING IN' : 'DUVARLAR KAPANMAYA BAŞLADI',
                    color: '#f43f5e',
                    duration: 1400
                });
            }
        }

        if (this.gameState !== 'PLAYING' && this.gameState !== 'ROUND_OVER') {
            return;
        }

        if (this.gameState === 'PLAYING') {
            if (this.config.mode === 'TRAINING' && this.trainingContinuousMode && this.trainingRespawnTimerMs > 0) {
                this.trainingRespawnTimerMs = Math.max(0, this.trainingRespawnTimerMs - rawDeltaMs);
                if (this.trainingRespawnTimerMs <= 0) {
                    const mut = this.getEffectiveMutator();
                    const crNow = this.getEffectiveCustomRules();
                    if (!this.redGun.alive) {
                        this.redGun.resetState(this.simTimeMs, { mutator: mut, rng: this.rng });
                        if (this.trainingDummyShield || crNow.startShield) this.redGun.hasShield = true;
                    }
                    if (!this.blueGun.alive) {
                        this.blueGun.resetState(this.simTimeMs, { mutator: mut, rng: this.rng });
                        if (crNow.startShield) this.blueGun.hasShield = true;
                    }
                    this.emit({ type: 'CLEAR_KILL_FOCUS' });
                    this.emit({ type: 'HUD_DIRTY' });
                }
            }
            if (this.config.mode === 'TRAINING' && this.trainingFastCooldown) {
                this.blueGun.lastShotTime = Math.min(this.blueGun.lastShotTime, this.simTimeMs - 10000);
                if (this.blueGun.isReloading) {
                    this.blueGun.isReloading = false;
                    this.blueGun.ammo = this.blueGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
                }
            }
            this.drainShotBuffers();
        }

        const bounds = this.getArenaBounds();
        const gravity = this.getArenaGravity();

        this.updateObstacles(dt, bounds);
        this.updateGun(this.blueGun, dt, bounds, gravity);
        this.updateGun(this.redGun, dt, bounds, gravity);

        if (this.gameState === 'PLAYING') {
            const aiActive = !this.isLocalTwoPlayerMode() && this.config.mode !== 'P2P' && (this.config.mode !== 'TRAINING' || this.trainingDummyActive);
            if (aiActive) {
                const effectiveMutator = this.getEffectiveMutator();
                const isDodgeDummy = this.config.mode === 'TRAINING' && this.trainingDummyMode === 'DODGE';
                const aiDiff = this.getEffectiveDifficulty();
                const shouldHoldAi = decideAiHold({
                    gun: this.redGun,
                    target: this.blueGun,
                    bullets: this.bullets,
                    arenaZones: this.arenaZones,
                    bounds,
                    simTimeMs: this.simTimeMs,
                    difficulty: aiDiff,
                    mutatorId: effectiveMutator
                });
                const allowAiFocusSnap = (aiDiff === 'GOD' || aiDiff === 'BOSS') && !isDodgeDummy;
                this.setHoldInput(false, shouldHoldAi, !allowAiFocusSnap);
                if (isDodgeDummy) {
                    const redCx = this.redGun.x + this.redGun.w / 2;
                    const redCy = this.redGun.y + this.redGun.h / 2;
                    const dxToBlue = (this.blueGun.x + this.blueGun.w / 2) - redCx;
                    const dyToBlue = (this.blueGun.y + this.blueGun.h / 2) - redCy;
                    const distToBlue = Math.hypot(dxToBlue, dyToBlue) || 1;
                    const aimX = this.redGun.facing * Math.cos(this.redGun.angle);
                    const aimY = Math.sin(this.redGun.angle);
                    const dotToBlue = (aimX * dxToBlue + aimY * dyToBlue) / distToBlue;
                    let incomingThreat = false;
                    for (let bi = 0; bi < this.bullets.length; bi++) {
                        const b = this.bullets[bi];
                        if (!b.active || !b.isBlue) continue;
                        const distSq = (b.x - redCx) * (b.x - redCx) + (b.y - redCy) * (b.y - redCy);
                        if (distSq < 210 * 210) {
                            incomingThreat = true;
                            break;
                        }
                    }
                    const needsRecoveryHop = this.redGun.y > bounds.bottom - 140 && this.redGun.vy > 0.25;
                    const urgentFloorSave = this.redGun.y > bounds.bottom - 88 && this.redGun.vy > 0;
                    const safeEvadeShot = dotToBlue < -0.05 && aimY > 0.12 && this.redGun.y > bounds.top + 95;
                    const canDodgeHop = this.redGun.ammo > 0 && this.redGun.canShoot(this.simTimeMs, effectiveMutator);
                    if (canDodgeHop && (urgentFloorSave || (safeEvadeShot && (needsRecoveryHop || incomingThreat)))) {
                        this.shootGun(false);
                    }
                } else {
                    const personality = inferAiPersonality({
                        arena: this.getEffectiveArena(),
                        mutatorId: effectiveMutator,
                        weaponId: this.redGun.weapon.id,
                        blueScore: this.blueScore,
                        redScore: this.redScore,
                        mode: this.config.mode
                    });
                    const shouldAiShoot = decideAiAction({
                        gun: this.redGun,
                        target: this.blueGun,
                        bullets: this.bullets,
                        supplyCrates: this.supplyCrates,
                        arenaObstacles: this.arenaObstacles,
                        arenaZones: this.arenaZones,
                        bounds,
                        gravity,
                        simTimeMs: this.simTimeMs,
                        difficulty: this.getEffectiveDifficulty(),
                        mutatorId: effectiveMutator,
                        roundElapsedMs: this.roundElapsedMs,
                        personality,
                        rng: this.rng,
                        customRules: this.getEffectiveCustomRules()
                    });
                    if (shouldAiShoot) this.shootGun(false);
                }
            }

            this.shotBufferMs.blue = Math.max(0, this.shotBufferMs.blue - rawDeltaMs);
            this.shotBufferMs.red = Math.max(0, this.shotBufferMs.red - rawDeltaMs);

            this.crateSpawnTimer -= dt;
            if (this.config.mode !== 'TRIALS' && this.crateSpawnTimer <= 0 && this.supplyCrates.length < 1) {
                const candidate = new SupplyCrate(bounds, this.rng);
                // Avoid spawning a SHIELD crate right when both guns are already shielded
                if (candidate.type === 'SHIELD' && this.blueGun.hasShield && this.redGun.hasShield) {
                    candidate.type = 'OVERCHARGE';
                }
                this.spawnCrateSafely(candidate);
                this.crateSpawnTimer = 420 + this.rng() * 180;
            }
        } else if (this.gameState === 'ROUND_OVER') {
            this.roundEndCountdownMs -= rawDeltaMs;
            if (this.roundEndCountdownMs <= 0) {
                this.advanceAfterRoundOver();
            }
        }

        for (let i = 0; i < this.supplyCrates.length; i++) {
            this.supplyCrates[i].update(dt, bounds);
        }
        this.supplyCrates = this.supplyCrates.filter(c => c.active);

        const emitWallEv = (b, ev) => {
            if (ev.type === 'BOOMERANG') {
                this.emit({ type: 'SFX', name: 'BOOMERANG', x: ev.x, weaponId: b.weapon?.id });
                this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 10, color: '#c084fc', speed: 5.2 });
                this.emit({ type: 'CALLOUT', x: ev.x, y: ev.y - 14, text: this.lang === 'en' ? 'BOOMERANG!' : 'BUMERANG!', color: '#c084fc', scale: 0.88 });
            } else if (ev.type === 'RICOCHET') {
                if (b.isFlak && !b.flakShattered) {
                    this.shatterFlakBullet(b, ev.x, ev.y, ev.nx || 0, ev.ny || 0);
                }
                if (b.ricochetSplit && !b.ricochetSplitDone) {
                    this.triggerRicochetSplit(b, ev.x, ev.y, ev.nx || 0, ev.ny || 0);
                }
                this.emit({ type: 'SFX', name: 'RICOCHET', x: ev.x, bounceCount: b.bouncedCount, weaponId: b.weapon?.id });
                this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 8, color: '#fde047', speed: 5 });
                if (b.pinballBounceShockwave) {
                    this.triggerPinballShockwave(ev.x, ev.y, b.isBlue);
                }
                if (!ev.silentBanner) {
                    this.emit({ type: 'CALLOUT', x: ev.x, y: ev.y - 12, text: this.lang === 'en' ? 'RICOCHET!' : 'SEKME!', color: '#fde047', scale: 0.8 });
                }
                if (b.empRadius > 0) this.triggerEmpPulse(ev.x, ev.y, b.empRadius, b.isBlue);
            } else {
                if (b.blastRadius > 0 && !b.blastDetonated) {
                    b.blastDetonated = true;
                    this.triggerBlastWave(ev.x, ev.y, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0, false, 0, false, Boolean(b.isShockwaveOnly));
                } else {
                    this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 4, color: '#94a3b8', speed: 3 });
                }
                if (b.empRadius > 0) {
                    this.triggerEmpPulse(ev.x, ev.y, b.empRadius, b.isBlue);
                }
            }
        };

        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            const targetGun = b.isBlue ? this.redGun : this.blueGun;
            let stepDt = dt;
            if (this.arenaZones.length > 0) {
                const preCx = b.x + b.w * 0.5;
                const preCy = b.y + b.h * 0.5;
                let matchedChrono = null;
                for (let z = 0; z < this.arenaZones.length; z++) {
                    const zone = this.arenaZones[z];
                    if (zone.kind === 'CHRONO_FIELD') {
                        const dx = preCx - zone.cx;
                        const dy = preCy - zone.cy;
                        if (dx * dx + dy * dy <= (zone.radius || 118) * (zone.radius || 118)) {
                            matchedChrono = zone;
                            break;
                        }
                    }
                }
                if (matchedChrono) {
                    stepDt = dt * (Number.isFinite(matchedChrono.bulletTimeScale) ? matchedChrono.bulletTimeScale : 0.42);
                    if (!b.inChronoZone) {
                        b.inChronoZone = true;
                        this.emit({
                            type: 'SFX',
                            name: 'CHRONO_TICK',
                            x: preCx,
                            overclocked: Boolean(matchedChrono.overclocked)
                        });
                    }
                } else {
                    b.inChronoZone = false;
                }
            }
            if (b.stasisTimer > 0) {
                stepDt *= 0.12;
            }
            const advEvs = b.advance(stepDt, targetGun);
            for (let e = 0; e < advEvs.length; e++) emitWallEv(b, advEvs[e]);
            if (b.active && b.liveEmpRadius > 0) {
                this.applyLiveEmpAura(b);
            }
            if (b.active && b.weapon.id === 'MORTAR' && b.wallOrBumperBounces >= 1 && !b.blastDetonated) {
                const foe = b.isBlue ? this.redGun : this.blueGun;
                if (foe && foe.alive && foe.spawnProtectTimer <= 0) {
                    const fx = foe.x + foe.w * 0.5;
                    const fy = foe.y + foe.h * 0.5;
                    const bx = b.x + b.w * 0.5;
                    const by = b.y + b.h * 0.5;
                    if ((fx - bx) * (fx - bx) + (fy - by) * (fy - by) <= 58 * 58 && !this.isBlastBlockedByBumper(bx, by, fx, fy)) {
                        b.active = false;
                        b.blastDetonated = true;
                        this.triggerBlastWave(bx, by, b.blastRadius, b.isBlue, b.weapon.id, true, false, 0, false, Boolean(b.isShockwaveOnly));
                        continue;
                    }
                }
            }
            if (b.active && this.arenaZones.length > 0) {
                const bcx = b.x + b.w * 0.5;
                const bcy = b.y + b.h * 0.5;
                const pmx = (b.prevX + b.x + b.w) * 0.5;
                const pmy = (b.prevY + b.y + b.h) * 0.5;
                for (let z = 0; z < this.arenaZones.length; z++) {
                    const zone = this.arenaZones[z];
                    if (zone.kind === 'GRAV_WELL') {
                        const dx1 = bcx - zone.cx;
                        const dy1 = bcy - zone.cy;
                        const dx2 = pmx - zone.cx;
                        const dy2 = pmy - zone.cy;
                        const rSq = zone.radius * zone.radius;
                        const inEnd = dx1 * dx1 + dy1 * dy1 <= rSq;
                        const inMid = dx2 * dx2 + dy2 * dy2 <= rSq;
                        if (inEnd || inMid) {
                            const useDx = inEnd ? dx1 : dx2;
                            const useDy = inEnd ? dy1 : dy2;
                            const pullX = -useDx;
                            const pullY = -useDy;
                            const dist = Math.hypot(pullX, pullY) || 1;
                            const spdMag = Math.hypot(b.vx, b.vy);
                            const pullAccel = Math.max(0.95, spdMag * 0.072) * dt;
                            b.vx = clampValue(b.vx + (pullX / dist) * pullAccel, -44, 44);
                            b.vy = clampValue(b.vy + (pullY / dist) * pullAccel, -28, 28);
                            if (!b.orbitalBoosted) {
                                b.orbitalBoosted = true;
                                b.vx = clampValue(b.vx * 1.18, -44, 44);
                                b.vy = clampValue(b.vy * 1.18, -28, 28);
                                b.bouncesLeft = Math.min(6, (b.bouncesLeft || 0) + 1);
                                this.emit({ type: 'SFX', name: 'GRAV_DEFLECT', x: bcx });
                                this.emit({ type: 'SHOCKWAVE', x: bcx, y: bcy, radius: 38, color: '#c084fc' });
                                this.emit({ type: 'SPARKS', x: bcx, y: bcy, count: 12, color: '#c084fc', speed: 5.4 });
                            }
                        }
                        continue;
                    }
                    const insideEnd = bcx >= zone.x && bcx <= zone.x + zone.w && bcy >= zone.y && bcy <= zone.y + zone.h;
                    const crossedRect = insideEnd || Boolean(segmentHitsRect(
                        b.prevX + b.w * 0.5, b.prevY + b.h * 0.5, bcx, bcy,
                        zone.x, zone.y, zone.w, zone.h
                    ));
                    if (!crossedRect) continue;
                    if (zone.kind === 'UPDRAFT') {
                        b.vy = clampValue(b.vy + (zone.liftY || -0.36) * 2.25 * dt, -28, 28);
                        if (!b.liftedByUpdraft) {
                            b.liftedByUpdraft = true;
                            b.vx = clampValue(b.vx * 1.1, -44, 44);
                            this.emit({ type: 'SHOCKWAVE', x: bcx, y: bcy, radius: 26, color: '#22d3ee' });
                            this.emit({ type: 'SPARKS', x: bcx, y: bcy, count: 8, color: '#67e8f9', speed: 4.5 });
                        }
                    } else if (zone.kind === 'SPEED_GATE' && !b.gateBoosted) {
                        const mult = zone.boostMult || 1.35;
                        b.vx = clampValue(b.vx * mult, -44, 44);
                        b.vy = clampValue(b.vy * mult, -28, 28);
                        b.gateBoosted = true;
                        this.emit({ type: 'SFX', name: 'SPEED_GATE', x: bcx });
                        this.emit({ type: 'SHOCKWAVE', x: bcx, y: bcy, radius: 34, color: '#10b981' });
                        this.emit({ type: 'SPARKS', x: bcx, y: bcy, count: 10, color: '#34d399', speed: 5.8 });
                        break;
                    } else if (zone.kind === 'HEAT_VENT' && !b.heatedByVent) {
                        b.vx = clampValue(b.vx * 1.25, -44, 44);
                        b.vy = clampValue(b.vy * 1.25, -28, 28);
                        b.heatedByVent = true;
                        b.hasHeavyAdvantage = true;
                        b.pierceCrates = true;
                        b.bouncesLeft = Math.min(6, (b.bouncesLeft || 0) + 1);
                        if (b.blastRadius > 0) {
                            b.blastRadius += 26;
                        } else {
                            b.blastRadius = 52;
                            b.isShockwaveOnly = true;
                        }
                        this.emit({ type: 'SFX', name: 'VENT_HEAT', x: bcx });
                        this.emit({ type: 'SHOCKWAVE', x: bcx, y: bcy, radius: 36, color: '#f97316' });
                        this.emit({ type: 'SPARKS', x: bcx, y: bcy, count: 12, color: '#fb923c', speed: 5.6 });
                        break;
                    }
                }
            }
        }

        if (this.gameState === 'PLAYING') {
            this.checkCollisions();
        }

        const bulletCountBeforeBounds = this.bullets.length;
        for (let i = 0; i < bulletCountBeforeBounds; i++) {
            const b = this.bullets[i];
            if (!b.active) continue;
            const targetGun = b.isBlue ? this.redGun : this.blueGun;
            const boundEvs = b.resolveBounds(bounds, targetGun);
            for (let e = 0; e < boundEvs.length; e++) emitWallEv(b, boundEvs[e]);
        }
        this.bullets = this.bullets.filter(b => b.active);
    }
}
