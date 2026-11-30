import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXED_DT_MS, WEAPONS } from '../../src/core/constants.mjs';
import { Bullet, createArenaLayout, createArenaZones } from '../../src/core/entities.mjs';
import { GameSimulation } from '../../src/core/simulation.mjs';

function makeRng(seed = 4601) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

test('Faz 46: SLIPSTREAM UPDRAFT and FOUNDRY HEAT_VENT genuinely lift guns upward against gravity & boost bullets', () => {
    // SLIPSTREAM: gun rises (vy < 0) and bullet bends sharply upward
    const simSlip = new GameSimulation({ rng: makeRng(1), config: { mode: 'PVP', arena: 'SLIPSTREAM', weaponMode: 'PISTOL' } });
    simSlip.startFromReady();
    simSlip.roundFreeze = 0;
    const updraft = simSlip.arenaZones.find(z => z.kind === 'UPDRAFT');
    simSlip.blueGun.x = updraft.x + 20;
    simSlip.blueGun.y = updraft.y + 180;
    simSlip.blueGun.vy = 0;
    simSlip.stepFixed(FIXED_DT_MS);
    assert.ok(simSlip.blueGun.vy < -0.1, `SLIPSTREAM UPDRAFT must overcome +0.21 gravity and lift gun upward (vy=${simSlip.blueGun.vy})`);

    const wb = new Bullet(updraft.x + 12, updraft.y + 200, 20, 0, true, WEAPONS.PISTOL);
    simSlip.bullets = [wb];
    simSlip.consumeEvents();
    simSlip.stepFixed(FIXED_DT_MS);
    assert.equal(wb.liftedByUpdraft, true);
    assert.ok(wb.vy <= -0.6, `SLIPSTREAM UPDRAFT visibly bends bullet upward (vy=${wb.vy})`);
    assert.ok(wb.vx > 20.5, 'SLIPSTREAM UPDRAFT grants horizontal tailwind surge');

    // FOUNDRY: gun rises (vy < 0) and bullet ignites with +25% speed, +1 bounce, and shockwave-only flame burst
    const simFoundry = new GameSimulation({ rng: makeRng(2), config: { mode: 'PVP', arena: 'FOUNDRY', weaponMode: 'PISTOL' } });
    simFoundry.startFromReady();
    simFoundry.roundFreeze = 0;
    const vent = simFoundry.arenaZones.find(z => z.kind === 'HEAT_VENT');
    simFoundry.blueGun.x = vent.x + 30;
    simFoundry.blueGun.y = vent.y + 80;
    simFoundry.blueGun.vy = 0;
    simFoundry.stepFixed(FIXED_DT_MS);
    assert.ok(simFoundry.blueGun.vy < -0.1, `FOUNDRY HEAT_VENT must overcome +0.21 gravity and lift gun upward (vy=${simFoundry.blueGun.vy})`);

    // Swept crossing test with fast Railgun shot (37px/frame)
    const fb = new Bullet(vent.x - 10, vent.y + 50, 37, 0, true, WEAPONS.RAILGUN, { bounces: 0 });
    fb.prevX = fb.x - 37;
    fb.prevY = fb.y;
    simFoundry.bullets = [fb];
    simFoundry.consumeEvents();
    simFoundry.stepFixed(FIXED_DT_MS);
    const fEvs = simFoundry.consumeEvents();
    assert.equal(fb.heatedByVent, true, 'Fast Railgun crossing HEAT_VENT ignites cleanly');
    assert.equal(fb.bouncesLeft, 1, 'HEAT_VENT grants +1 bonus bounce');
    assert.equal(fb.blastRadius, 52, 'HEAT_VENT adds 52px thermal shockwave-only splash to normal bullets');
    assert.equal(fb.isShockwaveOnly, true);
    assert.ok(fEvs.some(e => e.type === 'SHOCKWAVE' && e.color === '#f97316'), 'HEAT_VENT emits fiery crossing shockwave');
});

