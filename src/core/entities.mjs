import {
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    CARD_SYNERGIES,
    CRATE_POWER_WEAPONS,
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

export function isGunCritReady(gun, mutatorId = 'NONE') {
    if (!gun || !gun.alive || gun.isReloading) return false;
    if (gun.nextShotCrit) return true;
    const maxA = typeof gun.getEffectiveMaxAmmo === 'function'
        ? gun.getEffectiveMaxAmmo(mutatorId)
        : (gun.weapon?.maxAmmo || 1);
    if (maxA < 2 || (gun.overchargeTimer || 0) > 0) return false;
    const critThreshold = gun.mods?.drumEarlyCrit ? 2 : 1;
    const drumFirstShotCrit = Boolean(gun.mods?.drumEarlyCrit && gun.ammo === maxA);
    return gun.ammo <= critThreshold || drumFirstShotCrit;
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
        fastFocusCharge: false,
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
        shieldBreakPulse: false,
        shieldBreaker: false,
        heavyParry: false,
        drumEarlyCrit: false,
        fastAirBrake: false,
        nearMissSurge: false,
        crushCrates: false,
        heavyKnockback: false,
        airborneHeavy: false,
        fastReloadCrit: false,
        vampDrum: false,
        giantBoomerang: false,
        gravNova: false,
        skyBreaker: false,
        reflexAegis: false,
        hyperOverclock: false,
        phaseDodge: false,
        chronoPhasePulse: false,
        temporalEcho: false,
        ricochetSplit: false,
        shatterStorm: false,
        mirrorBarrage: false,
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
        } else if (sid === 'SYN_SKY_DANCER') {
            mods.bonusBounces += 1;
            mods.fireDelayMult *= 0.86;
        } else if (sid === 'SYN_ZERO_WAIT') {
            mods.bonusAmmo += 2;
            mods.reloadMult *= 0.82;
            mods.fireDelayMult *= 0.86;
        } else if (sid === 'SYN_RAIL_CRUSHER') {
            mods.bonusBlastRadius += 24;
            mods.bulletSizeMult *= 1.12;
        } else if (sid === 'SYN_AEGIS_NOVA') {
            mods.reloadMult *= 0.92;
            mods.shieldBreakPulse = true;
        } else if (sid === 'SYN_SWARM_ARC') {
            mods.homingStrength += 0.14;
            mods.spreadAdd -= 0.04;
        } else if (sid === 'SYN_TIMELOOP') {
            mods.bounceSpeedMult *= 1.12;
            mods.fireDelayMult *= 0.90;
        } else if (sid === 'SYN_VAMP_DRUM') {
            mods.vampDrum = true;
        } else if (sid === 'SYN_GIANT_BOOMERANG') {
            mods.giantBoomerang = true;
        } else if (sid === 'SYN_GRAV_NOVA') {
            mods.gravNova = true;
        } else if (sid === 'SYN_PHANTOM_LASER') {
            mods.homingStrength += 0.08;
            mods.fireDelayMult *= 0.90;
        } else if (sid === 'SYN_SKY_BREAKER') {
            mods.bulletSpeedMult *= 1.14;
            mods.skyBreaker = true;
        } else if (sid === 'SYN_REFLEX_AEGIS') {
            mods.cruiseMult *= 1.18;
            mods.reflexAegis = true;
        } else if (sid === 'SYN_RAPID_OVERCLOCK') {
            mods.reloadMult *= 0.88;
            mods.hyperOverclock = true;
        } else if (sid === 'SYN_CHRONO_PHASE') {
            mods.chronoPhasePulse = true;
        } else if (sid === 'SYN_SHATTER_STORM') {
            mods.shatterStorm = true;
            mods.bonusBounces += 1;
        } else if (sid === 'SYN_MIRROR_BARRAGE') {
            mods.mirrorBarrage = true;
            mods.homingStrength += 0.08;
        } else if (sid === 'SYN_TEMPORAL_ECHO') {
            mods.temporalEcho = true;
        }
    }
    mods.bonusBounces = Math.min(6, mods.bonusBounces);
    mods.bulletSizeMult = Math.min(1.48, mods.bulletSizeMult);
    return mods;
}

