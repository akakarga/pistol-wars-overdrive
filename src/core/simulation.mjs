import {
    ARCADE_STAGES,
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    CRATE_POWER_WEAPONS,
    DEFAULT_CONFIG,
    MUTATORS,
    OVERDRIVE_CARDS,
    SUDDEN_DEATH_MAX_INSET,
    SUDDEN_DEATH_RAMP_MS,
    SUDDEN_DEATH_START_MS,
    SURVIVAL_ARENAS,
    WEAPONS,
    WEAPON_KEYS,
    WORLD_W
} from './constants.mjs';
import { clampValue, raycastArena, segmentDistSq, segmentHitsRect } from './geometry.mjs';
import { Bullet, Gun, SupplyCrate, createArenaLayout } from './entities.mjs';
import { decideAiAction, drawRandomCards, pickAiCard } from './ai.mjs';
import { evaluateMatchAchievements } from './persistence.mjs';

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
            bestSurvivalWave: 0
        };
        this.achievements = options.achievements || [];
        this.config = { ...DEFAULT_CONFIG, ...(options.config || {}) };

        this.gameState = 'READY';
        this.stateBeforeMenu = 'READY';
        this.arcadeStageIndex = 0;
        this.survivalWave = 1;
        this.survivalLives = 3;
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
        this.events = [];

        this.crateSpawnTimer = 280;
        this.roundEndCountdownMs = 0;
        this.roundElapsedMs = 0;
        this.simTimeMs = 0;
        this.suddenDeathAnnounced = false;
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
            ricochetKillByBlue: false,
            heavyArsenalRoundWinByBlue: false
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

    getEffectiveArena() {
        if (this.config.mode === 'ARCADE') {
            return ARCADE_STAGES[this.arcadeStageIndex]?.arena || 'CYBER';
        }
        if (this.config.mode === 'SURVIVAL') {
            return SURVIVAL_ARENAS[Math.floor((this.survivalWave - 1) / 2) % SURVIVAL_ARENAS.length];
        }
        return this.config.arena;
    }

    getEffectiveWinScore() {
        if (this.config.mode === 'ARCADE') {
            return ARCADE_STAGES[this.arcadeStageIndex]?.winScore || 3;
        }
        if (this.config.mode === 'SURVIVAL') {
            return 999;
        }
        return this.config.winScore;
    }

    getEffectiveDifficulty() {
        if (this.config.mode === 'ARCADE') {
            return ARCADE_STAGES[this.arcadeStageIndex]?.difficulty || 'SMART';
        }
        if (this.config.mode === 'SURVIVAL') {
            if (this.survivalWave % 5 === 0) return 'BOSS';
            if (this.survivalWave <= 2) return 'ROOKIE';
            if (this.survivalWave <= 4) return 'SMART';
            return 'GOD';
        }
        return this.config.aiDifficulty;
    }

    getEffectiveWeaponMode() {
        if (this.config.mode === 'ARCADE') {
            return ARCADE_STAGES[this.arcadeStageIndex]?.weaponMode || 'DYNAMIC';
        }
        if (this.config.mode === 'SURVIVAL') {
            return this.survivalWave % 5 === 0 ? 'BOSS_ARSENAL' : this.config.weaponMode;
        }
        return this.config.weaponMode;
    }

    isBossEncounter() {
        if (this.config.mode === 'ARCADE') {
            return Boolean(ARCADE_STAGES[this.arcadeStageIndex]?.isBoss);
        }
        if (this.config.mode === 'SURVIVAL') {
            return this.survivalWave % 5 === 0;
        }
        return false;
    }

    applySurvivalWaveEnemySetup() {
        const isBoss = this.survivalWave % 5 === 0;
        this.redGun.isBoss = isBoss;
        const cardPool = ['TURBO_CHAMBER', 'RICOCHET_PLUS', 'HEAVY_CALIBER', 'OPTIC_LOCK', 'FEATHER_FRAME'];
        const cardCount = Math.min(4, Math.floor((this.survivalWave - 1) / 2));
        const enemyCards = [];
        for (let i = 0; i < cardCount; i++) {
            const candidate = cardPool[(this.survivalWave + i) % cardPool.length];
            if (!enemyCards.includes(candidate)) enemyCards.push(candidate);
        }
        if (isBoss && !enemyCards.includes('OPTIC_LOCK')) enemyCards.push('OPTIC_LOCK');
        this.redGun.setCards(enemyCards);
    }

    getArenaGravity() {
        let g = this.getEffectiveArena() === 'ORBITAL' ? 0.13 : 0.21;
        if (this.config.mutator === 'LOW_GRAV') g *= 0.62;
        return g;
    }

    getArenaBounds() {
        const startMs = this.config.mutator === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
        const rampMs = this.config.mutator === 'FAST_SUDDEN' ? 9000 : SUDDEN_DEATH_RAMP_MS;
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
        const mutator = this.config.mutator;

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
        } else {
            this.blueGun.assignWeapon(weaponMode, mutator);
            this.redGun.assignWeapon(weaponMode, mutator);
        }
    }

    restartMatch(startImmediately = true, options = {}) {
        const keepArcadeStage = Boolean(options.keepArcadeStage);
        if (this.config.mode !== 'ARCADE' || !keepArcadeStage) {
            this.arcadeStageIndex = options.arcadeStageIndex ?? 0;
        }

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
        this.hitStopTimer = 0;
        this.slowMoTimer = 0;
        this.timeScale = 1.0;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.matchStats = this.createEmptyMatchStats();
        this.lastMatchSummary = null;

        this.bullets = [];
        this.supplyCrates = [];
        this.crateSpawnTimer = 280;
        this.arenaObstacles = createArenaLayout(this.getEffectiveArena());

        this.blueGun.setCards([]);
        this.blueGun.isBoss = false;

        if (this.config.mode === 'ARCADE') {
            const stage = ARCADE_STAGES[this.arcadeStageIndex] || ARCADE_STAGES[0];
            this.redGun.isBoss = Boolean(stage.isBoss);
            const enemyCards = (stage.enemyCards || []).map(id =>
                (this.config.mutator === 'ONE_CHAMBER' && id === 'DRUM_MAG') ? 'TURBO_CHAMBER' : id
            );
            this.redGun.setCards(enemyCards);
        } else if (this.config.mode === 'SURVIVAL') {
            this.applySurvivalWaveEnemySetup();
        } else {
            this.redGun.isBoss = false;
            this.redGun.setCards([]);
        }

        this.assignRoundWeapons();
        this.blueGun.resetState(this.simTimeMs, { mutator: this.config.mutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator: this.config.mutator, rng: this.rng });

        this.emit({ type: 'RESET_VISUALS', arena: this.getEffectiveArena() });
        this.emit({ type: 'HUD_DIRTY' });

        const stage = this.config.mode === 'ARCADE' ? ARCADE_STAGES[this.arcadeStageIndex] : null;
        const roundTitle = stage
            ? stage.title
            : (this.config.mode === 'SURVIVAL' ? `DALGA ${this.survivalWave} • HAYATTA KALMA` : 'RAUND 1');

        if (startImmediately) {
            this.gameState = 'PLAYING';
            this.stateBeforeMenu = 'PLAYING';
            this.emit({
                type: 'BANNER',
                title: roundTitle,
                subtitle: `${this.blueGun.weapon.name} vs ${this.redGun.weapon.name}`,
                color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
                duration: 1500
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
                subtitle: 'BAŞLAMAK İÇİN TIKLA VEYA ATEŞ TUŞUNA BAS',
                color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
                duration: null
            });
        }
    }

    startFromReady() {
        if (this.gameState !== 'READY') return false;
        this.gameState = 'PLAYING';
        this.stateBeforeMenu = 'PLAYING';
        const stage = this.config.mode === 'ARCADE' ? ARCADE_STAGES[this.arcadeStageIndex] : null;
        const title = stage
            ? stage.title
            : (this.config.mode === 'SURVIVAL' ? `DALGA ${this.survivalWave}` : `RAUND ${this.currentRound}`);
        this.emit({
            type: 'BANNER',
            title,
            subtitle: `${this.blueGun.weapon.name} vs ${this.redGun.weapon.name}`,
            color: this.isBossEncounter() ? '#f43f5e' : '#38bdf8',
            duration: 1300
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

    shootGun(isBlue) {
        if (this.gameState !== 'PLAYING') return false;
        const gun = isBlue ? this.blueGun : this.redGun;
        if (!gun.canShoot(this.simTimeMs, this.config.mutator)) return false;

        if (gun.isReloading) {
            gun.isReloading = false;
            gun.ammo = gun.getEffectiveMaxAmmo(this.config.mutator);
            this.emit({ type: 'SFX', name: 'FAST_RELOAD' });
            this.emit({
                type: 'CALLOUT',
                x: gun.x + gun.w / 2,
                y: gun.y - 22,
                text: 'HIZLI DOLUM!',
                color: '#10b981',
                scale: 0.92
            });
        }

        gun.lastShotTime = this.simTimeMs;
        this.matchStats.shotsFired[isBlue ? 'blue' : 'red']++;

        const effectiveMaxAmmo = gun.getEffectiveMaxAmmo(this.config.mutator);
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
        const chaosBonus = this.config.mutator === 'CHAOS_BOUNCE' ? 2 : 0;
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
                    hasHeavyAdvantage: Boolean(gun.mods.bulletSizeMult > 1.15 || gun.giantAmmoTimer > 0)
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
                vy: -3.5 - this.rng() * 2.2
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
                text: 'KRİTİK MERMİ!',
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
            if (this.simTimeMs - gun.reloadStart >= gun.getEffectiveReloadTime(this.config.mutator)) {
                gun.isReloading = false;
                gun.ammo = gun.getEffectiveMaxAmmo(this.config.mutator);
                this.emit({ type: 'SFX', name: 'RELOAD_READY' });
                this.emit({
                    type: 'CALLOUT',
                    x: gun.x + gun.w / 2,
                    y: gun.y - 16,
                    text: 'ŞARJÖR DOLU',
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

        if (crate.type === 'SHIELD') {
            gun.hasShield = true;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: '+ENERJİ KALKANI', color: '#38bdf8', scale: 1.05 });
        } else if (crate.type === 'LASER') {
            gun.laserTimer = 420;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: '+LAZER NİŞANGAH', color: '#10b981', scale: 1.05 });
        } else if (crate.type === 'OVERCHARGE') {
            gun.overchargeTimer = 260;
            gun.isReloading = false;
            gun.ammo = gun.getEffectiveMaxAmmo(this.config.mutator);
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: '+SERİ ATIŞ', color: '#f43f5e', scale: 1.05 });
        } else if (crate.type === 'GIANT_AMMO') {
            gun.giantAmmoTimer = 360;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: '+DEV MERMİ', color: '#f59e0b', scale: 1.05 });
        } else if (crate.type === 'SPEED_BOOST') {
            gun.speedBoostTimer = 360;
            this.emit({ type: 'CALLOUT', x: gun.x + gun.w / 2, y: gun.y - 24, text: '+TURBO HIZ', color: '#22d3ee', scale: 1.05 });
        } else {
            const chosen = CRATE_POWER_WEAPONS[Math.floor(this.rng() * CRATE_POWER_WEAPONS.length)];
            gun.assignWeapon(chosen, this.config.mutator);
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

    triggerBlastWave(x, y, radius, shooterIsBlue, sourceWeaponId, isRicochet = false, skipDirectTarget = false) {
        this.emit({ type: 'BLAST_DETONATION', x, y, radius });
        this.emit({ type: 'SHOCKWAVE', x, y, radius, color: '#f97316' });
        this.emit({ type: 'SHOCKWAVE', x, y, radius: radius * 0.6, color: '#fef08a' });
        this.emit({ type: 'SPARKS', x, y, count: 24, color: '#f97316', speed: 8.5 });
        this.emit({ type: 'SHAKE', amount: 11 });
        this.emit({ type: 'SFX', name: 'ROCKET_BLAST' });

        // Damage nearby crates
        for (let i = this.arenaObstacles.length - 1; i >= 0; i--) {
            const obs = this.arenaObstacles[i];
            if (obs.type !== 'CRATE') continue;
            const d = Math.hypot((obs.x + obs.w / 2) - x, (obs.y + obs.h / 2) - y);
            if (d <= radius + obs.w * 0.5) {
                this.arenaObstacles.splice(i, 1);
                this.emit({ type: 'SPARKS', x: obs.x + obs.w / 2, y: obs.y + obs.h / 2, count: 12, color: '#f59e0b', speed: 6 });
            }
        }

        // Splash vs enemy (occluded by steel bumpers)
        const enemy = shooterIsBlue ? this.redGun : this.blueGun;
        if (!skipDirectTarget && this.gameState === 'PLAYING' && enemy.alive && enemy.spawnProtectTimer <= 0) {
            const ecx = enemy.x + enemy.w / 2;
            const ecy = enemy.y + enemy.h / 2;
            const dist = Math.hypot(ecx - x, ecy - y);
            if (dist <= radius && !this.isBlastBlockedByBumper(x, y, ecx, ecy)) {
                if (dist <= radius * 0.62) {
                    this.damageOrKillGun(enemy, shooterIsBlue, 'PATLAMA İMHASI!', (ecx >= x ? 1 : -1) * 7, isRicochet, sourceWeaponId);
                } else {
                    const angle = Math.atan2(ecy - y, ecx - x);
                    enemy.vx += Math.cos(angle) * 7.5;
                    enemy.vy += Math.sin(angle) * 7.5 - 3;
                    this.emit({ type: 'CALLOUT', x: ecx, y: enemy.y - 18, text: 'ŞOK DALGASI!', color: '#fb923c', scale: 0.92 });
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
                    this.emit({ type: 'SFX', name: 'SHIELD_BREAK' });
                    this.emit({ type: 'CALLOUT', x: scx, y: self.y - 18, text: 'KENDİ ŞOKUN!', color: '#fb923c', scale: 0.9 });
                    this.emit({ type: 'HUD_DIRTY' });
                }
            }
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

    damageOrKillGun(target, killerIsBlue, calloutText, pushVx, isRicochet, sourceWeaponId) {
        if (this.gameState !== 'PLAYING' || !target.alive || target.spawnProtectTimer > 0) return;

        if (target.hasShield) {
            target.hasShield = false;
            target.vx = pushVx;
            target.vy = -5.0;
            target.spawnProtectTimer = Math.max(target.spawnProtectTimer, 22);
            this.emit({ type: 'SFX', name: 'SHIELD_BREAK' });
            this.triggerHitStop(55);
            this.emit({ type: 'SHAKE', amount: 8 });
            this.emit({ type: 'SHOCKWAVE', x: target.x + target.w / 2, y: target.y + target.h / 2, radius: 75, color: '#38bdf8' });
            this.emit({ type: 'CALLOUT', x: target.x + target.w / 2, y: target.y - 20, text: 'KALKAN KIRILDI!', color: '#38bdf8', scale: 1.05 });
            this.emit({ type: 'HUD_DIRTY' });
            return;
        }

        target.alive = false;
        this.emit({ type: 'SHATTER_GUN', x: target.x + target.w / 2, y: target.y + target.h / 2, color: target.color });
        this.emit({ type: 'SFX', name: 'KILL_EXPLOSION' });
        this.triggerHitStop(95);
        this.triggerSlowMo(0.24, 900);
        this.emit({ type: 'SHAKE', amount: 18 });
        this.emit({ type: 'CHROMATIC_FLASH', amount: 1.0 });
        this.emit({ type: 'KILL_FOCUS', x: target.x + target.w / 2, y: target.y + target.h / 2 });

        if (killerIsBlue) {
            this.blueScore++;
            if (isRicochet) this.matchStats.ricochetKillByBlue = true;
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

                    this.emit({ type: 'SFX', name: 'PARRY', combo: this.parryCombo });
                    this.triggerHitStop(45);
                    this.emit({ type: 'SHAKE', amount: 6 + Math.min(6, this.parryCombo * 2) });
                    this.emit({ type: 'SPARKS', x: clashX, y: clashY, count: 18 + this.parryCombo * 3, color: '#fde047', speed: 7 });
                    this.emit({ type: 'SHOCKWAVE', x: clashX, y: clashY, radius: 58 + this.parryCombo * 12, color: '#fde047' });
                    const label = crushWinner
                        ? 'EZİCİ ÇARPIŞMA!'
                        : (this.parryCombo >= 2 ? `${this.parryCombo}x PARRY SERİSİ!` : 'MERMİ ÇARPIŞMASI!');
                    this.emit({ type: 'CALLOUT', x: clashX, y: clashY - 14, text: label, color: '#fde047', scale: this.parryCombo >= 2 ? 1.15 : 1.0 });

                    if (!b1.active && b1.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b1.empRadius, b1.isBlue);
                    if (!b2.active && b2.empRadius > 0) this.triggerEmpPulse(clashX, clashY, b2.empRadius, b2.isBlue);
                    if (!b1.active && b1.blastRadius > 0) this.triggerBlastWave(clashX, clashY, b1.blastRadius, b1.isBlue, b1.weapon.id, b1.bouncedCount > 0);
                    if (!b2.active && b2.blastRadius > 0) this.triggerBlastWave(clashX, clashY, b2.blastRadius, b2.isBlue, b2.weapon.id, b2.bouncedCount > 0);

                    if (!b1.active) break;
                }
            }
        }

        // 2. Gun vs Supply Crate Touch
        for (let i = 0; i < this.supplyCrates.length; i++) {
            const crate = this.supplyCrates[i];
            if (!crate.active) continue;
            const guns = [this.blueGun, this.redGun];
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
                    b.active = false;

                    const isRicochet = b.bouncedCount > 0;
                    const callout = b.isCrit
                        ? 'KRİTİK İMHA!'
                        : (isRicochet ? 'SEKMELİ İSABET!' : 'TAM İSABET!');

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
                    this.emit({ type: 'CALLOUT', x: tcx, y: target.y - 22, text: 'KIL PAYI!', color: '#e2e8f0', scale: 0.88 });
                }
            }
        }
    }

    handleRoundPointScored(blueWonRound) {
        this.gameState = 'ROUND_OVER';
        this.roundEndCountdownMs = 1150;
        this.onPersist();

        if (this.config.mode === 'SURVIVAL') {
            if (blueWonRound) {
                this.emit({
                    type: 'BANNER',
                    title: `DALGA ${this.survivalWave} TEMİZLENDİ!`,
                    subtitle: `KALAN CAN: ${this.survivalLives}`,
                    color: '#10b981',
                    duration: 1100
                });
            } else {
                this.emit({
                    type: 'BANNER',
                    title: this.survivalLives > 0 ? 'İSABET ALDIN!' : 'SON CAN KAYBEDİLDİ',
                    subtitle: this.survivalLives > 0 ? `KALAN CAN: ${this.survivalLives}` : `${this.survivalWave}. DALGADA DÜŞTÜN`,
                    color: '#f43f5e',
                    duration: 1100
                });
            }
            return;
        }

        const winScore = this.getEffectiveWinScore();
        if (this.blueScore < winScore && this.redScore < winScore) {
            const scorerName = blueWonRound
                ? 'MAVİ NİŞANCI PUAN ALDI'
                : (this.config.mode === 'PVP' ? 'KIRMIZI NİŞANCI PUAN ALDI' : 'YAPAY ZEKA PUAN ALDI');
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
        if (this.config.mode === 'SURVIVAL') {
            if (this.survivalLives <= 0) {
                this.finishMatch();
                return;
            }
            if (this.lastRoundWinner === 'blue') {
                this.survivalWave++;
                this.applySurvivalWaveEnemySetup();
                if (this.config.ruleMode === 'CARDS') {
                    const cards = drawRandomCards(3, this.blueGun.cards, this.rng, this.config.mutator);
                    this.pendingCardDraft = {
                        recipientSide: 'blue',
                        recipientLabel: `DALGA ${this.survivalWave} ÖDÜLÜ`,
                        cards
                    };
                    this.gameState = 'CARD_DRAFT';
                    this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                    return;
                }
                this.startNextRound(`DALGA ${this.survivalWave}`);
                return;
            }
            this.startNextRound(`TEKRAR • KALAN CAN: ${this.survivalLives}`);
            return;
        }

        const winScore = this.getEffectiveWinScore();
        if (this.blueScore >= winScore || this.redScore >= winScore) {
            this.finishMatch();
            return;
        }

        if (this.config.ruleMode === 'CARDS') {
            const loserSide = this.lastRoundWinner === 'blue' ? 'red' : 'blue';
            const recipientGun = loserSide === 'blue' ? this.blueGun : this.redGun;
            const cards = drawRandomCards(3, recipientGun.cards, this.rng, this.config.mutator);

            if (this.config.mode !== 'PVP' && loserSide === 'red') {
                const aiChoice = pickAiCard(cards, recipientGun.cards);
                if (aiChoice) {
                    recipientGun.addCard(aiChoice.id);
                    this.startNextRound(`AI KART SEÇTİ: ${aiChoice.name.toUpperCase()}`);
                    return;
                }
            } else {
                this.pendingCardDraft = {
                    recipientSide: loserSide,
                    recipientLabel: loserSide === 'blue'
                        ? (this.config.mode === 'PVP' ? 'MAVİ NİŞANCI (P1)' : 'SENİN YÜKSELTME KARTIN')
                        : 'KIRMIZI NİŞANCI (P2)',
                    cards
                };
                this.gameState = 'CARD_DRAFT';
                this.emit({ type: 'CARD_DRAFT_OPEN', draft: this.pendingCardDraft });
                return;
            }
        }

        this.startNextRound();
    }

    pickDraftCard(index) {
        if (this.gameState !== 'CARD_DRAFT' || !this.pendingCardDraft) return false;
        const card = this.pendingCardDraft.cards[index];
        if (!card) return false;

        const targetGun = this.pendingCardDraft.recipientSide === 'blue' ? this.blueGun : this.redGun;
        targetGun.addCard(card.id);
        this.pendingCardDraft = null;
        this.emit({ type: 'SFX', name: 'CARD_PICK' });
        this.emit({ type: 'CARD_DRAFT_CLOSE' });
        this.startNextRound(`${card.name.toUpperCase()} AKTİF!`);
        return true;
    }

    startNextRound(extraSubtitle = null) {
        this.currentRound++;
        this.roundElapsedMs = 0;
        this.suddenDeathAnnounced = false;
        this.parryCombo = 0;
        this.parryComboTimerMs = 0;
        this.crateSpawnTimer = 280;
        this.hitStopTimer = 0;
        this.slowMoTimer = 0;
        this.timeScale = 1.0;
        this.bullets = [];
        this.supplyCrates = [];
        this.arenaObstacles = createArenaLayout(this.getEffectiveArena());
        this.assignRoundWeapons();
        this.blueGun.resetState(this.simTimeMs, { mutator: this.config.mutator, rng: this.rng });
        this.redGun.resetState(this.simTimeMs, { mutator: this.config.mutator, rng: this.rng });
        this.gameState = 'PLAYING';
        this.stateBeforeMenu = 'PLAYING';
        this.emit({ type: 'CLEAR_KILL_FOCUS' });
        this.emit({ type: 'RESET_VISUALS', arena: this.getEffectiveArena() });
        this.emit({ type: 'HUD_DIRTY' });
        const title = this.config.mode === 'SURVIVAL'
            ? (this.isBossEncounter() ? `BOSS DALGASI • DALGA ${this.survivalWave}` : `DALGA ${this.survivalWave}`)
            : `RAUND ${this.currentRound}`;
        this.emit({
            type: 'BANNER',
            title,
            subtitle: extraSubtitle || `${this.blueGun.weapon.name} vs ${this.redGun.weapon.name}`,
            color: this.isBossEncounter() ? '#f43f5e' : '#f8fafc',
            duration: 1200
        });
        if (this.isBossEncounter()) {
            this.emit({ type: 'SFX', name: 'BOSS_INTRO' });
        }
    }

    finishMatch() {
        this.gameState = 'GAMEOVER';
        const isSurvival = this.config.mode === 'SURVIVAL';
        const winScore = this.getEffectiveWinScore();
        const blueWon = isSurvival ? this.survivalWave >= 5 : this.blueScore >= winScore;

        this.careerStats.matches++;
        if (isSurvival) {
            this.careerStats.bestSurvivalWave = Math.max(this.careerStats.bestSurvivalWave || 0, this.survivalWave);
        } else if (this.config.mode !== 'PVP') {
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

        const stateForAch = { careerStats: this.careerStats, achievements: this.achievements };
        const newlyUnlocked = evaluateMatchAchievements(stateForAch, {
            mode: this.config.mode,
            blueWon: isSurvival ? false : blueWon,
            redScore: this.redScore,
            winScore,
            bulletParries: this.matchStats.bulletParries,
            ricochetKillByBlue: this.matchStats.ricochetKillByBlue,
            heavyArsenalRoundWinByBlue: this.matchStats.heavyArsenalRoundWinByBlue,
            ruleMode: this.config.ruleMode,
            arcadeWonTournament,
            survivalWave: isSurvival ? this.survivalWave : 0,
            blueCardsCount: this.blueGun.cards.length
        });
        this.achievements = stateForAch.achievements;
        this.onPersist();

        this.lastMatchSummary = {
            blueWon,
            blueScore: this.blueScore,
            redScore: this.redScore,
            mode: this.config.mode,
            survivalWave: this.survivalWave,
            arcadeStageIndex: this.arcadeStageIndex,
            arcadeHasNextStage,
            arcadeWonTournament,
            newlyUnlocked
        };

        this.emit({ type: 'SFX', name: 'MATCH_WIN', blueWon });
        this.emit({ type: 'GAME_OVER', summary: this.lastMatchSummary });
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

        if (this.gameState === 'PLAYING') {
            this.roundElapsedMs += rawDeltaMs * this.timeScale;
            const sdStart = this.config.mutator === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
            if (!this.suddenDeathAnnounced && this.roundElapsedMs >= sdStart) {
                this.suddenDeathAnnounced = true;
                this.emit({ type: 'SHAKE', amount: 6 });
                this.emit({
                    type: 'BANNER',
                    title: 'DARALAN ALAN!',
                    subtitle: 'DUVARLAR KAPANMAYA BAŞLADI',
                    color: '#f43f5e',
                    duration: 1400
                });
            }
        }

        if (this.gameState !== 'PLAYING' && this.gameState !== 'ROUND_OVER') {
            return;
        }

        const bounds = this.getArenaBounds();
        const gravity = this.getArenaGravity();

        this.updateGun(this.blueGun, dt, bounds, gravity);
        this.updateGun(this.redGun, dt, bounds, gravity);

        if (this.gameState === 'PLAYING') {
            if (this.config.mode !== 'PVP') {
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
                    mutatorId: this.config.mutator,
                    roundElapsedMs: this.roundElapsedMs,
                    rng: this.rng
                });
                if (shouldAiShoot) this.shootGun(false);
            }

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
                if (ev.type === 'RICOCHET') {
                    this.emit({ type: 'SFX', name: 'RICOCHET' });
                    this.emit({ type: 'SPARKS', x: ev.x, y: ev.y, count: 8, color: '#fde047', speed: 5 });
                    if (!ev.silentBanner) {
                        this.emit({ type: 'CALLOUT', x: ev.x, y: ev.y - 12, text: 'SEKME!', color: '#fde047', scale: 0.8 });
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
