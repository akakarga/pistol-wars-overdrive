import { CARD_SYNERGIES } from '../core/constants.mjs';

const SP_W = 228;
const SP_H = 104;
const SP_WALL_L = 10;
const SP_WALL_R = 218;
const SP_WALL_T = 10;
const SP_WALL_B = 94;

const spClamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const spLerp = (a, b, t) => a + (b - a) * t;

function spChain(pts, t) {
    let total = 0;
    const lens = [];
    for (let i = 0; i < pts.length - 1; i++) {
        const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        lens.push(d);
        total += d;
    }
    let target = spClamp(t, 0, 1) * (total || 1);
    for (let i = 0; i < lens.length; i++) {
        if (target <= lens[i] || i === lens.length - 1) {
            const segT = lens[i] > 0 ? target / lens[i] : 0;
            return {
                x: spLerp(pts[i][0], pts[i + 1][0], segT),
                y: spLerp(pts[i][1], pts[i + 1][1], segT),
                segIndex: i,
                segT
            };
        }
        target -= lens[i];
    }
    const last = pts[pts.length - 1];
    return { x: last[0], y: last[1], segIndex: pts.length - 2, segT: 1 };
}

function spDrawRing(ctx, x, y, r, color, alpha = 0.85, lineW = 1.6) {
    if (alpha <= 0.01 || r <= 0.5) return;
    ctx.save();
    ctx.globalAlpha = spClamp(alpha, 0, 1);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
}

function spDrawGun(ctx, x, y, angle, facing, color, opts = {}) {
    ctx.save();
    ctx.translate(x, y);
    if (opts.auraColor) {
        ctx.strokeStyle = opts.auraColor;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, opts.auraR || 15, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }
    if (opts.shield) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.scale(facing < 0 ? -1 : 1, 1);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.fillRect(-10, -4, 19, 6);
    ctx.fillRect(-9, 2, 5, 7);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-6, -3, 12, 2);
    ctx.restore();
}

function spDrawBullet(ctx, x, y, r, color, tailPts = []) {
    if (tailPts.length > 1) {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineCap = 'round';
        for (let i = 1; i < tailPts.length; i++) {
            ctx.globalAlpha = (i / tailPts.length) * 0.48;
            ctx.lineWidth = Math.max(1.0, r * (i / tailPts.length) * 0.95);
            ctx.beginPath();
            ctx.moveTo(tailPts[i - 1][0], tailPts[i - 1][1]);
            ctx.lineTo(tailPts[i][0], tailPts[i][1]);
            ctx.stroke();
        }
        ctx.restore();
    }
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.1, r * 0.42), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function spDrawCrate(ctx, x, y, w, h, intact = true, breakP = 0) {
    ctx.save();
    if (intact) {
        ctx.fillStyle = 'rgba(217, 119, 6, 0.28)';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.4;
        ctx.fillRect(x, y, w, h);
        ctx.strokeRect(x, y, w, h);
        ctx.beginPath();
        ctx.moveTo(x + 2, y + 2);
        ctx.lineTo(x + w - 2, y + h - 2);
        ctx.stroke();
    } else if (breakP < 1) {
        const spread = breakP * 14;
        ctx.globalAlpha = 1 - breakP;
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(x - spread, y - spread * 0.6, 5, 4);
        ctx.fillRect(x + w + spread * 0.7, y + h * 0.3 - spread, 5, 4);
        ctx.fillRect(x + w * 0.4, y + h + spread * 0.5, 4, 4);
    }
    ctx.restore();
}

