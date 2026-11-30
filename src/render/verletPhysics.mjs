// Real-time Verlet Integration Physics Engine for Weapon Lanyards, Arena Chains & Polygon Gibs

export class VerletRope {
    constructor(anchorX, anchorY, segmentCount = 6, segmentLen = 6.5, color = '#38bdf8', thickness = 2.2) {
        this.segmentLen = segmentLen;
        this.color = color;
        this.thickness = thickness;
        this.nodes = [];
        for (let i = 0; i < segmentCount; i++) {
            const y = anchorY + i * segmentLen;
            this.nodes.push({
                x: anchorX,
                y,
                oldX: anchorX,
                oldY: y,
                pinned: i === 0
            });
        }
    }

    setAnchor(x, y, kickVx = 0, kickVy = 0) {
        if (this.nodes.length === 0) return;
        const n0 = this.nodes[0];
        const jumpDist = Math.hypot(x - n0.x, y - n0.y);
        n0.x = x;
        n0.y = y;
        n0.oldX = x;
        n0.oldY = y;

        // If anchor teleports (spawn, round reset, portal warp), reset chain cleanly below anchor
        if (jumpDist > 42 || !Number.isFinite(jumpDist)) {
            for (let i = 1; i < this.nodes.length; i++) {
                const ny = y + i * this.segmentLen;
                this.nodes[i].x = x;
                this.nodes[i].y = ny;
                this.nodes[i].oldX = x;
                this.nodes[i].oldY = ny;
            }
            return;
        }

        if (kickVx !== 0 || kickVy !== 0) {
            const clampedKx = Math.max(-8, Math.min(8, kickVx));
            const clampedKy = Math.max(-8, Math.min(8, kickVy));
            for (let i = 1; i < this.nodes.length; i++) {
                const factor = i / this.nodes.length;
                this.nodes[i].oldX = this.nodes[i].x - clampedKx * factor * 0.18;
                this.nodes[i].oldY = this.nodes[i].y - clampedKy * factor * 0.18;
            }
        }
    }

    applyRadialImpulse(cx, cy, forceX, forceY, radius) {
        const rSq = radius * radius;
        const maxF = 6;
        const fx = Math.max(-maxF, Math.min(maxF, forceX));
        const fy = Math.max(-maxF, Math.min(maxF, forceY));
        for (let i = 1; i < this.nodes.length; i++) {
            const n = this.nodes[i];
            const dx = n.x - cx;
            const dy = n.y - cy;
            const dSq = dx * dx + dy * dy;
            if (dSq < rSq && dSq > 0.0001) {
                const falloff = 1 - Math.sqrt(dSq) / radius;
                n.oldX -= fx * falloff * 0.35;
                n.oldY -= fy * falloff * 0.35;
            }
        }
    }

    step(dt = 1, gravity = 0.26, damping = 0.92, iterations = 6) {
        // Clamp effective step to [0.1, 1.0] so frame-time spikes never amplify Verlet velocity
        const stepScale = Math.min(1.0, Math.max(0.1, Number.isFinite(dt) ? dt : 1.0));
        const maxVel = this.segmentLen * 1.6;
        const root = this.nodes[0];
        const maxChainReach = this.segmentLen * this.nodes.length * 1.15;

        for (let i = 1; i < this.nodes.length; i++) {
            const n = this.nodes[i];
            if (n.pinned) continue;
            const rawVx = (n.x - n.oldX) * damping;
            const rawVy = (n.y - n.oldY) * damping;
            const vx = Math.max(-maxVel, Math.min(maxVel, rawVx));
            const vy = Math.max(-maxVel, Math.min(maxVel, rawVy));
            n.oldX = n.x;
            n.oldY = n.y;
            n.x += vx * stepScale;
            n.y += (vy + gravity) * stepScale;
        }

        for (let iter = 0; iter < iterations; iter++) {
            for (let i = 0; i < this.nodes.length - 1; i++) {
                const a = this.nodes[i];
                const b = this.nodes[i + 1];
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 0.0001;
                const diff = (this.segmentLen - dist) / dist;
                if (a.pinned) {
                    b.x += dx * diff;
                    b.y += dy * diff;
                } else if (b.pinned) {
                    a.x -= dx * diff;
                    a.y -= dy * diff;
                } else {
                    const half = diff * 0.5;
                    a.x -= dx * half;
                    a.y -= dy * half;
                    b.x += dx * half;
                    b.y += dy * half;
                }
            }
        }

        // Hard safety tether: prevent any node from ever diverging away from anchor or flipping above anchor
        if (root) {
            for (let i = 1; i < this.nodes.length; i++) {
                const n = this.nodes[i];
                if (n.y < root.y + i * 1.5) {
                    n.y = root.y + i * 1.5;
                    n.oldY = n.y;
                }
                const rx = n.x - root.x;
                const ry = n.y - root.y;
                const rDist = Math.hypot(rx, ry);
                const maxAllowed = Math.min(maxChainReach, i * this.segmentLen * 1.25);
                if (rDist > maxAllowed && rDist > 0.0001) {
                    const scale = maxAllowed / rDist;
                    n.x = root.x + rx * scale;
                    n.y = root.y + ry * scale;
                    n.oldX = n.x;
                    n.oldY = n.y;
                }
            }
        }
    }
}

