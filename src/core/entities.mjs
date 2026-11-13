import {
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    CARD_SYNERGIES,
    CRATE_TYPES,
    OVERDRIVE_CARDS,
    WEAPONS,
    WORLD_W
} from './constants.mjs';
import { clampValue } from './geometry.mjs';

export function getActiveSynergies(cardIds) {
    const owned = new Set(cardIds || []);
    return CARD_SYNERGIES.filter(syn => syn.requires.every(req => owned.has(req)));
}

export function createEmptyMods() {
    return {
        bonusBounces: 0,
        bounceSpeedMult: 1,
        bonusBullets: 0,
        spreadAdd: 0,
        reloadMult: 1,
        fireDelayMult: 1,
        bulletSizeMult: 1,
        bulletSpeedMult: 1,
        startShield: false,
        gravityMult: 1,
        cruiseMult: 1,
        permanentLaser: false,
        bonusAmmo: 0,
        pierceCrates: false,
        bonusBlastRadius: 0,
        recoilMult: 1,
        fastReloadThreshold: 0.62,
        homingStrength: 0,
        vampiricShield: false,
        reversalRound: false,
        growthPerFrame: 0,
        pinballBounceShockwave: false,
        fastReloadOvercharge: false,
        activeSynergies: []
    };
}

export function applyCardsToMods(cardIds) {
    const mods = createEmptyMods();
    for (let i = 0; i < cardIds.length; i++) {
        const card = OVERDRIVE_CARDS.find(c => c.id === cardIds[i]);
        if (card && typeof card.apply === 'function') {
            card.apply(mods);
        }
    }
    const synergies = getActiveSynergies(cardIds);
    mods.activeSynergies = synergies.map(s => s.id);
    for (let i = 0; i < synergies.length; i++) {
        const sid = synergies[i].id;
        if (sid === 'SYN_PINBALL') {
            mods.bonusBounces += 1;
            mods.pinballBounceShockwave = true;
        } else if (sid === 'SYN_CARPET_BOMB') {
            mods.bonusBlastRadius += 18;
        } else if (sid === 'SYN_IMMORTAL_DUELIST') {
            mods.fastReloadOvercharge = true;
        } else if (sid === 'SYN_SURGEON_BEAM') {
            mods.bulletSpeedMult *= 1.15;
        }
    }
    return mods;
}

