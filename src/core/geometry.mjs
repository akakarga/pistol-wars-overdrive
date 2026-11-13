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

// Raycasts from (ox, oy) along unit vector (dx, dy) against arena bounds & obstacles.
export function raycastArena(ox, oy, dx, dy, maxDist, bounds, arenaObstacles) {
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
    return best;
}
