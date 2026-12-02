import { ARENA_BOTTOM, CARD_SYNERGIES, OVERDRIVE_CARDS } from './constants.mjs';
import { isGunCritReady } from './entities.mjs';
import { raycastArena, traceMultiBounceRay } from './geometry.mjs';

export function inferAiPersonality({ arena = 'CYBER', mutatorId = 'NONE', weaponId = 'PISTOL', blueScore = 0, redScore = 0, mode = 'AI' } = {}) {
    if (mode !== 'SURVIVAL' && redScore + 1 < blueScore) return 'AGGRESSOR';
    if (arena === 'FOUNDRY' || arena === 'PORTAL_LAB' || arena === 'SLIPSTREAM' || arena === 'PRISM' || arena === 'MIRROR_VAULT' || weaponId === 'MAGNUM' || weaponId === 'SAW' || weaponId === 'FLAK' || mutatorId === 'CHAOS_BOUNCE' || mutatorId === 'RICOCHET_ONLY') {
        return 'TRICKSHOT';
    }
    if (arena === 'ORBITAL' || arena === 'CHRONO' || weaponId === 'RAILGUN' || weaponId === 'SHOCK') {
        return 'SNIPER';
    }
    if (arena === 'REACTOR' || arena === 'CANYON' || weaponId === 'SHOTGUN' || weaponId === 'SMG' || weaponId === 'MORTAR' || weaponId === 'MINIGUN') {
        return 'AGGRESSOR';
    }
    return 'BALANCED';
}

