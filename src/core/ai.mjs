import { ARENA_BOTTOM, OVERDRIVE_CARDS } from './constants.mjs';
import { raycastArena } from './geometry.mjs';

export function decideAiAction({
    gun,
    target,
    bullets,
    supplyCrates,
    arenaObstacles,
    bounds,
    gravity,
    simTimeMs,
    difficulty,
    mutatorId,
    roundElapsedMs = 9999,
    rng = Math.random
}) {
    if (!gun.alive || gun.isBlue) return false;

    if (gun.isReloading) {
        const dangerNearFloor = gun.y > ARENA_BOTTOM - 95;
        const allowFastReload =
            difficulty === 'BOSS' ||
            difficulty === 'GOD' ||
            (difficulty === 'SMART' && dangerNearFloor && rng() < 0.55);
        if (!allowFastReload) return false;
    }

    if (!gun.canShoot(simTimeMs, mutatorId)) return false;

    const minThinkDelay =
        difficulty === 'ROOKIE' ? 400 :
        difficulty === 'SMART' ? 210 :
        difficulty === 'BOSS' ? 72 : 95;
    if (roundElapsedMs < minThinkDelay || simTimeMs - gun.lastShotTime < minThinkDelay) return false;

    const selfGravity = gravity * gun.mods.gravityMult;

    // 1. Incoming bullet evasion (non-Rookie)
    if (difficulty !== 'ROOKIE') {
        for (let i = 0; i < bullets.length; i++) {
            const b = bullets[i];
            if (!b.active || !b.isBlue) continue;
            const movingTowardAI = (b.vx > 0 && b.x < gun.x + gun.w) || (b.vx < 0 && b.x > gun.x);
            if (!movingTowardAI) continue;

            const distX = Math.abs((gun.x + gun.w / 2) - b.x);
            const framesToImpact = distX / Math.max(1, Math.abs(b.vx));

            if (framesToImpact > 2 && framesToImpact < 36) {
                const predictedSelfY = gun.y + gun.vy * framesToImpact + 0.5 * selfGravity * framesToImpact * framesToImpact;
                const predictedBulletY = b.y + b.vy * framesToImpact;
                const evadeThreshold = b.blastRadius > 0 ? 74 : 42;

                if (Math.abs((predictedSelfY + gun.h / 2) - predictedBulletY) < evadeThreshold) {
                    if (gun.vy >= -1.2 || predictedBulletY > gun.y + 6) {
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

    // 3. Supply crate interception
    const pose = gun.getBarrelPose();
    for (let i = 0; i < supplyCrates.length; i++) {
        const crate = supplyCrates[i];
        if (!crate.active) continue;
        const facingCrate = (gun.facing === 1 && crate.x > gun.x) || (gun.facing === -1 && crate.x < gun.x);
        if (facingCrate && Math.abs(pose.tipY - (crate.y + crate.h / 2)) < 42) {
            return true;
        }
    }

    // 4. Obstacle & ballistic interception attack
    const facingTarget = (gun.facing === 1 && gun.x < target.x) || (gun.facing === -1 && gun.x > target.x);
    if (facingTarget) {
        const targetCx = target.x + target.w / 2;
        const targetCy = target.y + target.h / 2;
        const distToTarget = Math.hypot(targetCx - pose.tipX, targetCy - pose.tipY);

        // Rocket self-splash guard: avoid shooting straight into a close bumper, crate, or barrel
        const rayHit = raycastArena(pose.tipX, pose.tipY, pose.dirX, pose.dirY, distToTarget, bounds, arenaObstacles);
        if (gun.weapon.blastRadius > 0 && rayHit.hitType !== 'NONE' && rayHit.hitType !== 'PORTAL') {
            const hitDist = Math.hypot(rayHit.x - pose.tipX, rayHit.y - pose.tipY);
            if (hitDist < 95) return false;
        }

        const blockedByBumper = rayHit.hitType === 'BUMPER';
        const blockedByCrate = rayHit.hitType === 'CRATE' && !gun.weapon.pierceCrates && !gun.mods.pierceCrates && rng() < 0.65;
        const barrelChance = rayHit.hitType === 'BARREL' && distToTarget > 140;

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

        if (!blockedByBumper && !blockedByCrate && (rayHit.hitType !== 'BARREL' || barrelChance)) {
            const spd = gun.weapon.bulletSpeed * gun.mods.bulletSpeedMult;
            const vxBullet = Math.max(4, Math.abs(pose.dirX * spd));
            const dx = Math.abs(targetCx - pose.tipX);
            const travelFrames = dx / vxBullet;
            const leadFactor =
                difficulty === 'BOSS' ? 0.97 :
                difficulty === 'GOD' ? 0.94 :
                difficulty === 'SMART' ? 0.68 : 0.12;
            const targetG = gravity * target.mods.gravityMult;
            const predictedTargetY = targetCy + (target.vy * travelFrames + 0.5 * targetG * travelFrames * travelFrames) * leadFactor;
            const predictedBulletY = pose.tipY + pose.dirY * spd * travelFrames;
            const aimTolerance =
                difficulty === 'BOSS' ? 30 :
                difficulty === 'GOD' ? 36 :
                difficulty === 'SMART' ? 50 : 68;

            if (Math.abs(predictedBulletY - predictedTargetY) < aimTolerance) {
                return true;
            }
        }
    }

    // 5. Climbing & controlled turnaround (avoid wasting final low-ammo rounds while facing away)
    if (target.y < gun.y - 110 && rng() < (difficulty === 'BOSS' || difficulty === 'GOD' ? 0.22 : 0.1)) {
        return true;
    }

    if (!facingTarget) {
        const lowAmmoPenalty = (gun.ammo <= 1 && gun.weapon.maxAmmo > 1) || mutatorId === 'ONE_CHAMBER';
        const turnChance = lowAmmoPenalty
            ? 0.04
            : ((difficulty === 'BOSS' || difficulty === 'GOD') ? (Math.abs(gun.vy) < 1.8 ? 0.28 : 0.14) : 0.08);
        if (rng() < turnChance) {
            return true;
        }
    }

    const idleJitter = difficulty === 'ROOKIE' ? 0.03 : difficulty === 'SMART' ? 0.014 : 0.004;
    return rng() < idleJitter;
}

const CARD_PRIORITY = [
    'AEGIS_CORE',
    'BLAST_CORE',
    'VAMPIRIC_SHIELD',
    'SPLIT_BARREL',
    'HOMING_ARC',
    'OPTIC_LOCK',
    'TURBO_CHAMBER',
    'FAST_HANDS',
    'REVERSAL_ROUND',
    'RICOCHET_PLUS',
    'GROWTH_SHOT',
    'HEAVY_CALIBER',
    'SHIELD_PIERCE',
    'DRUM_MAG',
    'THRUST_RECOIL',
    'FEATHER_FRAME'
];

const UNIQUE_CARD_IDS = new Set([
    'AEGIS_CORE',
    'OPTIC_LOCK',
    'SHIELD_PIERCE',
    'BLAST_CORE',
    'FAST_HANDS',
    'VAMPIRIC_SHIELD',
    'REVERSAL_ROUND',
    'HOMING_ARC'
]);

export function pickAiCard(cards, existingCards = []) {
    if (!cards || cards.length === 0) return null;
    const owned = new Set(existingCards);
    let best = cards[0];
    let bestRank = 999;

    for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const duplicatePenalty = (owned.has(card.id) && UNIQUE_CARD_IDS.has(card.id)) ? 100 : 0;
        const idx = CARD_PRIORITY.indexOf(card.id);
        const rank = (idx === -1 ? 50 : idx) + duplicatePenalty;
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
