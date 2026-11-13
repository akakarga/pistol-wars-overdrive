import { WEAPONS } from '../core/constants.mjs';
import { Gun } from '../core/entities.mjs';

export class ReplayRecorder {
    constructor(maxFrames = 110) {
        this.maxFrames = maxFrames;
        this.frames = [];
        this.playing = false;
        this.playhead = 0;
        this.speed = 0.45;
        this.holdRemainingMs = 0;
        this.onComplete = null;
        this.viewBlue = new Gun(true);
        this.viewRed = new Gun(false);
    }

    clear() {
        this.frames = [];
        this.stop();
    }

    hasReplay() {
        return this.frames.length >= 6;
    }

    record(sim) {
        if (!sim || typeof sim.getSnapshot !== 'function') return;
        const snap = sim.getSnapshot();
        this.frames.push(snap);
        if (this.frames.length > this.maxFrames) {
            this.frames.shift();
        }
    }

    startPlayback(onComplete = null) {
        if (!this.hasReplay()) return false;
        this.playing = true;
        this.playhead = 0;
        this.holdRemainingMs = 650;
        this.onComplete = onComplete;
        return true;
    }

    stop() {
        this.playing = false;
        this.playhead = 0;
        this.holdRemainingMs = 0;
    }

    stepPlayback(rawDeltaMs) {
        if (!this.playing || this.frames.length === 0) return null;
        const frameAdvance = (rawDeltaMs / (1000 / 60)) * this.speed;
        if (this.playhead < this.frames.length - 1) {
            this.playhead = Math.min(this.frames.length - 1, this.playhead + frameAdvance);
        } else {
            this.holdRemainingMs -= rawDeltaMs;
            if (this.holdRemainingMs <= 0) {
                const cb = this.onComplete;
                this.playing = false;
                if (typeof cb === 'function') cb();
                return null;
            }
        }
        const idx = Math.min(this.frames.length - 1, Math.floor(this.playhead));
        return this.toRenderView(this.frames[idx]);
    }

    populateGun(gun, src) {
        if (!src) return;
        gun.x = src.x;
        gun.y = src.y;
        gun.w = src.w;
        gun.h = src.h;
        gun.vx = src.vx;
        gun.vy = src.vy;
        gun.angle = src.angle;
        gun.facing = src.facing;
        gun.alive = src.alive;
        gun.ammo = src.ammo;
        gun.isReloading = src.isReloading;
        gun.reloadStart = src.reloadStart;
        gun.spawnProtectTimer = src.spawnProtectTimer;
        gun.hasShield = src.hasShield;
        gun.laserTimer = src.laserTimer;
        gun.overchargeTimer = src.overchargeTimer;
        gun.giantAmmoTimer = src.giantAmmoTimer;
        gun.speedBoostTimer = src.speedBoostTimer;
        gun.empSlowTimer = src.empSlowTimer;
        gun.slideKick = src.slideKick;
        gun.scaleX = src.scaleX;
        gun.scaleY = src.scaleY;
        gun.isBoss = Boolean(src.isBoss);
        if (src.weaponId && WEAPONS[src.weaponId]) gun.weapon = WEAPONS[src.weaponId];
        if (Array.isArray(src.cards) && src.cards.join(',') !== gun.cards.join(',')) {
            gun.setCards(src.cards);
        }
    }

    toRenderView(snap) {
        this.populateGun(this.viewBlue, snap.blueGun);
        this.populateGun(this.viewRed, snap.redGun);
        return {
            gameState: snap.gameState,
            blueScore: snap.blueScore,
            redScore: snap.redScore,
            currentRound: snap.currentRound,
            survivalWave: snap.survivalWave,
            survivalLives: snap.survivalLives,
            roundElapsedMs: snap.roundElapsedMs,
            simTimeMs: snap.simTimeMs,
            timeScale: this.speed,
            parryCombo: snap.parryCombo || 0,
            fastReloadHintsRemaining: 0,
            config: { mode: 'REPLAY', mutator: snap.mutator || 'NONE' },
            blueGun: this.viewBlue,
            redGun: this.viewRed,
            bullets: (snap.bullets || []).map(b => ({
                ...b,
                weapon: WEAPONS[b.weaponId] || WEAPONS.PISTOL,
                active: true
            })),
            arenaObstacles: snap.arenaObstacles || [],
            supplyCrates: snap.supplyCrates || [],
            getArenaBounds: () => snap.bounds,
            getEffectiveArena: () => snap.arena,
            getEffectiveMutator: () => snap.mutator || 'NONE',
            getEffectiveWinScore: () => snap.winScore || 5,
            isBossEncounter: () => Boolean(snap.isBoss),
            getCurrentTrial: () => null
        };
    }
}