export class VerletWorld {
    constructor() {
        this.blueLanyard = new VerletRope(240, 360, 6, 5.5, '#38bdf8', 2.2);
        this.redLanyard = new VerletRope(1040, 360, 6, 5.5, '#f43f5e', 2.2);
        this.arenaChains = [];
        this.shatterGibs = [];
    }

    setupArenaChains(arenaId, bounds) {
        this.arenaChains = [];
        const topY = bounds ? bounds.top : 108;
        const leftX = bounds ? bounds.left : 90;
        const rightX = bounds ? bounds.right : 1190;
        const spanW = rightX - leftX;

        const colorMap = {
            CYBER: '#38bdf8',
            FOUNDRY: '#f97316',
            ORBITAL: '#a855f7',
            CANYON: '#eab308',
            REACTOR: '#10b981',
            PORTAL_LAB: '#c084fc',
            SLIPSTREAM: '#22d3ee'
        };
        const chainColor = colorMap[arenaId] || '#64748b';
        const anchors = [0.22, 0.38, 0.62, 0.78];
        for (let i = 0; i < anchors.length; i++) {
            const ax = leftX + spanW * anchors[i];
            const segs = (i === 1 || i === 2) ? 8 : 6;
            const len = arenaId === 'FOUNDRY' ? 8.5 : 7.0;
            this.arenaChains.push(new VerletRope(ax, topY + 2, segs, len, chainColor, 2.0));
        }
    }

    spawnPolygonGibs(x, y, primaryColor = '#38bdf8') {
        const templates = [
            // Slide top polygon
            { pts: [[-14, -4], [14, -4], [16, 3], [-12, 3]], color: primaryColor },
            // Barrel nose polygon
            { pts: [[-8, -3], [11, -3], [11, 3], [-8, 3]], color: '#e2e8f0' },
            // Grip angled polygon
            { pts: [[-6, -8], [5, -8], [2, 9], [-8, 7]], color: '#1e293b' },
            // Trigger guard & core
            { pts: [[-7, -5], [7, -5], [5, 6], [-5, 6]], color: '#f59e0b' },
            // Rear striker cap
            { pts: [[-6, -4], [6, -2], [4, 5], [-6, 4]], color: '#94a3b8' }
        ];
        for (let i = 0; i < templates.length; i++) {
            if (this.shatterGibs.length >= 25) this.shatterGibs.shift();
            const tpl = templates[i];
            const ang = (Math.PI * 2 * i) / templates.length + (Math.random() - 0.5) * 0.5;
            const spd = 4.5 + Math.random() * 6.5;
            this.shatterGibs.push({
                x: x + (Math.random() - 0.5) * 8,
                y: y + (Math.random() - 0.5) * 8,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 3.5,
                angle: Math.random() * Math.PI * 2,
                vAngle: (Math.random() - 0.5) * 0.38,
                pts: tpl.pts,
                color: tpl.color,
                life: 150,
                maxLife: 150
            });
        }
    }