test('Faz 46: PORTAL_LAB teleports BOTH guns and bullets with cooldown, LIGHTNING_ARC link & +20% speed', () => {
    const sim = new GameSimulation({ rng: makeRng(3), config: { mode: 'PVP', arena: 'PORTAL_LAB', weaponMode: 'PISTOL' } });
    sim.startFromReady();
    sim.roundFreeze = 0;
    const portals = sim.arenaObstacles.filter(o => o.type === 'PORTAL');
    assert.equal(portals.length, 2);
    assert.ok(portals[0].w >= 56, 'Portals are enlarged for reliable combat teleports');

    // Gun teleportation from Portal 0 -> Portal 1
    sim.blueGun.x = portals[0].x + 2;
    sim.blueGun.y = portals[0].y + 10;
    sim.blueGun.vx = 4;
    sim.blueGun.vy = 0;
    sim.blueGun.portalCooldown = 0;
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const gunEvs = sim.consumeEvents();
    assert.ok(Math.abs(sim.blueGun.y - portals[1].y) < 60, `Blue gun warped from top portal to bottom portal (y=${sim.blueGun.y}, p1.y=${portals[1].y})`);
    assert.ok(sim.blueGun.portalCooldown >= 40, 'Warped gun receives anti-loop portalCooldown');
    assert.ok(gunEvs.some(e => e.type === 'LIGHTNING_ARC'), 'Gun portal warp flashes portal-to-portal LIGHTNING_ARC');
    assert.ok(gunEvs.some(e => e.type === 'SFX' && e.name === 'PORTAL_WARP'), 'Gun portal warp plays PORTAL_WARP SFX');

    // Bullet teleportation gets +20% speed & LIGHTNING_ARC
    const b = new Bullet(portals[0].x - 6, portals[0].y + portals[0].h / 2 - 3, 20, 0, true, WEAPONS.PISTOL);
    b.prevX = b.x - 20;
    b.prevY = b.y;
    sim.bullets = [b];
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const bEvs = sim.consumeEvents();
    assert.equal(b.portalBoosted, true);
    assert.ok(Math.abs(b.vx - 24) < 0.2, `Warped bullet gains +20% speed (20 -> ~24, got ${b.vx})`);
    assert.ok(bEvs.some(e => e.type === 'LIGHTNING_ARC'), 'Bullet warp flashes portal-to-portal LIGHTNING_ARC');
});

test('Faz 46: ORBITAL GRAV_WELL bends bullets visibly, CYBER CAPACITOR strips shields with lightning, REACTOR & CANYON respawn cleanly', () => {
    // 1. ORBITAL GRAV_WELL (radius 108) bends off-center bullet markedly & slingshots +18%
    const orb = new GameSimulation({ rng: makeRng(4), config: { mode: 'PVP', arena: 'ORBITAL', weaponMode: 'PISTOL' } });
    orb.startFromReady();
    orb.roundFreeze = 0;
    const well = createArenaZones('ORBITAL')[0];
    assert.equal(well.radius, 108);
    const ob = new Bullet(well.cx - 40, well.cy - 60, 20, 0, true, WEAPONS.PISTOL, { bounces: 0 });
    orb.bullets = [ob];
    orb.consumeEvents();
    for (let f = 0; f < 4; f++) orb.stepFixed(FIXED_DT_MS);
    const oEvs = orb.consumeEvents();
    assert.equal(ob.orbitalBoosted, true);
    assert.ok(ob.vy > 2.0, `ORBITAL GRAV_WELL visibly bends off-center bullet downward toward core (vy=${ob.vy})`);
    assert.equal(ob.bouncesLeft, 1);
    assert.ok(oEvs.some(e => e.type === 'SHOCKWAVE' && e.color === '#c084fc'), 'ORBITAL emits violet lensing shockwave');

    // 2. CYBER CAPACITOR (265px) strips enemy shield & fires LIGHTNING_ARC to enemy
    const cyb = new GameSimulation({ rng: makeRng(5), config: { mode: 'PVP', arena: 'CYBER', weaponMode: 'PISTOL' } });
    cyb.startFromReady();
    cyb.roundFreeze = 0;
    const cap = cyb.arenaObstacles.find(o => o.type === 'CAPACITOR');
    assert.equal(cap.empRadius, 265);
    cyb.redGun.x = cap.x + 120;
    cyb.redGun.y = cap.y + 40;
    cyb.redGun.hasShield = true;
    cyb.redGun.spawnProtectTimer = 0;
    cap.hp = 1;
    const cb = new Bullet(cap.x - 4, cap.y + 12, 20, 0, true, WEAPONS.PISTOL);
    cb.prevX = cb.x - 20;
    cb.prevY = cb.y;
    cyb.bullets = [cb];
    cyb.consumeEvents();
    cyb.checkCollisions();
    const cEvs = cyb.consumeEvents();
    assert.equal(cyb.redGun.hasShield, false, 'CYBER CAPACITOR overload strips enemy shield within 0.78x radius');
    assert.ok(cyb.redGun.empSlowTimer >= 160, 'CYBER CAPACITOR applies strong EMP slow');
    assert.ok(cEvs.some(e => e.type === 'LIGHTNING_ARC'), 'CYBER CAPACITOR chains LIGHTNING_ARC to affected enemy');

    // 3. REACTOR kinetic moving piston (+12% bounce speed) & 390f barrel respawn
    const rct = new GameSimulation({ rng: makeRng(6), config: { mode: 'PVP', arena: 'REACTOR', weaponMode: 'PISTOL' } });
    rct.startFromReady();
    rct.roundFreeze = 0;
    const piston = rct.arenaObstacles.find(o => o.type === 'BUMPER' && o.moveAxis === 'y');
    const barrel = rct.arenaObstacles.find(o => o.type === 'BARREL');
    assert.equal(barrel.blastRadius, 152);
    const pb = new Bullet(piston.x - 4, piston.y + 40, 20, 0, true, WEAPONS.PISTOL);
    pb.prevX = pb.x - 20;
    pb.prevY = pb.y;
    rct.bullets = [pb];
    rct.consumeEvents();
    rct.checkCollisions();
    assert.ok(Math.abs(pb.vx + 22.4) < 0.2, `Moving REACTOR piston boosts bounced bullet +12% (got vx=${pb.vx})`);

    const bb = new Bullet(barrel.x - 4, barrel.y + 20, 20, 0, true, WEAPONS.PISTOL);
    bb.prevX = bb.x - 20;
    bb.prevY = bb.y;
    rct.bullets = [bb];
    rct.checkCollisions();
    assert.equal(rct.pendingObstacleRespawns.length, 1);
    assert.equal(rct.pendingObstacleRespawns[0].totalFrames, 390, 'REACTOR barrel respawns in 390f (6.5s)');

    // 4. CANYON full-height cover layout & 330f respawn
    const canLayout = createArenaLayout('CANYON');
    assert.equal(canLayout.length, 3);
    assert.ok(canLayout[2].y - canLayout[0].y > 300, 'CANYON crates span full vertical center lane');
    const can = new GameSimulation({ rng: makeRng(7), config: { mode: 'PVP', arena: 'CANYON', weaponMode: 'PISTOL' } });
    can.startFromReady();
    can.arenaObstacles[0].hp = 1;
    const canB = new Bullet(can.arenaObstacles[0].x - 4, can.arenaObstacles[0].y + 20, 20, 0, true, WEAPONS.PISTOL);
    canB.prevX = canB.x - 20;
    canB.prevY = canB.y;
    can.bullets = [canB];
    can.checkCollisions();
    assert.equal(can.pendingObstacleRespawns[0]?.totalFrames, 330, 'CANYON crate respawns in 330f (5.5s)');
});

