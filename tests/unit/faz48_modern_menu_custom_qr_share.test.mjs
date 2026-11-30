import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSimulation } from '../../src/core/simulation.mjs';
import { CUSTOM_PRESETS, encodeMatchShareHash, parseMatchShareParams } from '../../src/core/modes.mjs';
import { sanitizeConfig } from '../../src/core/persistence.mjs';
import { encodeQrMatrix, renderQrSvg } from '../../src/network/qrSvg.mjs';
import { drawMatchShareCard } from '../../src/render/shareCard.mjs';
import { InputManager } from '../../src/input/inputManager.mjs';

test('Party Presets include FLAK_RICOCHET inside the 8-preset 4x2 grid', () => {
    assert.equal(CUSTOM_PRESETS.length, 8);
    const flakPreset = CUSTOM_PRESETS.find(p => p.id === 'FLAK_RICOCHET');
    assert.ok(flakPreset, 'FLAK_RICOCHET preset should exist');
    assert.equal(flakPreset.patch.weaponMode, 'FLAK');
    assert.equal(flakPreset.patch.mutator, 'RICOCHET_ONLY');
    assert.equal(flakPreset.patch.arena, 'SLIPSTREAM');
});

test('Asymmetric p2WeaponMode assigns independent P1 and P2 weapons and roundtrips via share hash', () => {
    const clean = sanitizeConfig({
        mode: 'PVP',
        weaponMode: 'RAILGUN',
        p2WeaponMode: 'FLAK'
    });
    assert.equal(clean.weaponMode, 'RAILGUN');
    assert.equal(clean.p2WeaponMode, 'FLAK');

    const fallbackSame = sanitizeConfig({
        mode: 'AI',
        weaponMode: 'PISTOL',
        p2WeaponMode: 'INVALID_WEAPON'
    });
    assert.equal(fallbackSame.p2WeaponMode, 'SAME');

    const sim = new GameSimulation({
        config: {
            mode: 'PVP',
            weaponMode: 'RAILGUN',
            p2WeaponMode: 'FLAK'
        }
    });
    sim.restartMatch(true);
    assert.equal(sim.blueGun.weapon.id, 'RAILGUN');
    assert.equal(sim.redGun.weapon.id, 'FLAK');

    const hash = encodeMatchShareHash(sim.config, 4242);
    assert.match(hash, /p2w=FLAK/);
    const parsed = parseMatchShareParams(hash);
    assert.equal(parsed.configPatch.weaponMode, 'RAILGUN');
    assert.equal(parsed.configPatch.p2WeaponMode, 'FLAK');
});

test('Custom Match Lab customRules apply in duel/sandbox modes, stay disabled in campaign modes, and roundtrip via URL hash', () => {
    const sanitized = sanitizeConfig({
        mode: 'AI',
        customRules: {
            gravityScale: 2.5,
            bulletSpeedScale: 0.4,
            extraBounces: 9,
            startShield: 1
        }
    });
    assert.equal(sanitized.customRules.gravityScale, 1.5);
    assert.equal(sanitized.customRules.bulletSpeedScale, 0.7);
    assert.equal(sanitized.customRules.extraBounces, 3);
    assert.equal(sanitized.customRules.startShield, true);

    const duelSim = new GameSimulation({
        config: {
            mode: 'AI',
            weaponMode: 'PISTOL',
            customRules: {
                gravityScale: 0.65,
                bulletSpeedScale: 1.3,
                extraBounces: 2,
                startShield: true
            }
        }
    });
    duelSim.restartMatch(true);
    assert.equal(duelSim.blueGun.hasShield, true);
    assert.equal(duelSim.redGun.hasShield, true);

    duelSim.shootGun(duelSim.blueGun, false);
    assert.equal(duelSim.bullets.length, 1);
    const bDuel = duelSim.bullets[0];
    assert.ok(bDuel.bouncesLeft >= 2, 'Bullet should receive +2 extraBounces from customRules');
    assert.ok(Math.hypot(bDuel.vx, bDuel.vy) > duelSim.blueGun.weapon.bulletSpeed * 1.2, 'Bullet speed should scale by bulletSpeedScale');

    // Campaign mode (TRIALS) must ignore customRules
    const trialSim = new GameSimulation({
        config: {
            mode: 'TRIALS',
            customRules: {
                gravityScale: 0.5,
                bulletSpeedScale: 1.4,
                extraBounces: 3,
                startShield: true
            }
        }
    });
    trialSim.restartMatch(true);
    assert.equal(trialSim.blueGun.hasShield, false);
    const effTrial = trialSim.getEffectiveCustomRules();
    assert.equal(effTrial.gravityScale, 1);
    assert.equal(effTrial.bulletSpeedScale, 1);
    assert.equal(effTrial.extraBounces, 0);
    assert.equal(effTrial.startShield, false);

    // Hash roundtrip
    const hash = encodeMatchShareHash(duelSim.config, 777);
    assert.match(hash, /cg=0\.65/);
    assert.match(hash, /cs=1\.3/);
    assert.match(hash, /cb=2/);
    assert.match(hash, /csh=1/);
    const decoded = parseMatchShareParams(hash);
    assert.deepEqual(decoded.configPatch.customRules, {
        gravityScale: 0.65,
        bulletSpeedScale: 1.3,
        extraBounces: 2,
        startShield: true
    });
});