export function createArenaLayout(arenaId) {
    const obstacles = [];

    if (arenaId === 'FOUNDRY') {
        obstacles.push({
            cxFrac: 0.5,
            yFrac: 0.25,
            hFrac: 0.34,
            w: 44,
            h: 0,
            type: 'BUMPER',
            hp: 9999,
            color: '#f97316'
        });
    } else if (arenaId === 'ORBITAL') {
        obstacles.push(
            { cxFrac: 0.5, yFrac: 0.16, w: 36, h: 72, type: 'BUMPER', hp: 9999, color: '#38bdf8' },
            { cxFrac: 0.5, yFrac: 0.65, w: 36, h: 72, type: 'BUMPER', hp: 9999, color: '#38bdf8' }
        );
    } else if (arenaId === 'CANYON') {
        const boxSize = 48;
        for (let i = 0; i < 3; i++) {
            obstacles.push({
                cxFrac: 0.5,
                yFrac: 0.22,
                yOffset: i * (boxSize + 28),
                w: boxSize,
                h: boxSize,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            });
        }
    } else if (arenaId === 'REACTOR') {
        obstacles.push(
            {
                cxFrac: 0.5,
                yFrac: 0.38,
                w: 42,
                h: 112,
                type: 'BUMPER',
                hp: 9999,
                color: '#06b6d4',
                moveAxis: 'y',
                moveAmp: 120,
                moveSpeed: 0.032,
                phase: 0
            },
            {
                cxFrac: 0.36,
                yFrac: 0.24,
                w: 38,
                h: 48,
                type: 'BARREL',
                hp: 1,
                maxHp: 1,
                blastRadius: 122,
                color: '#ef4444'
            },
            {
                cxFrac: 0.64,
                yFrac: 0.64,
                w: 38,
                h: 48,
                type: 'BARREL',
                hp: 1,
                maxHp: 1,
                blastRadius: 122,
                color: '#ef4444'
            }
        );
    } else if (arenaId === 'PORTAL_LAB') {
        obstacles.push(
            {
                cxFrac: 0.5,
                yFrac: 0.14,
                w: 46,
                h: 46,
                type: 'PORTAL',
                pairIndex: 1,
                hp: 9999,
                color: '#22d3ee'
            },
            {
                cxFrac: 0.5,
                yFrac: 0.74,
                w: 46,
                h: 46,
                type: 'PORTAL',
                pairIndex: 0,
                hp: 9999,
                color: '#c084fc'
            },
            {
                cxFrac: 0.40,
                yFrac: 0.44,
                w: 44,
                h: 44,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            },
            {
                cxFrac: 0.60,
                yFrac: 0.44,
                w: 44,
                h: 44,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            }
        );
    } else if (arenaId === 'SLIPSTREAM') {
        obstacles.push(
            {
                cxFrac: 0.5,
                yFrac: 0.42,
                w: 58,
                h: 92,
                type: 'BUMPER',
                hp: 9999,
                color: '#38bdf8',
                moveAxis: 'x',
                moveAmp: 155,
                moveSpeed: 0.026,
                phase: 0
            },
            {
                cxFrac: 0.5,
                yFrac: 0.16,
                w: 38,
                h: 38,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            },
            {
                cxFrac: 0.5,
                yFrac: 0.78,
                w: 38,
                h: 38,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            }
        );
    }

    const arenaSpanY = ARENA_BOTTOM - ARENA_TOP;
    for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        if (typeof obs.hFrac === 'number') obs.h = arenaSpanY * obs.hFrac;
        obs.x = WORLD_W * obs.cxFrac - obs.w / 2;
        obs.y = ARENA_TOP + arenaSpanY * obs.yFrac + (obs.yOffset || 0);
        obs.baseX = obs.x;
        obs.baseY = obs.y;
    }
    return obstacles;
}

export function createArenaZones(arenaId) {
    if (arenaId !== 'SLIPSTREAM') return [];
    const spanY = ARENA_BOTTOM - ARENA_TOP;
    return [
        {
            id: 'UPDRAFT_LEFT',
            kind: 'UPDRAFT',
            x: Math.round(WORLD_W * 0.30 - 44),
            y: ARENA_TOP + 28,
            w: 88,
            h: spanY - 56,
            liftY: -0.105,
            color: '#22d3ee'
        },
        {
            id: 'UPDRAFT_RIGHT',
            kind: 'UPDRAFT',
            x: Math.round(WORLD_W * 0.70 - 44),
            y: ARENA_TOP + 28,
            w: 88,
            h: spanY - 56,
            liftY: -0.105,
            color: '#22d3ee'
        }
    ];
}

export class SupplyCrate {
    constructor(bounds, rng = Math.random) {
        this.w = 38;
        this.h = 38;
        const usableSpan = Math.max(80, (bounds.right - bounds.left) * 0.16);
        const offsetSide = (rng() < 0.5 ? -1 : 1) * (55 + rng() * usableSpan);
        this.x = clampValue(WORLD_W / 2 + offsetSide - this.w / 2, bounds.left + 70, bounds.right - 70 - this.w);
        this.y = ARENA_TOP - 46;
        this.targetY = ARENA_TOP + (ARENA_BOTTOM - ARENA_TOP) * 0.45;
        this.vy = 1.45;
        this.bobPhase = rng() * Math.PI * 2;
        this.active = true;
        this.type = CRATE_TYPES[Math.floor(rng() * CRATE_TYPES.length)];
    }

    update(dt, bounds) {
        this.bobPhase += 0.06 * dt;
        if (this.y < this.targetY) {
            this.y += this.vy * dt;
        } else {
            this.y += Math.sin(this.bobPhase) * 0.45 * dt;
        }
        this.x += Math.cos(this.bobPhase * 0.7) * 0.35 * dt;
        this.x = clampValue(this.x, bounds.left + 12, bounds.right - 12 - this.w);
    }
}