export function decideAiAction({
    gun,
    target,
    bullets,
    supplyCrates,
    arenaObstacles,
    arenaZones = [],
    bounds,
    gravity,
    simTimeMs,
    difficulty,
    mutatorId,
    roundElapsedMs = 9999,
    personality = 'BALANCED',
    rng = Math.random,
    allowBlue = false,
    customRules = null
}) {
    if (!gun.alive || (gun.isBlue && !allowBlue)) return false;

    if (gun.isReloading) {
        const dangerNearFloor = gun.y > ARENA_BOTTOM - 95;
        const hasFastHands = (gun.mods?.fastReloadThreshold ?? 0.62) < 0.55;
        const fastChance = (personality === 'AGGRESSOR' ? 0.72 : 0.62) * (hasFastHands ? 1.2 : 0.55);
        const allowFastReload =
            difficulty === 'BOSS' ||
            difficulty === 'GOD' ||
            (difficulty === 'SMART' && (dangerNearFloor || rng() < Math.min(0.88, fastChance)));
        if (!allowFastReload) return false;
    }

    if (!gun.canShoot(simTimeMs, mutatorId)) return false;

    const effFireDelay = typeof gun.getEffectiveFireDelay === 'function'
        ? gun.getEffectiveFireDelay(mutatorId)
        : (gun.weapon.fireDelay * (gun.mods?.fireDelayMult || 1));
    const baseThinkDelay =
        difficulty === 'ROOKIE' ? 400 :
        difficulty === 'SMART' ? (gun.weapon.spoolFire ? Math.max(155, Math.round(effFireDelay * 1.08)) : 210) :
        difficulty === 'BOSS' ? 72 : 95;
    const minThinkDelay = difficulty === 'SMART'
        ? Math.max(115, Math.round(baseThinkDelay * Math.min(1, gun.mods?.fireDelayMult || 1)))
        : baseThinkDelay;
    if (roundElapsedMs < minThinkDelay || simTimeMs - gun.lastShotTime < minThinkDelay) return false;

    const selfGravity = gravity * gun.mods.gravityMult;

    // 1. Incoming bullet evasion (non-Rookie: direct, 1-bounce floor/ceiling, Mortar proximity, returning Boomerang)
    if (difficulty !== 'ROOKIE') {
        const selfCx = gun.x + gun.w / 2;
        for (let i = 0; i < bullets.length; i++) {
            const b = bullets[i];
            if (!b.active || b.isBlue === gun.isBlue) continue;
            const bcx = b.x + b.w / 2;
            const movingTowardAI = (b.vx > 0 && bcx < gun.x + gun.w) || (b.vx < 0 && bcx > gun.x);
            const returningRearThreat = Boolean(b.reversalRound && b.hasReversed && Math.abs(bcx - selfCx) < 230);
            if (!movingTowardAI && !returningRearThreat) continue;

            const distX = Math.abs(selfCx - bcx);
            const framesToImpact = distX / Math.max(1, Math.abs(b.vx));

            if (framesToImpact > 1.5 && framesToImpact < 38) {
                const predictedSelfY = gun.y + gun.vy * framesToImpact + 0.5 * selfGravity * framesToImpact * framesToImpact;
                let predictedBulletY = b.y + b.h / 2 + b.vy * framesToImpact + 0.5 * (b.bulletGravity || 0) * framesToImpact * framesToImpact;
                if ((b.bouncesLeft || 0) > 0 && bounds) {
                    if (predictedBulletY < bounds.top) {
                        predictedBulletY = bounds.top + (bounds.top - predictedBulletY);
                    } else if (predictedBulletY > bounds.bottom) {
                        predictedBulletY = bounds.bottom - (predictedBulletY - bounds.bottom);
                    }
                }
                const isArmedMortar = b.weapon?.id === 'MORTAR' && ((b.wallOrBumperBounces || 0) >= 1 || (b.bouncedCount || 0) >= 1);
                const evadeThreshold = isArmedMortar ? 84 : (b.blastRadius > 0 ? 74 : 44);

                if (Math.abs((predictedSelfY + gun.h / 2) - predictedBulletY) < evadeThreshold) {
                    if (gun.vy >= -1.2 || predictedBulletY > gun.y + 6 || isArmedMortar) {
                        return true;
                    }
                }
            }
        }
    }

    // 2. Floor recovery
    if (gun.y > ARENA_BOTTOM - 82 && gun.vy > 0) {
        return true;
    }

    // 3. Supply crate interception (trajectory-aligned so AI doesn't waste shots into thin air)
    const pose = gun.getBarrelPose();
    const crateTolerance = personality === 'AGGRESSOR' ? 40 : 32;
    const crateSpd = Math.max(8, gun.weapon.bulletSpeed * gun.mods.bulletSpeedMult);
    const crateGBullet = gun.weapon.bulletGravity || 0;
    if (Math.abs(pose.dirX) > 0.3) {
        for (let i = 0; i < supplyCrates.length; i++) {
            const crate = supplyCrates[i];
            if (!crate.active) continue;
            const crateCx = crate.x + crate.w / 2;
            const crateCy = crate.y + crate.h / 2;
            const facingCrate = (gun.facing === 1 && crateCx > pose.tipX) || (gun.facing === -1 && crateCx < pose.tipX);
            if (!facingCrate) continue;
            const crateDx = Math.abs(crateCx - pose.tipX);
            if (crateDx > 780) continue;
            const crateFrames = crateDx / Math.max(4, Math.abs(pose.dirX * crateSpd));
            const projectedCrateY = pose.tipY + pose.dirY * crateSpd * crateFrames + 0.5 * crateGBullet * crateFrames * crateFrames;
            if (Math.abs(projectedCrateY - crateCy) < crateTolerance) {
                return true;
            }
        }
    }

    // 4. Obstacle & ballistic interception attack
    const facingTarget = (gun.facing === 1 && gun.x < target.x) || (gun.facing === -1 && gun.x > target.x);
    if (facingTarget) {
        const targetCx = target.x + target.w / 2;
        const targetCy = target.y + target.h / 2;
        const distToTarget = Math.hypot(targetCx - pose.tipX, targetCy - pose.tipY);

        // Explosive self-splash guard: avoid shooting straight into a close bumper, crate, or barrel
        const rayHit = raycastArena(pose.tipX, pose.tipY, pose.dirX, pose.dirY, distToTarget, bounds, arenaObstacles);
        const hasSelfBlast = gun.weapon.blastRadius > 0 || (gun.mods?.bonusBlastRadius || 0) > 0 || mutatorId === 'MIRROR_BLAST';
        if (hasSelfBlast && rayHit.hitType !== 'NONE' && rayHit.hitType !== 'PORTAL' && rayHit.hitType !== 'PRISM') {
            const hitDist = Math.hypot(rayHit.x - pose.tipX, rayHit.y - pose.tipY);
            if (hitDist < (gun.weapon.blastRadius > 0 ? 95 : 58)) return false;
        }

        const isCritAi = isGunCritReady(gun, mutatorId);
        const canOneShotCap = gun.weapon.id === 'RAILGUN' || gun.weapon.id === 'SHOCK' || isCritAi;
        const capBait = rayHit.hitType === 'CAPACITOR' && rayHit.obs && ((rayHit.obs.hp || 0) === 1 || canOneShotCap) && Math.hypot(
            targetCx - (rayHit.obs.x + rayHit.obs.w / 2),
            targetCy - (rayHit.obs.y + rayHit.obs.h / 2)
        ) < (rayHit.obs.empRadius || 265);
        if (capBait) return true;

        // PRISM split-beam awareness: check if either refracted ±0.27 rad branch hits the enemy
        if (rayHit.hitType === 'PRISM' && rayHit.obs && (difficulty === 'SMART' || difficulty === 'GOD' || difficulty === 'BOSS')) {
            const pcx = rayHit.obs.x + rayHit.obs.w * 0.5;
            const pcy = rayHit.obs.y + rayHit.obs.h * 0.5;
            const inAng = Math.atan2(pose.dirY, pose.dirX);
            for (const off of [-0.27, 0.27]) {
                const bx = Math.cos(inAng + off);
                const by = Math.sin(inAng + off);
                const fDelta = (targetCx - pcx) * bx;
                if (fDelta > 16) {
                    const projY = pcy + (by / Math.max(0.15, Math.abs(bx))) * Math.abs(targetCx - pcx);
                    if (Math.abs(projY - targetCy) < 48) return true;
                }
            }
        }

        // MIRROR_VAULT 45° deflector bank-shot awareness via exact multi-bounce target raycast
        if (rayHit.hitType === 'MIRROR' && rayHit.obs && (difficulty === 'SMART' || difficulty === 'GOD' || difficulty === 'BOSS')) {
            const targetBox = {
                x: target.x - 16,
                y: target.y - 16,
                w: target.w + 32,
                h: target.h + 32,
                type: 'ENEMY'
            };
            const segs = traceMultiBounceRay(
                pose.tipX,
                pose.tipY,
                pose.dirX,
                pose.dirY,
                1300,
                Math.min(4, (gun.weapon.bounces || 0) + (gun.mods?.bonusBounces || 0) + 2),
                bounds,
                arenaObstacles,
                [targetBox],
                arenaZones
            );
            if (segs.some(s => s.hitType === 'ENEMY')) {
                return true;
            }
        }

        const blockedByBumper = rayHit.hitType === 'BUMPER' && !(
            (gun.weapon.bulletGravity || 0) > 0 &&
            pose.dirY < -0.25 &&
            Math.hypot(rayHit.x - pose.tipX, rayHit.y - pose.tipY) > 130
        );
        const blockedByPrism = rayHit.hitType === 'PRISM';
        const blockedByMirror = rayHit.hitType === 'MIRROR';
        const blockedByCap = rayHit.hitType === 'CAPACITOR' && rayHit.obs && (rayHit.obs.hp || 0) >= 2 && !gun.weapon.isSaw && !gun.weapon.pierceCrates && !gun.mods.pierceCrates && !isCritAi && rng() < 0.55;
        const blockedByCrate = rayHit.hitType === 'CRATE' && !gun.weapon.isSaw && !gun.mods?.crushCrates && !gun.weapon.pierceCrates && !gun.mods.pierceCrates && !isCritAi && rng() < 0.65;
        const barrelNearTarget = rayHit.hitType === 'BARREL' && rayHit.obs && Math.hypot(
            targetCx - (rayHit.obs.x + rayHit.obs.w / 2),
            targetCy - (rayHit.obs.y + rayHit.obs.h / 2)
        ) < (rayHit.obs.blastRadius || 152);
        const barrelChance = barrelNearTarget && distToTarget > 140;

        // Portal trick-shot awareness: fire through a portal if exit vector aligns with enemy
        const portalRay = rayHit.hitType === 'PORTAL'
            ? rayHit
            : raycastArena(pose.tipX, pose.tipY, pose.dirX, pose.dirY, 900, bounds, arenaObstacles);
        if (portalRay.hitType === 'PORTAL' && (difficulty === 'SMART' || difficulty === 'GOD' || difficulty === 'BOSS')) {
            const entry = portalRay.obs;
            const twin = (typeof entry?.pairIndex === 'number' && arenaObstacles[entry.pairIndex]?.type === 'PORTAL')
                ? arenaObstacles[entry.pairIndex]
                : arenaObstacles.find(o => o.type === 'PORTAL' && o !== entry);
            if (twin) {
                const exitX = twin.x + twin.w / 2 + pose.dirX * (twin.w * 0.6 + 10);
                const exitY = twin.y + twin.h / 2 + pose.dirY * (twin.h * 0.6 + 10);
                const forwardDelta = (targetCx - exitX) * pose.dirX;
                if (forwardDelta > 16) {
                    const projectedY = exitY + (pose.dirY / (Math.abs(pose.dirX) > 0.05 ? Math.abs(pose.dirX) : 0.05)) * Math.abs(targetCx - exitX);
                    if (Math.abs(projectedY - targetCy) < 58) {
                        return true;
                    }
                }
            }
        }

        const customSpeedScale = Number.isFinite(customRules?.bulletSpeedScale) ? customRules.bulletSpeedScale : 1;
        const customExtraBounces = Math.max(0, Number(customRules?.extraBounces) || 0);
        const preferBankShot = mutatorId === 'RICOCHET_ONLY';
        if (!preferBankShot && !blockedByBumper && !blockedByPrism && !blockedByMirror && !blockedByCrate && !blockedByCap && (rayHit.hitType !== 'BARREL' || barrelChance)) {
            const critSpeedMult = isCritAi ? 1.35 : 1;
            const homingLead = gun.mods.homingStrength > 0 ? 1.04 : 1;
            let spd = gun.weapon.bulletSpeed * gun.mods.bulletSpeedMult * customSpeedScale * critSpeedMult * homingLead;
            if (Array.isArray(arenaZones) && arenaZones.some(z => z.kind === 'SPEED_GATE' && pose.tipY >= z.y - 24 && pose.tipY <= z.y + z.h + 24)) {
                spd *= 1.18;
            }
            if (Array.isArray(arenaZones)) {
                const chronoZone = arenaZones.find(z => z.kind === 'CHRONO_FIELD');
                if (chronoZone) {
                    const midX = (pose.tipX + targetCx) * 0.5;
                    const midY = (pose.tipY + targetCy) * 0.5;
                    if (Math.hypot(midX - chronoZone.cx, midY - chronoZone.cy) <= (chronoZone.radius || 118) * 1.15) {
                        const scale = Number.isFinite(chronoZone.bulletTimeScale) ? chronoZone.bulletTimeScale : 0.42;
                        spd *= Math.max(0.55, Math.min(1.28, 0.52 + scale * 0.48));
                    }
                }
            }
            const vxBullet = Math.max(4, Math.abs(pose.dirX * spd));
            const dx = Math.abs(targetCx - pose.tipX);
            const travelFrames = dx / vxBullet;
            const baseLead =
                difficulty === 'BOSS' ? 0.97 :
                difficulty === 'GOD' ? 0.94 :
                difficulty === 'SMART' ? 0.68 : 0.12;
            const opticLead = gun.mods?.permanentLaser ? Math.max(baseLead, difficulty === 'SMART' ? 0.76 : 0.92) : baseLead;
            const leadFactor = (personality === 'SNIPER' && difficulty === 'SMART') ? Math.max(opticLead, 0.84) : opticLead;
            const targetG = gravity * target.mods.gravityMult;
            const ceilCy = bounds.top + target.h * 0.5;
            const floorCy = bounds.bottom - target.h * 0.5;
            const rawPredY = targetCy + (target.vy * travelFrames + 0.5 * targetG * travelFrames * travelFrames) * leadFactor;
            let predictedTargetY = rawPredY;
            if (rawPredY > floorCy && targetG > 0.005 && leadFactor >= 0.5) {
                // Account for elastic floor bounce (vy = -Math.max(4.5, |vy| * 0.82)) instead of sticking target to floor
                const disc = Math.max(0, target.vy * target.vy - 2 * targetG * (targetCy - floorCy));
                const tBounce = Math.max(0, (-target.vy + Math.sqrt(disc)) / targetG);
                if (tBounce < travelFrames) {
                    const rem = travelFrames - tBounce;
                    const vImpact = Math.abs(target.vy + targetG * tBounce);
                    const vReb = -Math.max(4.5, vImpact * 0.82);
                    const rebY = floorCy + (vReb * rem + 0.5 * targetG * rem * rem) * leadFactor;
                    predictedTargetY = rebY > floorCy ? Math.max(ceilCy, floorCy - (rebY - floorCy) * 0.65) : rebY;
                }
            } else if (rawPredY < ceilCy && leadFactor >= 0.5) {
                predictedTargetY = ceilCy + (ceilCy - rawPredY) * 0.55;
            }
            predictedTargetY = Math.max(ceilCy, Math.min(floorCy, predictedTargetY));
            const gBullet = gun.weapon.bulletGravity || 0;
            let zoneOffsetY = 0;
            if (Array.isArray(arenaZones) && arenaZones.length > 0) {
                const sampleFracs = [0.25, 0.5, 0.75];
                for (let sf = 0; sf < sampleFracs.length; sf++) {
                    const frac = sampleFracs[sf];
                    const sx = pose.tipX + (targetCx - pose.tipX) * frac;
                    const sy = pose.tipY + (predictedTargetY - pose.tipY) * frac;
                    for (let z = 0; z < arenaZones.length; z++) {
                        const zone = arenaZones[z];
                        if (zone.kind === 'GRAV_WELL') {
                            const d = Math.hypot(sx - zone.cx, sy - zone.cy);
                            if (d <= zone.radius * 1.15) zoneOffsetY += (zone.cy - sy) * 0.15;
                        } else if (zone.kind === 'UPDRAFT' &&
                            sx >= zone.x && sx <= zone.x + zone.w && sy >= zone.y && sy <= zone.y + zone.h) {
                            zoneOffsetY += (zone.liftY || -0.36) * travelFrames * 0.45;
                        }
                    }
                }
            }
            const predictedBulletY = pose.tipY + pose.dirY * spd * travelFrames + 0.5 * gBullet * travelFrames * travelFrames + zoneOffsetY;
            const spreadBonus = ((gun.weapon.bulletCount || 1) > 1 || (gun.mods?.bonusBullets || 0) > 0 || gun.weapon.blastRadius > 0 || (gun.mods?.bonusBlastRadius || 0) > 0) ? 10 : 0;
            const aimTolerance = Math.max(14, (
                difficulty === 'BOSS' ? 18 :
                difficulty === 'GOD' ? 21 :
                difficulty === 'SMART' ? 34 : 66
            ) + spreadBonus);

            if (Math.abs(predictedBulletY - predictedTargetY) < aimTolerance) {
                return true;
            }
        } else if (preferBankShot || (personality === 'TRICKSHOT' && (difficulty === 'SMART' || difficulty === 'GOD' || difficulty === 'BOSS'))) {
            const totalBounces = (gun.weapon.bounces || 0) + gun.mods.bonusBounces + customExtraBounces + ((mutatorId === 'CHAOS_BOUNCE' || mutatorId === 'RICOCHET_ONLY') ? 2 : 0);
            if (totalBounces > 0 && Math.abs(pose.dirX) > 0.25 && Math.abs(pose.dirY) > 0.14) {
                const bounceSpd = gun.weapon.bulletSpeed * gun.mods.bulletSpeedMult * customSpeedScale;
                const bounceFrames = Math.abs(targetCx - pose.tipX) / Math.max(4, Math.abs(pose.dirX * bounceSpd));
                const gBounce = gun.weapon.bulletGravity || 0;
                const slope = pose.dirY / Math.abs(pose.dirX);
                const rawY = pose.tipY + slope * Math.abs(targetCx - pose.tipX) + 0.5 * gBounce * bounceFrames * bounceFrames;
                const bouncedY = rawY < bounds.top
                    ? bounds.top + (bounds.top - rawY)
                    : (rawY > bounds.bottom ? bounds.bottom - (rawY - bounds.bottom) : rawY);
                const bankTol = difficulty === 'ROOKIE' ? 78 : 52;
                if (bouncedY !== rawY && Math.abs(bouncedY - targetCy) < bankTol) {
                    return true;
                }
            }
        }
    }

    // 5. Climbing & altitude-aware turnaround
    // Because every shot imparts upward recoil, avoid spamming turnaround/disengage shots
    // when already high above the target — let gravity drop into the enemy's lane (walls also flip facing for free).
    const aboveTargetBy = target.y - gun.y;
    const climbHeight = personality === 'SNIPER' ? 60 : 110;
    if (target.y < gun.y - climbHeight && rng() < (difficulty === 'BOSS' || difficulty === 'GOD' ? 0.22 : 0.1)) {
        return true;
    }

    if (!facingTarget) {
        const lowAmmoPenalty = (gun.ammo <= 1 && gun.weapon.maxAmmo > 1) || mutatorId === 'ONE_CHAMBER';
        const tooHighAboveTarget = aboveTargetBy > 85 && gun.y < bounds.bottom - 125;
        if (!tooHighAboveTarget) {
            const stackedClosely = Math.abs(target.x - gun.x) < 170 && !lowAmmoPenalty && gun.vy >= -0.5;
            const turnChance = lowAmmoPenalty
                ? 0.04
                : ((difficulty === 'BOSS' || difficulty === 'GOD')
                    ? (stackedClosely ? 0.28 : (Math.abs(gun.vy) < 1.8 ? 0.24 : 0.12))
                    : 0.08);
            if (rng() < turnChance) {
                return true;
            }
        } else if (!lowAmmoPenalty && gun.vy > 5.2 && Math.abs(target.x - gun.x) > 260 && rng() < 0.08) {
            // While falling fast from high altitude far from the enemy, one turn shot lets us line up a diving shot
            return true;
        }
    }

    // Avoid upward idle-jitter shots when already hovering above the target
    if (aboveTargetBy > 95 && gun.y < bounds.bottom - 130) {
        return false;
    }

    const idleJitter = difficulty === 'ROOKIE' ? 0.03 : difficulty === 'SMART' ? 0.014 : 0.004;
    return rng() < idleJitter;
}