const CARD_SCENES = {
    RICOCHET_PLUS(ctx, t, p) {
        const pts = [[38, 60], [108, 12], [214, 52], [186, 62]];
        spDrawGun(ctx, 28, 64, -0.42, 1, p.blue);
        spDrawGun(ctx, 192, 62, 0, -1, p.red);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.restore();
        if (t < 0.88) {
            const pos = spChain(pts, t / 0.88);
            const prev = spChain(pts, Math.max(0, t / 0.88 - 0.1));
            spDrawBullet(ctx, pos.x, pos.y, 3.6, p.gold, [[prev.x, prev.y], [pos.x, pos.y]]);
            if (t >= 0.3 && t < 0.55) spDrawRing(ctx, 108, 12, (t - 0.3) * 48, p.gold, 0.8);
            if (t >= 0.68 && t < 0.9) spDrawRing(ctx, 214, 52, (t - 0.68) * 48, p.amber, 0.8);
        } else {
            spDrawRing(ctx, 192, 62, 6 + ((t - 0.88) / 0.12) * 14, p.gold, 1, 2);
        }
    },
    SPLIT_BARREL(ctx, t, p) {
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        if (t >= 0.08 && t < 0.86) {
            const u = (t - 0.08) / 0.78;
            [-14, 14].forEach(off => {
                const bx = spLerp(40, 190, u);
                const by = 54 + off * u;
                spDrawBullet(ctx, bx, by, 3.4, p.orange, [[Math.max(40, bx - 18), spLerp(54, 54 + off, Math.max(0, u - 0.15))], [bx, by]]);
            });
        } else if (t >= 0.86) {
            spDrawRing(ctx, 190, 54, 8 + ((t - 0.86) / 0.14) * 14, p.orange, 0.9, 1.8);
        }
    },
    TURBO_CHAMBER(ctx, t, p) {
        spDrawGun(ctx, 30, 52, 0, 1, p.blue, { auraColor: p.emerald, auraR: 15 });
        spDrawGun(ctx, 194, 52, 0, -1, p.red);
        const barProg = t < 0.35 ? t / 0.35 : 1;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(16, 72, 40, 5);
        ctx.fillStyle = p.emerald;
        ctx.fillRect(16, 72, 40 * barProg, 5);
        [0.14, 0.32, 0.50, 0.68].forEach(st => {
            if (t >= st && t < st + 0.34) {
                const bx = spLerp(42, 190, (t - st) / 0.34);
                spDrawBullet(ctx, bx, 52, 3.1, p.emerald, [[Math.max(42, bx - 18), 52], [bx, 52]]);
            }
        });
    },
    HEAVY_CALIBER(ctx, t, p) {
        spDrawGun(ctx, 28, 56, 0, 1, p.blue);
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        const midCrash = t >= 0.36;
        const crateBroken = t >= 0.56;
        spDrawCrate(ctx, 126, 42, 16, 28, !crateBroken, spClamp((t - 0.56) / 0.3, 0, 1));
        if (!midCrash) {
            const rx = spLerp(182, 86, t / 0.36);
            spDrawBullet(ctx, rx, 56, 2.8, p.red, [[rx + 12, 56], [rx, 56]]);
        } else if (t < 0.54) {
            spDrawRing(ctx, 90, 56, 4 + (t - 0.36) * 56, p.gold, 0.9);
        }
        if (t >= 0.05 && t < 0.9) {
            const bx = spLerp(40, 188, (t - 0.05) / 0.85);
            spDrawBullet(ctx, bx, 56, 5.2, p.blue, [[Math.max(40, bx - 18), 56], [bx, 56]]);
        }
    },
    AEGIS_CORE(ctx, t, p) {
        const hitAt = 0.56;
        spDrawGun(ctx, 46, 56, 0, 1, p.blue, { shield: t < hitAt });
        spDrawGun(ctx, 192, 56, 0, -1, p.red);
        if (t < hitAt) {
            const bx = spLerp(180, 58, t / hitAt);
            spDrawBullet(ctx, bx, 56, 3.5, p.red, [[Math.min(180, bx + 16), 56], [bx, 56]]);
        } else {
            const lp = (t - hitAt) / (1 - hitAt);
            spDrawRing(ctx, 46, 56, 12 + lp * 22, p.cyan, 1 - lp, 2);
        }
    },
    FEATHER_FRAME(ctx, t, p) {
        const dodgeY = t < 0.5 ? spLerp(46, 72, Math.min(1, t * 3)) : 72;
        spDrawGun(ctx, 44, dodgeY, 0, 1, p.blue, { auraColor: t >= 0.48 ? p.cyan : null, auraR: 16 });
        spDrawGun(ctx, 192, 48, 0, -1, p.red);
        if (t < 0.72) {
            const bx = spLerp(180, 14, t / 0.72);
            spDrawBullet(ctx, bx, 46, 3.3, p.red, [[Math.min(180, bx + 18), 46], [bx, 46]]);
        }
        if (t >= 0.45 && t < 0.85) {
            const lp = (t - 0.45) / 0.4;
            spDrawRing(ctx, 44, dodgeY, 10 + lp * 16, p.cyan, 1 - lp, 1.8);
            const cx = spLerp(56, 186, lp);
            spDrawBullet(ctx, cx, dodgeY, 3.5, p.gold, [[Math.max(56, cx - 18), dodgeY], [cx, dodgeY]]);
        }
    },
    OPTIC_LOCK(ctx, t, p) {
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawGun(ctx, 192, 54, 0, -1, p.red);
        ctx.save();
        ctx.strokeStyle = p.emerald;
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(40, 54);
        ctx.lineTo(188, 54);
        ctx.stroke();
        ctx.restore();
        if (t >= 0.25 && t < 0.78) {
            const bx = spLerp(40, 188, (t - 0.25) / 0.53);
            spDrawBullet(ctx, bx, 54, 3.4, p.emerald, [[Math.max(40, bx - 30), 54], [bx, 54]]);
        } else if (t >= 0.78) {
            spDrawRing(ctx, 190, 54, 6 + ((t - 0.78) / 0.22) * 16, p.emerald, 1, 1.8);
        }
    },
    DRUM_MAG(ctx, t, p) {
        spDrawGun(ctx, 30, 52, 0, 1, p.blue);
        spDrawGun(ctx, 194, 52, 0, -1, p.red);
        for (let i = 0; i < 6; i++) {
            const isCritSlot = i >= 4;
            ctx.fillStyle = isCritSlot ? p.gold : p.blue;
            ctx.fillRect(16 + i * 7, 72, 5, 6);
        }
        [0.18, 0.52].forEach(st => {
            if (t >= st && t < st + 0.38) {
                const bx = spLerp(42, 188, (t - st) / 0.38);
                spDrawBullet(ctx, bx, 52, 3.8, p.gold, [[Math.max(42, bx - 22), 52], [bx, 52]]);
            }
        });
    },
    SHIELD_PIERCE(ctx, t, p) {
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawCrate(ctx, 102, 40, 14, 28, true, 0);
        spDrawGun(ctx, 190, 54, 0, -1, p.red, { shield: true });
        if (t >= 0.1 && t < 0.85) {
            const bx = spLerp(40, 192, (t - 0.1) / 0.75);
            spDrawBullet(ctx, bx, 54, 3.7, p.gold, [[Math.max(40, bx - 24), 54], [bx, 54]]);
            if (Math.abs(bx - 109) < 8) spDrawRing(ctx, 109, 54, 8, p.violet, 0.85);
            if (Math.abs(bx - 182) < 9) spDrawRing(ctx, 182, 54, 12, p.gold, 0.95);
        } else if (t >= 0.85) {
            spDrawRing(ctx, 192, 54, 6 + ((t - 0.85) / 0.15) * 16, p.red, 1, 2);
        }
    },
    BLAST_CORE(ctx, t, p) {
        spDrawGun(ctx, 28, 56, 0, 1, p.blue);
        spDrawGun(ctx, 192, 48, 0, -1, p.red);
        if (t < 0.52) {
            const bx = spLerp(40, 174, t / 0.52);
            spDrawBullet(ctx, bx, 58, 4.0, p.orange, [[Math.max(40, bx - 18), 58], [bx, 58]]);
        } else {
            const lp = (t - 0.52) / 0.48;
            spDrawRing(ctx, 174, 58, 6 + lp * 36, p.orange, 1 - lp, 2.4);
            spDrawRing(ctx, 174, 58, 4 + lp * 22, p.gold, 1 - lp, 1.4);
        }
    },
    THRUST_RECOIL(ctx, t, p) {
        const ju = spClamp(t / 0.46, 0, 1);
        const gy = 76 - Math.sin(ju * Math.PI * 0.7) * 46;
        spDrawGun(ctx, 44, gy, -0.35 + ju * 0.35, 1, p.blue);
        spDrawGun(ctx, 194, 48, 0, -1, p.red);
        if (t < 0.35) {
            spDrawRing(ctx, 42, 80, 4 + (t / 0.35) * 12, p.amber, 0.8 - t, 1.4);
        }
        if (t >= 0.42 && t < 0.92) {
            const bx = spLerp(56, 188, (t - 0.42) / 0.5);
            spDrawBullet(ctx, bx, 44, 4.4, p.amber, [[Math.max(56, bx - 20), 44], [bx, 44]]);
        }
    },
    FAST_HANDS(ctx, t, p) {
        spDrawGun(ctx, 30, 54, 0, 1, p.blue, { auraColor: t >= 0.38 ? p.gold : null, auraR: 15 });
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(16, 22, 58, 6);
        ctx.fillStyle = p.emerald;
        ctx.fillRect(38, 22, 36, 6);
        ctx.fillStyle = t >= 0.38 ? p.gold : p.cyan;
        ctx.fillRect(16, 22, 58 * Math.min(1, t / 0.46), 6);
        if (t >= 0.38 && t < 0.88) {
            const bx = spLerp(42, 188, (t - 0.38) / 0.5);
            spDrawBullet(ctx, bx, 54, 3.8, p.gold, [[Math.max(42, bx - 24), 54], [bx, 54]]);
        }
    },
    HOMING_ARC(ctx, t, p) {
        const ry = 62 - Math.sin(t * Math.PI * 1.4) * 24;
        spDrawGun(ctx, 28, 36, -0.18, 1, p.blue);
        spDrawGun(ctx, 194, ry, 0, -1, p.red);
        if (t < 0.88) {
            const u = t / 0.88;
            const cx = 116;
            const cy = 18;
            const bx = (1 - u) * (1 - u) * 40 + 2 * (1 - u) * u * cx + u * u * 190;
            const by = (1 - u) * (1 - u) * 36 + 2 * (1 - u) * u * cy + u * u * ry;
            const pu = Math.max(0, u - 0.1);
            const px = (1 - pu) * (1 - pu) * 40 + 2 * (1 - pu) * pu * cx + pu * pu * 190;
            const py = (1 - pu) * (1 - pu) * 36 + 2 * (1 - pu) * pu * cy + pu * pu * ry;
            spDrawBullet(ctx, bx, by, 3.5, p.blue, [[px, py], [bx, by]]);
        } else {
            spDrawRing(ctx, 192, ry, 6 + ((t - 0.88) / 0.12) * 14, p.blue, 1, 1.8);
        }
    },
    VAMPIRIC_SHIELD(ctx, t, p) {
        const clashAt = 0.48;
        spDrawGun(ctx, 32, 56, 0, 1, p.blue, { shield: t >= clashAt });
        spDrawGun(ctx, 192, 56, 0, -1, p.red);
        if (t < clashAt) {
            const u = t / clashAt;
            const bx1 = spLerp(44, 112, u);
            const bx2 = spLerp(180, 112, u);
            spDrawBullet(ctx, bx1, 56, 3.4, p.blue, [[Math.max(44, bx1 - 14), 56], [bx1, 56]]);
            spDrawBullet(ctx, bx2, 56, 3.4, p.red, [[Math.min(180, bx2 + 14), 56], [bx2, 56]]);
        } else {
            const lp = (t - clashAt) / (1 - clashAt);
            spDrawRing(ctx, 112, 56, 5 + lp * 18, p.gold, 1 - lp, 2);
            spDrawRing(ctx, 32, 56, 13 + (1 - lp) * 6, p.emerald, 0.9, 1.8);
        }
    },
    REVERSAL_ROUND(ctx, t, p) {
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawGun(ctx, 128, 56, 0, -1, p.red);
        const pts = [[40, 32], [198, 32], [202, 58], [134, 58]];
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.3)';
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.restore();
        if (t < 0.88) {
            const u = t / 0.88;
            const pos = spChain(pts, u);
            const prev = spChain(pts, Math.max(0, u - 0.1));
            spDrawBullet(ctx, pos.x, pos.y, 3.5, p.violet, [[prev.x, prev.y], [pos.x, pos.y]]);
            if (u > 0.5 && u < 0.72) spDrawRing(ctx, 200, 45, 6 + (u - 0.5) * 40, p.violet, 0.9, 1.5);
        } else {
            spDrawRing(ctx, 128, 56, 6 + ((t - 0.88) / 0.12) * 15, p.violet, 1, 2);
        }
    },
    GROWTH_SHOT(ctx, t, p) {
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        if (t >= 0.08 && t < 0.9) {
            const u = (t - 0.08) / 0.82;
            const bx = spLerp(40, 188, u);
            const r = spLerp(2.8, 4.9, u);
            spDrawBullet(ctx, bx, 54, r, p.orange, [[Math.max(40, bx - 18), 54], [bx, 54]]);
        } else if (t >= 0.9) {
            spDrawRing(ctx, 190, 54, 6 + ((t - 0.9) / 0.1) * 14, p.orange, 1, 2);
        }
    },
    PHASE_DODGE(ctx, t, p) {
        const phased = t >= 0.34 && t <= 0.78;
        const gy = phased ? 54 - Math.sin(((t - 0.34) / 0.44) * Math.PI) * 24 : 58;
        if (phased) {
            ctx.save();
            ctx.globalAlpha = 0.32;
            spDrawGun(ctx, 32, 58, 0, 1, p.violet);
            ctx.restore();
            spDrawRing(ctx, 32, gy, 15, p.violet, 0.85, 1.8);
        }
        spDrawGun(ctx, 32, gy, phased ? -0.2 : 0, 1, p.blue, { auraColor: phased ? p.violet : null, auraR: 16 });
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        if (t >= 0.24 && t < 0.86) {
            const u = (t - 0.24) / 0.62;
            const bx = spLerp(182, 16, u);
            spDrawBullet(ctx, bx, 58, 3.4, p.red, [[Math.min(182, bx + 18), 58], [bx, 58]]);
        }
    },
    RICOCHET_SPLIT(ctx, t, p) {
        spDrawGun(ctx, 28, 66, -0.35, 1, p.blue);
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        if (t < 0.44) {
            const u = t / 0.44;
            const bx = spLerp(40, 114, u);
            const by = spLerp(62, 14, u);
            spDrawBullet(ctx, bx, by, 3.5, p.cyan, [[40, 62], [bx, by]]);
        } else {
            const u = (t - 0.44) / 0.56;
            spDrawRing(ctx, 114, 14, 4 + u * 16, p.cyan, Math.max(0, 1 - u * 1.6), 1.6);
            const x1 = spLerp(114, 194, u);
            const y1 = spLerp(14, 46, u);
            const x2 = spLerp(114, 194, u);
            const y2 = spLerp(14, 72, u);
            spDrawBullet(ctx, x1, y1, 3.0, p.cyan, [[114, 14], [x1, y1]]);
            spDrawBullet(ctx, x2, y2, 3.0, p.blue, [[114, 14], [x2, y2]]);
        }
    }
};

