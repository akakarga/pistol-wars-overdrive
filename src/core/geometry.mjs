export function clampValue(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

// Exact Liang-Barsky segment vs static AABB intersection.
// Returns { t, nx, ny } in [0, 1] or null. Entry normal always opposes movement.
export function segmentHitsRect(x1, y1, x2, y2, rx, ry, rw, rh) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    let tMin = 0;
    let tMax = 1;
    let hitNx = 0;
    let hitNy = 0;

    if (Math.abs(dx) < 1e-8) {
        if (x1 < rx || x1 > rx + rw) return null;
    } else {
        const invDx = 1 / dx;
        let t1 = (rx - x1) * invDx;
        let t2 = (rx + rw - x1) * invDx;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tMin) {
            tMin = t1;
            hitNx = -Math.sign(dx);
            hitNy = 0;
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return null;
    }

    if (Math.abs(dy) < 1e-8) {
        if (y1 < ry || y1 > ry + rh) return null;
    } else {
        const invDy = 1 / dy;
        let t1 = (ry - y1) * invDy;
        let t2 = (ry + rh - y1) * invDy;
        if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
        }
        if (t1 > tMin) {
            tMin = t1;
            hitNx = 0;
            hitNy = -Math.sign(dy);
        }
        if (t2 < tMax) tMax = t2;
        if (tMin > tMax) return null;
    }

    if (hitNx === 0 && hitNy === 0) {
        const dLeft = Math.abs(x1 - rx);
        const dRight = Math.abs((rx + rw) - x1);
        const dTop = Math.abs(y1 - ry);
        const dBottom = Math.abs((ry + rh) - y1);
        const m = Math.min(dLeft, dRight, dTop, dBottom);
        if (m === dLeft) hitNx = -1;
        else if (m === dRight) hitNx = 1;
        else if (m === dTop) hitNy = -1;
        else hitNy = 1;
    }

    return { t: tMin, nx: hitNx, ny: hitNy };
}

// Exact closest squared distance between two moving points over t in [0, 1].
export function segmentDistSq(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
    const ox = ax1 - bx1;
    const oy = ay1 - by1;
    const rdx = (ax2 - ax1) - (bx2 - bx1);
    const rdy = (ay2 - ay1) - (by2 - by1);
    const denom = rdx * rdx + rdy * rdy;
    const t = denom < 1e-8 ? 0 : clampValue(-(ox * rdx + oy * rdy) / denom, 0, 1);
    const cx = ox + rdx * t;
    const cy = oy + rdy * t;
    return { distSq: cx * cx + cy * cy, t };
}

// Raycasts from (ox, oy) along unit vector (dx, dy) against arena bounds, obstacles, and optional dynamic targets.
export function raycastArena(ox, oy, dx, dy, maxDist, bounds, arenaObstacles = [], extraTargets = []) {
    const ex = ox + dx * maxDist;
    const ey = oy + dy * maxDist;
    let best = { t: 1, x: ex, y: ey, hitType: 'NONE', nx: 0, ny: 0, obs: null };

    const checkEdge = (tVal, nx, ny, type) => {
        if (tVal > 0 && tVal < best.t) {
            best = {
                t: tVal,
                x: ox + dx * maxDist * tVal,
                y: oy + dy * maxDist * tVal,
                hitType: type,
                nx,
                ny,
                obs: null
            };
        }
    };
    if (dx < -1e-6) checkEdge((bounds.left - ox) / (dx * maxDist), 1, 0, 'WALL');
    if (dx > 1e-6) checkEdge((bounds.right - ox) / (dx * maxDist), -1, 0, 'WALL');
    if (dy < -1e-6) checkEdge((bounds.top - oy) / (dy * maxDist), 0, 1, 'WALL');
    if (dy > 1e-6) checkEdge((bounds.bottom - oy) / (dy * maxDist), 0, -1, 'WALL');

    for (let i = 0; i < arenaObstacles.length; i++) {
        const obs = arenaObstacles[i];
        if (obs.type === 'CAPACITOR' && (obs.hp ?? 1) <= 0) continue;
        const hit = segmentHitsRect(ox, oy, ex, ey, obs.x, obs.y, obs.w, obs.h);
        if (hit && hit.t < best.t) {
            best = {
                t: hit.t,
                x: ox + (ex - ox) * hit.t,
                y: oy + (ey - oy) * hit.t,
                hitType: obs.type,
                nx: hit.nx,
                ny: hit.ny,
                obs
            };
        }
    }

    for (let i = 0; i < extraTargets.length; i++) {
        const tgt = extraTargets[i];
        if (!tgt) continue;
        const hit = segmentHitsRect(ox, oy, ex, ey, tgt.x, tgt.y, tgt.w, tgt.h);
        if (hit && hit.t < best.t) {
            best = {
                t: hit.t,
                x: ox + (ex - ox) * hit.t,
                y: oy + (ey - oy) * hit.t,
                hitType: tgt.type || tgt.kind || 'ENEMY',
                nx: hit.nx,
                ny: hit.ny,
                obs: tgt.obj || tgt
            };
        }
    }
    return best;
}

