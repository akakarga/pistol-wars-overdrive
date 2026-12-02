import { DEFAULT_CUSTOM_RULES, WEAPONS } from '../core/constants.mjs';
import { Gun } from '../core/entities.mjs';

const REPLAY_EVENT_TYPES = new Set([
    'MUZZLE_FLASH',
    'SHOT_TRACER',
    'RAIL_BEAM',
    'LIGHTNING_ARC',
    'IMPACT_BURST',
    'KILL_VECTOR',
    'CASING',
    'SPARKS',
    'SHOCKWAVE',
    'BLAST_DETONATION',
    'PHASE_AFTERIMAGE',
    'SHATTER_GUN',
    'GRAZE_ARC',
    'KILL_FOCUS',
    'CHROMATIC_FLASH',
    'HIT_SILHOUETTE',
    'DRY_FIRE_RING',
    'ARENA_SURGE',
    'MATCH_FINISHER',
    'CALLOUT',
    'SFX',
    'SHAKE'
]);

const HIGHLIGHT_TAG_WEIGHTS = {
    COMEBACK: 45,
    CLUTCH: 40,
    RICOCHET: 32,
    AIR: 30,
    PARRY: 28,
    BARREL: 24,
    CRIT: 18,
    FAST: 15,
    RALLY: 45
};