const SYNERGY_SCENES = {
    SYN_PINBALL(ctx, t, p) {
        const pts = [[36, 58], [94, 12], [214, 48], [142, 92], [190, 56]];
        spDrawGun(ctx, 26, 62, -0.45, 1, p.blue);
        spDrawGun(ctx, 194, 56, 0, -1, p.red, { auraColor: t > 0.84 ? p.gold : null });
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(56,189,248,0.22)';
        ctx.beginPath();
        pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt[0], pt[1]) : ctx.lineTo(pt[0], pt[1])));
        ctx.stroke();
        ctx.restore();
        const bounces = [[0.24, 94, 12, 4.4], [0.54, 214, 48, 5.8], [0.76, 142, 92, 7.2]];
        bounces.forEach(([bt, bx, by]) => {
            if (t >= bt && t < bt + 0.28) {
                const lp = (t - bt) / 0.28;
                spDrawRing(ctx, bx, by, 4 + lp * 16, p.emerald, 1 - lp);
            }
        });
        if (t < 0.9) {
            const u = t / 0.9;
            const pos = spChain(pts, u);
            const r = 3.2 + pos.segIndex * 1.45;
            const prev = spChain(pts, Math.max(0, u - 0.08));
            spDrawBullet(ctx, pos.x, pos.y, r, p.blue, [[prev.x, prev.y], [pos.x, pos.y]]);
        } else {
            const lp = (t - 0.9) / 0.1;
            spDrawRing(ctx, 190, 56, 6 + lp * 18, p.gold, 1 - lp, 2);
        }
    },
    SYN_CARPET_BOMB(ctx, t, p) {
        spDrawGun(ctx, 28, 54, -0.08, 1, p.blue);
        spDrawGun(ctx, 190, 58, 0, -1, p.red);
        const drop = (st, tx, ty, col) => {
            if (t >= st && t < st + 0.34) {
                const u = (t - st) / 0.34;
                const bx = spLerp(38, tx, u);
                const by = spLerp(52, ty, u) - Math.sin(u * Math.PI) * 14;
                spDrawBullet(ctx, bx, by, 4.2, p.amber, [[38, 52], [bx, by]]);
            } else if (t >= st + 0.34 && t < st + 0.72) {
                const lp = (t - st - 0.34) / 0.38;
                spDrawRing(ctx, tx, ty, 6 + lp * 28, col, 1 - lp, 2.4);
                spDrawRing(ctx, tx, ty, 4 + lp * 34, p.emerald, (1 - lp) * 0.75, 1.3);
            }
        };
        drop(0.04, 146, 62, p.orange);
        drop(0.2, 182, 54, p.orange);
    },
    SYN_IMMORTAL_DUELIST(ctx, t, p) {
        const fastReady = t >= 0.34;
        ctx.fillStyle = 'rgba(15,23,42,0.85)';
        ctx.fillRect(18, 22, 56, 6);
        ctx.fillStyle = p.emerald;
        ctx.fillRect(52, 22, 22, 6);
        const prog = Math.min(1, t / 0.42);
        ctx.fillStyle = fastReady ? p.emerald : p.gold;
        ctx.fillRect(18, 22, 56 * prog, 6);
        spDrawGun(ctx, 32, 58, 0, 1, p.blue, { auraColor: fastReady ? p.gold : null, auraR: 16 });
        spDrawGun(ctx, 194, 58, 0, -1, p.red);
        if (fastReady) {
            [0.36, 0.49, 0.62, 0.75].forEach(st => {
                if (t >= st && t < st + 0.32) {
                    const u = (t - st) / 0.32;
                    const bx = spLerp(44, 190, u);
                    spDrawBullet(ctx, bx, 56, 3.4, p.gold, [[Math.max(44, bx - 22), 56], [bx, 56]]);
                }
            });
            spDrawRing(ctx, 32, 58, 12 + Math.sin(t * 24) * 3, p.emerald, 0.6, 1.4);
        }
    },
    SYN_SURGEON_BEAM(ctx, t, p) {
        spDrawGun(ctx, 28, 56, 0, 1, p.blue);
        spDrawCrate(ctx, 110, 42, 14, 28, true, 0);
        spDrawGun(ctx, 192, 56, 0, -1, p.red, { shield: t < 0.74 });
        ctx.save();
        ctx.strokeStyle = p.cyan;
        ctx.globalAlpha = t < 0.34 ? 0.55 : 0.25;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(40, 56);
        ctx.lineTo(192, 56);
        ctx.stroke();
        ctx.restore();
        if (t >= 0.34 && t < 0.8) {
            const u = (t - 0.34) / 0.46;
            const bx = spLerp(40, 192, u);
            spDrawBullet(ctx, bx, 56, 3.3, p.cyan, [[Math.max(40, bx - 36), 56], [bx, 56]]);
            if (Math.abs(bx - 117) < 10) {
                spDrawRing(ctx, 117, 56, 8, p.gold, 0.85);
            }
        } else if (t >= 0.8) {
            const lp = (t - 0.8) / 0.2;
            spDrawRing(ctx, 192, 56, 6 + lp * 16, p.cyan, 1 - lp, 2);
        }
    },
    SYN_SKY_DANCER(ctx, t, p) {
        const jumpU = spClamp(t / 0.42, 0, 1);
        const gx = spLerp(30, 74, jumpU);
        const gy = 78 - Math.sin(jumpU * Math.PI * 0.55) * 48;
        const gAngle = spLerp(-0.55, 0.52, jumpU);
        spDrawGun(ctx, gx, gy, gAngle, 1, p.blue);
        spDrawGun(ctx, 194, 62, 0, -1, p.red);
        if (t < 0.36) {
            spDrawRing(ctx, 28, 80, 4 + (t / 0.36) * 14, p.amber, 0.7 - t, 1.4);
        }
        const pts = [[76, 34], [142, 92], [192, 58]];
        if (t >= 0.36) {
            const u = spClamp((t - 0.36) / 0.56, 0, 1);
            const pos = spChain(pts, u);
            const prev = spChain(pts, Math.max(0, u - 0.12));
            spDrawBullet(ctx, pos.x, pos.y, 3.6, p.blue, [[prev.x, prev.y], [pos.x, pos.y]]);
            if (u > 0.5 && u < 0.82) spDrawRing(ctx, 142, 92, (u - 0.5) * 40, p.emerald, 0.8);
        }
    },
    SYN_ZERO_WAIT(ctx, t, p) {
        spDrawGun(ctx, 32, 52, 0, 1, p.blue);
        spDrawGun(ctx, 194, 52, 0, -1, p.red);
        const cycle = t < 0.48 ? 8 - Math.floor(t * 16) : 8 - Math.floor((t - 0.56) * 10);
        const pips = t >= 0.46 && t <= 0.56 ? 8 : spClamp(cycle, 0, 8);
        for (let i = 0; i < 8; i++) {
            ctx.fillStyle = i < pips ? (i >= 6 ? p.emerald : p.blue) : 'rgba(148,163,184,0.22)';
            ctx.fillRect(14 + i * 6, 70, 4.5, 6);
        }
        if (t >= 0.45 && t <= 0.58) {
            spDrawRing(ctx, 32, 52, 11 + (t - 0.45) * 40, p.emerald, 0.85);
        }
        [0.06, 0.22, 0.38, 0.58, 0.74].forEach(st => {
            if (t >= st && t < st + 0.34) {
                const u = (t - st) / 0.34;
                const bx = spLerp(44, 190, u);
                spDrawBullet(ctx, bx, 50, 3.2, p.emerald, [[Math.max(44, bx - 18), 50], [bx, 50]]);
            }
        });
    },
    SYN_RAIL_CRUSHER(ctx, t, p) {
        spDrawGun(ctx, 28, 56, 0, 1, p.blue);
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        const crateBroken = t >= 0.42;
        spDrawCrate(ctx, 108, 40, 16, 30, !crateBroken, spClamp((t - 0.42) / 0.3, 0, 1));
        if (t >= 0.08 && t < 0.78) {
            const u = (t - 0.08) / 0.7;
            const bx = spLerp(40, 186, u);
            spDrawBullet(ctx, bx, 56, 6.2, p.amber, [[Math.max(40, bx - 24), 56], [bx, 56]]);
        } else if (t >= 0.78) {
            const lp = (t - 0.78) / 0.22;
            spDrawRing(ctx, 188, 56, 6 + lp * 34, p.orange, 1 - lp, 2.5);
            spDrawRing(ctx, 188, 56, 4 + lp * 22, p.gold, 1 - lp, 1.4);
        }
    },
    SYN_AEGIS_NOVA(ctx, t, p) {
        const hitAt = 0.44;
        spDrawGun(ctx, 52, 56, 0, 1, p.blue, { shield: t < hitAt });
        spDrawGun(ctx, 198, 56, 0, -1, p.red);
        if (t < hitAt) {
            const u = t / hitAt;
            const bx = spLerp(184, 62, u);
            spDrawBullet(ctx, bx, 56, 3.8, p.red, [[Math.min(184, bx + 18), 56], [bx, 56]]);
        } else {
            const lp = (t - hitAt) / (1 - hitAt);
            spDrawRing(ctx, 52, 56, 12 + lp * 64, p.cyan, (1 - lp) * 0.95, 2.4);
            spDrawRing(ctx, 52, 56, 8 + lp * 44, p.emerald, 1 - lp, 1.5);
        }
        if (t < 0.56) {
            const u2 = spClamp(t / 0.56, 0, 1);
            const bx2 = spLerp(184, 96, u2);
            if (t < 0.48) spDrawBullet(ctx, bx2, 42, 3.2, p.red);
            else spDrawRing(ctx, bx2, 42, 10, p.cyan, 0.75);
        }
    },
    SYN_SWARM_ARC(ctx, t, p) {
        const ry = 54 + Math.sin(t * Math.PI * 2) * 22;
        spDrawGun(ctx, 28, 54, 0, 1, p.blue);
        spDrawGun(ctx, 192, ry, 0, -1, p.red);
        if (t < 0.86) {
            const u = t / 0.86;
            [-1, 1].forEach(dir => {
                const cx = 112;
                const cy = 54 + dir * 24;
                const ix = (1 - u) * (1 - u) * 38 + 2 * (1 - u) * u * cx + u * u * 190;
                const iy = (1 - u) * (1 - u) * 54 + 2 * (1 - u) * u * cy + u * u * ry;
                const pu = Math.max(0, u - 0.08);
                const px = (1 - pu) * (1 - pu) * 38 + 2 * (1 - pu) * pu * cx + pu * pu * 190;
                const py = (1 - pu) * (1 - pu) * 54 + 2 * (1 - pu) * pu * cy + pu * pu * ry;
                spDrawBullet(ctx, ix, iy, 3.4, p.emerald, [[px, py], [ix, iy]]);
            });
        } else {
            const lp = (t - 0.86) / 0.14;
            spDrawRing(ctx, 190, ry, 6 + lp * 16, p.emerald, 1 - lp, 2);
        }
    },
    SYN_TIMELOOP(ctx, t, p) {
        spDrawGun(ctx, 28, 62, -0.4, 1, p.blue);
        spDrawGun(ctx, 194, 58, 0, -1, p.red);
        const pts = [[38, 58], [116, 12], [190, 56]];
        [0, 0.36].forEach(offset => {
            const lt = (t - offset + 1) % 1;
            if (lt < 0.72) {
                const u = lt / 0.72;
                const accelU = u < 0.5 ? u : 0.5 + (u - 0.5) * 1.18;
                const pos = spChain(pts, Math.min(1, accelU));
                const prev = spChain(pts, Math.max(0, Math.min(1, accelU) - 0.11));
                spDrawBullet(ctx, pos.x, pos.y, 3.6, p.violet, [[prev.x, prev.y], [pos.x, pos.y]]);
                if (u > 0.42 && u < 0.65) {
                    spDrawRing(ctx, 116, 12, (u - 0.42) * 60, p.gold, 0.85, 1.6);
                }
            }
        });
    },
    SYN_VAMP_DRUM(ctx, t, p) {
        const hitAt = 0.36;
        spDrawGun(ctx, 36, 56, 0, 1, p.blue, { shield: false });
        spDrawGun(ctx, 192, 56, 0, -1, p.red, { shield: t < hitAt });
        const bx = t < hitAt
            ? spLerp(48, 178, t / hitAt)
            : spLerp(48, 190, spClamp((t - hitAt - 0.16) / 0.48, 0, 1));
        if (t < hitAt) {
            spDrawBullet(ctx, bx, 56, 3.8, p.blue, [[Math.max(48, bx - 16), 56], [bx, 56]]);
        } else {
            const lp = spClamp((t - hitAt) / 0.28, 0, 1);
            spDrawRing(ctx, 190, 56, 10 + lp * 22, p.cyan, 1 - lp, 2);
            const pips = t >= hitAt + 0.08 ? 4 : 2;
            for (let i = 0; i < 4; i++) {
                ctx.fillStyle = i < pips ? (i === 0 ? p.gold : p.emerald) : 'rgba(148,163,184,0.22)';
                ctx.fillRect(20 + i * 7, 72, 5, 5);
            }
            if (t >= hitAt + 0.16) {
                spDrawBullet(ctx, bx, 56, 4.6, p.gold, [[Math.max(48, bx - 22), 56], [bx, 56]]);
            }
        }
    },
    SYN_GIANT_BOOMERANG(ctx, t, p) {
        spDrawGun(ctx, 32, 58, 0, 1, p.blue);
        spDrawGun(ctx, 184, 58, 0, -1, p.red);
        if (t < 0.44) {
            const u = t / 0.44;
            const bx = spLerp(44, 214, u);
            const by = 40 - Math.sin(u * Math.PI) * 14;
            spDrawBullet(ctx, bx, by, 3.8, p.violet, [[Math.max(44, bx - 16), by], [bx, by]]);
        } else if (t < 0.88) {
            const u = (t - 0.44) / 0.44;
            const bx = spLerp(214, 182, u);
            const by = spLerp(40, 58, u);
            spDrawBullet(ctx, bx, by, 6.2, p.gold, [[Math.min(214, bx + 20), by - 4], [bx, by]]);
        } else {
            const lp = (t - 0.88) / 0.12;
            spDrawRing(ctx, 182, 58, 8 + lp * 26, p.violet, 1 - lp, 2.2);
            spDrawRing(ctx, 182, 58, 5 + lp * 16, p.gold, 1 - lp, 1.5);
        }
    },
    SYN_GRAV_NOVA(ctx, t, p) {
        spDrawGun(ctx, 26, 56, 0, 1, p.blue);
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        if (t < 0.72) {
            const u = t / 0.72;
            const bx = spLerp(38, 184, u);
            const rad = spLerp(3.2, 6.8, u);
            spDrawBullet(ctx, bx, 56, rad, u > 0.65 ? p.gold : p.amber, [[Math.max(38, bx - 22), 56], [bx, 56]]);
        } else {
            const lp = (t - 0.72) / 0.28;
            spDrawRing(ctx, 184, 56, 10 + lp * 44, p.orange, 1 - lp, 2.6);
            spDrawRing(ctx, 184, 56, 6 + lp * 28, p.gold, 1 - lp, 1.8);
        }
    },
    SYN_PHANTOM_LASER(ctx, t, p) {
        spDrawGun(ctx, 28, 66, -0.18, 1, p.blue);
        const ry = 36 + Math.sin(t * Math.PI * 2) * 18;
        spDrawGun(ctx, 192, ry, 0, -1, p.red);
        ctx.save();
        ctx.strokeStyle = p.emerald;
        ctx.globalAlpha = 0.45;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(40, 62);
        ctx.lineTo(186, ry);
        ctx.stroke();
        ctx.restore();
        const u = t;
        const bx = spLerp(40, 188, u);
        const by = spLerp(62, ry, Math.pow(u, 0.72)) - Math.sin(u * Math.PI) * 14;
        spDrawBullet(ctx, bx, by, 4.2, p.cyan, [[Math.max(40, bx - 18), by + 4], [bx, by]]);
    },
    SYN_SKY_BREAKER(ctx, t, p) {
        const gy = 26 + Math.sin(t * Math.PI * 2) * 5;
        spDrawGun(ctx, 30, gy, 0.32, 1, p.blue);
        spDrawGun(ctx, 192, 62, 0, -1, p.red);
        if (t < 0.48) {
            const u = t / 0.48;
            const bx = spLerp(42, 118, u);
            const by = spLerp(gy + 4, SP_WALL_B - 4, u);
            spDrawBullet(ctx, bx, by, 4.4, p.violet, [[42, gy + 4], [bx, by]]);
        } else {
            const u = (t - 0.48) / 0.52;
            const bx = spLerp(118, 188, u);
            const by = spLerp(SP_WALL_B - 4, 62, u);
            spDrawBullet(ctx, bx, by, 4.8, p.gold, [[118, SP_WALL_B - 4], [bx, by]]);
            spDrawRing(ctx, 118, SP_WALL_B - 4, 4 + u * 16, p.violet, 1 - u, 1.6);
        }
    },
    SYN_REFLEX_AEGIS(ctx, t, p) {
        spDrawGun(ctx, 42, 54, 0, 1, p.blue);
        spDrawGun(ctx, 196, 54, 0, -1, p.red);
        const bx = spLerp(184, 24, t);
        const by = 36;
        spDrawBullet(ctx, bx, by, 3.8, p.red, [[Math.min(184, bx + 18), by], [bx, by]]);
        if (t > 0.62) {
            const lp = (t - 0.62) / 0.38;
            spDrawRing(ctx, 42, 54, 15 + lp * 8, p.cyan, 0.9 - lp * 0.5, 2.2);
            spDrawRing(ctx, 42, 54, 13, p.blue, 0.85, 1.8);
        }
    },
    SYN_RAPID_OVERCLOCK(ctx, t, p) {
        spDrawGun(ctx, 30, 56, 0, 1, p.blue);
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(16, 76, 36, 5);
        const prog = Math.min(1, t < 0.35 ? t / 0.35 * 0.5 : 1);
        ctx.fillStyle = t >= 0.25 ? p.emerald : p.amber;
        ctx.fillRect(16, 76, 36 * prog, 5);
        ctx.restore();
        if (t >= 0.32) {
            const u = (t - 0.32) / 0.68;
            const b1x = spLerp(44, 190, Math.min(1, u * 1.2));
            const b2x = spLerp(44, 190, Math.max(0, u * 1.2 - 0.22));
            spDrawBullet(ctx, b1x, 53, 4.4, p.gold, [[Math.max(44, b1x - 20), 53], [b1x, 53]]);
            if (u > 0.2) {
                spDrawBullet(ctx, b2x, 60, 4.4, p.gold, [[Math.max(44, b2x - 20), 60], [b2x, 60]]);
            }
        }
    },
    SYN_CHRONO_PHASE(ctx, t, p) {
        const phased = t >= 0.34;
        const gy = phased ? 52 - Math.sin(Math.min(1, (t - 0.34) / 0.4) * Math.PI) * 18 : 56;
        spDrawGun(ctx, 36, gy, 0, 1, p.blue, { auraColor: phased ? p.violet : null, auraR: 16 });
        spDrawGun(ctx, 194, 56, 0, -1, p.red);
        if (t < 0.36) {
            const u = t / 0.36;
            const bx = spLerp(182, 74, u);
            spDrawBullet(ctx, bx, 56, 3.4, p.red, [[Math.min(182, bx + 16), 56], [bx, 56]]);
        } else {
            const lp = (t - 0.36) / 0.64;
            spDrawRing(ctx, 36, gy, 10 + lp * 36, p.violet, 1 - lp, 2.2);
            spDrawRing(ctx, 74, 56, 4 + lp * 12, p.cyan, Math.max(0, 1 - lp * 1.5), 1.4);
        }
    },
    SYN_SHATTER_STORM(ctx, t, p) {
        spDrawGun(ctx, 26, 66, -0.35, 1, p.blue);
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        const p1 = [[38, 62], [102, 13], [164, 90], [192, 54]];
        const p2 = [[38, 62], [102, 13], [192, 46]];
        if (t < 0.34) {
            const u = t / 0.34;
            const pos = spChain([[38, 62], [102, 13]], u);
            spDrawBullet(ctx, pos.x, pos.y, 3.5, p.gold, [[38, 62], [pos.x, pos.y]]);
        } else {
            const u = (t - 0.34) / 0.66;
            spDrawRing(ctx, 102, 13, 4 + u * 18, p.gold, Math.max(0, 1 - u * 1.6), 1.8);
            const a = spChain(p1.slice(1), u);
            const b = spChain(p2.slice(1), u);
            spDrawBullet(ctx, a.x, a.y, 3.2, p.gold, [[102, 13], [a.x, a.y]]);
            spDrawBullet(ctx, b.x, b.y, 3.2, p.cyan, [[102, 13], [b.x, b.y]]);
        }
    },
    SYN_MIRROR_BARRAGE(ctx, t, p) {
        spDrawGun(ctx, 26, 66, -0.35, 1, p.blue);
        spDrawGun(ctx, 194, 54, 0, -1, p.red);
        if (t < 0.36) {
            const u = t / 0.36;
            const bx = spLerp(38, 106, u);
            const by = spLerp(62, 14, u);
            spDrawBullet(ctx, bx, by, 3.4, p.cyan, [[38, 62], [bx, by]]);
        } else {
            const u = (t - 0.36) / 0.64;
            spDrawRing(ctx, 106, 14, 4 + u * 16, p.cyan, Math.max(0, 1 - u * 1.6), 1.6);
            const x1 = spLerp(106, 192, u);
            const y1 = spLerp(14, 54, u) - Math.sin(u * Math.PI) * 16;
            const x2 = spLerp(106, 192, u);
            const y2 = spLerp(14, 54, u) + Math.sin(u * Math.PI) * 14;
            spDrawBullet(ctx, x1, y1, 3.1, p.cyan, [[106, 14], [x1, y1]]);
            spDrawBullet(ctx, x2, y2, 3.1, p.blue, [[106, 14], [x2, y2]]);
        }
    },
    SYN_TEMPORAL_ECHO(ctx, t, p) {
        const yOff = t < 0.35 ? -Math.sin((t / 0.35) * Math.PI) * 16 : 0;
        spDrawGun(ctx, 34, 58 + yOff, 0, 1, p.blue);
        spDrawGun(ctx, 194, 58, 0, -1, p.red);
        if (t < 0.35) {
            const u = t / 0.35;
            spDrawRing(ctx, 34, 58 + yOff, 10 + u * 22, p.purple, 1 - u * 0.65, 2.2);
            ctx.save();
            ctx.fillStyle = p.purple;
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('PHASE', 34, 24);
            ctx.restore();
        } else {
            const u = (t - 0.35) / 0.65;
            const bx = u < 0.55
                ? spLerp(48, 214, u / 0.55)
                : spLerp(214, 150, (u - 0.55) / 0.45);
            const by = 58 + (u < 0.55 ? -6 : 6);
            spDrawBullet(ctx, bx, by, 4.2, p.gold, [[48, 58], [bx, by]]);
            ctx.save();
            ctx.fillStyle = p.gold;
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('CRIT ECHO', 114, 24);
            ctx.restore();
        }
    }
};