test('Faz 46: Brand-new 8th arena PRISM splits bullets x2 without infinite loop and SPEED_GATE accelerates bullets +35% & guns', () => {
    const sim = new GameSimulation({ rng: makeRng(8), config: { mode: 'PVP', arena: 'PRISM', weaponMode: 'PISTOL' } });
    sim.startFromReady();
    sim.roundFreeze = 0;

    const prism = sim.arenaObstacles.find(o => o.type === 'PRISM');
    const gates = sim.arenaZones.filter(z => z.kind === 'SPEED_GATE');
    assert.ok(prism, 'PRISM arena spawns central energy prism crystal');
    assert.equal(gates.length, 2, 'PRISM arena spawns top and bottom SPEED_GATE zones');

    // Bullet hits PRISM -> splits into 2 diverging prism-charged beams with +1 bounce & PRISM_SPLIT SFX
    const b = new Bullet(prism.x - 6, prism.y + prism.h / 2 - 3, 20, 0, true, WEAPONS.PISTOL, { bounces: 0 });
    b.prevX = b.x - 20;
    b.prevY = b.y;
    sim.bullets = [b];
    sim.consumeEvents();
    sim.checkCollisions();
    const pEvs = sim.consumeEvents();
    assert.equal(sim.bullets.length, 2, 'PRISM crystal refracts 1 bullet into 2 beams');
    assert.equal(sim.bullets[0].prismSplitDone, true);
    assert.equal(sim.bullets[1].prismSplitDone, true);
    assert.equal(sim.bullets[0].bouncesLeft, 1, 'Prism beam gains +1 bonus bounce');
    assert.equal(sim.bullets[1].bouncesLeft, 1, 'Split twin beam inherits +1 bonus bounce');
    assert.ok(sim.bullets[0].vy < -2 && sim.bullets[1].vy > 2, 'Split beams diverge symmetrically upward and downward');
    assert.ok(pEvs.some(e => e.type === 'SFX' && e.name === 'PRISM_SPLIT'), 'Emits PRISM_SPLIT chime');

    // Re-running collision on already-split beams must NEVER exponentially split again
    sim.bullets[0].x = prism.x + 10;
    sim.bullets[0].y = prism.y + 10;
    sim.checkCollisions();
    assert.equal(sim.bullets.length, 2, 'Already-split beams never re-split');

    // SPEED_GATE accelerates bullets +35% once and grants guns speedBoostTimer
    const gate = gates[0];
    const gb = new Bullet(gate.x + 10, gate.y + gate.h / 2 - 3, 20, 0, true, WEAPONS.PISTOL);
    sim.bullets = [gb];
    sim.blueGun.x = gate.x + 10;
    sim.blueGun.y = gate.y + 10;
    sim.blueGun.speedBoostTimer = 0;
    sim.consumeEvents();
    sim.stepFixed(FIXED_DT_MS);
    const gEvs = sim.consumeEvents();
    assert.equal(gb.gateBoosted, true);
    assert.ok(Math.abs(gb.vx - 27) < 0.2, `SPEED_GATE boosts bullet +35% (20 -> ~27, got ${gb.vx})`);
    assert.ok(sim.blueGun.speedBoostTimer >= 70, 'SPEED_GATE grants gun speed boost');
    assert.ok(gEvs.some(e => e.type === 'SFX' && e.name === 'SPEED_GATE'), 'Emits SPEED_GATE SFX');
});