export function createArenaLayout(arenaId) {
    const obstacles = [];

    if (arenaId === 'CYBER') {
        obstacles.push(
            {
                cxFrac: 0.5,
                yFrac: 0.09,
                w: 44,
                h: 32,
                type: 'CAPACITOR',
                hp: 2,
                maxHp: 2,
                rechargeTimer: 0,
                empRadius: 265,
                color: '#22d3ee'
            },
            {
                cxFrac: 0.5,
                yFrac: 0.84,
                w: 44,
                h: 32,
                type: 'CAPACITOR',
                hp: 2,
                maxHp: 2,
                rechargeTimer: 0,
                empRadius: 265,
                color: '#22d3ee'
            }
        );
    } else if (arenaId === 'FOUNDRY') {
        obstacles.push({
            cxFrac: 0.5,
            yFrac: 0.21,
            hFrac: 0.28,
            w: 46,
            h: 0,
            type: 'BUMPER',
            hp: 9999,
            color: '#f97316'
        });
    } else if (arenaId === 'ORBITAL') {
        obstacles.push(
            { cxFrac: 0.5, yFrac: 0.12, w: 36, h: 70, type: 'BUMPER', hp: 9999, color: '#a855f7' },
            { cxFrac: 0.5, yFrac: 0.74, w: 36, h: 70, type: 'BUMPER', hp: 9999, color: '#a855f7' }
        );
    } else if (arenaId === 'CANYON') {
        const boxSize = 52;
        const canyonFracs = [0.15, 0.44, 0.73];
        for (let i = 0; i < canyonFracs.length; i++) {
            obstacles.push({
                cxFrac: 0.5,
                yFrac: canyonFracs[i],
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
                w: 44,
                h: 112,
                type: 'BUMPER',
                hp: 9999,
                color: '#06b6d4',
                moveAxis: 'y',
                moveAmp: 128,
                moveSpeed: 0.036,
                phase: 0
            },
            {
                cxFrac: 0.37,
                yFrac: 0.25,
                w: 40,
                h: 50,
                type: 'BARREL',
                hp: 1,
                maxHp: 1,
                blastRadius: 152,
                color: '#ef4444'
            },
            {
                cxFrac: 0.63,
                yFrac: 0.60,
                w: 40,
                h: 50,
                type: 'BARREL',
                hp: 1,
                maxHp: 1,
                blastRadius: 152,
                color: '#ef4444'
            }
        );
    } else if (arenaId === 'PORTAL_LAB') {
        obstacles.push(
            {
                cxFrac: 0.5,
                yFrac: 0.14,
                w: 58,
                h: 58,
                type: 'PORTAL',
                pairIndex: 1,
                hp: 9999,
                color: '#22d3ee'
            },
            {
                cxFrac: 0.5,
                yFrac: 0.71,
                w: 58,
                h: 58,
                type: 'PORTAL',
                pairIndex: 0,
                hp: 9999,
                color: '#c084fc'
            },
            {
                cxFrac: 0.39,
                yFrac: 0.44,
                w: 44,
                h: 44,
                type: 'CRATE',
                hp: 2,
                maxHp: 2,
                color: '#d97706'
            },
            {
                cxFrac: 0.61,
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
                moveAmp: 160,
                moveSpeed: 0.030,
                phase: 0
            },
            {
                cxFrac: 0.5,
                yFrac: 0.14,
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
    } else if (arenaId === 'PRISM') {
        obstacles.push({
            cxFrac: 0.5,
            yFrac: 0.45,
            w: 54,
            h: 54,
            type: 'PRISM',
            hp: 9999,
            color: '#10b981'
        });
    } else if (arenaId === 'CHRONO') {
        obstacles.push(
            { cxFrac: 0.5, yFrac: 0.08, w: 36, h: 58, type: 'BUMPER', hp: 9999, color: '#818cf8' },
            { cxFrac: 0.5, yFrac: 0.80, w: 36, h: 58, type: 'BUMPER', hp: 9999, color: '#818cf8' }
        );
    } else if (arenaId === 'MIRROR_VAULT') {
        obstacles.push(
            { cxFrac: 0.36, yFrac: 0.14, w: 46, h: 46, type: 'MIRROR', mirrorSlope: 1, hp: 9999, color: '#38bdf8', overcharged: false },
            { cxFrac: 0.36, yFrac: 0.74, w: 46, h: 46, type: 'MIRROR', mirrorSlope: 1, hp: 9999, color: '#38bdf8', overcharged: false },
            { cxFrac: 0.64, yFrac: 0.14, w: 46, h: 46, type: 'MIRROR', mirrorSlope: -1, hp: 9999, color: '#22d3ee', overcharged: false },
            { cxFrac: 0.64, yFrac: 0.74, w: 46, h: 46, type: 'MIRROR', mirrorSlope: -1, hp: 9999, color: '#22d3ee', overcharged: false },
            { cxFrac: 0.50, yFrac: 0.34, w: 44, h: 44, type: 'CRATE', hp: 2, maxHp: 2, color: '#d97706' },
            { cxFrac: 0.50, yFrac: 0.56, w: 44, h: 44, type: 'CRATE', hp: 2, maxHp: 2, color: '#d97706' }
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
    const spanY = ARENA_BOTTOM - ARENA_TOP;
    if (arenaId === 'FOUNDRY') {
        return [
            {
                id: 'HEAT_VENT_CENTER',
                kind: 'HEAT_VENT',
                x: Math.round(WORLD_W * 0.5 - 78),
                y: ARENA_TOP + Math.round(spanY * 0.56),
                w: 156,
                h: Math.round(spanY * 0.44),
                liftY: -0.34,
                color: '#f97316'
            }
        ];
    }
    if (arenaId === 'ORBITAL') {
        return [
            {
                id: 'ORBITAL_GRAV_WELL',
                kind: 'GRAV_WELL',
                cx: WORLD_W * 0.5,
                cy: ARENA_TOP + Math.round(spanY * 0.5),
                radius: 108,
                color: '#a855f7'
            }
        ];
    }
    if (arenaId === 'PRISM') {
        return [
            {
                id: 'SPEED_GATE_TOP',
                kind: 'SPEED_GATE',
                x: Math.round(WORLD_W * 0.5 - 70),
                y: ARENA_TOP + Math.round(spanY * 0.10),
                w: 140,
                h: 58,
                boostMult: 1.35,
                color: '#10b981'
            },
            {
                id: 'SPEED_GATE_BOT',
                kind: 'SPEED_GATE',
                x: Math.round(WORLD_W * 0.5 - 70),
                y: ARENA_TOP + Math.round(spanY * 0.78),
                w: 140,
                h: 58,
                boostMult: 1.35,
                color: '#10b981'
            }
        ];
    }
    if (arenaId === 'CHRONO') {
        return [
            {
                id: 'CHRONO_CORE',
                kind: 'CHRONO_FIELD',
                cx: WORLD_W * 0.5,
                cy: ARENA_TOP + Math.round(spanY * 0.5),
                radius: 118,
                bulletTimeScale: 0.42,
                overclocked: false,
                color: '#818cf8'
            }
        ];
    }
    if (arenaId !== 'SLIPSTREAM') return [];
    return [
        {
            id: 'UPDRAFT_LEFT',
            kind: 'UPDRAFT',
            x: Math.round(WORLD_W * 0.30 - 52),
            y: ARENA_TOP + 16,
            w: 104,
            h: spanY - 32,
            liftY: -0.36,
            color: '#22d3ee'
        },
        {
            id: 'UPDRAFT_RIGHT',
            kind: 'UPDRAFT',
            x: Math.round(WORLD_W * 0.70 - 52),
            y: ARENA_TOP + 16,
            w: 104,
            h: spanY - 32,
            liftY: -0.36,
            color: '#22d3ee'
        }
    ];
}

export class SupplyCrate {
    constructor(bounds, rng = Math.random, options = {}) {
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
        this.type = options.forcedType && CRATE_TYPES.includes(options.forcedType)
            ? options.forcedType
            : CRATE_TYPES[Math.floor(rng() * CRATE_TYPES.length)];
        this.weaponId = options.weaponId || CRATE_POWER_WEAPONS[Math.floor(rng() * CRATE_POWER_WEAPONS.length)];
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
        this.id = options.id || 0;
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
        this.bulletGravity = options.bulletGravity !== undefined ? options.bulletGravity : (weapon.bulletGravity || 0);
        this.isSaw = Boolean(options.isSaw || weapon.isSaw);
        this.isFlak = Boolean(options.isFlak !== undefined ? options.isFlak : weapon.isFlak);
        this.flakShattered = Boolean(options.flakShattered);
        this.isFlakShard = Boolean(options.isFlakShard);
        this.liveEmpRadius = options.liveEmpRadius !== undefined ? options.liveEmpRadius : (weapon.id === 'SHOCK' ? 54 : 0);
        this.liveEmpCooldown = 0;
        this.lifeFrames = 0;
        this.portalCooldown = 0;
        this.bouncedCount = 0;
        this.wallOrBumperBounces = 0;
        this.blastDetonated = false;
        this.active = true;
        this.shotGroupId = options.shotGroupId || 0;
        this.pierceShield = Boolean(options.pierceShield);
        this.nearMissTriggered = false;
        this.heatedByVent = false;
        this.isFocusShot = Boolean(options.isFocusShot);
        this.firedHighAirborne = Boolean(options.firedHighAirborne);
        this.interceptHp = weapon.id === 'ROCKET' ? 3 : (weapon.id === 'MORTAR' ? 2 : 0);
        this.orbitalBoosted = false;
        this.portalBoosted = false;
        this.liftedByUpdraft = false;
        this.prismSplitDone = Boolean(options.prismSplitDone);
        this.prismBoosted = Boolean(options.prismBoosted);
        this.gateBoosted = false;
        this.isShockwaveOnly = Boolean(options.isShockwaveOnly);
        this.giantBoomerang = Boolean(options.giantBoomerang);
        this.gravNova = Boolean(options.gravNova);
        this.ricochetSplit = Boolean(options.ricochetSplit);
        this.ricochetSplitDone = Boolean(options.ricochetSplitDone);
        this.shatterStorm = Boolean(options.shatterStorm);
        this.mirrorBarrage = Boolean(options.mirrorBarrage);
        this.mirrorCooldown = 0;
        this.stasisTimer = 0;
        this.deflectCount = options.deflectCount || 0;
        this.novaApplied = false;
        this.hitObstacles = new Set();
        this.trail = [];
    }

    advance(dt, targetGun) {
        const cx = this.x + this.w / 2;
        const cy = this.y + this.h / 2;
        const lastPt = this.trail[this.trail.length - 1];
        if (!lastPt || Math.hypot(cx - lastPt.x, cy - lastPt.y) > 2) {
            this.trail.push({ x: cx, y: cy });
            const maxTrail = this.weapon.id === 'RAILGUN' ? 10 : (this.weapon.id === 'ROCKET' ? 8 : 5);
            if (this.trail.length > maxTrail) this.trail.shift();
        }

        if (this.justSpawned) {
            this.justSpawned = false;
        } else {
            this.prevX = this.x;
            this.prevY = this.y;
        }

        this.portalCooldown = Math.max(0, this.portalCooldown - dt);
        this.mirrorCooldown = Math.max(0, this.mirrorCooldown - dt);
        this.liveEmpCooldown = Math.max(0, this.liveEmpCooldown - dt);
        if (this.stasisTimer > 0) {
            this.stasisTimer = Math.max(0, this.stasisTimer - dt);
        }
        this.lifeFrames += dt;
        if (this.bulletGravity > 0) {
            this.vy = clampValue(this.vy + this.bulletGravity * dt, -24, 24);
        }

        // Growth Shot: steadily expand caliber & accelerate over flight time
        if (this.growthPerFrame > 0 && this.scaleFactor < 1.45) {
            const nextScale = Math.min(1.45, this.scaleFactor + this.growthPerFrame * dt);
            if (nextScale > this.scaleFactor) {
                const newW = Math.round(this.baseW * nextScale);
                const newH = Math.round(this.baseH * nextScale);
                this.x -= (newW - this.w) * 0.5;
                this.y -= (newH - this.h) * 0.5;
                this.w = newW;
                this.h = newH;
                this.scaleFactor = nextScale;
                if (this.scaleFactor >= 1.22) this.hasHeavyAdvantage = true;
                if (this.gravNova && !this.novaApplied && this.scaleFactor >= 1.35 && this.blastRadius > 0) {
                    this.novaApplied = true;
                    this.blastRadius = Math.round(this.blastRadius * 1.30);
                }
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

        // Boomerang Reversal: flip cleanly once on overshoot or back-wall miss
        if (this.reversalRound && !this.hasReversed && this.lifeFrames >= 15 && targetGun && targetGun.alive) {
            const curX = this.x + this.w / 2;
            const tCenterX = targetGun.x + targetGun.w / 2;
            const passedPastTarget = (this.vx > 0 && curX > tCenterX + 135) || (this.vx < 0 && curX < tCenterX - 135);
            if (passedPastTarget) {
                this.triggerBoomerangTurn(curX, targetGun);
                wallEvents.push({ type: 'BOOMERANG', x: curX, y: this.y + this.h / 2 });
            }
        }

        return wallEvents;
    }

    triggerBoomerangTurn(curX, targetGun) {
        this.hasReversed = true;
        this.bouncedCount++;
        this.hasHeavyAdvantage = true;
        const spd = Math.max(9.5, Math.hypot(this.vx, this.vy) * 0.84);
        const tCenterX = targetGun && targetGun.alive ? (targetGun.x + targetGun.w / 2) : (WORLD_W * 0.5);
        const tCenterY = targetGun && targetGun.alive ? (targetGun.y + targetGun.h / 2) : (this.y + this.h / 2);
        const aimDirX = Math.abs(tCenterX - curX) > 14 ? Math.sign(tCenterX - curX) : -Math.sign(this.vx || 1);
        const softDy = (tCenterY - (this.y + this.h / 2)) * 0.42;
        const ang = Math.atan2(softDy, aimDirX * Math.max(48, Math.abs(tCenterX - curX)));
        this.vx = Math.cos(ang) * spd;
        this.vy = Math.sin(ang) * spd;
        if (this.giantBoomerang) {
            const nextScale = Math.max(this.scaleFactor, 1.28);
            const newW = Math.round(this.baseW * nextScale);
            const newH = Math.round(this.baseH * nextScale);
            this.x -= (newW - this.w) * 0.5;
            this.y -= (newH - this.h) * 0.5;
            this.w = newW;
            this.h = newH;
            this.scaleFactor = nextScale;
            this.hasHeavyAdvantage = true;
            if (!this.blastRadius) {
                this.blastRadius = 55;
                this.isShockwaveOnly = true;
            }
        }
    }

    applyRicochetGrowth() {
        if (this.weapon?.id === 'MAGNUM' && this.scaleFactor < 1.35) {
            const nextScale = Math.min(1.35, this.scaleFactor * 1.14);
            const newW = Math.round(this.baseW * nextScale);
            const newH = Math.round(this.baseH * nextScale);
            this.x -= (newW - this.w) * 0.5;
            this.y -= (newH - this.h) * 0.5;
            this.w = newW;
            this.h = newH;
            this.scaleFactor = nextScale;
            if (this.scaleFactor >= 1.24) this.hasHeavyAdvantage = true;
        } else if (this.growthPerFrame > 0 && this.scaleFactor < 1.45) {
            const nextScale = Math.min(1.45, this.scaleFactor + 0.15);
            const newW = Math.round(this.baseW * nextScale);
            const newH = Math.round(this.baseH * nextScale);
            this.x -= (newW - this.w) * 0.5;
            this.y -= (newH - this.h) * 0.5;
            this.w = newW;
            this.h = newH;
            this.scaleFactor = nextScale;
            if (this.scaleFactor >= 1.22) this.hasHeavyAdvantage = true;
            if (this.gravNova && !this.novaApplied && this.scaleFactor >= 1.35 && this.blastRadius > 0) {
                this.novaApplied = true;
                this.blastRadius = Math.round(this.blastRadius * 1.30);
            }
        }
    }

    resolveBounds(bounds, targetGun) {
        const wallEvents = [];
        if (!this.active) return wallEvents;
        let reversedThisFrame = false;
        let ricochetedX = false;

        if ((this.x <= bounds.left && this.vx < 0) || (this.x + this.w >= bounds.right && this.vx > 0)) {
            if (this.bouncesLeft > 0) {
                this.bouncesLeft--;
                this.bouncedCount++;
                this.wallOrBumperBounces++;
                this.applyRicochetGrowth();
                this.vx = clampValue(-this.vx * this.bounceSpeedMult, -44, 44);
                const nx = this.vx > 0 ? 1 : -1;
                this.x = nx > 0 ? bounds.left + 2 : bounds.right - 2 - this.w;
                this.prevX = this.x;
                this.prevY = this.y;
                // True specular reflection (theta_i = theta_r); only Homing Arc bends post-bounce trajectory
                let nextVy = clampValue(this.vy * this.bounceSpeedMult, -28, 28);
                if (targetGun && targetGun.alive) {
                    const dy = (targetGun.y + targetGun.h / 2) - (this.y + this.h / 2);
                    const dx = Math.abs((targetGun.x + targetGun.w / 2) - (this.x + this.w / 2));
                    if (this.homingStrength > 0) {
                        const homingVy = clampValue((dy / Math.max(60, dx)) * Math.abs(this.vx), -12, 12);
                        nextVy = clampValue(nextVy * 0.62 + homingVy * 0.38, -28, 28);
                    } else if (Math.abs(nextVy) < 0.65) {
                        nextVy = clampValue(dy * 0.012, -2.8, 2.8);
                    }
                }
                this.vy = nextVy;
                ricochetedX = true;
                wallEvents.push({ type: 'RICOCHET', x: this.x + this.w / 2, y: this.y + this.h / 2, nx, ny: 0 });
            } else if (this.reversalRound && !this.hasReversed && this.lifeFrames >= 12) {
                this.x = this.vx < 0 ? bounds.left + 2 : bounds.right - 2 - this.w;
                this.prevX = this.x;
                this.triggerBoomerangTurn(this.x + this.w / 2, targetGun);
                reversedThisFrame = true;
                wallEvents.push({ type: 'BOOMERANG', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            } else {
                this.active = false;
                wallEvents.push({ type: 'WALL_HIT', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            }
        }

        if ((this.y <= bounds.top && this.vy < 0) || (this.y + this.h >= bounds.bottom && this.vy > 0)) {
            if (this.bouncesLeft > 0) {
                this.bouncesLeft--;
                this.bouncedCount++;
                this.wallOrBumperBounces++;
                this.applyRicochetGrowth();
                let ny = 0;
                if (this.vy < 0) {
                    ny = 1;
                    this.y = bounds.top + 2;
                    this.vy = clampValue(Math.abs(this.vy) * this.bounceSpeedMult, 1, 28);
                } else {
                    ny = -1;
                    this.y = bounds.bottom - 2 - this.h;
                    this.vy = -clampValue(Math.abs(this.vy) * this.bounceSpeedMult, 1, 28);
                }
                this.prevX = this.x;
                this.prevY = this.y;
                wallEvents.push({ type: 'RICOCHET', x: this.x + this.w / 2, y: this.y + this.h / 2, nx: 0, ny, silentBanner: true });
            } else if (reversedThisFrame || (ricochetedX && this.isFlak && !this.flakShattered)) {
                if (this.y <= bounds.top) {
                    this.y = bounds.top + 2;
                    this.vy = Math.abs(this.vy) * 0.65;
                } else {
                    this.y = bounds.bottom - 2 - this.h;
                    this.vy = -Math.abs(this.vy) * 0.65;
                }
                this.prevY = this.y;
            } else {
                this.active = false;
                wallEvents.push({ type: 'WALL_HIT', x: this.x + this.w / 2, y: this.y + this.h / 2 });
            }
        }

        return wallEvents;
    }

    update(dt, bounds, targetGun) {
        const moveEvents = this.advance(dt, targetGun);
        const boundEvents = this.resolveBounds(bounds, targetGun);
        return moveEvents.length > 0 ? [...moveEvents, ...boundEvents] : boundEvents;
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
        this.bossArchetype = '';
        this.bossPhase = 1;
        this.bossAbilityCooldownMs = 0;
        this.bossShieldRegenMs = 0;
        this.bossBlinkTargetY = null;
        this.spawnProtectKind = 'SPAWN';
        this.reloadSweetSpotFired = false;
        this.isHoldingFocus = false;
        this.focusHoldMs = 0;
        this.focusSnapHoldMs = 0;
        this.shotFiredDuringHold = false;
        this.focusSnapArmed = false;
        this.nextShotCrit = false;
        this.spawnDeflectCooldown = 0;
        this.portalCooldown = 0;
        this.phaseCooldownMs = 0;
        this.deflectCooldownMs = 0;
        this.reloadGoldLocked = false;
        this._zoneFxTick = 0;
        this.aimSweepPhase = 0;
        this.resetState(0);
    }

    isFocusBraking() {
        const minHoldMs = this.mods?.fastAirBrake ? 45 : 90;
        return Boolean(this.alive && this.isHoldingFocus && this.focusHoldMs >= minHoldMs);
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
        const turboMult = mutatorId === 'TURBO_RELOAD' ? 0.68 : 1;
        const bossMult = this.isBoss ? (this.bossPhase >= 2 ? 0.66 : 0.78) : 1;
        return Math.max(240, Math.round(base * this.mods.reloadMult * turboMult * bossMult));
    }

    getEffectiveFireDelay(mutatorId = 'NONE') {
        const bossMult = this.isBoss ? (this.bossPhase >= 2 ? 0.72 : 0.84) : 1;
        const turboMult = mutatorId === 'TURBO_RELOAD' ? 0.85 : 1;
        const base = this.weapon.fireDelay * this.mods.fireDelayMult * turboMult * bossMult;
        const overMult = this.overchargeTimer > 0 ? 0.55 : 1;
        const speedMult = this.speedBoostTimer > 0 ? 0.8 : 1;
        const empMult = this.empSlowTimer > 0 ? 1.45 : 1;
        const drumMax = this.getEffectiveMaxAmmo(mutatorId);
        const drumHalfMult = (this.mods.drumEarlyCrit && drumMax >= 3 && this.ammo <= Math.ceil(drumMax / 2)) ? 0.85 : 1;
        const spoolMult = this.weapon.spoolFire
            ? (1 - Math.min(0.48, (this.barrelHeat || 0) * 0.52))
            : 1;
        return Math.max(60, Math.round(base * overMult * speedMult * empMult * drumHalfMult * spoolMult));
    }

    assignWeapon(weaponKey, mutatorId = 'NONE') {
        this.weapon = WEAPONS[weaponKey] || WEAPONS.PISTOL;
        this.ammo = this.getEffectiveMaxAmmo(mutatorId);
        this.isReloading = false;
        this.reloadStart = 0;
        this.reloadSweetSpotFired = false;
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
        this.reloadSweetSpotFired = false;
        this.burstShotsRemaining = 0;
        this.burstTimerMs = 0;
        this.pendingBurstCrit = false;
        this.nextShotCrit = false;
        this.bossBlinkTargetY = null;

        this.angle = 0;
        this.angularVel = 0;
        this.slideKick = 0;
        this.barrelHeat = 0;
        this.scaleX = 1;
        this.scaleY = 1;
        this.isHoldingFocus = false;
        this.focusHoldMs = 0;
        this.focusSnapHoldMs = 0;
        this.shotFiredDuringHold = false;
        this.focusSnapArmed = false;
        this.nextShotCrit = false;
        this.spawnDeflectCooldown = 0;
        this.portalCooldown = 0;
        this.phaseCooldownMs = 0;
        this.deflectCooldownMs = 0;
        this.reloadGoldLocked = false;
        this._zoneFxTick = 0;
        this.aimSweepPhase = 0;
        this.bossAbilityCooldownMs = 2200;
        this.bossShieldRegenMs = 6500;
        this.bossBlinkTargetY = null;
        this.bossBlinkTelegraphMs = 0;

        this.hasShield = Boolean(this.mods.startShield || this.isBoss);
        this.laserTimer = 0;
        this.overchargeTimer = 0;
        this.giantAmmoTimer = 0;
        this.speedBoostTimer = 0;
        this.empSlowTimer = 0;
        this.spawnProtectTimer = 56;
        this.spawnProtectKind = 'SPAWN';

        // Ready to fire immediately upon entering PLAYING (no artificial first-shot delay)
        this.lastShotTime = simTimeMs - 5000;
        this.alive = true;
    }

    getBarrelPose() {
        const cx = this.x + this.w / 2;
        const cy = this.y + this.h / 2;
        const cosA = Math.cos(this.angle);
        const sinA = Math.sin(this.angle);
        const lx = this.w / 2 + 12;
        const ly = -3;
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