test('Round timeline records killerWeapon, style/clutch/comeback tags, and emits CLUTCH fanfare', () => {
    const sim = new GameSimulation({
        config: { mode: 'AI', ruleMode: 'CLASSIC', weaponMode: 'PISTOL', winScore: 3 }
    });
    sim.restartMatch(true);
    sim.consumeEvents();

    // Red goes up 2-0 (match point for Red)
    sim.redScore = 2;
    sim.blueScore = 1;
    sim.maxDeficit = { blue: 2, red: 0 };
    sim.redGun.spawnProtectTimer = 0;

    // Blue wins round at 1-2 (defending opponent match point + tying 2-2 from 0-2 deficit -> COMEBACK + CLUTCH)
    sim.damageOrKillGun(sim.redGun, true, 'HIT!', 10, true, 'PISTOL', false, {
        bounceCount: 2,
        isCrit: true
    });
    assert.equal(sim.roundHistory.length, 1);
    const r1 = sim.roundHistory[0];
    assert.equal(r1.winner, 'blue');
    assert.equal(r1.killerWeapon, 'PISTOL');
    assert.ok(r1.tags.includes('RICOCHET'));
    assert.ok(r1.tags.includes('CRIT'));
    assert.ok(r1.tags.includes('COMEBACK'));
    assert.ok(r1.tags.includes('CLUTCH'));

    const evs1 = sim.consumeEvents();
    assert.ok(evs1.some(e => e.type === 'SFX' && e.name === 'CLUTCH'));
    assert.equal(sim.matchStats.weaponKillsByBlue.PISTOL, 1);
});

test('Pure ISO-18004 QR SVG encoder generates valid Version 1..10 matrices with finder patterns and rejects oversized input', () => {
    const shortRes = encodeQrMatrix('#m=P2P&room=A7K9');
    assert.equal(shortRes.ok, true);
    assert.equal(shortRes.version, 1);
    assert.equal(shortRes.size, 21);
    const sz = shortRes.size;
    // Top-left 7x7 finder pattern outer corners and center
    assert.equal(shortRes.modules[0 * sz + 0], 1);
    assert.equal(shortRes.modules[0 * sz + 6], 1);
    assert.equal(shortRes.modules[6 * sz + 0], 1);
    assert.equal(shortRes.modules[3 * sz + 3], 1);
    assert.equal(shortRes.modules[1 * sz + 1], 0);

    const svgRes = renderQrSvg('https://pistolwars.local/#m=P2P&w=FLAK&p2w=RAILGUN&a=PRISM&room=X9Q2', { size: 160 });
    assert.equal(svgRes.ok, true);
    assert.match(svgRes.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(svgRes.svg, /<path d="M/);

    const tooLong = renderQrSvg('X'.repeat(300));
    assert.equal(tooLong.ok, false);
    assert.equal(tooLong.reason, 'TOO_LONG');
});

test('drawMatchShareCard renders 1200x630 victory card onto a Canvas 2D context without errors', () => {
    const ops = [];
    const mockCtx = {
        save() { ops.push('save'); },
        restore() { ops.push('restore'); },
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        arcTo() {},
        quadraticCurveTo() {},
        arc() {},
        fill() { ops.push('fill'); },
        stroke() { ops.push('stroke'); },
        fillRect() { ops.push('fillRect'); },
        fillText(txt) { ops.push(`text:${txt}`); },
        measureText(txt) { return { width: String(txt || '').length * 8 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; }
    };
    const mockCanvas = {
        width: 0,
        height: 0,
        getContext(type) {
            return type === '2d' ? mockCtx : null;
        }
    };

    const ok = drawMatchShareCard(mockCanvas, {
        lang: 'tr',
        badgeText: 'ZAFER',
        headlineText: 'ZAFER SENİN!',
        sublineText: 'SKOR: 5 - 2',
        summary: {
            mode: 'AI',
            blueWon: true,
            blueScore: 5,
            redScore: 2,
            arena: 'PRISM',
            mutator: 'RICOCHET_ONLY',
            blueWeapon: 'FLAK',
            redWeapon: 'RAILGUN',
            roundHistory: [
                { round: 1, winner: 'blue', killerWeapon: 'FLAK', tags: ['RICOCHET'] },
                { round: 2, winner: 'red', killerWeapon: 'RAILGUN', tags: [] }
            ],
            accolades: ['TRICKSHOT_KING', 'CLUTCH_SAVIOR'],
            matchStats: {
                shotsFired: { blue: 14, red: 11 },
                bulletParries: 3,
                nearMisses: { blue: 2, red: 1 },
                fastReloads: { blue: 4, red: 1 },
                ricochetKills: { blue: 2, red: 0 },
                airKills: { blue: 1, red: 0 }
            }
        }
    });
    assert.equal(ok, true);
    assert.equal(mockCanvas.width, 1200);
    assert.equal(mockCanvas.height, 630);
    assert.ok(ops.some(op => op.includes('PISTOL WARS')));
});

test('InputManager.getActiveTouchPoints returns active touch coordinates for the Focus ring', () => {
    const im = new InputManager({});
    im.activeTouches.set(1, { side: 'blue', downTime: 100, startX: 220, startY: 340, clientX: 225, clientY: 345 });
    const pts = im.getActiveTouchPoints();
    assert.equal(pts.length, 1);
    assert.equal(pts[0].side, 'blue');
    assert.equal(pts[0].clientX, 225);
    assert.equal(pts[0].clientY, 345);
    assert.equal(pts[0].downTime, 100);
});