export function getSynergyPreviewIds() {
    return Object.keys(SYNERGY_SCENES);
}

export function getCardPreviewIds() {
    return Object.keys(CARD_SCENES);
}

export function getAllFeaturePreviewIds() {
    return [...Object.keys(CARD_SCENES), ...Object.keys(SYNERGY_SCENES)];
}

export class SynergyPreviewPlayer {
    constructor(canvas) {
        this.canvas = canvas || null;
        this.ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        this.featureId = CARD_SYNERGIES[0].id;
        this.synergyId = this.featureId;
        this.lang = 'tr';
        this.reduceMotion = false;
        this.colorblindMode = false;
        this.running = false;
        this.rafId = null;
        this.startMs = 0;
        this._boundTick = (now) => this.tick(now);
    }

    setFeature(featureId, opts = {}) {
        const hasScene = Boolean(featureId && (SYNERGY_SCENES[featureId] || CARD_SCENES[featureId]));
        const changed = Boolean(hasScene && featureId !== this.featureId);
        if (hasScene) {
            this.featureId = featureId;
            this.synergyId = featureId;
        }
        if (opts.lang) this.lang = opts.lang === 'en' ? 'en' : 'tr';
        if (typeof opts.reduceMotion === 'boolean') this.reduceMotion = opts.reduceMotion;
        if (typeof opts.colorblindMode === 'boolean') this.colorblindMode = opts.colorblindMode;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (changed || !this.running) this.startMs = nowMs - 260;
        this.renderAt(this.reduceMotion ? 0.62 : (nowMs - this.startMs) / 2500);
    }