    applyShockwave(x, y, radius, strength = 6.5) {
        const reach = Math.max(48, radius * 1.35);
        const applyToRope = (rope) => {
            for (let i = 1; i < rope.nodes.length; i++) {
                const n = rope.nodes[i];
                const dx = n.x - x;
                const dy = n.y - y;
                const d = Math.hypot(dx, dy);
                if (d < reach && d > 0.001) {
                    const f = (1 - d / reach) * strength;
                    n.oldX -= (dx / d) * f;
                    n.oldY -= (dy / d) * f;
                }
            }
        };
        applyToRope(this.blueLanyard);
        applyToRope(this.redLanyard);
        for (let c = 0; c < this.arenaChains.length; c++) {
            applyToRope(this.arenaChains[c]);
        }
    }

    step(sim, dt = 1, p1Color = '#38bdf8', p2Color = '#f43f5e', options = {}) {
        const bounds = sim && typeof sim.getArenaBounds === 'function'
            ? sim.getArenaBounds()
            : { left: 90, right: 1190, top: 108, bottom: 632 };
        const arenaId = sim && typeof sim.getEffectiveArena === 'function' ? sim.getEffectiveArena() : 'CYBER';
        const gravity = arenaId === 'ORBITAL' ? 0.09 : (arenaId === 'SLIPSTREAM' ? 0.16 : 0.28);
        const skipRopes = Boolean(options && options.skipRopes);

        if (!skipRopes) {
            if (sim && sim.blueGun && sim.blueGun.alive) {
                const g = sim.blueGun;
                const gripX = g.x + g.w * 0.5 - g.facing * 12;
                const gripY = g.y + g.h * 0.5 + 10;
                this.blueLanyard.color = p1Color;
                this.blueLanyard.setAnchor(gripX, gripY, -g.vx * 0.25, -g.vy * 0.25);
                this.blueLanyard.step(dt, gravity, 0.95, 4);
            }

            if (sim && sim.redGun && sim.redGun.alive) {
                const g = sim.redGun;
                const gripX = g.x + g.w * 0.5 - g.facing * 12;
                const gripY = g.y + g.h * 0.5 + 10;
                this.redLanyard.color = p2Color;
                this.redLanyard.setAnchor(gripX, gripY, -g.vx * 0.25, -g.vy * 0.25);
                this.redLanyard.step(dt, gravity, 0.95, 4);
            }

            const bullets = (sim && sim.bullets) || [];
            for (let c = 0; c < this.arenaChains.length; c++) {
                const chain = this.arenaChains[c];
                for (let b = 0; b < bullets.length; b++) {
                    const bul = bullets[b];
                    if (!bul.active) continue;
                    chain.applyRadialImpulse(
                        bul.x + bul.w * 0.5,
                        bul.y + bul.h * 0.5,
                        bul.vx * 0.28,
                        bul.vy * 0.28,
                        44
                    );
                }
                chain.step(dt, gravity * 0.9, 0.975, 4);
            }
        }

        for (let i = this.shatterGibs.length - 1; i >= 0; i--) {
            const gib = this.shatterGibs[i];
            gib.vy += 0.26 * dt;
            gib.x += gib.vx * dt;
            gib.y += gib.vy * dt;
            gib.angle += gib.vAngle * dt;
            if (gib.x < bounds.left + 8) {
                gib.x = bounds.left + 8;
                gib.vx = Math.abs(gib.vx) * 0.62;
            } else if (gib.x > bounds.right - 8) {
                gib.x = bounds.right - 8;
                gib.vx = -Math.abs(gib.vx) * 0.62;
            }
            if (gib.y > bounds.bottom - 6) {
                gib.y = bounds.bottom - 6;
                gib.vy = -Math.abs(gib.vy) * 0.48;
                gib.vx *= 0.82;
                gib.vAngle *= 0.75;
            }
            gib.life -= dt;
            if (gib.life <= 0) {
                this.shatterGibs.splice(i, 1);
            }
        }
    }
}