export class ReplayRecorder {
    constructor(maxFrames = 110) {
        this.maxFrames = maxFrames;
        this.frames = [];
        this.bestHighlight = null;
        this.activeClip = 'LAST';
        this.playing = false;
        this.paused = false;
        this.playhead = 0;
        this.lastEmittedIdx = -1;
        this.pendingPlaybackEvents = [];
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

    clearBestHighlight() {
        this.bestHighlight = null;
    }

    getActiveFrames(clip = null) {
        const mode = clip || this.activeClip || 'LAST';
        if (mode === 'BEST' && this.bestHighlight && Array.isArray(this.bestHighlight.frames) && this.bestHighlight.frames.length >= 6) {
            return this.bestHighlight.frames;
        }
        return this.frames;
    }

    hasReplay() {
        return this.frames.length >= 6;
    }

    hasBestHighlight() {
        return Boolean(this.bestHighlight && Array.isArray(this.bestHighlight.frames) && this.bestHighlight.frames.length >= 6);
    }

    getBestHighlightMeta() {
        if (!this.hasBestHighlight()) return null;
        const bh = this.bestHighlight;
        return {
            score: bh.score,
            round: bh.round,
            tags: [...bh.tags],
            killerWeapon: bh.killerWeapon,
            winner: bh.winner,
            arena: bh.arena,
            frameCount: bh.frames.length
        };
    }

    archiveRoundCandidate(roundMeta = null) {
        if (!this.hasReplay()) return false;
        const tags = Array.isArray(roundMeta?.tags) ? [...roundMeta.tags] : [];
        let score = 10;
        for (let i = 0; i < tags.length; i++) {
            score += HIGHLIGHT_TAG_WEIGHTS[tags[i]] || 10;
        }
        let parryEvs = 0;
        let surgeEvs = 0;
        let finisherEvs = 0;
        for (let f = 0; f < this.frames.length; f++) {
            const evs = this.frames[f]?.events || [];
            for (let e = 0; e < evs.length; e++) {
                const ev = evs[e];
                if (ev.type === 'SFX' && ev.name === 'PARRY') parryEvs++;
                else if (ev.type === 'ARENA_SURGE') surgeEvs++;
                else if (ev.type === 'MATCH_FINISHER') finisherEvs++;
            }
        }
        score += Math.min(24, parryEvs * 8) + (surgeEvs > 0 ? 12 : 0) + (finisherEvs > 0 ? 8 : 0);
        if (!this.bestHighlight || score >= this.bestHighlight.score) {
            const lastSnap = this.frames[this.frames.length - 1];
            this.bestHighlight = {
                score,
                round: roundMeta?.round || lastSnap?.currentRound || 1,
                tags,
                killerWeapon: roundMeta?.killerWeapon || '',
                winner: roundMeta?.winner || 'blue',
                arena: lastSnap?.arena || 'CYBER',
                frames: this.frames.slice()
            };
            return true;
        }
        return false;
    }

    exportJson(meta = {}, clip = 'LAST') {
        const list = this.getActiveFrames(clip);
        return JSON.stringify({
            format: 'pistol-wars-killcam-v1',
            clip: clip === 'BEST' && this.hasBestHighlight() ? 'BEST' : 'LAST',
            exportedAt: meta.exportedAt || new Date().toISOString(),
            speed: this.speed,
            frameCount: list.length,
            meta,
            frames: list
        });
    }

    record(sim, options = {}) {
        if (!sim || typeof sim.getSnapshot !== 'function') return;
        const snap = sim.getSnapshot();
        snap.sourceMode = sim.config?.mode || 'AI';
        snap.frameRateScale = typeof options.frameRateScale === 'number' && options.frameRateScale > 0
            ? options.frameRateScale
            : 1;
        const cursor = sim._recordedEventCursor || 0;
        const rawEvents = Array.isArray(sim.events) ? sim.events.slice(cursor) : [];
        if (Array.isArray(sim.events)) {
            sim._recordedEventCursor = sim.events.length;
        }
        snap.events = rawEvents
            .filter(ev => ev && REPLAY_EVENT_TYPES.has(ev.type) && !(ev.type === 'SFX' && ev.name === 'MATCH_WIN'))
            .map(ev => ({ ...ev }));
        this.frames.push(snap);
        if (this.frames.length > this.maxFrames) {
            this.frames.shift();
        }
    }

    appendExternalEvents(rawEvents) {
        if (!Array.isArray(rawEvents) || rawEvents.length === 0 || this.frames.length === 0) return;
        const lastFrame = this.frames[this.frames.length - 1];
        if (!lastFrame || !Array.isArray(lastFrame.events)) return;
        for (let i = 0; i < rawEvents.length; i++) {
            const ev = rawEvents[i];
            if (ev && REPLAY_EVENT_TYPES.has(ev.type) && !(ev.type === 'SFX' && ev.name === 'MATCH_WIN')) {
                lastFrame.events.push({ ...ev });
            }
        }
    }

    startPlayback(onComplete = null, options = {}) {
        const requestedClip = options?.clip === 'BEST' && this.hasBestHighlight() ? 'BEST' : 'LAST';
        const list = this.getActiveFrames(requestedClip);
        if (list.length < 6) return false;
        this.activeClip = requestedClip;
        this.playing = true;
        this.paused = false;
        this.playhead = 0;
        this.lastEmittedIdx = -1;
        this.pendingPlaybackEvents = [];
        this.holdRemainingMs = 650;
        this.onComplete = onComplete;
        return true;
    }

    stop() {
        this.playing = false;
        this.paused = false;
        this.playhead = 0;
        this.lastEmittedIdx = -1;
        this.pendingPlaybackEvents = [];
        this.holdRemainingMs = 0;
    }

    setSpeed(spd) {
        const parsed = Number(spd);
        if (parsed === 0.25 || parsed === 0.45 || parsed === 1) {
            this.speed = parsed;
        }
        return this.speed;
    }

    togglePause() {
        if (!this.playing) return false;
        this.paused = !this.paused;
        return this.paused;
    }

    getProgress() {
        const list = this.getActiveFrames();
        if (list.length <= 1) return 0;
        return Math.min(1, Math.max(0, this.playhead / (list.length - 1)));
    }

    getTimecode() {
        const list = this.getActiveFrames();
        if (list.length <= 1) return { elapsedSec: 0, totalSec: 0 };
        const scale = list[0]?.frameRateScale || 1;
        const secPerFrame = (1 / 60) / scale;
        const totalSec = (list.length - 1) * secPerFrame;
        const elapsedSec = Math.min(totalSec, Math.max(0, this.playhead * secPerFrame));
        return { elapsedSec, totalSec };
    }

    seekFraction(frac) {
        const list = this.getActiveFrames();
        if (!this.playing || list.length === 0) return;
        const clamped = Math.min(1, Math.max(0, Number(frac) || 0));
        this.playhead = clamped * (list.length - 1);
        const idx = Math.min(list.length - 1, Math.floor(this.playhead));
        this.lastEmittedIdx = idx - 1;
        this.pendingPlaybackEvents = [];
        if (idx < list.length - 1) {
            this.holdRemainingMs = 650;
        }
    }

    consumePlaybackEvents() {
        if (this.pendingPlaybackEvents.length === 0) return [];
        const out = this.pendingPlaybackEvents;
        this.pendingPlaybackEvents = [];
        return out;
    }

    stepPlayback(rawDeltaMs) {
        const list = this.getActiveFrames();
        if (!this.playing || list.length === 0) return null;
        if (!this.paused) {
            const curFrame = list[Math.min(list.length - 1, Math.floor(this.playhead))];
            const rateScale = curFrame?.frameRateScale || 1;
            const frameAdvance = (rawDeltaMs / (1000 / 60)) * this.speed * rateScale;
            if (this.playhead < list.length - 1) {
                this.playhead = Math.min(list.length - 1, this.playhead + frameAdvance);
            } else {
                this.holdRemainingMs -= rawDeltaMs;
                if (this.holdRemainingMs <= 0) {
                    const cb = this.onComplete;
                    this.playing = false;
                    this.paused = false;
                    if (typeof cb === 'function') cb();
                    return null;
                }
            }
        }
        const idx = Math.min(list.length - 1, Math.floor(this.playhead));
        if (idx > this.lastEmittedIdx) {
            for (let k = this.lastEmittedIdx + 1; k <= idx; k++) {
                const fEvs = list[k]?.events;
                if (Array.isArray(fEvs) && fEvs.length > 0) {
                    this.pendingPlaybackEvents.push(...fEvs);
                }
            }
            this.lastEmittedIdx = idx;
        }
        return this.toRenderView(list[idx]);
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
        gun.spawnProtectKind = src.spawnProtectKind || 'SPAWN';
        gun.hasShield = src.hasShield;
        gun.laserTimer = src.laserTimer;
        gun.overchargeTimer = src.overchargeTimer;
        gun.giantAmmoTimer = src.giantAmmoTimer;
        gun.speedBoostTimer = src.speedBoostTimer;
        gun.empSlowTimer = src.empSlowTimer;
        gun.portalCooldown = src.portalCooldown || 0;
        gun.slideKick = src.slideKick;
        gun.scaleX = src.scaleX;
        gun.scaleY = src.scaleY;
        gun.isBoss = Boolean(src.isBoss);
        gun.bossArchetype = src.bossArchetype || '';
        gun.bossPhase = src.bossPhase || 1;
        gun.bossAbilityCooldownMs = src.bossAbilityCooldownMs || 0;
        gun.bossShieldRegenMs = src.bossShieldRegenMs || 0;
        gun.bossBlinkTargetY = src.bossBlinkTargetY ?? null;
        gun.barrelHeat = src.barrelHeat || 0;
        gun.focusHoldMs = src.focusHoldMs || 0;
        gun.focusSnapHoldMs = src.focusSnapHoldMs ?? src.focusHoldMs ?? 0;
        gun.isHoldingFocus = Boolean(src.isHoldingFocus);
        gun.nextShotCrit = Boolean(src.nextShotCrit);
        if (src.weaponId && WEAPONS[src.weaponId]) gun.weapon = WEAPONS[src.weaponId];
        if (Array.isArray(src.cards) && src.cards.join(',') !== gun.cards.join(',')) {
            gun.setCards(src.cards);
        }
    }

    toRenderView(snap = null) {
        if (!snap) {
            const list = this.getActiveFrames();
            snap = list[Math.min(Math.floor(this.playhead), Math.max(0, list.length - 1))] || list[0];
        }
        if (!snap) return null;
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
            arenaSurgeTriggered: Boolean(snap.arenaSurgeTriggered),
            arenaSurgeElapsedMs: snap.arenaSurgeElapsedMs || 0,
            arenaSurgeColor: snap.arenaSurgeColor || '#38bdf8',
            isReplayView: true,
            replayClip: this.activeClip || 'LAST',
            config: {
                mode: 'REPLAY',
                sourceMode: snap.sourceMode || 'AI',
                mutator: snap.mutator || 'NONE',
                customRules: snap.customRules || DEFAULT_CUSTOM_RULES
            },
            blueGun: this.viewBlue,
            redGun: this.viewRed,
            bullets: (snap.bullets || []).map(b => ({
                ...b,
                weapon: WEAPONS[b.weaponId] || WEAPONS.PISTOL,
                lifeFrames: b.lifeFrames || 0,
                bouncesLeft: b.bouncesLeft || 0,
                reversalRound: Boolean(b.reversalRound),
                orbitalBoosted: Boolean(b.orbitalBoosted),
                hasHeavyAdvantage: Boolean(b.hasHeavyAdvantage),
                pierceCrates: Boolean(b.pierceCrates),
                pierceShield: Boolean(b.pierceShield),
                isShockwaveOnly: Boolean(b.isShockwaveOnly),
                giantBoomerang: Boolean(b.giantBoomerang),
                gravNova: Boolean(b.gravNova),
                bulletGravity: b.bulletGravity || 0,
                isSaw: Boolean(b.isSaw),
                isFlak: Boolean(b.isFlak),
                isFlakShard: Boolean(b.isFlakShard),
                liveEmpRadius: b.liveEmpRadius || 0,
                stasisTimer: b.stasisTimer || 0,
                deflectCount: b.deflectCount || 0,
                active: true
            })),
            arenaObstacles: snap.arenaObstacles || [],
            arenaZones: snap.arenaZones || [],
            pendingObstacleRespawns: snap.pendingObstacleRespawns || [],
            supplyCrates: snap.supplyCrates || [],
            getArenaBounds: () => snap.bounds,
            getEffectiveArena: () => snap.arena,
            getEffectiveMutator: () => snap.mutator || 'NONE',
            getEffectiveCustomRules: () => snap.customRules || DEFAULT_CUSTOM_RULES,
            getArenaSurgeState: () => ({
                enabled: snap.sourceMode !== 'TRAINING',
                triggered: Boolean(snap.arenaSurgeTriggered),
                remainingMs: snap.arenaSurgeTriggered ? 0 : Math.max(0, 12000 - (snap.roundElapsedMs || 0)),
                surgeAtMs: 12000,
                elapsedMs: snap.arenaSurgeElapsedMs || 0,
                color: snap.arenaSurgeColor || '#38bdf8'
            }),
            getEffectiveWinScore: () => snap.winScore || 5,
            isBossEncounter: () => Boolean(snap.isBoss),
            getCurrentTrial: () => null
        };
    }
}