export class Bullet {
    constructor(x, y, vx, vy, isBlue, weapon, options = {}) {
        const sizeMult = options.sizeMult || 1;
        this.x = x;
        this.y = y;
        this.prevX = x;
        this.prevY = y;
        this.justSpawned = false;
        this.vx = vx;
        this.vy = vy;
        this.w = Math.round(weapon.bulletWidth * sizeMult);
        this.h = Math.round(weapon.bulletHeight * sizeMult);
        this.baseW = this.w;
        this.baseH = this.h;
        this.scaleFactor = 1;
        this.isBlue = isBlue;
        this.weapon = weapon;
        this.isCrit = Boolean(options.isCrit);
        this.bouncesLeft = options.bounces !== undefined ? options.bounces : (weapon.bounces || 0);
        this.bounceSpeedMult = options.bounceSpeedMult || 1;
        this.pierceCrates = Boolean(options.pierceCrates || weapon.pierceCrates);
        this.blastRadius = options.blastRadius !== undefined ? options.blastRadius : (weapon.blastRadius || 0);
        this.empRadius = options.empRadius !== undefined ? options.empRadius : (weapon.empRadius || 0);
        this.hasHeavyAdvantage = Boolean(options.hasHeavyAdvantage);
        this.homingStrength = options.homingStrength || 0;
        this.reversalRound = Boolean(options.reversalRound);
        this.hasReversed = false;
        this.growthPerFrame = options.growthPerFrame || 0;
        this.pinballBounceShockwave = Boolean(options.pinballBounceShockwave);
        this.lifeFrames = 0;
        this.portalCooldown = 0;
        this.bouncedCount = 0;
        this.active = true;
        this.nearMissTriggered = false;
        this.hitObstacles = new Set();
        this.trail = [];
    }