const CARD_PRIORITY = [
    'SPLIT_BARREL',
    'AEGIS_CORE',
    'VAMPIRIC_SHIELD',
    'FAST_HANDS',
    'FEATHER_FRAME',
    'SHIELD_PIERCE',
    'HOMING_ARC',
    'OPTIC_LOCK',
    'TURBO_CHAMBER',
    'DRUM_MAG',
    'HEAVY_CALIBER',
    'GROWTH_SHOT',
    'RICOCHET_SPLIT',
    'RICOCHET_PLUS',
    'PHASE_DODGE',
    'BLAST_CORE',
    'REVERSAL_ROUND',
    'THRUST_RECOIL'
];

const UNIQUE_CARD_IDS = new Set([
    'AEGIS_CORE',
    'OPTIC_LOCK',
    'SHIELD_PIERCE',
    'BLAST_CORE',
    'FAST_HANDS',
    'VAMPIRIC_SHIELD',
    'REVERSAL_ROUND',
    'HOMING_ARC',
    'PHASE_DODGE',
    'RICOCHET_SPLIT'
]);

const PERSONALITY_WEIGHTS = {
    TRICKSHOT: { RICOCHET_PLUS: -6, RICOCHET_SPLIT: -6, HOMING_ARC: -4, GROWTH_SHOT: -3 },
    AGGRESSOR: { TURBO_CHAMBER: -5, FAST_HANDS: -5, SPLIT_BARREL: -4, BLAST_CORE: -4, PHASE_DODGE: -3 },
    SNIPER: { OPTIC_LOCK: -6, FEATHER_FRAME: -4, SHIELD_PIERCE: -4, PHASE_DODGE: -3 },
    BALANCED: {}
};

