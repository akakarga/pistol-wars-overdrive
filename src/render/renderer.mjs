import {
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    COSMETIC_THEMES,
    SUDDEN_DEATH_START_MS,
    WORLD_H,
    WORLD_W
} from '../core/constants.mjs';
import { clampValue, raycastArena } from '../core/geometry.mjs';
import { uiStr } from '../core/i18n.mjs';

export const WEAPON_SVGS = {
    PISTOL: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><defs><linearGradient id="pg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e2e8f0"/><stop offset="50%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs><rect x="20" y="12" width="76" height="17" rx="3" fill="url(#pg)" stroke="#0f172a" stroke-width="2.5"/><rect x="30" y="16" width="38" height="4" rx="1.5" fill="#38bdf8"/><rect x="82" y="15" width="10" height="8" rx="1" fill="#1e293b"/><path d="M22 29 L46 29 L38 56 L17 53 Z" fill="#1e293b" stroke="#0f172a" stroke-width="2.5"/><rect x="46" y="29" width="16" height="11" rx="3" fill="none" stroke="#334155" stroke-width="2.5"/></svg>`,
    SHOTGUN: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 60"><rect x="10" y="20" width="32" height="14" rx="3" fill="#7c2d12" stroke="#0f172a" stroke-width="2.5"/><rect x="38" y="11" width="82" height="11" rx="2" fill="#475569" stroke="#0f172a" stroke-width="2.5"/><rect x="38" y="23" width="72" height="8" rx="2" fill="#94a3b8" stroke="#0f172a" stroke-width="2"/><rect x="64" y="22" width="26" height="11" rx="2" fill="#ea580c" stroke="#0f172a" stroke-width="2"/><rect x="36" y="29" width="14" height="14" rx="2" fill="#1e293b" stroke="#0f172a" stroke-width="2"/></svg>`,
    RAILGUN: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 136 60"><rect x="14" y="13" width="108" height="22" rx="4" fill="#1e1b4b" stroke="#0f172a" stroke-width="2.5"/><rect x="40" y="19" width="78" height="6" rx="2" fill="#c084fc"/><rect x="40" y="27" width="66" height="4" rx="1.5" fill="#38bdf8"/><path d="M24 35 L46 35 L40 56 L21 54 Z" fill="#0f172a" stroke="#312e81" stroke-width="2"/><rect x="48" y="6" width="26" height="7" rx="2" fill="#a855f7" stroke="#0f172a" stroke-width="2"/></svg>`,
    SMG: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect x="24" y="14" width="68" height="17" rx="3" fill="#1e293b" stroke="#0f172a" stroke-width="2.5"/><rect x="92" y="18" width="16" height="7" rx="2" fill="#475569" stroke="#0f172a" stroke-width="2"/><rect x="32" y="18" width="42" height="4" rx="1.5" fill="#10b981"/><path d="M58 31 L71 31 L65 57 L53 56 Z" fill="#334155" stroke="#0f172a" stroke-width="2"/><path d="M26 31 L42 31 L36 53 L21 51 Z" fill="#0f172a" stroke="#334155" stroke-width="2"/></svg>`,
    MAGNUM: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 126 60"><rect x="38" y="12" width="74" height="14" rx="2" fill="#cbd5e1" stroke="#0f172a" stroke-width="2.5"/><circle cx="48" cy="23" r="10" fill="#475569" stroke="#0f172a" stroke-width="2.5"/><circle cx="48" cy="23" r="4" fill="#eab308"/><path d="M24 27 L42 27 L34 55 L16 51 Z" fill="#92400e" stroke="#0f172a" stroke-width="2.5"/><rect x="44" y="15" width="52" height="4" rx="1" fill="#eab308"/></svg>`,
    ROCKET: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 136 60"><rect x="14" y="11" width="98" height="24" rx="5" fill="#334155" stroke="#0f172a" stroke-width="2.5"/><rect x="106" y="14" width="18" height="18" rx="3" fill="#ef4444" stroke="#0f172a" stroke-width="2.5"/><rect x="34" y="17" width="60" height="6" rx="2" fill="#f97316"/><path d="M34 35 L52 35 L46 56 L30 56 Z" fill="#1e293b" stroke="#0f172a" stroke-width="2.5"/><rect x="16" y="15" width="12" height="16" rx="2" fill="#f59e0b"/></svg>`,
    BURST: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 60"><rect x="18" y="13" width="82" height="17" rx="3" fill="#0f172a" stroke="#0284c7" stroke-width="2.2"/><rect x="98" y="17" width="22" height="7" rx="2" fill="#38bdf8" stroke="#0f172a" stroke-width="2"/><rect x="30" y="17" width="52" height="5" rx="1.5" fill="#06b6d4"/><path d="M56 30 L70 30 L64 56 L51 55 Z" fill="#1e293b" stroke="#0f172a" stroke-width="2"/><path d="M22 30 L38 30 L32 54 L17 51 Z" fill="#334155" stroke="#0f172a" stroke-width="2"/></svg>`,
    SHOCK: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 130 60"><rect x="18" y="12" width="76" height="22" rx="4" fill="#164e63" stroke="#0f172a" stroke-width="2.5"/><circle cx="104" cy="23" r="10" fill="#22d3ee" stroke="#0f172a" stroke-width="2.5"/><circle cx="104" cy="23" r="4" fill="#ecfeff"/><rect x="32" y="18" width="52" height="5" rx="2" fill="#67e8f9"/><path d="M26 34 L45 34 L38 56 L20 53 Z" fill="#0f172a" stroke="#0e7490" stroke-width="2"/></svg>`
};

export class GameRenderer {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.viewW = typeof window !== 'undefined' ? window.innerWidth : WORLD_W;
        this.viewH = typeof window !== 'undefined' ? window.innerHeight : WORLD_H;
        this.dpr = 1;
        this.worldScale = 1;
        this.worldOffsetX = 0;
        this.worldOffsetY = 0;

        this.weaponSprites = {};
        if (typeof Image !== 'undefined') {
            Object.keys(WEAPON_SVGS).forEach(key => {
                const img = new Image();
                img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(WEAPON_SVGS[key]);
                this.weaponSprites[key] = img;
            });
        }

        this.particles = [];
        this.shellCasings = [];
        this.smokePuffs = [];
        this.floatingTexts = [];
        this.shockwaves = [];
        this.blastFlashes = [];
        this.muzzleFlashes = [];
        this.dryFireRings = [];
        this.bgElements = [];
        this.currentArenaBackdrop = null;
        this.lastObstacles = [];

        this.hitFlashTimer = { blue: 0, red: 0 };
        this.sdWarningTimerMs = 0;

        this.backdropLayer = null;
        this.backdropKey = '';
        this.decalLayer = null;
        this.decalCtx = null;
        if (typeof document !== 'undefined') {
            this.decalLayer = document.createElement('canvas');
            this.decalLayer.width = WORLD_W;
            this.decalLayer.height = WORLD_H;
            this.decalCtx = this.decalLayer.getContext('2d');
        }

        this.cameraShake = 0;
        this.chromaticFlash = 0;
        this.killFocus = null;
        this.reduceMotion = false;
        this.colorblindMode = false;
        this.lang = 'tr';
        this.themeId = 'CLASSIC';
        this.p2ThemeId = 'CLASSIC';

        this.resize();
    }

    setAccessibility(reduceMotion, colorblindMode = false) {
        this.reduceMotion = Boolean(reduceMotion);
        this.colorblindMode = Boolean(colorblindMode);
    }

    setLanguage(lang) {
        this.lang = lang === 'en' ? 'en' : 'tr';
    }

    setTheme(themeId, p2ThemeId = null) {
        this.themeId = COSMETIC_THEMES[themeId] ? themeId : 'CLASSIC';
        if (p2ThemeId !== null) {
            this.p2ThemeId = COSMETIC_THEMES[p2ThemeId] ? p2ThemeId : 'CLASSIC';
        }
    }

    getThemeColors() {
        const p1 = COSMETIC_THEMES[this.themeId] || COSMETIC_THEMES.CLASSIC;
        const p2 = COSMETIC_THEMES[this.p2ThemeId] || p1;
        return {
            p1Body: p1.p1Body,
            p1Trail: p1.p1Trail,
            p2Body: p2.p2Body,
            p2Trail: p2.p2Trail
        };
    }

    resize() {
        if (typeof window === 'undefined') return;
        const oldW = this.viewW;
        const oldH = this.viewH;
        this.viewW = window.innerWidth;
        this.viewH = window.innerHeight;
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.canvas.width = Math.floor(this.viewW * this.dpr);
        this.canvas.height = Math.floor(this.viewH * this.dpr);
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        this.worldScale = Math.min(this.viewW / WORLD_W, this.viewH / WORLD_H);
        this.worldOffsetX = (this.viewW - WORLD_W * this.worldScale) * 0.5;
        this.worldOffsetY = (this.viewH - WORLD_H * this.worldScale) * 0.5;

        if (oldW && oldH && this.bgElements.length > 0) {
            const sx = this.viewW / oldW;
            const sy = this.viewH / oldH;
            for (let i = 0; i < this.bgElements.length; i++) {
                this.bgElements[i].x *= sx;
                this.bgElements[i].y *= sy;
            }
        }
    }

    resetVisuals(arenaId) {
        this.particles = [];
        this.shellCasings = [];
        this.smokePuffs = [];
        this.floatingTexts = [];
        this.shockwaves = [];
        this.blastFlashes = [];
        this.muzzleFlashes = [];
        this.dryFireRings = [];
        this.hitFlashTimer = { blue: 0, red: 0 };
        this.sdWarningTimerMs = 0;
        this.killFocus = null;
        this.cameraShake = 0;
        this.chromaticFlash = 0;
        if (this.decalCtx) {
            this.decalCtx.clearRect(0, 0, WORLD_W, WORLD_H);
        }
        this.setupBackdrop(arenaId);
    }

    stampScorchMark(x, y, radius = 34, isDarkBlast = true) {
        if (!this.decalCtx) return;
        const dctx = this.decalCtx;
        dctx.save();
        const grad = dctx.createRadialGradient(x, y, 2, x, y, radius);
        grad.addColorStop(0, isDarkBlast ? 'rgba(2, 6, 23, 0.55)' : 'rgba(56, 189, 248, 0.22)');
        grad.addColorStop(0.55, isDarkBlast ? 'rgba(124, 45, 18, 0.24)' : 'rgba(15, 23, 42, 0.14)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        dctx.fillStyle = grad;
        dctx.beginPath();
        dctx.arc(x, y, radius, 0, Math.PI * 2);
        dctx.fill();
        dctx.restore();
    }

    ensureBackdropLayer(arenaId, isBoss, mode) {
        if (typeof document === 'undefined') return null;
        const key = `${arenaId}_${isBoss ? 'B' : 'N'}_${mode}`;
        if (this.backdropLayer && this.backdropKey === key) return this.backdropLayer;
        if (!this.backdropLayer) {
            this.backdropLayer = document.createElement('canvas');
            this.backdropLayer.width = WORLD_W;
            this.backdropLayer.height = WORLD_H;
        }
        this.backdropKey = key;
        const bctx = this.backdropLayer.getContext('2d');
        bctx.clearRect(0, 0, WORLD_W, WORLD_H);

        bctx.save();
        if (arenaId === 'CYBER') {
            bctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
            const towers = [90, 150, 230, 310, 420, 560, 720, 860, 990, 1110, 1190];
            towers.forEach((tx, idx) => {
                const h = 120 + ((idx * 57) % 160);
                bctx.fillRect(tx, WORLD_H - h, 54, h);
                bctx.fillStyle = idx % 2 === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(244, 63, 94, 0.07)';
                bctx.fillRect(tx + 8, WORLD_H - h + 14, 10, h - 24);
                bctx.fillStyle = 'rgba(15, 23, 42, 0.58)';
            });
        } else if (arenaId === 'FOUNDRY') {
            bctx.fillStyle = 'rgba(28, 12, 8, 0.6)';
            for (let x = 80; x < WORLD_W - 80; x += 220) {
                bctx.fillRect(x, 0, 26, WORLD_H);
                bctx.fillRect(x - 16, WORLD_H - 96, 58, 96);
            }
        } else if (arenaId === 'ORBITAL') {
            bctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
            bctx.lineWidth = 2;
            bctx.beginPath();
            bctx.arc(WORLD_W * 0.72, WORLD_H * 0.28, 130, 0, Math.PI * 2);
            bctx.stroke();
            bctx.beginPath();
            bctx.ellipse(WORLD_W * 0.72, WORLD_H * 0.28, 195, 34, -0.22, 0, Math.PI * 2);
            bctx.stroke();
        } else if (arenaId === 'REACTOR') {
            bctx.fillStyle = 'rgba(8, 34, 38, 0.55)';
            bctx.fillRect(140, 100, 110, WORLD_H - 100);
            bctx.fillRect(WORLD_W - 250, 100, 110, WORLD_H - 100);
            bctx.strokeStyle = 'rgba(34, 211, 238, 0.1)';
            bctx.lineWidth = 3;
            bctx.strokeRect(430, 150, 420, 420);
        } else if (arenaId === 'PORTAL_LAB') {
            bctx.strokeStyle = 'rgba(192, 132, 252, 0.12)';
            bctx.lineWidth = 2.5;
            [180, 290, 400].forEach(r => {
                bctx.beginPath();
                bctx.arc(WORLD_W * 0.5, WORLD_H * 0.5, r, 0, Math.PI * 2);
                bctx.stroke();
            });
        } else if (arenaId === 'SLIPSTREAM') {
            bctx.fillStyle = 'rgba(8, 47, 73, 0.36)';
            bctx.fillRect(Math.round(WORLD_W * 0.30 - 52), 0, 104, WORLD_H);
            bctx.fillRect(Math.round(WORLD_W * 0.70 - 52), 0, 104, WORLD_H);
            bctx.strokeStyle = 'rgba(34, 211, 238, 0.11)';
            bctx.lineWidth = 2;
            bctx.strokeRect(Math.round(WORLD_W * 0.30 - 52), 40, 104, WORLD_H - 80);
            bctx.strokeRect(Math.round(WORLD_W * 0.70 - 52), 40, 104, WORLD_H - 80);
        } else {
            bctx.fillStyle = 'rgba(28, 19, 14, 0.56)';
            bctx.beginPath();
            bctx.moveTo(0, WORLD_H);
            bctx.lineTo(140, WORLD_H - 180);
            bctx.lineTo(340, WORLD_H - 180);
            bctx.lineTo(440, WORLD_H);
            bctx.moveTo(780, WORLD_H);
            bctx.lineTo(900, WORLD_H - 220);
            bctx.lineTo(1120, WORLD_H - 220);
            bctx.lineTo(WORLD_W, WORLD_H);
            bctx.fill();
        }
        bctx.restore();
        return this.backdropLayer;
    }

    setupBackdrop(arenaId) {
        this.currentArenaBackdrop = arenaId;
        this.bgElements = [];
        if (arenaId === 'CYBER') {
            for (let i = 0; i < 48; i++) {
                this.bgElements.push({
                    x: Math.random() * this.viewW,
                    y: Math.random() * this.viewH,
                    len: 12 + Math.random() * 16,
                    speed: 9 + Math.random() * 6
                });
            }
        } else if (arenaId === 'FOUNDRY') {
            for (let i = 0; i < 36; i++) {
                this.bgElements.push({
                    x: Math.random() * this.viewW,
                    y: Math.random() * this.viewH,
                    r: 1.5 + Math.random() * 2.5,
                    vy: -(1.2 + Math.random() * 2.2),
                    vx: (Math.random() - 0.5) * 0.8
                });
            }
        } else if (arenaId === 'ORBITAL' || arenaId === 'PORTAL_LAB') {
            for (let i = 0; i < 65; i++) {
                this.bgElements.push({
                    x: Math.random() * this.viewW,
                    y: Math.random() * this.viewH,
                    r: 0.8 + Math.random() * 1.8,
                    alpha: 0.3 + Math.random() * 0.7
                });
            }
        } else if (arenaId === 'REACTOR' || arenaId === 'SLIPSTREAM') {
            for (let i = 0; i < 32; i++) {
                this.bgElements.push({
                    x: Math.random() * this.viewW,
                    y: Math.random() * this.viewH,
                    r: 1.4 + Math.random() * 2.2,
                    vy: arenaId === 'SLIPSTREAM' ? -(2.4 + Math.random() * 2.2) : -(0.7 + Math.random() * 1.4),
                    vx: arenaId === 'SLIPSTREAM' ? 0 : (Math.random() - 0.5) * 0.5
                });
            }
        }
    }

    spawnSparks(x, y, count, color, speed = 6) {
        const cap = this.reduceMotion ? Math.min(count, 4) : count;
        for (let i = 0; i < cap; i++) {
            if (this.particles.length >= 280) this.particles.shift();
            const angle = Math.random() * Math.PI * 2;
            const spd = (0.3 + Math.random() * 0.85) * speed;
            const life = 16 + Math.random() * 18;
            this.particles.push({
                x, y,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                size: 2 + Math.random() * 3,
                color,
                life,
                maxLife: life,
                gravity: 0.12
            });
        }
    }

    pushCasing(x, y, vx, vy, isWeaponPart = false, color = '#fbbf24', w = 8, h = 4, weaponId = 'PISTOL') {
        if (this.shellCasings.length >= 80) this.shellCasings.shift();
        let finalColor = color;
        let finalW = w;
        let finalH = h;
        if (!isWeaponPart) {
            if (weaponId === 'SHOTGUN') { finalColor = '#dc2626'; finalW = 11; finalH = 5; }
            else if (weaponId === 'RAILGUN') { finalColor = '#c084fc'; finalW = 10; finalH = 4; }
            else if (weaponId === 'MAGNUM') { finalColor = '#e2e8f0'; finalW = 10; finalH = 4; }
            else if (weaponId === 'ROCKET') { finalColor = '#94a3b8'; finalW = 12; finalH = 6; }
            else if (weaponId === 'SMG' || weaponId === 'BURST') { finalColor = '#fcd34d'; finalW = 6; finalH = 3; }
            else if (weaponId === 'SHOCK') { finalColor = '#22d3ee'; finalW = 9; finalH = 4; }
        }
        const life = isWeaponPart ? 140 : 85;
        this.shellCasings.push({
            x, y, vx, vy,
            angle: Math.random() * Math.PI * 2,
            vAngle: (Math.random() - 0.5) * 0.45,
            w: finalW, h: finalH, color: finalColor, life, maxLife: life
        });
    }

    pushSmokePuff(x, y, dir = 1) {
        if (this.reduceMotion) return;
        if (this.smokePuffs.length >= 36) this.smokePuffs.shift();
        this.smokePuffs.push({
            x,
            y,
            vx: dir * (0.4 + Math.random() * 0.9),
            vy: -(0.35 + Math.random() * 0.55),
            r: 4 + Math.random() * 4,
            life: 24,
            maxLife: 24
        });
    }

    pushShockwave(x, y, radius = 64, color = '#ffffff') {
        if (this.shockwaves.length >= 24) this.shockwaves.shift();
        const maxRadius = Math.max(16, radius || 64);
        const life = 18;
        this.shockwaves.push({
            x,
            y,
            radius: Math.min(8, maxRadius * 0.25),
            maxRadius,
            color: color || '#ffffff',
            life,
            maxLife: life
        });
    }

    pushCallout(x, y, text, color = '#ffffff', scale = 1) {
        if (!text) return;
        if (this.floatingTexts.length >= 24) this.floatingTexts.shift();
        const life = 46;
        this.floatingTexts.push({
            x,
            y,
            text,
            color: color || '#ffffff',
            scale: scale || 1,
            life,
            maxLife: life
        });
    }

    processEvents(events) {
        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type === 'RESET_VISUALS') {
                this.resetVisuals(ev.arena);
            } else if (ev.type === 'SPARKS') {
                this.spawnSparks(ev.x, ev.y, ev.count, ev.color, ev.speed);
            } else if (ev.type === 'CASING') {
                this.pushCasing(ev.x, ev.y, ev.vx, ev.vy, false, '#fbbf24', 8, 4, ev.weaponId || 'PISTOL');
            } else if (ev.type === 'MUZZLE_FLASH') {
                if (this.muzzleFlashes.length >= 16) this.muzzleFlashes.shift();
                this.muzzleFlashes.push({ x: ev.x, y: ev.y, dir: ev.dir, color: ev.color, life: 5, maxLife: 5 });
                this.pushSmokePuff(ev.x, ev.y, ev.dir);
            } else if (ev.type === 'CALLOUT') {
                this.pushCallout(ev.x, ev.y, ev.text, ev.color, ev.scale);
            } else if (ev.type === 'SHOCKWAVE') {
                this.pushShockwave(ev.x, ev.y, ev.radius, ev.color);
            } else if (ev.type === 'BLAST_DETONATION') {
                if (this.blastFlashes.length >= 12) this.blastFlashes.shift();
                this.blastFlashes.push({ x: ev.x, y: ev.y, radius: ev.radius, life: 14, maxLife: 14 });
                this.stampScorchMark(ev.x, ev.y, Math.min(72, (ev.radius || 80) * 0.48), true);
            } else if (ev.type === 'HIT_SILHOUETTE') {
                const side = ev.side === 'red' ? 'red' : 'blue';
                this.hitFlashTimer[side] = Math.max(this.hitFlashTimer[side], ev.durationMs || 45);
            } else if (ev.type === 'DRY_FIRE_RING') {
                if (this.dryFireRings.length >= 10) this.dryFireRings.shift();
                this.dryFireRings.push({ x: ev.x, y: ev.y, radius: 8, maxRadius: 28, color: ev.color || '#cbd5e1', life: 12, maxLife: 12 });
            } else if (ev.type === 'SD_WARNING') {
                this.sdWarningTimerMs = Math.max(this.sdWarningTimerMs, ev.remainingMs || 2000);
            } else if (ev.type === 'SHAKE') {
                const amt = this.reduceMotion ? ev.amount * 0.12 : ev.amount;
                this.cameraShake = Math.min(this.cameraShake + amt, 26);
            } else if (ev.type === 'CHROMATIC_FLASH') {
                if (!this.reduceMotion) this.chromaticFlash = ev.amount;
            } else if (ev.type === 'KILL_FOCUS') {
                if (!this.reduceMotion) {
                    this.killFocus = { x: ev.x, y: ev.y, life: 55, maxLife: 55 };
                }
            } else if (ev.type === 'CLEAR_KILL_FOCUS') {
                this.killFocus = null;
            } else if (ev.type === 'SHATTER_GUN') {
                this.stampScorchMark(ev.x, ev.y, 44, false);
                this.spawnSparks(ev.x, ev.y, 34, ev.color, 9.5);
                this.spawnSparks(ev.x, ev.y, 20, '#fde047', 7.5);
                this.pushShockwave(ev.x, ev.y, 130, ev.color);
                this.pushShockwave(ev.x, ev.y, 85, '#ffffff');
                const pieceColors = [ev.color, '#475569', '#94a3b8', '#1e293b', '#f59e0b'];
                for (let k = 0; k < 8; k++) {
                    this.pushCasing(
                        ev.x, ev.y,
                        (Math.random() - 0.5) * 14,
                        -4 - Math.random() * 9,
                        true,
                        pieceColors[k % pieceColors.length],
                        14 + Math.random() * 12,
                        6 + Math.random() * 6
                    );
                }
            }
        }
    }

    stepFx(rawDeltaMs, timeScale, isHitStopped = false) {
        if (this.hitFlashTimer.blue > 0) this.hitFlashTimer.blue = Math.max(0, this.hitFlashTimer.blue - rawDeltaMs);
        if (this.hitFlashTimer.red > 0) this.hitFlashTimer.red = Math.max(0, this.hitFlashTimer.red - rawDeltaMs);
        if (this.sdWarningTimerMs > 0) this.sdWarningTimerMs = Math.max(0, this.sdWarningTimerMs - rawDeltaMs);

        if (this.cameraShake > 0.2) {
            this.cameraShake *= Math.pow(0.86, rawDeltaMs / 16.667);
        } else {
            this.cameraShake = 0;
        }

        if (isHitStopped) return;

        const dt = (rawDeltaMs / (1000 / 60)) * timeScale;

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const s = this.shockwaves[i];
            s.radius += (s.maxRadius - s.radius) * 0.22 * dt;
            s.life -= dt;
            if (s.life <= 0) this.shockwaves.splice(i, 1);
        }

        for (let i = this.dryFireRings.length - 1; i >= 0; i--) {
            const r = this.dryFireRings[i];
            r.radius += (r.maxRadius - r.radius) * 0.28 * dt;
            r.life -= dt;
            if (r.life <= 0) this.dryFireRings.splice(i, 1);
        }

        for (let i = this.smokePuffs.length - 1; i >= 0; i--) {
            const sp = this.smokePuffs[i];
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
            sp.r += 0.24 * dt;
            sp.life -= dt;
            if (sp.life <= 0) this.smokePuffs.splice(i, 1);
        }

        for (let i = this.blastFlashes.length - 1; i >= 0; i--) {
            this.blastFlashes[i].life -= dt;
            if (this.blastFlashes[i].life <= 0) this.blastFlashes.splice(i, 1);
        }

        for (let i = this.shellCasings.length - 1; i >= 0; i--) {
            const sc = this.shellCasings[i];
            sc.vy += 0.28 * dt;
            sc.x += sc.vx * dt;
            sc.y += sc.vy * dt;
            sc.angle += sc.vAngle * dt;
            if (sc.x < ARENA_LEFT + 4) { sc.x = ARENA_LEFT + 4; sc.vx = Math.abs(sc.vx) * 0.5; }
            else if (sc.x > ARENA_RIGHT - 4) { sc.x = ARENA_RIGHT - 4; sc.vx = -Math.abs(sc.vx) * 0.5; }
            if (sc.y >= ARENA_BOTTOM - 4) {
                sc.y = ARENA_BOTTOM - 4;
                sc.vy = -Math.abs(sc.vy) * 0.45;
                sc.vx *= 0.78;
                sc.vAngle *= 0.7;
            }
            for (let o = 0; o < this.lastObstacles.length; o++) {
                const obs = this.lastObstacles[o];
                if (obs.type === 'PORTAL') continue;
                if (sc.x > obs.x && sc.x < obs.x + obs.w && sc.y > obs.y && sc.y < obs.y + obs.h) {
                    if (sc.vy > 0 && sc.y - obs.y < 14) {
                        sc.y = obs.y - 2;
                        sc.vy = -Math.abs(sc.vy) * 0.42;
                        sc.vx *= 0.8;
                    } else {
                        sc.vx = -sc.vx * 0.5;
                    }
                    break;
                }
            }
            sc.life -= dt;
            if (sc.life <= 0) this.shellCasings.splice(i, 1);
        }

        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += p.gravity * dt;
            p.vx *= Math.pow(0.97, dt);
            p.life -= dt;
            if (p.life <= 0) this.particles.splice(i, 1);
        }

        for (let i = this.muzzleFlashes.length - 1; i >= 0; i--) {
            this.muzzleFlashes[i].life -= dt;
            if (this.muzzleFlashes[i].life <= 0) this.muzzleFlashes.splice(i, 1);
        }

        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            const ft = this.floatingTexts[i];
            ft.y -= 0.9 * dt;
            ft.life -= dt;
            if (ft.life <= 0) this.floatingTexts.splice(i, 1);
        }

        if (this.chromaticFlash > 0.02) {
            this.chromaticFlash *= Math.pow(0.85, rawDeltaMs / 16.667);
        } else {
            this.chromaticFlash = 0;
        }

        if (this.killFocus && this.killFocus.life > 0) {
            this.killFocus.life = Math.max(0, this.killFocus.life - (rawDeltaMs / 16.667));
            if (this.killFocus.life <= 0) this.killFocus = null;
        }
    }

    drawBackdrop(arenaId, timeScale, isBoss = false, mode = 'AI') {
        if (this.currentArenaBackdrop !== arenaId) {
            this.setupBackdrop(arenaId);
        }
        const ctx = this.ctx;
        const grad = ctx.createLinearGradient(0, 0, 0, this.viewH);
        if (isBoss) {
            grad.addColorStop(0, '#160711');
            grad.addColorStop(1, '#260b1c');
        } else if (mode === 'DAILY') {
            grad.addColorStop(0, '#0a1220');
            grad.addColorStop(1, '#182436');
        } else if (arenaId === 'CYBER') {
            grad.addColorStop(0, '#070b14');
            grad.addColorStop(1, '#111827');
        } else if (arenaId === 'FOUNDRY') {
            grad.addColorStop(0, '#140c0a');
            grad.addColorStop(1, '#27120b');
        } else if (arenaId === 'ORBITAL') {
            grad.addColorStop(0, '#040711');
            grad.addColorStop(1, '#0c1428');
        } else if (arenaId === 'REACTOR') {
            grad.addColorStop(0, '#051314');
            grad.addColorStop(1, '#0d2226');
        } else if (arenaId === 'PORTAL_LAB') {
            grad.addColorStop(0, '#0a071a');
            grad.addColorStop(1, '#1a1033');
        } else if (arenaId === 'SLIPSTREAM') {
            grad.addColorStop(0, '#07141c');
            grad.addColorStop(1, '#0f2735');
        } else {
            grad.addColorStop(0, '#181115');
            grad.addColorStop(1, '#2b1914');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.viewW, this.viewH);

        const bgLayer = this.ensureBackdropLayer(arenaId, isBoss, mode);
        if (bgLayer) {
            ctx.save();
            ctx.translate(this.worldOffsetX, this.worldOffsetY);
            ctx.scale(this.worldScale, this.worldScale);
            ctx.drawImage(bgLayer, 0, 0);
            ctx.restore();
        }

        const animMult = this.reduceMotion ? 0 : timeScale;
        if (arenaId === 'CYBER') {
            ctx.strokeStyle = isBoss ? 'rgba(244, 63, 94, 0.2)' : 'rgba(56, 189, 248, 0.16)';
            ctx.lineWidth = 1.2;
            for (let i = 0; i < this.bgElements.length; i++) {
                const drop = this.bgElements[i];
                drop.y += drop.speed * animMult;
                drop.x -= 1.2 * animMult;
                if (drop.y > this.viewH) { drop.y = -20; drop.x = Math.random() * this.viewW; }
                if (drop.x < 0) drop.x = this.viewW;
                ctx.beginPath();
                ctx.moveTo(drop.x, drop.y);
                ctx.lineTo(drop.x - 2, drop.y + drop.len);
                ctx.stroke();
            }
        } else if (arenaId === 'FOUNDRY' || arenaId === 'REACTOR' || arenaId === 'SLIPSTREAM') {
            ctx.fillStyle = isBoss ? '#f43f5e' : (arenaId === 'REACTOR' || arenaId === 'SLIPSTREAM' ? '#22d3ee' : '#fb923c');
            for (let i = 0; i < this.bgElements.length; i++) {
                const ember = this.bgElements[i];
                ember.y += ember.vy * animMult;
                ember.x += ember.vx * animMult;
                if (ember.y < 0) { ember.y = this.viewH + 10; ember.x = Math.random() * this.viewW; }
                ctx.globalAlpha = arenaId === 'SLIPSTREAM' ? 0.28 : 0.35;
                ctx.beginPath();
                ctx.arc(ember.x, ember.y, ember.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        } else if (arenaId === 'ORBITAL' || arenaId === 'PORTAL_LAB') {
            ctx.fillStyle = arenaId === 'PORTAL_LAB' ? '#c084fc' : '#e2e8f0';
            for (let i = 0; i < this.bgElements.length; i++) {
                const star = this.bgElements[i];
                ctx.globalAlpha = star.alpha;
                ctx.beginPath();
                ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
    }

    drawArena(arenaId, bounds, obstacles, simTimeMs = 0) {
        const ctx = this.ctx;
        const arenaW = bounds.right - bounds.left;
        const arenaH = bounds.bottom - bounds.top;

        ctx.save();
        ctx.beginPath();
        ctx.rect(bounds.left, bounds.top, arenaW, arenaH);
        ctx.clip();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.lineWidth = 1;
        for (let x = ARENA_LEFT; x <= ARENA_RIGHT; x += 64) {
            ctx.beginPath();
            ctx.moveTo(x, bounds.top);
            ctx.lineTo(x, bounds.bottom);
            ctx.stroke();
        }
        for (let y = bounds.top; y <= bounds.bottom; y += 64) {
            ctx.beginPath();
            ctx.moveTo(bounds.left, y);
            ctx.lineTo(bounds.right, y);
            ctx.stroke();
        }

        ctx.setLineDash([8, 10]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.beginPath();
        ctx.moveTo(WORLD_W / 2, bounds.top);
        ctx.lineTo(WORLD_W / 2, bounds.bottom);
        ctx.stroke();
        ctx.restore();

        const frameColor = bounds.isSuddenDeath
            ? 'rgba(244, 63, 94, 0.55)'
            : (arenaId === 'CYBER' ? 'rgba(56, 189, 248, 0.28)' :
               arenaId === 'FOUNDRY' ? 'rgba(249, 115, 22, 0.28)' :
               arenaId === 'ORBITAL' ? 'rgba(56, 189, 248, 0.32)' :
               arenaId === 'REACTOR' ? 'rgba(6, 182, 212, 0.34)' :
               arenaId === 'SLIPSTREAM' ? 'rgba(34, 211, 238, 0.38)' :
               arenaId === 'PORTAL_LAB' ? 'rgba(192, 132, 252, 0.34)' : 'rgba(245, 158, 11, 0.28)');
        ctx.save();
        ctx.strokeStyle = frameColor;
        ctx.lineWidth = bounds.isSuddenDeath ? 2.5 : 1.5;
        ctx.strokeRect(bounds.left, bounds.top, arenaW, arenaH);

        if (bounds.isSuddenDeath && bounds.inset > 1) {
            ctx.fillStyle = 'rgba(244, 63, 94, 0.11)';
            ctx.fillRect(ARENA_LEFT, ARENA_TOP, bounds.left - ARENA_LEFT, arenaH);
            ctx.fillRect(bounds.right, ARENA_TOP, ARENA_RIGHT - bounds.right, arenaH);

            ctx.strokeStyle = 'rgba(244, 63, 94, 0.65)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            for (let y = bounds.top + 28; y <= bounds.bottom - 28; y += 56) {
                ctx.moveTo(bounds.left + 2, y - 6);
                ctx.lineTo(bounds.left + 10, y);
                ctx.lineTo(bounds.left + 2, y + 6);
                ctx.moveTo(bounds.right - 2, y - 6);
                ctx.lineTo(bounds.right - 10, y);
                ctx.lineTo(bounds.right - 2, y + 6);
            }
            ctx.stroke();
        }
        ctx.restore();

        for (let i = 0; i < obstacles.length; i++) {
            const obs = obstacles[i];
            ctx.save();
            if (obs.type === 'BUMPER') {
                if (obs.moveAxis === 'y') {
                    ctx.strokeStyle = 'rgba(6, 182, 212, 0.22)';
                    ctx.lineWidth = 3;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath();
                    ctx.moveTo(obs.x + obs.w / 2, bounds.top + 12);
                    ctx.lineTo(obs.x + obs.w / 2, bounds.bottom - 12);
                    ctx.stroke();
                    ctx.setLineDash([]);
                } else if (obs.moveAxis === 'x') {
                    ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)';
                    ctx.lineWidth = 3;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath();
                    ctx.moveTo(bounds.left + 80, obs.y + obs.h / 2);
                    ctx.lineTo(bounds.right - 80, obs.y + obs.h / 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }
                ctx.fillStyle = '#1e293b';
                ctx.strokeStyle = obs.color;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 10);
                ctx.fill();
                ctx.stroke();
                ctx.fillStyle = obs.color;
                ctx.globalAlpha = 0.25;
                ctx.fillRect(obs.x + 6, obs.y + 8, obs.w - 12, obs.h - 16);
            } else if (obs.type === 'BARREL') {
                ctx.fillStyle = '#7f1d1d';
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 8);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#facc15';
                ctx.fillRect(obs.x + 3, obs.y + obs.h * 0.42, obs.w - 6, 7);
                ctx.fillStyle = '#0f172a';
                ctx.font = '900 9px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillText('TNT', obs.x + obs.w / 2, obs.y + obs.h * 0.42 + 6);
            } else if (obs.type === 'PORTAL') {
                const pcx = obs.x + obs.w / 2;
                const pcy = obs.y + obs.h / 2;
                const r = obs.w * 0.5;
                const spin = this.reduceMotion ? 0 : (simTimeMs * 0.004);
                const pulse = this.reduceMotion ? 1 : (0.88 + Math.sin(simTimeMs * 0.006 + (obs.pairIndex || 0)) * 0.12);
                const vortex = ctx.createRadialGradient(pcx, pcy, 2, pcx, pcy, r * 1.15);
                vortex.addColorStop(0, '#f8fafc');
                vortex.addColorStop(0.45, obs.color);
                vortex.addColorStop(1, 'rgba(15, 23, 42, 0)');
                ctx.fillStyle = vortex;
                ctx.beginPath();
                ctx.arc(pcx, pcy, r * pulse, 0, Math.PI * 2);
                ctx.fill();

                ctx.translate(pcx, pcy);
                ctx.rotate(spin);
                ctx.strokeStyle = obs.color;
                ctx.lineWidth = 2.5;
                ctx.setLineDash([7, 5]);
                ctx.beginPath();
                ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
                ctx.stroke();
            } else if (obs.type === 'CRATE') {
                ctx.fillStyle = obs.hp === 1 ? '#78350f' : '#92400e';
                ctx.strokeStyle = '#f59e0b';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
                ctx.fill();
                ctx.stroke();
                ctx.strokeStyle = obs.hp === 1 ? 'rgba(254, 240, 138, 0.5)' : 'rgba(0, 0, 0, 0.35)';
                ctx.lineWidth = obs.hp === 1 ? 2 : 1.5;
                ctx.beginPath();
                ctx.moveTo(obs.x + 6, obs.y + 6);
                ctx.lineTo(obs.x + obs.w - 6, obs.y + obs.h - 6);
                ctx.moveTo(obs.x + obs.w - 6, obs.y + 6);
                ctx.lineTo(obs.x + 6, obs.y + obs.h - 6);
                if (obs.hp === 1) {
                    ctx.moveTo(obs.x + obs.w * 0.5, obs.y + 2);
                    ctx.lineTo(obs.x + obs.w * 0.35, obs.y + obs.h * 0.55);
                    ctx.lineTo(obs.x + obs.w * 0.62, obs.y + obs.h - 2);
                }
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    drawArenaZones(zones, simTimeMs = 0) {
        if (!Array.isArray(zones) || zones.length === 0) return;
        const ctx = this.ctx;
        for (let i = 0; i < zones.length; i++) {
            const z = zones[i];
            if (z.kind !== 'UPDRAFT') continue;
            ctx.save();
            const grad = ctx.createLinearGradient(0, z.y + z.h, 0, z.y);
            grad.addColorStop(0, 'rgba(34, 211, 238, 0.20)');
            grad.addColorStop(0.55, 'rgba(34, 211, 238, 0.08)');
            grad.addColorStop(1, 'rgba(34, 211, 238, 0.01)');
            ctx.fillStyle = grad;
            ctx.fillRect(z.x, z.y, z.w, z.h);

            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2;
            ctx.fillRect(z.x + 6, z.y + z.h - 10, z.w - 12, 10);
            ctx.strokeRect(z.x + 6, z.y + z.h - 10, z.w - 12, 10);

            const phase = this.reduceMotion ? 0 : ((simTimeMs * 0.09) % 48);
            ctx.strokeStyle = 'rgba(103, 232, 249, 0.42)';
            ctx.lineWidth = 2;
            for (let y = z.y + z.h - 28 - phase; y > z.y + 18; y -= 48) {
                const cx = z.x + z.w / 2;
                ctx.beginPath();
                ctx.moveTo(cx - 16, y + 6);
                ctx.lineTo(cx, y - 5);
                ctx.lineTo(cx + 16, y + 6);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    drawSupplyCrate(crate) {
        const ctx = this.ctx;
        const en = this.lang === 'en';
        const meta = {
            WEAPON: { color: '#f59e0b', label: en ? 'WEAPON' : 'SİLAH' },
            SHIELD: { color: '#38bdf8', label: en ? 'SHIELD' : 'KALKAN' },
            LASER: { color: '#10b981', label: en ? 'LASER' : 'LAZER' },
            OVERCHARGE: { color: '#f43f5e', label: en ? 'RAPID' : 'SERİ' },
            GIANT_AMMO: { color: '#fbbf24', label: en ? 'GIANT' : 'DEV' },
            SPEED_BOOST: { color: '#22d3ee', label: 'TURBO' }
        }[crate.type] || { color: '#f59e0b', label: en ? 'SUPPLY' : 'İKMAL' };

        const pulse = this.reduceMotion ? 0 : Math.sin(crate.bobPhase * 3) * 0.22;

        if (crate.y < ARENA_TOP + 6) {
            ctx.save();
            const bx = crate.x + crate.w / 2;
            ctx.strokeStyle = meta.color;
            ctx.globalAlpha = 0.46 + pulse;
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(bx, ARENA_TOP + 2);
            ctx.lineTo(bx, ARENA_TOP + 44);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = meta.color;
            ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(en ? '▼ SUPPLY' : '▼ İKMAL', bx, ARENA_TOP + 16);
            ctx.restore();
        }

        ctx.save();
        ctx.translate(crate.x + crate.w / 2, crate.y + crate.h / 2);
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.5 + (this.reduceMotion ? 0 : Math.sin(crate.bobPhase * 2) * 0.2);
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = 1;
        ctx.fillStyle = '#1e293b';
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-crate.w / 2, -crate.h / 2, crate.w, crate.h, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = meta.color;
        ctx.font = '800 8px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(meta.label, 0, 3);
        ctx.restore();
    }

    drawGun(gun, sim) {
        if (!gun.alive) return;
        const ctx = this.ctx;
        const theme = this.getThemeColors();
        const bodyColor = gun.isBlue ? theme.p1Body : theme.p2Body;
        const cx = gun.x + gun.w / 2;
        const cy = gun.y + gun.h / 2;

        ctx.save();
        ctx.translate(cx, cy);

        if (gun.isBoss) {
            ctx.save();
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.55)';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.arc(0, 0, 44, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        if (gun.hasShield) {
            ctx.save();
            ctx.strokeStyle = '#38bdf8';
            ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 38, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        if (gun.empSlowTimer > 0) {
            ctx.save();
            const rot = this.reduceMotion ? 0 : (sim.simTimeMs * 0.008);
            ctx.rotate(rot);
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 7]);
            ctx.beginPath();
            ctx.arc(0, 0, 32, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        if (gun.overchargeTimer > 0) {
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, 34, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        const speedMag = Math.hypot(gun.vx || 0, gun.vy || 0);
        if (!this.reduceMotion && speedMag > 9.5) {
            ctx.save();
            ctx.strokeStyle = bodyColor;
            ctx.globalAlpha = Math.min(0.45, (speedMag - 9.5) * 0.06);
            ctx.lineWidth = 2;
            const nx = (gun.vx || 0) / speedMag;
            const ny = (gun.vy || 0) / speedMag;
            for (let k = -1; k <= 1; k += 2) {
                const ox = -ny * (11 * k);
                const oy = nx * (11 * k);
                ctx.beginPath();
                ctx.moveTo(ox - nx * 16, oy - ny * 16);
                ctx.lineTo(ox - nx * 36, oy - ny * 36);
                ctx.stroke();
            }
            ctx.restore();
        }

        if (gun.spawnProtectTimer > 0 && Math.floor(gun.spawnProtectTimer) % 4 < 2) {
            ctx.globalAlpha = 0.65;
        }

        ctx.scale(gun.facing * gun.scaleX, gun.scaleY);
        ctx.rotate(gun.angle);

        const recoilOffset = -gun.slideKick;
        const sprite = this.weaponSprites[gun.weapon.id];

        if (sprite && sprite.complete && sprite.naturalWidth > 0) {
            ctx.drawImage(sprite, -gun.w / 2 - 6 + recoilOffset, -gun.h / 2 - 6, gun.w + 24, gun.h + 14);
            ctx.fillStyle = bodyColor;
            ctx.fillRect(-gun.w / 2 + 4 + recoilOffset, 2, 10, 4);
        } else {
            ctx.fillStyle = '#334155';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 2;
            ctx.fillRect(-gun.w / 2 + recoilOffset, -gun.h / 2, gun.w, gun.h * 0.65);
            ctx.fillStyle = bodyColor;
            ctx.fillRect(-gun.w / 2 + 6 + recoilOffset, -gun.h / 2 + 4, gun.w - 14, 5);
        }

        const hitTimer = gun.isBlue ? this.hitFlashTimer.blue : this.hitFlashTimer.red;
        if (hitTimer > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.beginPath();
            ctx.roundRect(-gun.w / 2 - 2 + recoilOffset, -gun.h / 2 - 2, gun.w + 16, gun.h + 6, 6);
            ctx.fill();
        }
        ctx.restore();

        if (this.colorblindMode) {
            ctx.save();
            ctx.translate(cx, gun.y - 16);
            ctx.lineWidth = 2;
            if (gun.isBlue) {
                ctx.fillStyle = '#38bdf8';
                ctx.strokeStyle = '#f8fafc';
                ctx.beginPath();
                ctx.moveTo(0, -6);
                ctx.lineTo(6, 0);
                ctx.lineTo(0, 6);
                ctx.lineTo(-6, 0);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            } else {
                ctx.fillStyle = '#f43f5e';
                ctx.strokeStyle = '#fde047';
                ctx.beginPath();
                for (let k = 0; k < 6; k++) {
                    const ang = (Math.PI / 3) * k;
                    const px = Math.cos(ang) * 6;
                    const py = Math.sin(ang) * 6;
                    if (k === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
            }
            ctx.restore();
        }

        if (gun.laserTimer > 0 || gun.mods.permanentLaser || gun.weapon.id === 'RAILGUN') {
            const bounds = sim.getArenaBounds();
            const pose = gun.getBarrelPose();
            const hit = raycastArena(pose.tipX, pose.tipY, pose.dirX, pose.dirY, 1500, bounds, sim.arenaObstacles);
            ctx.save();
            ctx.strokeStyle = gun.isBlue ? theme.p1Trail : theme.p2Trail;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(pose.tipX, pose.tipY);
            ctx.lineTo(hit.x, hit.y);
            ctx.stroke();

            if (hit.hitType === 'PORTAL' && hit.obs) {
                const pair = (typeof hit.obs.pairIndex === 'number' && sim.arenaObstacles[hit.obs.pairIndex]?.type === 'PORTAL')
                    ? sim.arenaObstacles[hit.obs.pairIndex]
                    : sim.arenaObstacles.find(o => o.type === 'PORTAL' && o !== hit.obs);
                if (pair) {
                    const outX = pair.x + pair.w / 2 + pose.dirX * (pair.w * 0.55 + 4);
                    const outY = pair.y + pair.h / 2 + pose.dirY * (pair.h * 0.55 + 4);
                    const portalRay = raycastArena(outX, outY, pose.dirX, pose.dirY, 700, bounds, sim.arenaObstacles);
                    ctx.globalAlpha = 0.45;
                    ctx.beginPath();
                    ctx.moveTo(outX, outY);
                    ctx.lineTo(portalRay.x, portalRay.y);
                    ctx.stroke();
                }
            }

            const totalBounces = (gun.weapon.bounces || 0) + gun.mods.bonusBounces;
            if ((gun.laserTimer > 0 || gun.mods.permanentLaser) && totalBounces > 0 && (hit.hitType === 'WALL' || hit.hitType === 'BUMPER')) {
                const rdx = hit.nx !== 0 ? -pose.dirX : pose.dirX;
                const rdy = hit.ny !== 0 ? -pose.dirY : pose.dirY;
                const bounceHit = raycastArena(hit.x + hit.nx * 2, hit.y + hit.ny * 2, rdx, rdy, 650, bounds, sim.arenaObstacles);
                ctx.globalAlpha = 0.25;
                ctx.beginPath();
                ctx.moveTo(hit.x, hit.y);
                ctx.lineTo(bounceHit.x, bounceHit.y);
                ctx.stroke();
            }

            if (hit.hitType !== 'NONE') {
                ctx.setLineDash([]);
                ctx.globalAlpha = 0.72;
                ctx.fillStyle = bodyColor;
                ctx.beginPath();
                ctx.arc(hit.x, hit.y, 3.2, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        this.drawTacticalUnderlay(gun, sim, cx, cy + 28, bodyColor);
    }

    drawTacticalUnderlay(gun, sim, cx, baseY, bodyColor) {
        const ctx = this.ctx;
        const mutator = typeof sim.getEffectiveMutator === 'function'
            ? sim.getEffectiveMutator()
            : (sim.mutator || sim.config?.mutator || 'NONE');
        ctx.save();
        if (gun.isReloading) {
            const reloadMs = gun.getEffectiveReloadTime(mutator);
            const progress = Math.min(1, (sim.simTimeMs - gun.reloadStart) / reloadMs);
            const barW = 48;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fillRect(cx - barW / 2, baseY, barW, 6);
            ctx.fillStyle = progress >= gun.mods.fastReloadThreshold ? '#10b981' : '#f59e0b';
            ctx.fillRect(cx - barW / 2, baseY, barW * progress, 6);

            // Fast-reload threshold tick mark + newbie micro-hint
            const threshX = cx - barW / 2 + barW * gun.mods.fastReloadThreshold;
            ctx.fillStyle = '#ecfdf5';
            ctx.fillRect(threshX - 0.8, baseY - 2, 1.6, 10);

            if (gun.isBlue && (sim.fastReloadHintsRemaining || 0) > 0 && progress >= gun.mods.fastReloadThreshold) {
                ctx.font = '800 9px ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#34d399';
                ctx.fillText(uiStr('fastReloadHint', this.lang), cx, baseY + 18);
            }
        } else {
            const pipCount = gun.getEffectiveMaxAmmo(mutator);
            const pipW = Math.max(3, Math.min(8, Math.floor(44 / pipCount)));
            const gap = 2;
            const totalW = pipCount * pipW + (pipCount - 1) * gap;
            const startX = cx - totalW / 2;

            for (let i = 0; i < pipCount; i++) {
                if (i < gun.ammo) {
                    ctx.fillStyle = (i === 0 && pipCount >= 2 && gun.overchargeTimer <= 0) ? '#f59e0b' : bodyColor;
                } else {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
                }
                ctx.fillRect(startX + i * (pipW + gap), baseY, pipW, 5);
            }
        }
        ctx.restore();
    }

    drawBullet(bullet) {
        if (!bullet.active) return;
        const ctx = this.ctx;
        const theme = this.getThemeColors();
        const cx = bullet.x + bullet.w / 2;
        const cy = bullet.y + bullet.h / 2;

        if (bullet.trail.length > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(bullet.trail[0].x, bullet.trail[0].y);
            for (let i = 1; i < bullet.trail.length; i++) {
                ctx.lineTo(bullet.trail[i].x, bullet.trail[i].y);
            }
            ctx.lineTo(cx, cy);
            ctx.strokeStyle = bullet.isCrit
                ? 'rgba(245, 158, 11, 0.65)'
                : (bullet.isBlue ? theme.p1Trail : theme.p2Trail);
            ctx.lineWidth = bullet.isCrit ? bullet.h + 2 : bullet.h;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.restore();
        }

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(Math.atan2(bullet.vy, bullet.vx));

        if (bullet.blastRadius > 0 && bullet.weapon.id !== 'ROCKET') {
            ctx.fillStyle = 'rgba(249, 115, 22, 0.28)';
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(bullet.w, bullet.h) * 0.72, 0, Math.PI * 2);
            ctx.fill();
        }

        if (bullet.reversalRound) {
            ctx.strokeStyle = bullet.hasReversed ? '#c084fc' : 'rgba(192, 132, 252, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, Math.max(bullet.w, bullet.h) * 0.85, -Math.PI * 0.65, Math.PI * 0.65);
            ctx.stroke();
        }

        if (bullet.empRadius > 0 || bullet.weapon.id === 'SHOCK') {
            ctx.fillStyle = '#ecfeff';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(0, 0, bullet.w * 0.45, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.strokeStyle = 'rgba(103, 232, 249, 0.75)';
            ctx.lineWidth = 1.6;
            for (let k = 0; k < 4; k++) {
                const ang = (Math.PI / 2) * k + 0.35;
                ctx.beginPath();
                ctx.moveTo(Math.cos(ang) * (bullet.w * 0.48), Math.sin(ang) * (bullet.w * 0.48));
                ctx.lineTo(Math.cos(ang) * (bullet.w * 0.8), Math.sin(ang) * (bullet.w * 0.8));
                ctx.stroke();
            }
        } else if (bullet.weapon.id === 'ROCKET') {
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(-bullet.w * 0.5, -bullet.h * 0.28);
            ctx.lineTo(-bullet.w * 0.92, 0);
            ctx.lineTo(-bullet.w * 0.5, bullet.h * 0.28);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#f97316';
            ctx.strokeStyle = '#fef08a';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-bullet.w / 2, -bullet.h / 2, bullet.w, bullet.h, 4);
            ctx.fill();
            ctx.stroke();
        } else if (this.colorblindMode) {
            const rx = Math.max(bullet.w * 0.62, 6);
            const ry = Math.max(bullet.h * 0.65, 5);
            ctx.fillStyle = bullet.isCrit ? '#fde047' : (bullet.isBlue ? '#f0f9ff' : '#fff1f2');
            ctx.strokeStyle = bullet.isCrit ? '#f59e0b' : (bullet.isBlue ? '#38bdf8' : '#fb7185');
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            if (bullet.isBlue) {
                ctx.moveTo(rx, 0);
                ctx.lineTo(0, ry);
                ctx.lineTo(-rx, 0);
                ctx.lineTo(0, -ry);
            } else {
                for (let k = 0; k < 6; k++) {
                    const ang = (Math.PI / 3) * k;
                    const px = Math.cos(ang) * rx;
                    const py = Math.sin(ang) * ry;
                    if (k === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        } else {
            ctx.fillStyle = bullet.isCrit ? '#f59e0b' : (bullet.isBlue ? '#e0f2fe' : '#ffe4e6');
            ctx.strokeStyle = bullet.isCrit ? '#fef08a' : (bullet.isBlue ? theme.p1Body : theme.p2Body);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-bullet.w / 2, -bullet.h / 2, bullet.w, bullet.h, 3);
            ctx.fill();
            ctx.stroke();
        }
        ctx.restore();
    }

    render(sim, options = {}) {
        const ctx = this.ctx;
        const bounds = sim.getArenaBounds();
        const arenaId = sim.getEffectiveArena();

        this.drawBackdrop(arenaId, sim.timeScale, sim.isBossEncounter(), sim.config.mode);

        ctx.save();
        ctx.translate(this.worldOffsetX, this.worldOffsetY);
        ctx.scale(this.worldScale, this.worldScale);

        if (this.cameraShake > 0.2) {
            const shakeX = (Math.random() - 0.5) * this.cameraShake * 1.6;
            const shakeY = (Math.random() - 0.5) * this.cameraShake * 1.6;
            ctx.translate(shakeX, shakeY);
        }

        if (this.killFocus && this.killFocus.life > 0) {
            const progress = 1 - (this.killFocus.life / this.killFocus.maxLife);
            const zoom = 1 + 0.09 * Math.sin(progress * Math.PI);
            const fx = clampValue(this.killFocus.x, 180, WORLD_W - 180);
            const fy = clampValue(this.killFocus.y, 140, WORLD_H - 140);
            ctx.translate(fx, fy);
            ctx.scale(zoom, zoom);
            ctx.translate(-fx, -fy);
        }

        this.lastObstacles = sim.arenaObstacles || [];
        if (this.decalLayer) {
            ctx.drawImage(this.decalLayer, 0, 0);
        }
        this.drawArenaZones(sim.arenaZones, sim.simTimeMs || 0);
        this.drawArena(arenaId, bounds, sim.arenaObstacles, sim.simTimeMs || 0);

        if (sim.gameState === 'PLAYING' && !bounds.isSuddenDeath && sim.config?.mode !== 'TRAINING') {
            const mut = typeof sim.getEffectiveMutator === 'function' ? sim.getEffectiveMutator() : 'NONE';
            const sdStart = mut === 'FAST_SUDDEN' ? 10000 : SUDDEN_DEATH_START_MS;
            const remMs = sdStart - (sim.roundElapsedMs || 0);
            if (remMs > 0 && remMs <= 2500) {
                const secStr = (remMs / 1000).toFixed(1);
                const pulseAlpha = this.reduceMotion ? 0.55 : (0.35 + Math.abs(Math.sin(sim.simTimeMs * 0.015)) * 0.45);
                ctx.save();
                ctx.strokeStyle = `rgba(244, 63, 94, ${pulseAlpha.toFixed(2)})`;
                ctx.lineWidth = 3;
                ctx.setLineDash([10, 8]);
                ctx.strokeRect(bounds.left + 3, bounds.top + 3, (bounds.right - bounds.left) - 6, (bounds.bottom - bounds.top) - 6);
                ctx.setLineDash([]);
                ctx.font = '800 12px "JetBrains Mono", ui-monospace, monospace';
                ctx.textAlign = 'center';
                ctx.fillStyle = '#fda4af';
                const label = this.lang === 'en' ? `SUDDEN DEATH IN ${secStr}s` : `DARALMAYA ${secStr}sn`;
                ctx.fillText(label, WORLD_W * 0.5, bounds.top + 24);
                ctx.restore();
            }
        }

        for (let i = 0; i < sim.supplyCrates.length; i++) {
            this.drawSupplyCrate(sim.supplyCrates[i]);
        }

        for (let i = 0; i < this.smokePuffs.length; i++) {
            const sp = this.smokePuffs[i];
            const alpha = Math.max(0, (sp.life / sp.maxLife) * 0.24);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#cbd5e1';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        for (let i = 0; i < this.dryFireRings.length; i++) {
            const r = this.dryFireRings[i];
            const alpha = Math.max(0, (r.life / r.maxLife) * 0.65);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = r.color;
            ctx.lineWidth = 2;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        for (let i = 0; i < this.blastFlashes.length; i++) {
            const bf = this.blastFlashes[i];
            const alpha = Math.max(0, bf.life / bf.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha * 0.28;
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.arc(bf.x, bf.y, bf.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = alpha * 0.45;
            ctx.fillStyle = '#fef08a';
            ctx.beginPath();
            ctx.arc(bf.x, bf.y, bf.radius * 0.62, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        for (let i = 0; i < this.shockwaves.length; i++) {
            const s = this.shockwaves[i];
            const alpha = Math.max(0, s.life / s.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = s.color;
            ctx.lineWidth = 3 * alpha + 1;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }

        for (let i = 0; i < this.shellCasings.length; i++) {
            const sc = this.shellCasings[i];
            const alpha = Math.min(1, sc.life / 25);
            ctx.save();
            ctx.translate(sc.x, sc.y);
            ctx.rotate(sc.angle);
            ctx.globalAlpha = Math.max(0, alpha);
            ctx.fillStyle = sc.color;
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.fillRect(-sc.w / 2, -sc.h / 2, sc.w, sc.h);
            ctx.strokeRect(-sc.w / 2, -sc.h / 2, sc.w, sc.h);
            ctx.restore();
        }

        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const alpha = Math.max(0, p.life / p.maxLife);
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.8, p.size * alpha), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        this.drawGun(sim.blueGun, sim);
        this.drawGun(sim.redGun, sim);

        for (let i = 0; i < this.muzzleFlashes.length; i++) {
            const mf = this.muzzleFlashes[i];
            if (mf.life <= 0) continue;
            const scale = Math.max(0.25, mf.life / mf.maxLife);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.translate(mf.x, mf.y);
            ctx.scale(mf.dir * scale, scale);
            ctx.globalAlpha = 0.72;
            ctx.fillStyle = mf.color;
            ctx.beginPath();
            ctx.moveTo(0, -15);
            ctx.lineTo(29, 0);
            ctx.lineTo(0, 15);
            ctx.lineTo(7, 4);
            ctx.lineTo(-4, 9);
            ctx.lineTo(-2, 0);
            ctx.lineTo(-4, -9);
            ctx.lineTo(7, -4);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = 0.92;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(3, 0, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        for (let i = 0; i < sim.bullets.length; i++) {
            this.drawBullet(sim.bullets[i]);
        }

        for (let i = 0; i < this.floatingTexts.length; i++) {
            const ft = this.floatingTexts[i];
            const progress = 1 - ft.life / ft.maxLife;
            const alpha = progress < 0.15 ? progress / 0.15 : Math.max(0, (1 - progress) / 0.85);
            ctx.save();
            ctx.translate(ft.x, ft.y);
            ctx.scale(ft.scale, ft.scale);
            ctx.globalAlpha = alpha;
            ctx.font = '800 15px "Space Grotesk", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.strokeStyle = 'rgba(9, 13, 22, 0.9)';
            ctx.lineWidth = 4;
            ctx.strokeText(ft.text, 0, 0);
            ctx.fillStyle = ft.color;
            ctx.fillText(ft.text, 0, 0);
            ctx.restore();
        }

        if (sim.gameState === 'READY' && sim.config.mode === 'PVP') {
            ctx.save();
            ctx.setLineDash([6, 8]);
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(WORLD_W / 2, ARENA_BOTTOM - 86);
            ctx.lineTo(WORLD_W / 2, ARENA_BOTTOM - 8);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.font = '800 13px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = 'rgba(56, 189, 248, 0.68)';
            ctx.fillText(uiStr('p2GuideLeftTitle', this.lang), WORLD_W * 0.25, ARENA_BOTTOM - 22);
            ctx.fillStyle = 'rgba(244, 63, 94, 0.68)';
            ctx.fillText(uiStr('p2GuideRightTitle', this.lang), WORLD_W * 0.75, ARENA_BOTTOM - 22);
            ctx.restore();
        }

        ctx.restore();

        if (sim.timeScale < 0.85 && !this.reduceMotion) {
            const slowAlpha = clampValue((0.85 - sim.timeScale) * 0.45, 0, 0.34);
            const vig = ctx.createRadialGradient(
                this.viewW * 0.5, this.viewH * 0.5, this.viewH * 0.28,
                this.viewW * 0.5, this.viewH * 0.5, Math.max(this.viewW, this.viewH) * 0.72
            );
            vig.addColorStop(0, 'rgba(2, 6, 23, 0)');
            vig.addColorStop(1, `rgba(2, 6, 23, ${slowAlpha.toFixed(3)})`);
            ctx.fillStyle = vig;
            ctx.fillRect(0, 0, this.viewW, this.viewH);
        }

        if (this.chromaticFlash > 0.02 && !this.reduceMotion) {
            ctx.save();
            ctx.fillStyle = `rgba(255, 255, 255, ${this.chromaticFlash * 0.16})`;
            ctx.fillRect(0, 0, this.viewW, this.viewH);
            const band = Math.max(10, 26 * this.chromaticFlash);
            ctx.fillStyle = `rgba(56, 189, 248, ${this.chromaticFlash * 0.22})`;
            ctx.fillRect(0, 0, band, this.viewH);
            ctx.fillStyle = `rgba(244, 63, 94, ${this.chromaticFlash * 0.22})`;
            ctx.fillRect(this.viewW - band, 0, band, this.viewH);
            ctx.restore();
        }

        if (options.isReplay) {
            ctx.save();
            ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
            ctx.fillRect(0, 0, this.viewW, 18);
            ctx.fillRect(0, this.viewH - 18, this.viewW, 18);

            const pillW = Math.min(440, this.viewW - 32);
            const pillX = (this.viewW - pillW) * 0.5;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(pillX, 24, pillW, 30, 999);
            ctx.fill();
            ctx.stroke();

            ctx.font = '800 12px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fda4af';
            ctx.fillText(uiStr('replayBanner', this.lang), this.viewW * 0.5, 43);
            ctx.restore();
        }
    }
}