    update(dt, bounds, targetGun) {
        const cx = this.x + this.w / 2;
        const cy = this.y + this.h / 2;
        const lastPt = this.trail[this.trail.length - 1];
        if (!lastPt || Math.hypot(cx - lastPt.x, cy - lastPt.y) > 2) {
            this.trail.push({ x: cx, y: cy });
            const maxTrail = this.weapon.id === 'RAILGUN' ? 14 : (this.weapon.id === 'ROCKET' ? 11 : 7);
            if (this.trail.length > maxTrail) this.trail.shift();
        }

        if (this.justSpawned) {
            this.justSpawned = false;
        } else {
            this.prevX = this.x;
            this.prevY = this.y;
        }

        this.portalCooldown = Math.max(0, this.portalCooldown - dt);
        this.lifeFrames += dt;

        // Growth Shot: steadily expand caliber & accelerate over flight time
        if (this.growthPerFrame > 0 && this.scaleFactor < 2.0) {
            const nextScale = Math.min(2.0, this.scaleFactor + this.growthPerFrame * dt);
            if (nextScale > this.scaleFactor) {
                const newW = Math.round(this.baseW * nextScale);
                const newH = Math.round(this.baseH * nextScale);
                this.x -= (newW - this.w) * 0.5;
                this.y -= (newH - this.h) * 0.5;
                this.w = newW;
                this.h = newH;
                this.scaleFactor = nextScale;
                if (this.scaleFactor >= 1.35) this.hasHeavyAdvantage = true;
                const boost = 1 + this.growthPerFrame * 0.35 * dt;
                this.vx = clampValue(this.vx * boost, -42, 42);
                this.vy = clampValue(this.vy * boost, -24, 24);
            }
        }

        // Homing Arc: gentle aerodynamic steering toward target
        if (this.homingStrength > 0 && targetGun && targetGun.alive && this.lifeFrames > 2) {
            const tx = (targetGun.x + targetGun.w / 2) - (this.x + this.w / 2);
            const ty = (targetGun.y + targetGun.h / 2) - (this.y + this.h / 2);
            const spd = Math.hypot(this.vx, this.vy);
            if (spd > 1 && (tx !== 0 || ty !== 0)) {
                const curAng = Math.atan2(this.vy, this.vx);
                const tgtAng = Math.atan2(ty, tx);
                let diff = tgtAng - curAng;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                const maxTurn = this.homingStrength * 0.055 * dt;
                const nextAng = curAng + clampValue(diff, -maxTurn, maxTurn);
                this.vx = Math.cos(nextAng) * spd;
                this.vy = Math.sin(nextAng) * spd;
            }
        }

        this.x += this.vx * dt;
        this.y += this.vy * dt;

        const wallEvents = [];

        // Boomerang Reversal: flip cleanly once at mid-to-long range if shot passes target without hitting
        if (this.reversalRound && !this.hasReversed && this.lifeFrames >= 26 && targetGun && targetGun.alive) {
            const curX = this.x + this.w / 2;
            const tCenterX = targetGun.x + targetGun.w / 2;
            const passedPastTarget = (this.vx > 0 && curX > tCenterX + 40) || (this.vx < 0 && curX < tCenterX - 40);
            if (passedPastTarget) {
                this.hasReversed = true;
                const spd = Math.max(8, Math.hypot(this.vx, this.vy) * 0.92);
                const ang = Math.atan2((targetGun.y + targetGun.h / 2) - (this.y + this.h / 2), tCenterX - curX);
                this.vx = Math.cos(ang) * spd;
                this.vy = Math.sin(ang) * spd;
                this.bouncedCount++;
                wallEvents.push({ type: 'BOOMERANG', x: curX, y: this.y + this.h / 2 });
            }
        }

        if ((this.x <= bounds.left && this.vx < 0) || (this.x + this.w >= bounds.right && this.vx > 0)) {
            if (this.bouncesLeft > 0) {
                this.bouncesLeft--;
                this.bouncedCount++;
                this.vx = clampValue(-this.vx * this.bounceSpeedMult, -44, 44);
                this.x = this.vx > 0 ? bounds.left + 2 : bounds.right - 2 - this.w;
                if (targetGun && targetGun.alive) {
                    const dy = (targetGun.y + targetGun.h / 2) - (this.y + this.h / 2);
                    const dx = Math.abs((targetGun.x + targetGun.w / 2) - (this.x + this.w / 2));
                    this.vy = clampValue((dy / Math.max(60, dx)) * Math.abs(this.vx), -9.5, 9.5);
                }
                wallEvents.push({ type: 'RICOCHET', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            } else {
                this.active = false;
                wallEvents.push({ type: 'WALL_HIT', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            }
        }

        if ((this.y <= bounds.top && this.vy < 0) || (this.y + this.h >= bounds.bottom && this.vy > 0)) {
            if (this.bouncesLeft > 0) {
                this.bouncesLeft--;
                this.bouncedCount++;
                if (this.vy < 0) {
                    this.y = bounds.top + 2;
                    this.vy = clampValue(Math.abs(this.vy) * this.bounceSpeedMult, 1, 24);
                } else {
                    this.y = bounds.bottom - 2 - this.h;
                    this.vy = -clampValue(Math.abs(this.vy) * this.bounceSpeedMult, 1, 24);
                }
                wallEvents.push({ type: 'RICOCHET', x: this.x + this.w / 2, y: this.y + this.h / 2, silentBanner: true });
            } else {
                this.active = false;
                wallEvents.push({ type: 'WALL_HIT', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            }
        }

        return wallEvents;
    }
}

export class Gun {
    constructor(isBlue) {
        this.isBlue = isBlue;
        this.w = 56;
        this.h = 28;
        this.weapon = WEAPONS.PISTOL;
        this.color = isBlue ? '#38bdf8' : '#f43f5e';
        this.cards = [];
        this.mods = createEmptyMods();
        this.isBoss = false;
        this.resetState(0);
    }

    setCards(cardIds) {
        this.cards = [...cardIds];
        this.mods = applyCardsToMods(this.cards);
    }

    addCard(cardId) {
        this.cards.push(cardId);
        this.mods = applyCardsToMods(this.cards);
    }

    getEffectiveMaxAmmo(mutatorId = 'NONE') {
        if (mutatorId === 'ONE_CHAMBER') return 1;
        return Math.max(1, this.weapon.maxAmmo + this.mods.bonusAmmo);
    }

    getEffectiveReloadTime(mutatorId = 'NONE') {
        const base = mutatorId === 'ONE_CHAMBER' ? 620 : this.weapon.reloadTime;
        const bossMult = this.isBoss ? 0.78 : 1;
        return Math.max(360, Math.round(base * this.mods.reloadMult * bossMult));
    }

    getEffectiveFireDelay(mutatorId = 'NONE') {
        const base = this.weapon.fireDelay * this.mods.fireDelayMult * (this.isBoss ? 0.84 : 1);
        const overMult = this.overchargeTimer > 0 ? 0.55 : 1;
        const speedMult = this.speedBoostTimer > 0 ? 0.8 : 1;
        const empMult = this.empSlowTimer > 0 ? 1.45 : 1;
        return Math.max(60, Math.round(base * overMult * speedMult * empMult));
    }

    assignWeapon(weaponKey, mutatorId = 'NONE') {
        this.weapon = WEAPONS[weaponKey] || WEAPONS.PISTOL;
        this.ammo = this.getEffectiveMaxAmmo(mutatorId);
        this.isReloading = false;
        this.reloadStart = 0;
        this.burstShotsRemaining = 0;
        this.burstTimerMs = 0;
        this.pendingBurstCrit = false;
    }

    resetState(simTimeMs, options = {}) {
        const rng = options.rng || Math.random;
        const margin = 88;
        const blueSpan = Math.max(80, WORLD_W * 0.28 - margin);
        if (this.isBlue) {
            this.x = ARENA_LEFT + margin + rng() * blueSpan;
            this.facing = 1;
        } else {
            this.x = ARENA_RIGHT - margin - this.w - rng() * blueSpan;
            this.facing = -1;
        }
        this.y = ARENA_TOP + 32 + rng() * ((ARENA_BOTTOM - ARENA_TOP) * 0.44);
        this.vy = 0;
        this.vx = this.facing * this.weapon.cruiseVx * this.mods.cruiseMult;

        this.ammo = this.getEffectiveMaxAmmo(options.mutator || 'NONE');
        this.isReloading = false;
        this.reloadStart = 0;
        this.burstShotsRemaining = 0;
        this.burstTimerMs = 0;
        this.pendingBurstCrit = false;

        this.angle = 0;
        this.angularVel = 0;
        this.slideKick = 0;
        this.scaleX = 1;
        this.scaleY = 1;

        this.hasShield = Boolean(this.mods.startShield || this.isBoss);
        this.laserTimer = 0;
        this.overchargeTimer = 0;
        this.giantAmmoTimer = 0;
        this.speedBoostTimer = 0;
        this.empSlowTimer = 0;
        this.spawnProtectTimer = 45;

        // Ready to fire immediately upon entering PLAYING (no artificial first-shot delay)
        this.lastShotTime = simTimeMs - 5000;
        this.alive = true;
    }

    getBarrelPose() {
        const cx = this.x + this.w / 2;
        const cy = this.y + this.h / 2;
        const cosA = Math.cos(this.angle);
        const sinA = Math.sin(this.angle);
        const lx = this.w / 2 + 16;
        const ly = -4;
        const tipX = cx + this.facing * this.scaleX * (lx * cosA - ly * sinA);
        const tipY = cy + this.scaleY * (lx * sinA + ly * cosA);
        const dirX = this.facing * cosA;
        const dirY = sinA;
        const fireAngle = Math.atan2(dirY, dirX);
        return { cx, cy, tipX, tipY, dirX, dirY, fireAngle };
    }

    canShoot(simTimeMs, mutatorId = 'NONE') {
        if (!this.alive) return false;
        if (this.burstShotsRemaining > 0) return false;
        if (this.isReloading) {
            const reloadProgress = (simTimeMs - this.reloadStart) / this.getEffectiveReloadTime(mutatorId);
            return reloadProgress >= this.mods.fastReloadThreshold;
        }
        return (simTimeMs - this.lastShotTime) >= this.getEffectiveFireDelay(mutatorId);
    }
}
