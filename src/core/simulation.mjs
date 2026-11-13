import {
    ARCADE_STAGES,
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    ARENAS,
    CHAOS_ROULETTE_POOL,
    CRATE_POWER_WEAPONS,
    DEFAULT_CONFIG,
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
import { clampValue, raycastArena, segmentDistSq, segmentHitsRect } from './geometry.mjs';
import { Bullet, Gun, SupplyCrate, createArenaLayout, createArenaZones } from './entities.mjs';
import { decideAiAction, drawRandomCards, inferAiPersonality, pickAiCard } from './ai.mjs';
import { evaluateMatchAchievements } from './persistence.mjs';
import {
    BOSS_RUSH_STAGES,
    buildDailyChallengeStages,
    buildSurvivalEnemyCards,
    computeNextDailyStreak,
    getLocalDateKey,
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
        this.rng = options.rng || Math.random;
        this.onPersist = options.onPersist || (() => {});
        this.careerStats = options.careerStats || {
            matches: 0,
            aiWins: 0,
            currentAiStreak: 0,
            bestAiStreak: 0,
            totalParries: 0,
            arcadeClears: 0,
            arcadeBestStage: 0,
            bestSurvivalWave: 0,
            completedTrials: [],
            dailyClears: 0,
            dailyStreak: 0,
            lastDailyDate: '',
            dailyBestMs: 0,
            bossRushClears: 0
        };
        if (!Array.isArray(this.careerStats.completedTrials)) {
            this.careerStats.completedTrials = [];
        }
        this.achievements = options.achievements || [];
        this.config = { ...DEFAULT_CONFIG, ...(options.config || {}) };
        this.lang = options.lang === 'en' ? 'en' : 'tr';

        this.gameState = 'READY';
        this.stateBeforeMenu = 'READY';
        this.arcadeStageIndex = 0;
        this.trialIndex = 0;
        this.dailyDateKey = options.dailyDateKey || getLocalDateKey();
        this.dailyStages = buildDailyChallengeStages(this.dailyDateKey);
        this.dailyStageIndex = 0;
        this.dailyTotalElapsedMs = 0;
        this.bossRushIndex = 0;
        this.survivalWave = 1;
        this.survivalLives = 3;
        this.trainingDummyActive = false;
        this.trainingManualWeapon = null;
        this.fastReloadHintsRemaining = 3;
        this.netTargetSnapshot = null;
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
        this.draftRerollsLeft = 1;
        this.sessionSetScore = { blue: 0, red: 0 };
        this.shotBufferMs = { blue: 0, red: 0 };
        this.lastDryFireAtMs = { blue: -1e9, red: -1e9 };

        this.crateSpawnTimer = 280;
        this.roundEndCountdownMs = 0;
        this.roundElapsedMs = 0;
        this.simTimeMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.timeScale = 1.0;
        this.slowMoTimer = 0;
        this.hitStopTimer = 0;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;

        this.matchStats = this.createEmptyMatchStats();
        this.lastMatchSummary = null;
        this.restartMatch(false);
    }

    createEmptyMatchStats() {
        return {
            shotsFired: { blue: 0, red: 0 },
            bulletParries: 0,
            bestParryCombo: 0,
            nearMisses: { blue: 0, red: 0 },
            cratesCollected: { blue: 0, red: 0 },
            fastReloads: { blue: 0, red: 0 },
            ricochetKills: { blue: 0, red: 0 },
            shieldsBroken: { blue: 0, red: 0 },
            cratesDestroyed: 0,
            selfHits: { blue: 0, red: 0 },
            ricochetKillByBlue: false,
            heavyArsenalRoundWinByBlue: false,
            barrelKillByBlue: false,
            barrelDetonations: 0
        };
    }

    consumeEvents() {
        if (this.events.length === 0) return [];
        const out = this.events;
        this.events = [];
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

    getCurrentBossRushStage() {
        if (this.config.mode !== 'BOSS_RUSH') return null;
        return BOSS_RUSH_STAGES[this.bossRushIndex] || BOSS_RUSH_STAGES[0];
    }

    getBaseMutator() {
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
        return this.getModeInfo().difficulty;
    }

    getEffectiveWeaponMode() {
        return this.getModeInfo().weaponMode;
    }

    isBossEncounter() {
        return this.getModeInfo().isBoss;
    }

    applySurvivalWaveEnemySetup() {
        const { isBoss, enemyCards } = buildSurvivalEnemyCards(this.survivalWave);
        this.redGun.isBoss = isBoss;
        this.redGun.setCards(enemyCards);
    }

    getArenaGravity() {
        let g = this.getEffectiveArena() === 'ORBITAL' ? 0.13 : 0.21;
        if (this.getEffectiveMutator() === 'LOW_GRAV') g *= 0.62;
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
        const startMs = mutator === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
        const rampMs = mutator === 'FAST_SUDDEN' ? 9000 : SUDDEN_DEATH_RAMP_MS;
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

    assignRoundWeapons() {
        const weaponMode = this.getEffectiveWeaponMode();
        const mutator = this.getEffectiveMutator();

        if (weaponMode === 'BOSS_ARSENAL') {
            const bossPool = ['RAILGUN', 'ROCKET', 'SHOCK', 'BURST', 'MAGNUM'];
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
            this.redGun.assignWeapon(weaponMode, mutator);
        }
    }

    restartMatch(startImmediately = true, options = {}) {
        const keepArcadeStage = Boolean(options.keepArcadeStage);
        if (typeof options.arcadeStageIndex === 'number') {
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
        if (this.config.mode !== 'DAILY' || (!keepDailyStage && typeof options.dailyStageIndex !== 'number')) {
            this.dailyTotalElapsedMs = 0;
        }
        const keepBossRushStage = Boolean(options.keepBossRushStage);
        if (typeof options.bossRushIndex === 'number') {
            this.bossRushIndex = options.bossRushIndex;
        } else if (this.config.mode !== 'BOSS_RUSH' || !keepBossRushStage) {
            this.bossRushIndex = 0;
        }

        this.netTargetSnapshot = null;
        this.survivalWave = 1;
        this.survivalLives = 3;
        this.blueScore = 0;
        this.redScore = 0;
        this.currentRound = 1;
        this.lastRoundWinner = null;
        this.pendingCardDraft = null;
        this.roundEndCountdownMs = 0;
        this.roundElapsedMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.draftRerollsLeft = 1;
        this.shotBufferMs = { blue: 0, red: 0 };
        this.lastDryFireAtMs = { blue: -1e9, red: -1e9 };
        this.hitStopTimer = 0;
        this.slowMoTimer = 0;
        this.timeScale = 1.0;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.matchStats = this.createEmptyMatchStats();
        this.lastMatchSummary = null;

        if (this.config.mode !== 'PVP' && this.config.mode !== 'P2P') {
            this.sessionSetScore = { blue: 0, red: 0 };
        }

        this.bullets = [];
        this.supplyCrates = [];
        this.crateSpawnTimer = 280;
        const effectiveArena = this.getEffectiveArena();
        this.arenaObstacles = createArenaLayout(effectiveArena);
        this.arenaZones = createArenaZones(effectiveArena);

        if (!options.keepStageCards && (this.config.mode !== 'TRAINING' || !options.keepTrainingLoadout)) {
            this.blueGun.setCards([]);
            if (this.config.mode !== 'TRAINING') {
                this.trainingManualWeapon = null;
            }
        } else if (options.keepStageCards) {
            this.blueGun.setCards([...this.blueGun.cards]);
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
        this.blueGun.resetState(this.simTimeMs, { mutator: effectiveMutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator: effectiveMutator, rng: this.rng });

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

    queueShotInput(isBlue, windowMs = 115) {
        if (this.gameState !== 'PLAYING') return false;
        const side = isBlue ? 'blue' : 'red';
        const gun = isBlue ? this.blueGun : this.redGun;
        if (!gun.alive) return false;
        const safeWindow = Math.max(16, windowMs);
        this.shotBufferMs[side] = Math.max(this.shotBufferMs[side], safeWindow);

        const mutator = this.getEffectiveMutator();
        if (!gun.canShoot(this.simTimeMs + safeWindow, mutator)) {
            if (this.simTimeMs - this.lastDryFireAtMs[side] >= 260) {
                this.lastDryFireAtMs[side] = this.simTimeMs;
                this.emit({ type: 'SFX', name: 'DRY_FIRE', side });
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

    shootGun(isBlue) {
        if (this.gameState !== 'PLAYING') return false;
        const side = isBlue ? 'blue' : 'red';
        const gun = isBlue ? this.blueGun : this.redGun;
        const mutator = this.getEffectiveMutator();
        if (!gun.canShoot(this.simTimeMs, mutator)) return false;

        this.shotBufferMs[side] = 0;

        if (gun.isReloading) {
            gun.isReloading = false;
            gun.ammo = gun.getEffectiveMaxAmmo(mutator);
            this.matchStats.fastReloads[side]++;
            if (isBlue && this.fastReloadHintsRemaining > 0) {
                this.fastReloadHintsRemaining--;
            }
            const en = this.lang === 'en';
            this.emit({ type: 'SFX', name: 'FAST_RELOAD' });
            this.emit({
                type: 'CALLOUT',
                x: gun.x + gun.w / 2,
                y: gun.y - 22,
                text: en ? 'FAST RELOAD!' : 'HIZLI DOLUM!',
                color: '#10b981',
                scale: 0.92
            });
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
        }

        gun.lastShotTime = this.simTimeMs;
        this.matchStats.shotsFired[isBlue ? 'blue' : 'red']++;

        const effectiveMaxAmmo = gun.getEffectiveMaxAmmo(mutator);
        const isLastCrit =
            gun.ammo === 1 &&
            effectiveMaxAmmo >= 2 &&
            gun.overchargeTimer <= 0;

        if (gun.weapon.burstCount > 1) {
            gun.burstShotsRemaining = gun.weapon.burstCount - 1;
            gun.burstTimerMs = gun.weapon.burstIntervalMs;
            gun.pendingBurstCrit = isLastCrit;
            this.spawnShotProjectiles(gun, isLastCrit, true);
        } else {
            this.spawnShotProjectiles(gun, isLastCrit, true);
            if (gun.overchargeTimer <= 0) {
                gun.ammo--;
                if (gun.ammo <= 0) {
                    gun.isReloading = true;
                    gun.reloadStart = this.simTimeMs;
                }
            }
        }

        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    spawnShotProjectiles(gun, isLastCrit, isPrimaryTrigger) {
        const shotDir = gun.facing;
        const pose = gun.getBarrelPose();
        const totalBullets = gun.weapon.bulletCount + gun.mods.bonusBullets;
        const totalSpread = gun.weapon.spread + gun.mods.spreadAdd;
        const chaosBonus = this.getEffectiveMutator() === 'CHAOS_BOUNCE' ? 2 : 0;
        const sizeMult = gun.mods.bulletSizeMult * (gun.giantAmmoTimer > 0 ? 1.55 : 1);
        const speedMult = (isLastCrit ? 1.35 : 1.0) * gun.mods.bulletSpeedMult * (gun.giantAmmoTimer > 0 ? 1.1 : 1);

        for (let i = 0; i < totalBullets; i++) {
            const spreadAngle = (this.rng() - 0.5) * totalSpread;
            const spd = gun.weapon.bulletSpeed * speedMult;
            const fireAngle = pose.fireAngle + spreadAngle;
            const bvx = Math.cos(fireAngle) * spd;
            const bvy = Math.sin(fireAngle) * spd;

            const w = Math.round(gun.weapon.bulletWidth * sizeMult);
            const h = Math.round(gun.weapon.bulletHeight * sizeMult);

            const baseBlast = gun.weapon.blastRadius || 0;
            const effectiveBlast = baseBlast > 0
                ? baseBlast + (gun.mods.bonusBlastRadius > 0 ? 32 : 0)
                : gun.mods.bonusBlastRadius;

            const bullet = new Bullet(
                pose.tipX - w / 2,
                pose.tipY - h / 2,
                bvx,
                bvy,
                gun.isBlue,
                gun.weapon,
                {
                    isCrit: isLastCrit,
                    sizeMult,
                    bounces: (gun.weapon.bounces || 0) + gun.mods.bonusBounces + chaosBonus,
                    bounceSpeedMult: gun.mods.bounceSpeedMult,
                    pierceCrates: gun.weapon.pierceCrates || gun.mods.pierceCrates,
                    blastRadius: effectiveBlast,
                    hasHeavyAdvantage: Boolean(gun.mods.bulletSizeMult > 1.15 || gun.giantAmmoTimer > 0),
                    homingStrength: gun.mods.homingStrength,
                    reversalRound: gun.mods.reversalRound,
                    growthPerFrame: gun.mods.growthPerFrame,
                    pinballBounceShockwave: gun.mods.pinballBounceShockwave
                }
            );
            bullet.prevX = pose.cx - bullet.w / 2;
            bullet.prevY = pose.cy - bullet.h / 2;
            bullet.justSpawned = true;
            this.bullets.push(bullet);
        }

        this.emit({
            type: 'MUZZLE_FLASH',
            x: pose.tipX,
            y: pose.tipY,
            dir: shotDir,
            color: isLastCrit ? '#f59e0b' : gun.weapon.color
        });
        this.emit({
            type: 'SPARKS',
            x: pose.tipX,
            y: pose.tipY,
            count: totalBullets > 1 ? 12 : 6,
            color: '#fde047',
            speed: 5
        });

        if (isPrimaryTrigger) {
            this.emit({
                type: 'CASING',
                x: pose.cx,
                y: gun.y + 4,
                vx: -shotDir * (2.2 + this.rng() * 2.5),
                vy: -3.5 - this.rng() * 2.2,
                weaponId: gun.weapon.id
            });
        }

        gun.slideKick = 10;
        gun.scaleX = 1.24;
        gun.scaleY = 0.82;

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

        this.emit({ type: 'SFX', name: 'SHOT', weaponId: gun.weapon.id, isCrit: isLastCrit });
        this.emit({
            type: 'SHAKE',
            amount: gun.weapon.id === 'SHOTGUN' || gun.weapon.id === 'ROCKET' ? 7 : isLastCrit ? 5.5 : 3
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
                        }
                    }
                    this.emit({ type: 'HUD_DIRTY' });
                }
            }
        }

        if (gun.isReloading) {
            const mutator = this.getEffectiveMutator();
            if (this.simTimeMs - gun.reloadStart >= gun.getEffectiveReloadTime(mutator)) {
                gun.isReloading = false;
                gun.ammo = gun.getEffectiveMaxAmmo(mutator);
                this.emit({ type: 'SFX', name: 'RELOAD_READY' });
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

        gun.vy += gravity * gun.mods.gravityMult * dt;

        for (let z = 0; z < this.arenaZones.length; z++) {
            const zone = this.arenaZones[z];
            if (
                zone.kind === 'UPDRAFT' &&
                gun.x + gun.w > zone.x &&
                gun.x < zone.x + zone.w &&
                gun.y + gun.h > zone.y &&
                gun.y < zone.y + zone.h
            ) {
                gun.vy = Math.max(-9.5, gun.vy + (zone.liftY || -0.1) * dt);
            }
        }

        const speedMult = gun.speedBoostTimer > 0 ? 1.24 : 1.0;
        const targetCruiseVx = gun.facing * gun.weapon.cruiseVx * gun.mods.cruiseMult * speedMult;
        gun.vx += (targetCruiseVx - gun.vx) * 0.065 * dt;

        gun.x += gun.vx * dt;
        gun.y += gun.vy * dt;

        const targetPitch = clampValue(gun.vy * 0.036, -0.4, 0.4);
        const springForce = (targetPitch - gun.angle) * 0.18;
        gun.angularVel += springForce * dt;
        gun.angularVel *= Math.pow(0.82, dt);
        gun.angle = clampValue(gun.angle + gun.angularVel * dt, -0.48, 0.48);

        gun.slideKick *= Math.pow(0.75, dt);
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
            if (obs.type === 'PORTAL') continue;
            const overlapX = Math.min(gun.x + gun.w, obs.x + obs.w) - Math.max(gun.x, obs.x);
            const overlapY = Math.min(gun.y + gun.h, obs.y + obs.h) - Math.max(gun.y, obs.y);
            if (overlapX > 0 && overlapY > 0) {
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
        this.emit({ type: 'SFX', name: 'POWERUP' });
        this.emit({ type: 'SHOCKWAVE', x: crate.x + crate.w / 2, y: crate.y + crate.h / 2, radius: 70, color: gun.color });

        const en = this.lang === 'en';
        if (crate.type === 'SHIELD') {
            gun.hasShield = true;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+ENERGY SHIELD' : '+ENERJİ KALKANI', color: '#38bdf8', scale: 1.05 });
        } else if (crate.type === 'LASER') {
            gun.laserTimer = 420;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+LASER SIGHT' : '+LAZER NİŞANGAH', color: '#10b981', scale: 1.05 });
        } else if (crate.type === 'OVERCHARGE') {
            gun.overchargeTimer = 260;
            gun.isReloading = false;
            gun.ammo = gun.getEffectiveMaxAmmo(this.getEffectiveMutator());
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+RAPID FIRE' : '+SERİ ATIŞ', color: '#f43f5e', scale: 1.05 });
        } else if (crate.type === 'GIANT_AMMO') {
            gun.giantAmmoTimer = 360;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+GIANT ROUND' : '+DEV MERMİ', color: '#f59e0b', scale: 1.05 });
        } else if (crate.type === 'SPEED_BOOST') {
            gun.speedBoostTimer = 360;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: en ? '+TURBO SPEED' : '+TURBO HIZ', color: '#22d3ee', scale: 1.05 });
        } else {
            const chosen = CRATE_POWER_WEAPONS[Math.floor(this.rng() * CRATE_POWER_WEAPONS.length)];
            gun.assignWeapon(chosen, this.getEffectiveMutator());
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: gun.weapon.name, color: '#f59e0b', scale: 1.1 });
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

    triggerBlastWave(x, y, radius, shooterIsBlue, sourceWeaponId, isRicochet = false, skipDirectTarget = false, depth = 0, isBarrelBlast = false) {
        if (depth > 4) return;
        this.emit({ type: 'BLAST_DETONATION', x, y, radius });
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: isBarrelBlast ? '#ef4444' : '#f97316' });
        this.emit({ type: 'SHOCKWAVE', x, y, radius: radius * 0.6, color: '#fef08a' });
        this.emit({ type: 'SPARKS', x, y, count: isBarrelBlast ? 30 : 24, color: isBarrelBlast ? '#ef4444' : '#f97316', speed: 8.5 });
        this.emit({ type: 'SHAKE', amount: isBarrelBlast ? 13 : 11 });
        this.emit({ type: 'SFX', name: isBarrelBlast ? 'BARREL_BLAST' : 'ROCKET_BLAST' });

        // Damage nearby crates and queue chained explosive barrels without index aliasing
        const triggeredBarrels = [];
        for (let i = this.arenaObstacles.length - 1; i >= 0; i--) {
            const obs = this.arenaObstacles[i];
            if (obs.type !== 'CRATE' && obs.type !== 'BARREL') continue;
            const ocx = obs.x + obs.w / 2;
            const ocy = obs.y + obs.h / 2;
            const d = Math.hypot(ocx - x, ocy - y);
            if (d <= radius + obs.w * 0.5) {
                this.arenaObstacles.splice(i, 1);
                if (obs.type === 'BARREL') {
                    this.matchStats.barrelDetonations++;
                    triggeredBarrels.push({ x: ocx, y: ocy, radius: obs.blastRadius || 122 });
                } else {
                    this.matchStats.cratesDestroyed++;
                    this.emit({ type: 'SPARKS', x: ocx, y: ocy, count: 12, color: '#f59e0b', speed: 6 });
                }
            }
        }

        // Splash vs enemy (occluded by steel bumpers)
        const en = this.lang === 'en';
        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        if (!skipDirectTarget && this.gameState === 'PLAYING' && enemy.alive && enemy.spawnProtectTimer <= 0) {
            const ecx = enemy.x + enemy.w / 2;
            const ecy = enemy.y + enemy.h / 2;
            const dist = Math.hypot(ecx - x, ecy - y);
            if (dist <= radius && !this.isBlastBlockedByBumper(x, y, ecx, ecy)) {
                if (dist <= radius * 0.62) {
                    const label = isBarrelBlast
                        ? (en ? 'BARREL BLAST!' : 'VARİL PATLAMASI!')
                        : (en ? 'BLAST KO!' : 'PATLAMA İMHASI!');
                    this.damageOrKillGun(enemy, shooterIsBlue, label, (ecx >= x ? 1 : -1) * 7, isRicochet, sourceWeaponId, isBarrelBlast);
                } else {
                    const angle = Math.atan2(ecy - y, ecx - x);
                    enemy.vx += Math.cos(angle) * 7.5;
                    enemy.vy += Math.sin(angle) * 7.5 - 3;
                    this.emit({ type: 'CALLOUT', x: ecx, y: enemy.y - 18, text: en ? 'SHOCKWAVE!' : 'ŞOK DALGASI!', color: '#fb923c', scale: 0.92 });
                }
            }
        }

        // Fair close-quarters self-splash (knockback + shield break if hugging blast core < 40% radius)
        const self = shooterIsBlue ? this.blueGun : this.redGun;
        if (self.alive && self.spawnProtectTimer <= 0) {
            const scx = self.x + self.w / 2;
            const scy = self.y + self.h / 2;
            const selfDist = Math.hypot(scx - x, scy - y);
            if (selfDist <= radius * 0.72 && !this.isBlastBlockedByBumper(x, y, scx, scy)) {
                const angle = Math.atan2(scy - y, scx - x);
                self.vx += Math.cos(angle) * 7.0;
                self.vy += Math.sin(angle) * 7.0 - 2.5;
                if (selfDist <= radius * 0.4 && self.hasShield) {
                    self.hasShield = false;
                    self.spawnProtectTimer = Math.max(self.spawnProtectTimer, 18);
                    this.matchStats.selfHits[shooterIsBlue ? 'blue' : 'red']++;
                    this.emit({ type: 'SFX', name: 'SHIELD_BREAK' });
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

    triggerEmpPulse(x, y, radius, shooterIsBlue) {
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: '#22d3ee' });
        this.emit({ type: 'SPARKS', x, y, count: 16, color: '#22d3ee', speed: 6.5 });
        this.emit({ type: 'SFX', name: 'EMP_ZAP' });

        for (let i = 0; i < this.bullets.length; i++) {
            const ob = this.bullets[i];
            if (!ob.active || ob.isBlue === shooterIsBlue || ob.weapon.id === 'RAILGUN') continue;
            const d = Math.hypot((ob.x + ob.w / 2) - x, (ob.y + ob.h / 2) - y);
            if (d <= radius) {
                ob.active = false;
                this.emit({ type: 'SPARKS', x: ob.x + ob.w / 2, y: ob.y + ob.h / 2, count: 6, color: '#22d3ee', speed: 4 });
            }
        }

        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        if (enemy.alive && enemy.spawnProtectTimer <= 0) {
            const d = Math.hypot((enemy.x + enemy.w / 2) - x, (enemy.y + enemy.h / 2) - y);
            if (d <= radius) {
                enemy.empSlowTimer = 140;
                this.emit({ type: 'HUD_DIRTY' });
            }
        }
    }

    damageOrKillGun(target, killerIsBlue, calloutText, pushVx, isRicochet, sourceWeaponId, isBarrelBlast = false) {
        if (this.gameState !== 'PLAYING' || !target.alive || target.spawnProtectTimer > 0) return;

        if (target.hasShield) {
            const en = this.lang === 'en';
            target.hasShield = false;
            target.vx = pushVx;
            target.vy = -5.0;
            target.spawnProtectTimer = Math.max(target.spawnProtectTimer, 22);
            this.matchStats.shieldsBroken[killerIsBlue ? 'blue' : 'red']++;
            this.emit({ type: 'SFX', name: 'SHIELD_BREAK' });
            this.emit({ type: 'HIT_SILHOUETTE', side: target.isBlue ? 'blue' : 'red', durationMs: 42 });
            this.triggerHitStop(55);
            this.emit({ type: 'SHAKE', amount: 8 });
            this.emit({ type: 'SHOCKWAVE', x: target.x + target.w / 2, y: target.y + target.h / 2, radius: 75, color: '#38bdf8' });
            this.emit({ type: 'CALLOUT', x: target.x + target.w / 2, y: target.y - 20, text: en ? 'SHIELD BROKEN!' : 'KALKAN KIRILDI!', color: '#38bdf8', scale: 1.05 });

            const attacker = killerIsBlue ? this.blueGun : this.redGun;
            if (attacker.alive && attacker.mods.vampiricShield && !attacker.hasShield) {
                attacker.hasShield = true;
                this.emit({ type: 'CALLOUT', x: attacker.x + attacker.w / 2, y: attacker.y - 26, text: en ? '+VAMPIRIC SHIELD!' : '+VAMPİRİK KALKAN!', color: '#34d399', scale: 0.92 });
            }
            this.emit({ type: 'HUD_DIRTY' });
            return;
        }

        target.alive = false;
        this.emit({ type: 'HIT_SILHOUETTE', side: target.isBlue ? 'blue' : 'red', durationMs: 55 });
        this.emit({ type: 'SHATTER_GUN', x: target.x + target.w / 2, y: target.y + target.h / 2, color: target.color });
        this.emit({ type: 'SFX', name: 'KILL_EXPLOSION' });
        this.triggerHitStop(95);
        this.triggerSlowMo(0.24, 900);
        this.emit({ type: 'SHAKE', amount: 18 });
        this.emit({ type: 'CHROMATIC_FLASH', amount: 1.0 });
        this.emit({ type: 'KILL_FOCUS', x: target.x + target.w / 2, y: target.y + target.h / 2 });

        if (isRicochet) {
            this.matchStats.ricochetKills[killerIsBlue ? 'blue' : 'red']++;
        }

        if (killerIsBlue) {
            this.blueScore++;
            if (isRicochet) this.matchStats.ricochetKillByBlue = true;
            if (isBarrelBlast) this.matchStats.barrelKillByBlue = true;
            if (['ROCKET', 'BURST', 'SHOCK'].includes(sourceWeaponId)) {
                this.matchStats.heavyArsenalRoundWinByBlue = true;
            }
        } else {
            this.redScore++;
            if (this.config.mode === 'SURVIVAL') {
                this.survivalLives = Math.max(0, this.survivalLives - 1);
            }
        }

        this.lastRoundWinner = killerIsBlue ? 'blue' : 'red';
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

        this.handleRoundPointScored(killerIsBlue);
    }

    getBulletParryPower(b) {
        if (b.weapon.id === 'RAILGUN') return 3;
        if (b.hasHeavyAdvantage || b.weapon.id === 'ROCKET') return 2;
        return 1;
    }

    checkCollisions() {
        // 1. Continuous Swept Bullet vs Bullet Mid-Air Parry Clash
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
                    const p1 = this.getBulletParryPower(b1);
                    const p2 = this.getBulletParryPower(b2);
                    let crushWinner = false;
                    if (p1 > p2) {
                        b2.active = false;
                        crushWinner = true;
                    } else if (p2 > p1) {
                        b1.active = false;
                        crushWinner = true;
                    } else {
                        b1.active = false;
                        b2.active = false;
                    }

                    this.matchStats.bulletParries++;
                    this.careerStats.totalParries++;
                    this.parryCombo++;
                    this.parryComboTimerMs = 2600;
                    this.matchStats.bestParryCombo = Math.max(this.matchStats.bestParryCombo, this.parryCombo);

                    const clashX = (b1PrevCx + (b1Cx - b1PrevCx) * parry.t + b2.prevX + b2.w / 2 + ((b2.x - b2.prevX) * parry.t)) * 0.5;
                    const clashY = (b1PrevCy + (b1Cy - b1PrevCy) * parry.t + b2.prevY + b2.h / 2 + ((b2.y - b2.prevY) * parry.t)) * 0.5;

                    const en = this.lang === 'en';
                    this.emit({ type: 'SFX', name: 'PARRY', combo: this.parryCombo });
                    this.triggerHitStop(45);
                    this.emit({ type: 'SHAKE', amount: 6 + Math.min(6, this.parryCombo * 2) });
                    this.emit({ type: 'SPARKS', x: clashX, y: clashY, count: 18 + this.parryCombo * 3, color: '#fde047', speed: 7 });
                    this.emit({ type: 'SHOCKWAVE', x: clashX, y: clashY, radius: 58 + this.parryCombo * 12, color: '#fde047' });
                    const label = crushWinner
                        ? (en ? 'CRUSHING CLASH!' : 'EZİCİ ÇARPIŞMA!')
                        : (this.parryCombo >= 2
                            ? (en ? `${this.parryCombo}x PARRY STREAK!` : `${this.parryCombo}x PARRY SERİSİ!`)
                            : (en ? 'BULLET CLASH!' : 'MERMİ ÇARPIŞMASI!'));
                    this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 14, text: label, color: '#fde047', scale: this.parryCombo >= 2 ? 1.15 : 1.0 });

                    if (!b1.active && b1.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b1.empRadius, b1.isBlue);
                    if (!b2.active && b2.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b2.empRadius, b2.isBlue);
                    if (!b1.active && b1.blastRadius > 0) this.triggerBlastWave(clashX, clashY, b1.blastRadius, b1.isBlue, b1.weapon.id, b1.bouncedCount > 0);
                    if (!b2.active && b2.blastRadius > 0) this.triggerBlastWave(clashX, clashY, b2.blastRadius, b2.isBlue, b2.weapon.id, b2.bouncedCount > 0);

                    if (this.blueGun.alive && this.blueGun.mods.vampiricShield && !this.blueGun.hasShield) {
                        this.blueGun.hasShield = true;
                        this.emit({ type: 'CALLOUT', x: this.blueGun.x + this.blueGun.w / 2, y: this.blueGun.y - 26, text: en ? '+VAMPIRIC SHIELD!' : '+VAMPİRİK KALKAN!', color: '#34d399', scale: 0.9 });
                        this.emit({ type: 'HUD_DIRTY' });
                    }
                    if (this.redGun.alive && this.redGun.mods.vampiricShield && !this.redGun.hasShield) {
                        this.redGun.hasShield = true;
                        this.emit({ type: 'CALLOUT', x: this.redGun.x + this.redGun.w / 2, y: this.redGun.y - 26, text: en ? '+VAMPIRIC SHIELD!' : '+VAMPİRİK KALKAN!', color: '#34d399', scale: 0.9 });
                        this.emit({ type: 'HUD_DIRTY' });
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
                if (obs.type === 'PORTAL' && b.portalCooldown > 0) continue;
                const hit = segmentHitsRect(
                    b.prevX, b.prevY, b.x, b.y,
                    obs.x - b.w, obs.y - b.h, obs.w + b.w, obs.h + b.h
                );
                if (hit) hits.push({ kind: obs.type, obj: obs, ...hit });
            }

            const target = b.isBlue ? this.redGun : this.blueGun;
            if (target.alive && target.spawnProtectTimer <= 0) {
                const hit = segmentHitsRect(
                    b.prevX, b.prevY, b.x, b.y,
                    target.x - b.w, target.y - b.h, target.w + b.w, target.h + b.h
                );
                if (hit) hits.push({ kind: 'TARGET', obj: target, ...hit });
            }

            hits.sort((a, c) => a.t - c.t);

            for (let hIdx = 0; hIdx < hits.length; hIdx++) {
                if (this.gameState !== 'PLAYING') break;
                const h = hits[hIdx];
                const hitX = b.prevX + (b.x - b.prevX) * h.t + b.w / 2;
                const hitY = b.prevY + (b.y - b.prevY) * h.t + b.h / 2;

                if (h.kind === 'SUPPLY') {
                    if (!h.obj.active) continue;
                    h.obj.active = false;
                    b.active = false;
                    this.applyCrateBuff(b.isBlue ? this.blueGun : this.redGun, h.obj);
                    if (b.empRadius > 0) this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    if (b.blastRadius > 0) this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0);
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
                    b.portalCooldown = 14;
                    b.bouncedCount++;
                    this.emit({ type: 'SFX', name: 'PORTAL_WARP' });
                    this.emit({ type: 'SHOCKWAVE', x: hitX, y: hitY, radius: 38, color: entry.color });
                    this.emit({ type: 'SHOCKWAVE', x: exitCx, y: exitCy, radius: 44, color: pair.color });
                    this.emit({ type: 'SPARKS', x: exitCx, y: exitCy, count: 10, color: pair.color, speed: 5.5 });
                    break;
                }

                if (h.kind === 'BARREL') {
                    const obs = h.obj;
                    const obsIdx = this.arenaObstacles.indexOf(obs);
                    if (obsIdx !== -1) this.arenaObstacles.splice(obsIdx, 1);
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
                    if (b.blastRadius > 0) {
                        b.active = false;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0);
                        break;
                    }
                    b.bouncedCount++;
                    if (h.nx !== 0) {
                        b.vx = h.nx * Math.abs(b.vx);
                        b.x = h.nx < 0 ? obs.x - b.w - 1 : obs.x + obs.w + 1;
                    }
                    if (h.ny !== 0) {
                        b.vy = h.ny * Math.abs(b.vy);
                        b.y = h.ny < 0 ? obs.y - b.h - 1 : obs.y + obs.h + 1;
                    }
                    b.prevX = b.x;
                    b.prevY = b.y;
                    this.emit({ type: 'SFX', name: 'RICOCHET' });
                    this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 7, color: obs.color, speed: 5 });
                    if (b.pinballBounceShockwave) {
                        this.emit({ type: 'SHOCKWAVE', x: hitX, y: hitY, radius: 42, color: '#fb923c' });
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
                    obs.hp--;
                    this.emit({ type: 'SFX', name: 'CRATE_HIT' });
                    this.emit({ type: 'SPARKS', x: hitX, y: hitY, count: 10, color: '#f59e0b', speed: 5.5 });

                    if (obs.hp <= 0) {
                        const obsIdx = this.arenaObstacles.indexOf(obs);
                        if (obsIdx !== -1) this.arenaObstacles.splice(obsIdx, 1);
                        this.matchStats.cratesDestroyed++;
                        this.emit({ type: 'SHAKE', amount: 4 });
                    }
                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    }
                    if (b.blastRadius > 0) {
                        b.active = false;
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0);
                        break;
                    }
                    if (!b.pierceCrates && !b.isCrit) {
                        b.active = false;
                        break;
                    }
                    continue;
                }

                if (h.kind === 'TARGET') {
                    if (!target.alive || target.spawnProtectTimer > 0) continue;
                    const isRicochet = b.bouncedCount > 0;
                    const trial = this.getCurrentTrial();
                    if (trial && trial.requireRicochetKill && b.isBlue && !isRicochet) {
                        b.active = false;
                        this.emit({ type: 'SFX', name: 'RICOCHET' });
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
                    const callout = b.isCrit
                        ? (en ? 'CRITICAL HIT!' : 'KRİTİK İMHA!')
                        : (isRicochet ? (en ? 'RICOCHET HIT!' : 'SEKMELİ İSABET!') : (en ? 'DIRECT HIT!' : 'TAM İSABET!'));

                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(hitX, hitY, b.empRadius, b.isBlue);
                    }
                    this.damageOrKillGun(
                        target,
                        b.isBlue,
                        callout,
                        (b.vx >= 0 ? 1 : -1) * 6.5,
                        isRicochet,
                        b.weapon.id
                    );
                    if (b.blastRadius > 0) {
                        this.triggerBlastWave(hitX, hitY, b.blastRadius, b.isBlue, b.weapon.id, isRicochet, true);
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
                    this.emit({ type: 'CALLOUT', x: tcx, y: target.y - 22, text: this.lang === 'en' ? 'NEAR MISS!' : 'KIL PAYI!', color: '#e2e8f0', scale: 0.88 });
                }
            }
        }
    }

    handleRoundPointScored(blueWonRound) {
        const en = this.lang === 'en';
        if (this.config.mode === 'TRAINING') {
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

        this.gameState = 'ROUND_OVER';
        this.roundEndCountdownMs = 1150;
        this.onPersist();

        if (this.config.mode === 'SURVIVAL') {
            if (blueWonRound) {
                this.emit({
                    type: 'BANNER',
                    title: en ? `WAVE ${this.survivalWave} CLEARED!` : `DALGA ${this.survivalWave} TEMİZLENDİ!`,
                    subtitle: en ? `LIVES LEFT: ${this.survivalLives}` : `KALAN CAN: ${this.survivalLives}`,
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

        const winScore = this.getEffectiveWinScore();
        if (this.blueScore < winScore && this.redScore < winScore) {
            const scorerName = blueWonRound
                ? (en ? 'BLUE DUELIST SCORED' : 'MAVİ NİŞANCI PUAN ALDI')
                : ((this.config.mode === 'PVP' || this.config.mode === 'P2P')
                    ? (en ? 'RED DUELIST SCORED' : 'KIRMIZI NİŞANCI PUAN ALDI')
                    : (en ? 'AI OPPONENT SCORED' : 'YAPAY ZEKA PUAN ALDI'));
            this.emit({
                type: 'BANNER',
                title: `${this.blueScore} - ${this.redScore}`,
                subtitle: scorerName,
                color: blueWonRound ? '#38bdf8' : '#f43f5e',
                duration: 1100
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
                this.survivalWave++;
                this.applySurvivalWaveEnemySetup();
                if (this.config.ruleMode === 'CARDS') {
                    const cards = drawRandomCards(3, this.blueGun.cards, this.rng, this.getEffectiveMutator());
                    this.pendingCardDraft = {
                        recipientSide: 'blue',
                        recipientLabel: en ? `WAVE ${this.survivalWave} REWARD` : `DALGA ${this.survivalWave} ÖDÜLÜ`,
                        cards,
                        rerollsLeft: this.draftRerollsLeft
                    };
                    this.gameState = 'CARD_DRAFT';
                    this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                    return;
                }
                this.startNextRound(en ? `WAVE ${this.survivalWave}` : `DALGA ${this.survivalWave}`);
                return;
            }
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
            const cards = drawRandomCards(3, recipientGun.cards, this.rng, this.getEffectiveMutator());

            if (this.config.mode !== 'PVP' && this.config.mode !== 'P2P' && loserSide === 'red') {
                const personality = inferAiPersonality({
                    arena: this.getEffectiveArena(),
                    mutatorId: this.getEffectiveMutator(),
                    weaponId: recipientGun.weapon.id,
                    blueScore: this.blueScore,
                    redScore: this.redScore
                });
                const aiChoice = pickAiCard(cards, recipientGun.cards, personality);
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
                this.pendingCardDraft = {
                    recipientSide: loserSide,
                    recipientLabel: loserSide === 'blue'
                        ? ((this.config.mode === 'PVP' || this.config.mode === 'P2P') ? uiStr('bluePlayerName', this.lang) : uiStr('draftHeadline', this.lang))
                        : uiStr('redPlayerName', this.lang),
                    cards,
                    rerollsLeft: this.draftRerollsLeft
                };
                this.gameState = 'CARD_DRAFT';
                this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                return;
            }
        }

        this.startNextRound();
    }

    rerollDraftCards() {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        if (this.draftRerollsLeft <= 0) return false;
        this.draftRerollsLeft--;
        const targetGun = this.pendingCardDraft.recipientSide === 'blue' ? this.blueGun : this.redGun;
        const excludeIds = new Set(this.pendingCardDraft.cards.map(c => c.id));
        const mutator = this.getEffectiveMutator();
        let fresh = drawRandomCards(3, [...targetGun.cards, ...excludeIds], this.rng, mutator);
        if (fresh.length < 3) {
            fresh = drawRandomCards(3, targetGun.cards, this.rng, mutator);
        }
        this.pendingCardDraft = {
            ...this.pendingCardDraft,
            cards: fresh,
            rerollsLeft: this.draftRerollsLeft
        };
        this.emit({ type: 'SFX', name: 'CARD_PICK' });
        this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
        return true;
    }

    pickDraftCard(index) {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        const card = this.pendingCardDraft.cards[index];
        if (!card) return false;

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
        this.startNextRound(synergyUnlocked ? `${synPrefix}${cardTitle}!` : `${cardTitle}${activeSuffix}`);
        return true;
    }

    startNextRound(extraSubtitle = null) {
        this.currentRound++;
        this.roundElapsedMs = 0;
        this.suddenDeathAnnounced = false;
        this.suddenDeathWarningEmitted = false;
        this.shotBufferMs = { blue: 0, red: 0 };
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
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
        this.blueGun.resetState(this.simTimeMs, { mutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator, rng: this.rng });
        this.gameState = 'PLAYING';
        this.stateBeforeMenu = 'PLAYING';
        this.emit({ type: 'CLEAR_KILL_FOCUS' });
        this.emit({ type: 'RESET_VISUALS', arena: effectiveArena });
        this.emit({ type: 'HUD_DIRTY' });
        const rouletteTag = this.getBaseMutator() === 'CHAOS_ROULETTE' && MUTATORS[mutator]
            ? ` • ${localizeMutator(MUTATORS[mutator], this.lang).label}`
            : '';
        const defaultSub = `${localizeWeaponName(this.blueGun.weapon, this.lang)} vs ${localizeWeaponName(this.redGun.weapon, this.lang)}${rouletteTag}`;
        this.emit({
            type: 'BANNER',
            title: this.getRoundStageTitle(true),
            subtitle: extraSubtitle || defaultSub,
            color: this.isBossEncounter() ? '#f43f5e' : '#f8fafc',
            duration: 1200
        });
        if (this.isBossEncounter()) {
            this.emit({ type: 'SFX', name: 'BOSS_INTRO' });
        }
    }

    finishMatch() {
        if (this.config.mode === 'TRAINING') return;
        this.gameState = 'GAMEOVER';
        const isSurvival = this.config.mode === 'SURVIVAL';
        const winScore = this.getEffectiveWinScore();
        const blueWon = isSurvival ? this.survivalWave >= 5 : this.blueScore >= winScore;

        this.careerStats.matches++;
        if (isSurvival) {
            this.careerStats.bestSurvivalWave = Math.max(this.careerStats.bestSurvivalWave || 0, this.survivalWave);
        } else if (this.config.mode !== 'PVP' && this.config.mode !== 'P2P') {
            if (blueWon) {
                this.careerStats.aiWins++;
                this.careerStats.currentAiStreak++;
                this.careerStats.bestAiStreak = Math.max(this.careerStats.bestAiStreak, this.careerStats.currentAiStreak);
            } else {
                this.careerStats.currentAiStreak = 0;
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
            if (trial && !this.careerStats.completedTrials.includes(trial.trial)) {
                this.careerStats.completedTrials.push(trial.trial);
                this.careerStats.completedTrials.sort((a, b) => a - b);
            }
            if (this.trialIndex < TRIAL_STAGES.length - 1) {
                trialHasNext = true;
            } else {
                completedAllTrials = true;
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        let dailyHasNext = false;
        let completedDaily = false;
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
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        let bossRushHasNext = false;
        let bossRushWonTournament = false;
        if (this.config.mode === 'BOSS_RUSH' && blueWon) {
            if (this.bossRushIndex < BOSS_RUSH_STAGES.length - 1) {
                bossRushHasNext = true;
            } else {
                bossRushWonTournament = true;
                this.careerStats.bossRushClears = (this.careerStats.bossRushClears || 0) + 1;
            }
            this.emit({ type: 'SFX', name: 'TRIAL_CLEAR' });
        }

        const stateForAch = { careerStats: this.careerStats, achievements: this.achievements };
        const newlyUnlocked = evaluateMatchAchievements(stateForAch, {
            mode: this.config.mode,
            blueWon: isSurvival ? false : blueWon,
            redScore: this.redScore,
            winScore,
            bulletParries: this.matchStats.bulletParries,
            ricochetKillByBlue: this.matchStats.ricochetKillByBlue,
            heavyArsenalRoundWinByBlue: this.matchStats.heavyArsenalRoundWinByBlue,
            barrelKillByBlue: this.matchStats.barrelKillByBlue,
            ruleMode: this.config.ruleMode,
            arcadeWonTournament,
            survivalWave: isSurvival ? this.survivalWave : 0,
            blueCardsCount: this.blueGun.cards.length,
            completedDaily,
            bossRushWonTournament
        });
        this.achievements = stateForAch.achievements;
        this.onPersist();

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
            shieldsBroken: { ...this.matchStats.shieldsBroken },
            cratesDestroyed: this.matchStats.cratesDestroyed,
            selfHits: { ...this.matchStats.selfHits },
            barrelDetonations: this.matchStats.barrelDetonations
        };
        const accolades = this.computeMatchAccolades(blueWon);

        this.lastMatchSummary = {
            blueWon,
            blueScore: this.blueScore,
            redScore: this.redScore,
            mode: this.config.mode,
            survivalWave: this.survivalWave,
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
            bossRushIndex: this.bossRushIndex,
            bossRushHasNext,
            bossRushWonTournament,
            newlyUnlocked,
            matchStats: statsSnapshot,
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
        this.restartMatch(true);
        return true;
    }

    advanceArcadeStage() {
        if (this.config.mode !== 'ARCADE') return false;
        if (this.arcadeStageIndex < ARCADE_STAGES.length - 1) {
            this.arcadeStageIndex++;
            this.restartMatch(true, { keepArcadeStage: true, arcadeStageIndex: this.arcadeStageIndex });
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

    advanceDailyStage() {
        if (this.config.mode !== 'DAILY') return false;
        if (this.dailyStageIndex < this.dailyStages.length - 1) {
            this.dailyStageIndex++;
            this.restartMatch(true, {
                keepDailyStage: true,
                dailyStageIndex: this.dailyStageIndex,
                dailyDateKey: this.dailyDateKey,
                keepStageCards: true
            });
            return true;
        }
        return false;
    }

    advanceBossRushStage() {
        if (this.config.mode !== 'BOSS_RUSH') return false;
        if (this.bossRushIndex < BOSS_RUSH_STAGES.length - 1) {
            this.bossRushIndex++;
            this.restartMatch(true, {
                keepBossRushStage: true,
                bossRushIndex: this.bossRushIndex,
                keepStageCards: true
            });
            return true;
        }
        return false;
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
        this.blueGun.hasShield = false;
        this.blueGun.ammo = this.blueGun.getEffectiveMaxAmmo(this.getEffectiveMutator());
        this.emit({ type: 'HUD_DIRTY' });
        return true;
    }

    toggleTrainingDummyAi(forceState = null) {
        const en = this.lang === 'en';
        this.trainingDummyActive = forceState === null ? !this.trainingDummyActive : Boolean(forceState);
        this.emit({
            type: 'CALLOUT',
            x: this.redGun.x + this.redGun.w / 2,
            y: this.redGun.y - 24,
            text: this.trainingDummyActive
                ? (en ? 'BOT FIRE: ON' : 'BOT ATIŞ: AÇIK')
                : (en ? 'BOT FIRE: OFF' : 'BOT ATIŞ: PASİF'),
            color: this.trainingDummyActive ? '#f43f5e' : '#94a3b8',
            scale: 0.95
        });
        this.emit({ type: 'HUD_DIRTY' });
        return this.trainingDummyActive;
    }

    reviveSurvivalFromPortal() {
        if (this.config.mode !== 'SURVIVAL' || this.gameState !== 'GAMEOVER') return false;
        if (this.survivalLives > 0) return false;
        this.survivalLives = 1;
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
            hasShield: g.hasShield,
            laserTimer: g.laserTimer,
            overchargeTimer: g.overchargeTimer,
            giantAmmoTimer: g.giantAmmoTimer,
            speedBoostTimer: g.speedBoostTimer,
            empSlowTimer: g.empSlowTimer,
            slideKick: g.slideKick,
            scaleX: g.scaleX,
            scaleY: g.scaleY,
            isBoss: g.isBoss,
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
            arcadeStageIndex: this.arcadeStageIndex,
            trialIndex: this.trialIndex,
            roundElapsedMs: this.roundElapsedMs,
            simTimeMs: this.simTimeMs,
            parryCombo: this.parryCombo,
            fastReloadHintsRemaining: this.fastReloadHintsRemaining,
            arena: this.getEffectiveArena(),
            mutator: this.getEffectiveMutator(),
            currentRoundMutator: this.currentRoundMutator,
            winScore: this.getEffectiveWinScore(),
            isBoss: this.isBossEncounter(),
            sessionSetScore: { ...this.sessionSetScore },
            bounds: this.getArenaBounds(),
            blueGun: serializeGun(this.blueGun),
            redGun: serializeGun(this.redGun),
            bullets: this.bullets.map(b => ({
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
                empRadius: b.empRadius,
                scaleFactor: b.scaleFactor,
                hasReversed: b.hasReversed,
                bouncedCount: b.bouncedCount,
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
                color: o.color,
                pairIndex: o.pairIndex,
                moveAxis: o.moveAxis
            })),
            arenaZones: this.arenaZones.map(z => ({ ...z })),
            supplyCrates: this.supplyCrates.map(c => ({
                x: c.x,
                y: c.y,
                w: c.w,
                h: c.h,
                type: c.type
            }))
        };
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
            gun.vx = src.vx;
            gun.vy = src.vy;
            gun.facing = src.facing;
            gun.alive = src.alive;
            gun.ammo = src.ammo;
            gun.isReloading = src.isReloading;
            gun.reloadStart = src.reloadStart;
            gun.spawnProtectTimer = src.spawnProtectTimer;
            gun.hasShield = src.hasShield;
            gun.laserTimer = src.laserTimer;
            gun.overchargeTimer = src.overchargeTimer;
            gun.giantAmmoTimer = src.giantAmmoTimer;
            gun.speedBoostTimer = src.speedBoostTimer;
            gun.empSlowTimer = src.empSlowTimer;
            gun.slideKick = src.slideKick;
            gun.scaleX = src.scaleX;
            gun.scaleY = src.scaleY;
            gun.isBoss = Boolean(src.isBoss);
            if (src.weaponId && WEAPONS[src.weaponId]) gun.weapon = WEAPONS[src.weaponId];
            if (Array.isArray(src.cards) && src.cards.join(',') !== gun.cards.join(',')) {
                gun.setCards(src.cards);
            }
        };

        this.gameState = snap.gameState;
        this.blueScore = snap.blueScore;
        this.redScore = snap.redScore;
        this.currentRound = snap.currentRound;
        this.roundElapsedMs = snap.roundElapsedMs;
        this.simTimeMs = snap.simTimeMs;
        this.parryCombo = snap.parryCombo || 0;
        if (snap.arena && ARENAS[snap.arena]) this.config.arena = snap.arena;
        if (snap.mutator && MUTATORS[snap.mutator]) this.config.mutator = snap.mutator;
        if (typeof snap.winScore === 'number') this.config.winScore = snap.winScore;
        if (snap.currentRoundMutator !== undefined) this.currentRoundMutator = snap.currentRoundMutator;
        if (snap.sessionSetScore) this.sessionSetScore = { ...snap.sessionSetScore };
        applyGun(this.blueGun, snap.blueGun);
        applyGun(this.redGun, snap.redGun);
        this.bullets = (snap.bullets || []).map(b => ({
            ...b,
            weapon: WEAPONS[b.weaponId] || WEAPONS.PISTOL,
            active: true
        }));
        this.arenaObstacles = (snap.arenaObstacles || []).map(o => ({ ...o }));
        if (Array.isArray(snap.arenaZones)) {
            this.arenaZones = snap.arenaZones.map(z => ({ ...z }));
        }
        this.supplyCrates = (snap.supplyCrates || []).map(c => ({ ...c, active: true }));
    }

    applyNetworkSnapshot(snap) {
        this.applyNetworkState(snap, true);
    }

    queueNetworkSnapshot(snap) {
        if (!snap) return;
        const distBlue = snap.blueGun ? Math.hypot(snap.blueGun.x - this.blueGun.x, snap.blueGun.y - this.blueGun.y) : 0;
        const distRed = snap.redGun ? Math.hypot(snap.redGun.x - this.redGun.x, snap.redGun.y - this.redGun.y) : 0;

        const forceSnap = !this.netTargetSnapshot
            || snap.currentRound !== this.currentRound
            || (!this.blueGun.alive && snap.blueGun && snap.blueGun.alive)
            || (!this.redGun.alive && snap.redGun && snap.redGun.alive)
            || distBlue > 160
            || distRed > 160;

        this.netTargetSnapshot = snap;
        this.applyNetworkState(snap, forceSnap);
    }

    interpolateNetworkState(alpha = 0.3) {
        const snap = this.netTargetSnapshot;
        if (!snap) return;
        const blend = clampValue(alpha, 0.05, 1.0);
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
    }

    updateObstacles(dt, bounds) {
        for (let i = 0; i < this.arenaObstacles.length; i++) {
            const obs = this.arenaObstacles[i];
            if (obs.moveAxis === 'y' && obs.moveAmp) {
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
            if (this.parryComboTimerMs <= 0) this.parryCombo = 0;
        }

        if (this.gameState === 'PLAYING' && this.config.mode !== 'TRAINING') {
            this.roundElapsedMs += rawDeltaMs * this.timeScale;
            if (this.config.mode === 'DAILY') {
                this.dailyTotalElapsedMs += rawDeltaMs * this.timeScale;
            }
            const sdStart = this.getEffectiveMutator() === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
            if (!this.suddenDeathWarningEmitted && this.roundElapsedMs >= sdStart - 2000 && this.roundElapsedMs < sdStart) {
                this.suddenDeathWarningEmitted = true;
                this.emit({ type: 'SD_WARNING', remainingMs: Math.max(0, sdStart - this.roundElapsedMs) });
            }
            if (!this.suddenDeathAnnounced && this.roundElapsedMs >= sdStart) {
                const en = this.lang === 'en';
                this.suddenDeathAnnounced = true;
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
            this.drainShotBuffers();
        }

        const bounds = this.getArenaBounds();
        const gravity = this.getArenaGravity();

        this.updateObstacles(dt, bounds);
        this.updateGun(this.blueGun, dt, bounds, gravity);
        this.updateGun(this.redGun, dt, bounds, gravity);

        if (this.gameState === 'PLAYING') {
            const aiActive = this.config.mode !== 'PVP' && this.config.mode !== 'P2P' && (this.config.mode !== 'TRAINING' || this.trainingDummyActive);
            if (aiActive) {
                const effectiveMutator = this.getEffectiveMutator();
                const personality = inferAiPersonality({
                    arena: this.getEffectiveArena(),
                    mutatorId: effectiveMutator,
                    weaponId: this.redGun.weapon.id,
                    blueScore: this.blueScore,
                    redScore: this.redScore
                });
                const shouldAiShoot = decideAiAction({
                    gun: this.redGun,
                    target: this.blueGun,
                    bullets: this.bullets,
                    supplyCrates: this.supplyCrates,
                    arenaObstacles: this.arenaObstacles,
                    bounds,
                    gravity,
                    simTimeMs: this.simTimeMs,
                    difficulty: this.getEffectiveDifficulty(),
                    mutatorId: effectiveMutator,
                    roundElapsedMs: this.roundElapsedMs,
                    personality,
                    rng: this.rng
                });
                if (shouldAiShoot) this.shootGun(false);
            }

            this.shotBufferMs.blue = Math.max(0, this.shotBufferMs.blue - rawDeltaMs);
            this.shotBufferMs.red = Math.max(0, this.shotBufferMs.red - rawDeltaMs);

            this.crateSpawnTimer -= dt;
            if (this.crateSpawnTimer <= 0 && this.supplyCrates.length < 1) {
                this.supplyCrates.push(new SupplyCrate(bounds, this.rng));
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

        for (let i = 0; i < this.bullets.length; i++) {
            const b = this.bullets[i];
            const targetGun = b.isBlue ? this.redGun : this.blueGun;
            const wallEvs = b.update(dt, bounds, targetGun);
            for (let e = 0; e < wallEvs.length; e++) {
                const ev = wallEvs[e];
                if (ev.type === 'BOOMERANG') {
                    this.emit({ type: 'SFX', name: 'FAST_RELOAD' });
                    this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 10, color: '#c084fc', speed: 5.2 });
                    this.emit({ type: 'CALLOUT', x: ev.x, y: ev.y - 14, text: this.lang === 'en' ? 'BOOMERANG!' : 'BUMERANG!', color: '#c084fc', scale: 0.88 });
                } else if (ev.type === 'RICOCHET') {
                    this.emit({ type: 'SFX', name: 'RICOCHET' });
                    this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 8, color: '#fde047', speed: 5 });
                    if (b.pinballBounceShockwave) {
                        this.emit({ type: 'SHOCKWAVE', x: ev.x, y: ev.y, radius: 42, color: '#fb923c' });
                    }
                    if (!ev.silentBanner) {
                        this.emit({ type: 'CALLOUT', x: ev.x, y: ev.y - 12, text: this.lang === 'en' ? 'RICOCHET!' : 'SEKME!', color: '#fde047', scale: 0.8 });
                    }
                    if (b.empRadius > 0) this.triggerEmpPulse(ev.x, ev.y, b.empRadius, b.isBlue);
                } else {
                    if (b.blastRadius > 0) {
                        this.triggerBlastWave(ev.x, ev.y, b.blastRadius, b.isBlue, b.weapon.id, b.bouncedCount > 0);
                    } else {
                        this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 4, color: '#94a3b8', speed: 3 });
                    }
                    if (b.empRadius > 0) {
                        this.triggerEmpPulse(ev.x, ev.y, b.empRadius, b.isBlue);
                    }
                }
            }
        }
        this.bullets = this.bullets.filter(b => b.active);

        if (this.gameState === 'PLAYING') {
            this.checkCollisions();
        }
    }
}