export function traceMultiBounceRay(ox, oy, dx, dy, maxDist, maxBounces, bounds, arenaObstacles = [], extraTargets = [], zones = []) {
    const segments = [];
    let curX = ox;
    let curY = oy;
    let curDx = dx;
    let curDy = dy;
    let remDist = maxDist;
    let bouncesLeft = Math.max(0, maxBounces | 0);
    let wallBounceCount = 0;
    const maxWallBounceSteps = Math.max(1, (maxBounces | 0) + 8);
    let portalUsed = false;
    const hasZones = Array.isArray(zones) && zones.length > 0;

    for (let iter = 0; iter < 64 && remDist > 20; iter++) {
        const stepCap = hasZones ? Math.min(remDist, 54) : remDist;
        const hit = raycastArena(curX, curY, curDx, curDy, stepCap, bounds, arenaObstacles, extraTargets);
        const segLen = Math.hypot(hit.x - curX, hit.y - curY);
        const prevSeg = segments.length > 0 ? segments[segments.length - 1] : null;
        const canMergeStraightNone = Boolean(
            prevSeg &&
            prevSeg.hitType === 'NONE' &&
            prevSeg.bounceIdx === wallBounceCount &&
            prevSeg._dx === curDx &&
            prevSeg._dy === curDy
        );
        if (canMergeStraightNone) {
            prevSeg.x2 = hit.x;
            prevSeg.y2 = hit.y;
            prevSeg.hitType = hit.hitType;
            prevSeg.nx = hit.nx;
            prevSeg.ny = hit.ny;
            prevSeg.obs = hit.obs;
        } else {
            segments.push({
                x1: curX,
                y1: curY,
                x2: hit.x,
                y2: hit.y,
                hitType: hit.hitType,
                nx: hit.nx,
                ny: hit.ny,
                obs: hit.obs,
                bounceIdx: wallBounceCount,
                _dx: curDx,
                _dy: curDy
            });
        }
        remDist -= segLen;
        if (remDist <= 20) break;

        if (hit.hitType === 'NONE' && hasZones) {
            const mx = (curX + hit.x) * 0.5;
            const my = (curY + hit.y) * 0.5;
            let deflected = false;
            for (let z = 0; z < zones.length; z++) {
                const zone = zones[z];
                if (zone.kind === 'GRAV_WELL') {
                    const gdx = zone.cx - mx;
                    const gdy = zone.cy - my;
                    const gd = Math.hypot(gdx, gdy);
                    if (gd > 8 && gd <= zone.radius * 1.1) {
                        const pull = 0.18 * (1 - gd / (zone.radius * 1.18));
                        curDx += (gdx / gd) * pull;
                        curDy += (gdy / gd) * pull;
                        deflected = true;
                    }
                } else if (zone.kind === 'UPDRAFT' &&
                    mx >= zone.x && mx <= zone.x + zone.w && my >= zone.y && my <= zone.y + zone.h) {
                    curDy += (zone.liftY || -0.36) * 0.38;
                    deflected = true;
                }
            }
            if (deflected) {
                const n = Math.hypot(curDx, curDy) || 1;
                curDx /= n;
                curDy /= n;
            }
            curX = hit.x;
            curY = hit.y;
            continue;
        }

        if (hit.hitType === 'MIRROR' && hit.obs) {
            if (wallBounceCount >= maxWallBounceSteps) break;
            wallBounceCount++;
            const slope = hit.obs.mirrorSlope >= 0 ? 1 : -1;
            const prevDx = curDx;
            const prevDy = curDy;
            if (slope >= 0) {
                curDx = prevDy;
                curDy = prevDx;
            } else {
                curDx = -prevDy;
                curDy = -prevDx;
            }
            const mcx = hit.obs.x + hit.obs.w * 0.5;
            const mcy = hit.obs.y + hit.obs.h * 0.5;
            curX = mcx + curDx * (hit.obs.w * 0.55 + 6);
            curY = mcy + curDy * (hit.obs.h * 0.55 + 6);
            continue;
        }

        if (hit.hitType === 'BUMPER' || (hit.hitType === 'WALL' && bouncesLeft > 0)) {
            if (wallBounceCount >= maxWallBounceSteps) break;
            wallBounceCount++;
            if (hit.hitType === 'WALL') bouncesLeft--;
            if (hit.nx !== 0) curDx = -curDx;
            if (hit.ny !== 0) curDy = -curDy;
            curX = hit.x + curDx * 2.5;
            curY = hit.y + curDy * 2.5;
            continue;
        }

        if (hit.hitType === 'PORTAL' && hit.obs && !portalUsed) {
            const entry = hit.obs;
            const twin = (typeof entry.pairIndex === 'number' && arenaObstacles[entry.pairIndex]?.type === 'PORTAL')
                ? arenaObstacles[entry.pairIndex]
                : arenaObstacles.find(o => o.type === 'PORTAL' && o !== entry);
            if (twin) {
                portalUsed = true;
                const exitCx = twin.x + twin.w / 2;
                const exitCy = twin.y + twin.h / 2;
                const lastSeg = segments[segments.length - 1];
                lastSeg.portalExitX = exitCx;
                lastSeg.portalExitY = exitCy;
                lastSeg.portalColor = entry.color || twin.color || '#22d3ee';
                curX = exitCx + curDx * (twin.w * 0.55 + 6);
                curY = exitCy + curDy * (twin.h * 0.55 + 6);
                continue;
            }
        }
        if (hit.hitType === 'PRISM' && hit.obs) {
            const lastSeg = segments[segments.length - 1];
            lastSeg.prismHit = true;
            break;
        }
        break;
    }
    return segments;
}