export function pickAiCard(cards, existingCards = [], personality = 'BALANCED', opponentContext = null) {
    if (!cards || cards.length === 0) return null;
    const owned = new Set(existingCards);
    const bonusMap = PERSONALITY_WEIGHTS[personality] || {};
    const oppShielded = Boolean(opponentContext?.hasShieldBuild);
    let best = cards[0];
    let bestRank = 999;

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const duplicatePenalty = (owned.has(card.id) && UNIQUE_CARD_IDS.has(card.id)) ? 100 : 0;
        const completesSynergy = existingCards.length > 0 && CARD_SYNERGIES.some(
            syn => syn.requires.includes(card.id) && !owned.has(card.id) && syn.requires.every(r => r === card.id || owned.has(r))
        );
        const shieldAdjust = card.id === 'SHIELD_PIERCE' ? (oppShielded ? -6 : 4) : 0;
        const idx = CARD_PRIORITY.indexOf(card.id);
        const rank = (idx === -1 ? 50 : idx) + duplicatePenalty + (bonusMap[card.id] || 0) + shieldAdjust - (completesSynergy ? 10 : 0);
        if (rank < bestRank) {
            bestRank = rank;
            best = card;
        }
    }
    return best;
}

export function drawRandomCards(count = 3, ownedCardIds = [], rng = Math.random, mutatorId = 'NONE') {
    const ownedCounts = {};
    for (let i = 0; i < ownedCardIds.length; i++) {
        ownedCounts[ownedCardIds[i]] = (ownedCounts[ownedCardIds[i]] || 0) + 1;
    }

    const eligible = OVERDRIVE_CARDS.filter(card => {
        if (mutatorId === 'ONE_CHAMBER' && card.id === 'DRUM_MAG') return false;
        const current = ownedCounts[card.id] || 0;
        if (UNIQUE_CARD_IDS.has(card.id)) {
            return current < 1;
        }
        return current < 2;
    });

    let pool = eligible;
    if (pool.length < count) {
        const safeFallback = OVERDRIVE_CARDS.filter(card => {
            if (mutatorId === 'ONE_CHAMBER' && card.id === 'DRUM_MAG') return false;
            const current = ownedCounts[card.id] || 0;
            return !(UNIQUE_CARD_IDS.has(card.id) && current >= 1);
        });
        pool = safeFallback.length >= count ? safeFallback : OVERDRIVE_CARDS;
    }

    const workingPool = [...pool];
    const picked = [];
    while (picked.length < count && workingPool.length > 0) {
        const idx = Math.floor(rng() * workingPool.length);
        picked.push(workingPool.splice(idx, 1)[0]);
    }
    return picked;
}