    setSynergy(synergyId, opts = {}) {
        this.setFeature(synergyId, opts);
    }

    start() {
        if (this.running || !this.ctx) return;
        this.running = true;
        this.startMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - 260;
        if (this.reduceMotion) {
            this.renderAt(0.62);
            return;
        }
        if (typeof requestAnimationFrame === 'function') {
            this.rafId = requestAnimationFrame(this._boundTick);
        }
    }

    stop() {
        this.running = false;
        if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
    }

    tick(now) {
        if (!this.running) return;
        if (this.reduceMotion) {
            this.renderAt(0.62);
            this.rafId = null;
            return;
        }
        const phase = ((now - this.startMs) / 2500) % 1;
        this.renderAt(phase);
        if (typeof requestAnimationFrame === 'function') {
            this.rafId = requestAnimationFrame(this._boundTick);
        }
    }

    renderAt(phaseRaw = 0.62) {
        const ctx = this.ctx;
        if (!ctx || !this.canvas) return;
        const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
        const targetW = Math.round(SP_W * dpr);
        const targetH = Math.round(SP_H * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        ctx.fillStyle = '#090d16';
        ctx.fillRect(0, 0, SP_W, SP_H);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = 28; gx < SP_W; gx += 28) {
            ctx.moveTo(gx, SP_WALL_T);
            ctx.lineTo(gx, SP_WALL_B);
        }
        for (let gy = 28; gy < SP_WALL_B; gy += 28) {
            ctx.moveTo(SP_WALL_L, gy);
            ctx.lineTo(SP_WALL_R, gy);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.strokeRect(SP_WALL_L, SP_WALL_T, SP_WALL_R - SP_WALL_L, SP_WALL_B - SP_WALL_T);

        const pal = {
            blue: '#38bdf8',
            red: this.colorblindMode ? '#f59e0b' : '#f43f5e',
            gold: '#fbbf24',
            emerald: '#34d399',
            cyan: '#22d3ee',
            amber: '#f59e0b',
            orange: '#fb923c',
            violet: '#c084fc'
        };
        const t = ((phaseRaw % 1) + 1) % 1;
        const drawScene = SYNERGY_SCENES[this.featureId] || CARD_SCENES[this.featureId] || SYNERGY_SCENES.SYN_PINBALL;
        drawScene(ctx, t, pal);

        const tag = this.reduceMotion
            ? (this.lang === 'en' ? 'DIAGRAM' : 'ŞEMA')
            : (this.lang === 'en' ? 'LIVE' : 'CANLI');
        ctx.font = '700 8px ui-monospace, Consolas, monospace';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        ctx.textAlign = 'right';
        ctx.fillText(tag, SP_W - 14, 20);
        if (!this.reduceMotion) {
            ctx.fillStyle = '#34d399';
            ctx.beginPath();
            ctx.arc(SP_W - 18 - ctx.measureText(tag).width, 17, 2.2, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.restore();
    }
}