export function drawVictoryDraftCards(count = 3, ownedCardIds = [], rng = Math.random, mutatorId = 'NONE', { guaranteeRare = false } = {}) {
    const ownedCounts = {};
    for (let i = 0; i < ownedCardIds.length; i++) {
        ownedCounts[ownedCardIds[i]] = (ownedCounts[ownedCardIds[i]] || 0) + 1;
    }
    const eligible = OVERDRIVE_CARDS.filter(card => {
        if (mutatorId === 'ONE_CHAMBER' && card.id === 'DRUM_MAG') return false;
        const current = ownedCounts[card.id] || 0;
        if (UNIQUE_CARD_IDS.has(card.id)) return current < 1;
        return current < 2;
    });
    const basePool = eligible.length >= count ? [...eligible] : drawRandomCards(count, ownedCardIds, rng, mutatorId);
    if (eligible.length < count) return basePool;

    const synergyPartners = new Set();
    for (let i = 0; i < CARD_SYNERGIES.length; i++) {
        const req = CARD_SYNERGIES[i].requires;
        const ownedInSyn = req.filter(r => (ownedCounts[r] || 0) > 0);
        if (ownedInSyn.length === req.length - 1) {
            const missing = req.find(r => !(ownedCounts[r] || 0));
            if (missing) synergyPartners.add(missing);
        }
    }

    const picked = [];
    const remaining = [...basePool];
    if (guaranteeRare) {
        const highTier = remaining.filter(c => c.tier === 'overdrive' || c.tier === 'rare');
        if (highTier.length > 0) {
            const synHigh = highTier.filter(c => synergyPartners.has(c.id));
            const src = synHigh.length > 0 ? synHigh : highTier;
            const chosen = src[Math.floor(rng() * src.length)];
            picked.push(chosen);
            const rIdx = remaining.findIndex(c => c.id === chosen.id);
            if (rIdx >= 0) remaining.splice(rIdx, 1);
        }
    }

    while (picked.length < count && remaining.length > 0) {
        let totalW = 0;
        const weights = remaining.map(c => {
            let w = 1.0;
            if (synergyPartners.has(c.id)) w *= 3.0;
            if (c.tier === 'overdrive') w *= 1.35;
            else if (c.tier === 'rare') w *= 1.15;
            totalW += w;
            return w;
        });
        let roll = rng() * totalW;
        let pickIdx = remaining.length - 1;
        for (let i = 0; i < weights.length; i++) {
            roll -= weights[i];
            if (roll <= 0) {
                pickIdx = i;
                break;
            }
        }
        picked.push(remaining.splice(pickIdx, 1)[0]);
    }
    return picked;
}

/**
 * Determines whether the AI should engage Gyro Air-Brake & Focus Aim Sweep this frame.
 */
export function decideAiHold(ctx) {
    const {
        gun,
        target,
        bullets,
        bounds,
        simTimeMs,
        difficulty,
        mutatorId
    } = ctx;

    if (!gun || !gun.alive || difficulty === 'ROOKIE') return false;
    if ((gun.focusHoldMs || 0) >= 620) return false;

    // Prevent holding while empty or during reload
    if (gun.isReloading || gun.ammo <= 0 || !gun.canShoot(simTimeMs, mutatorId)) {
        return false;
    }

    // 1. Air-Brake evasion: hover above threatening incoming bullet line when falling into it
    const airBrakeReadyVy = gun.mods?.fastAirBrake ? 0.35 : 0.8;
    if (gun.vy > airBrakeReadyVy) {
        const gcx = gun.x + gun.w / 2;
        const gcy = gun.y + gun.h / 2;
        for (let i = 0; i < bullets.length; i++) {
            const b = bullets[i];
            if (!b.active || b.isBlue === gun.isBlue) continue;
            const towardAi = (b.vx > 0 && b.x < gcx) || (b.vx < 0 && b.x > gcx);
            if (!towardAi) continue;
            const frames = Math.abs(gcx - b.x) / Math.max(2, Math.abs(b.vx));
            if (frames > 3 && frames < 24) {
                const bulletYAtImpact = b.y + b.h / 2 + b.vy * frames + 0.5 * (b.bulletGravity || 0) * frames * frames;
                const dyDown = bulletYAtImpact - gcy;
                if (dyDown > 14 && dyDown < 92) {
                    return true;
                }
            }
        }
    }

    // 2. Focus Sweep alignment for long-range precision shots (Railgun / OPTIC_LOCK / High-Tier)
    if (target && target.alive && (difficulty === 'GOD' || difficulty === 'BOSS' || gun.weapon.id === 'RAILGUN' || gun.mods?.fastFocusCharge)) {
        const facingTarget = (gun.facing === 1 && gun.x < target.x) || (gun.facing === -1 && gun.x > target.x);
        const distX = Math.abs(target.x - gun.x);
        const dy = Math.abs((target.y + target.h / 2) - (gun.y + gun.h / 2));
        if (facingTarget && distX > 220 && dy > 22 && dy < 135 && Math.abs(gun.vy) < 2.2) {
            if (gun.y > bounds.top + 48 && gun.y < bounds.bottom - 76) {
                return true;
            }
        }
    }
    return false;
}
