export class SoundEngine {
    constructor(getContextState) {
        this.ctx = null;
        this.masterGain = null;
        this.sfxGain = null;
        this.musicGain = null;
        this.compressor = null;
        this.slowMoFilter = null;
        this.slowMoFactor = 1.0;
        this.pendingPanX = null;
        this.noiseBuffer = null;
        this.unlocked = false;
        this.sfxEnabled = true;
        this.musicEnabled = false;
        this.sfxVolume = 0.85;
        this.musicVolume = 0.70;
        this.adMuted = false;
        this.platformMuted = false;
        this.musicTimer = null;
        this.beatStep = 0;
        this.nextNoteTime = 0;
        this.visListenerAttached = false;
        this.mediaStreamDest = null;
        this.lastClinkAtMs = 0;
        this.lastRicochetAtMs = 0;
        this.lastShotAtMs = 0;
        this.lastEmpAtMs = 0;
        this.lastSfxByName = Object.create(null);
        this.getContextState = getContextState || (() => ({ gameState: 'READY', isMatchPoint: false, isBoss: false, isSuddenDeath: false }));
    }

    getAudioStream() {
        if (!this.ctx || typeof this.ctx.createMediaStreamDestination !== 'function') return null;
        try {
            if (!this.mediaStreamDest) {
                this.mediaStreamDest = this.ctx.createMediaStreamDestination();
                const sourceNode = this.shaper || this.compressor || this.masterGain || this.sfxGain;
                if (sourceNode) sourceNode.connect(this.mediaStreamDest);
            }
            return this.mediaStreamDest.stream || null;
        } catch (_) {
            return null;
        }
    }

    init() {
        if (typeof window === 'undefined') return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;

        if (!this.ctx) {
            this.ctx = new AudioCtx();
            this.masterGain = this.ctx.createGain();
            this.sfxGain = this.ctx.createGain();
            this.musicGain = this.ctx.createGain();
            this.syncAllGains();

            this.shaper = this.ctx.createWaveShaper();
            const curve = new Float32Array(256);
            for (let i = 0; i < 256; i++) {
                const x = (i * 2) / 255 - 1;
                curve[i] = Math.tanh(x * 1.45) / Math.tanh(1.45);
            }
            this.shaper.curve = curve;
            this.shaper.oversample = '2x';

            this.compressor = this.ctx.createDynamicsCompressor();
            this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
            this.compressor.knee.setValueAtTime(12, this.ctx.currentTime);
            this.compressor.ratio.setValueAtTime(6, this.ctx.currentTime);
            this.compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
            this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

            this.slowMoFilter = this.ctx.createBiquadFilter();
            this.slowMoFilter.type = 'lowpass';
            this.slowMoFilter.frequency.setValueAtTime(18000, this.ctx.currentTime);
            this.slowMoFilter.Q.setValueAtTime(0.7, this.ctx.currentTime);

            this.sfxGain.connect(this.masterGain);
            this.musicGain.connect(this.slowMoFilter);
            this.slowMoFilter.connect(this.masterGain);
            this.panBusPool = [];
            if (typeof this.ctx.createStereoPanner === 'function') {
                const pans = [-0.75, -0.375, 0, 0.375, 0.75];
                for (let i = 0; i < pans.length; i++) {
                    const panner = this.ctx.createStereoPanner();
                    panner.pan.setValueAtTime(pans[i], this.ctx.currentTime);
                    panner.connect(this.sfxGain);
                    this.panBusPool.push({ pan: pans[i], node: panner });
                }
            }
            this.masterGain.connect(this.compressor);
            this.compressor.connect(this.shaper);
            this.shaper.connect(this.ctx.destination);
        }

        if (!this.visListenerAttached && typeof document !== 'undefined') {
            this.visListenerAttached = true;
            document.addEventListener('visibilitychange', () => {
                if (!this.ctx) return;
                if (document.hidden) {
                    if (this.ctx.state === 'running') {
                        this.ctx.suspend().catch(() => {});
                    }
                } else if (!this.adMuted && !this.platformMuted && (this.sfxEnabled || this.musicEnabled)) {
                    this.ctx.resume().catch(() => {});
                }
            });
        }

        const attemptUnlockBuffer = () => {
            if (this.unlocked || !this.ctx || this.ctx.state !== 'running') return;
            try {
                // Silent 1-sample unlock buffer routed through explicit 0-gain node
                const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
                const src = this.ctx.createBufferSource();
                const zeroGain = this.ctx.createGain();
                zeroGain.gain.setValueAtTime(0, this.ctx.currentTime);
                src.buffer = buf;
                src.connect(zeroGain);
                zeroGain.connect(this.ctx.destination);
                src.start(0);
                this.unlocked = true;
            } catch (_) {
                // Retry on next gesture if context still restricted
            }
        };

        if (this.ctx.state === 'suspended') {
            this.ctx.resume().then(() => attemptUnlockBuffer()).catch(() => {});
        } else {
            attemptUnlockBuffer();
        }

        if (this.musicEnabled && !this.musicTimer) {
            this.startMusicLoop();
        }
    }

    syncAllGains() {
        if (!this.ctx || !this.masterGain) return;
        const now = this.ctx.currentTime;
        const globalMuted = this.adMuted || this.platformMuted;
        const resetParam = (param, val) => {
            if (!param) return;
            if (typeof param.cancelScheduledValues === 'function') param.cancelScheduledValues(now);
            param.setValueAtTime(val, now);
        };
        resetParam(this.masterGain.gain, globalMuted ? 0 : 1);
        if (this.sfxGain) resetParam(this.sfxGain.gain, this.sfxEnabled ? this.sfxVolume : 0);
        if (this.musicGain) resetParam(this.musicGain.gain, this.musicEnabled ? this.musicVolume : 0);
    }

    duckMusic(level = 0.45, holdSec = 0.28) {
        if (!this.ctx || !this.musicGain || !this.musicEnabled || this.adMuted || this.platformMuted) return;
        const now = this.ctx.currentTime;
        const base = this.musicVolume;
        try {
            this.musicGain.gain.cancelScheduledValues(now);
            this.musicGain.gain.setTargetAtTime(base * Math.max(0.15, Math.min(1, level)), now, 0.015);
            this.musicGain.gain.setTargetAtTime(base, now + holdSec, 0.14);
        } catch (_) {
            this.musicGain.gain.setValueAtTime(base, now);
        }
    }

    setSfxVolume(vol) {
        const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
        this.sfxVolume = clamped;
        this.syncAllGains();
        return clamped;
    }

    setMusicVolume(vol) {
        const clamped = Math.min(1, Math.max(0, Number(vol) || 0));
        this.musicVolume = clamped;
        this.syncAllGains();
        return clamped;
    }

    setAdMuted(muted) {
        this.adMuted = Boolean(muted);
        this.syncAllGains();
        if (this.ctx) {
            if (this.adMuted || this.platformMuted) {
                if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
            } else if (this.sfxEnabled || this.musicEnabled) {
                this.ctx.resume().catch(() => {});
            }
        }
    }

    setPlatformMuted(muted) {
        this.platformMuted = Boolean(muted);
        this.syncAllGains();
        if (this.ctx) {
            if (this.adMuted || this.platformMuted) {
                if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
            } else if (this.sfxEnabled || this.musicEnabled) {
                this.ctx.resume().catch(() => {});
            }
        }
    }

    setSlowMoFactor(factor = 1.0) {
        const clamped = Math.min(1.0, Math.max(0.25, Number(factor) || 1.0));
        if (Math.abs(clamped - this.slowMoFactor) < 0.02) return;
        this.slowMoFactor = clamped;
        if (!this.ctx || !this.slowMoFilter) return;
        const targetCutoff = clamped < 0.88
            ? Math.max(480, Math.round(520 + ((clamped - 0.25) / 0.63) * 2800))
            : 18000;
        try {
            this.slowMoFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.035);
        } catch (_) {
            this.slowMoFilter.frequency.setValueAtTime(targetCutoff, this.ctx.currentTime);
        }
    }

    getOutputNode() {
        const baseOut = this.sfxGain || this.masterGain || this.ctx?.destination;
        if (!baseOut || !this.ctx || typeof this.pendingPanX !== 'number' || !Array.isArray(this.panBusPool) || this.panBusPool.length === 0) {
            return baseOut;
        }
        const panVal = Math.max(-0.75, Math.min(0.75, (this.pendingPanX / 1280) * 2 - 1));
        let best = this.panBusPool[0];
        let bestDiff = Math.abs(panVal - best.pan);
        for (let i = 1; i < this.panBusPool.length; i++) {
            const d = Math.abs(panVal - this.panBusPool[i].pan);
            if (d < bestDiff) {
                bestDiff = d;
                best = this.panBusPool[i];
            }
        }
        return best.node || baseOut;
    }

    getMusicOutputNode() {
        return this.musicGain || this.masterGain || this.ctx?.destination;
    }

    resetBeat() {
        this.beatStep = 0;
        if (this.ctx) {
            this.nextNoteTime = this.ctx.currentTime + 0.04;
        }
    }

    getNoiseBuffer() {
        if (!this.ctx) return null;
        if (this.noiseBuffer) return this.noiseBuffer;
        const sampleRate = this.ctx.sampleRate;
        const length = Math.floor(sampleRate * 0.45);
        const buffer = this.ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buffer;
        return buffer;
    }

    noiseBurst(duration, filterFreq, gainVal, qVal = 1.0, filterType = 'bandpass', startTime = null) {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const buf = this.getNoiseBuffer();
        if (!buf) return;
        const slowPitch = this.slowMoFactor < 0.88 ? (0.72 + 0.28 * this.slowMoFactor) : 1.0;
        const dur = Math.max(0.012, duration * (this.slowMoFactor < 0.88 ? 1.24 : 1.0));
        const t0 = startTime ?? this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(Math.max(120, filterFreq * slowPitch), t0);
        filter.Q.setValueAtTime(qVal, t0);

        const gain = this.ctx.createGain();
        const atk = Math.min(0.002, dur * 0.25);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(Math.max(0.002, gainVal), t0 + atk);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.getOutputNode());
        src.start(t0);
        src.stop(t0 + dur + 0.02);
    }

    tone(type, freqStart, freqEnd, duration, gainVal, delay = 0) {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const slowPitch = this.slowMoFactor < 0.88 ? (0.72 + 0.28 * this.slowMoFactor) : 1.0;
        const dur = Math.max(0.012, duration * (this.slowMoFactor < 0.88 ? 1.26 : 1.0));
        const t0 = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freqStart * slowPitch), t0);
        if (freqEnd > 0) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd * slowPitch), t0 + dur);
        }
        const atk = Math.min(0.002, dur * 0.25);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(Math.max(0.002, gainVal), t0 + atk);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

        osc.connect(gain);
        gain.connect(this.getOutputNode());
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
    }

    playShot(weaponId, isCrit = false) {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const jitter = 0.96 + Math.random() * 0.08;
        if (weaponId === 'SHOTGUN') {
            this.noiseBurst(0.22, 950 * jitter, 0.34, 0.7, 'lowpass');
            this.tone('sawtooth', 160 * jitter, 42, 0.19, 0.24);
        } else if (weaponId === 'RAILGUN') {
            this.tone('sine', 1200 * jitter, 180, 0.24, 0.22);
            this.tone('sawtooth', 320 * jitter, 680, 0.16, 0.14);
            this.noiseBurst(0.09, 3200, 0.16, 1.5);
        } else if (weaponId === 'SMG') {
            this.noiseBurst(0.06, 2100 * jitter, 0.14, 1.2);
            this.tone('square', 280 * jitter, 90, 0.055, 0.12);
        } else if (weaponId === 'MAGNUM') {
            this.noiseBurst(0.16, 1400 * jitter, 0.28, 0.9);
            this.tone('triangle', 260 * jitter, 52, 0.17, 0.26);
        } else if (weaponId === 'ROCKET') {
            this.noiseBurst(0.24, 620, 0.24, 0.8, 'lowpass');
            this.tone('sawtooth', 140 * jitter, 58, 0.25, 0.22);
        } else if (weaponId === 'BURST') {
            this.noiseBurst(0.05, 2500 * jitter, 0.16, 1.4);
            this.tone('triangle', 420 * jitter, 125, 0.065, 0.16);
        } else if (weaponId === 'SHOCK') {
            this.tone('sawtooth', 780 * jitter, 290, 0.14, 0.18);
            this.tone('sine', 1120 * jitter, 440, 0.16, 0.14, 0.02);
            this.noiseBurst(0.08, 3600, 0.12, 2.2);
        } else if (weaponId === 'SAW') {
            this.tone('sawtooth', 980 * jitter, 420, 0.16, 0.20);
            this.tone('triangle', 1520 * jitter, 640, 0.11, 0.14, 0.02);
            this.noiseBurst(0.07, 4200, 0.12, 2.5);
        } else if (weaponId === 'MORTAR') {
            this.noiseBurst(0.22, 480 * jitter, 0.30, 0.7, 'lowpass');
            this.tone('sine', 185 * jitter, 52, 0.24, 0.28);
            this.tone('triangle', 95 * jitter, 42, 0.18, 0.20);
        } else if (weaponId === 'MINIGUN') {
            this.noiseBurst(0.045, 2400 * jitter, 0.15, 1.3);
            this.tone('sawtooth', 360 * jitter, 115, 0.048, 0.14);
        } else if (weaponId === 'FLAK') {
            this.noiseBurst(0.18, 840 * jitter, 0.28, 0.85, 'lowpass');
            this.tone('sawtooth', 220 * jitter, 62, 0.17, 0.24);
            this.tone('triangle', 640 * jitter, 240, 0.09, 0.12, 0.015);
        } else {
            this.noiseBurst(0.09, 1700 * jitter, 0.20, 1.1);
            this.tone('triangle', 320 * jitter, 75, 0.11, 0.19);
        }
        this.tone('square', 1480 * jitter, 480, 0.025, 0.045);
        if (isCrit) {
            if (weaponId === 'RAILGUN' || weaponId === 'SHOCK') {
                this.tone('sine', 1320 * jitter, 2240, 0.14, 0.12, 0.01);
                this.tone('triangle', 660 * jitter, 1320, 0.11, 0.08, 0.02);
            } else if (weaponId === 'ROCKET' || weaponId === 'MORTAR') {
                this.tone('sawtooth', 196 * jitter, 98, 0.16, 0.13, 0.008);
                this.tone('sine', 587.33, 880, 0.12, 0.10, 0.018);
            } else if (weaponId === 'SHOTGUN' || weaponId === 'FLAK') {
                this.tone('triangle', 740 * jitter, 1480, 0.11, 0.12, 0.01);
                this.noiseBurst(0.055, 3600, 0.08, 1.8);
            } else if (weaponId === 'SAW' || weaponId === 'MAGNUM') {
                this.tone('sine', 1046.5 * jitter, 1760, 0.13, 0.13, 0.01);
                this.tone('triangle', 1568 * jitter, 2093, 0.09, 0.08, 0.022);
            } else {
                this.tone('sine', 880 * jitter, 1480, 0.12, 0.12, 0.01);
            }
        }
    }

    playDryFire(weaponId = 'PISTOL') {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const f = weaponId === 'SHOTGUN' ? 920 : (weaponId === 'RAILGUN' || weaponId === 'SHOCK' ? 1850 : (weaponId === 'ROCKET' ? 760 : 1450));
        this.tone('triangle', f, Math.max(220, f * 0.28), 0.032, 0.075);
        this.noiseBurst(0.025, 2800, 0.055, 2.2);
    }

    playParry(combo = 1, isCrush = false) {
        // Ascending minor-pentatonic chime rewards mid-air parry streaks
        const pentatonic = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
        const baseFreq = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, combo - 1))];
        this.tone('sine', baseFreq, baseFreq * 1.5, 0.14, 0.2);
        this.tone('triangle', baseFreq * 1.5, baseFreq * 2.0, 0.12, 0.14, 0.015);
        if (combo >= 2) {
            this.tone('sine', baseFreq * 2.0, baseFreq * 2.5, 0.11, 0.09, 0.03);
        }
        if (isCrush) {
            this.tone('sawtooth', 240, 88, 0.12, 0.17, 0.01);
        }
        this.noiseBurst(0.04, 4200, 0.12, 2.0);
    }

    playRocketBlast() {
        this.duckMusic(0.42, 0.32);
        this.noiseBurst(0.32, 340, 0.42, 0.65, 'lowpass');
        this.tone('sawtooth', 120, 32, 0.34, 0.3);
    }

    playMiniBlast() {
        this.noiseBurst(0.14, 520, 0.22, 0.9, 'lowpass');
        this.tone('sawtooth', 180, 56, 0.14, 0.16);
    }

    playGravDeflect() {
        this.tone('sine', 340, 760, 0.11, 0.13);
        this.tone('triangle', 680, 420, 0.12, 0.09, 0.02);
    }

    playBoomerang() {
        this.tone('triangle', 620, 380, 0.09, 0.11);
        this.tone('sine', 420, 860, 0.11, 0.12, 0.04);
    }

    playEmpZap() {
        this.tone('square', 920, 240, 0.12, 0.14);
        this.tone('sine', 1480, 620, 0.11, 0.12, 0.02);
    }

    playFastReload(weaponId = 'PISTOL') {
        if (weaponId === 'SHOTGUN') {
            this.noiseBurst(0.045, 1900, 0.14, 1.5);
            this.tone('triangle', 380, 640, 0.08, 0.15, 0.03);
            this.tone('sine', 760, 1140, 0.09, 0.14, 0.07);
        } else if (weaponId === 'RAILGUN' || weaponId === 'SHOCK') {
            this.tone('sine', 640, 1480, 0.11, 0.14);
            this.tone('triangle', 1240, 1780, 0.08, 0.11, 0.05);
        } else if (weaponId === 'ROCKET' || weaponId === 'MORTAR') {
            this.tone('sawtooth', 260, 520, 0.09, 0.14);
            this.tone('sine', 520, 880, 0.10, 0.14, 0.05);
        } else if (weaponId === 'SAW') {
            this.tone('sawtooth', 580, 1280, 0.09, 0.14);
            this.noiseBurst(0.035, 3200, 0.10, 2.0);
        } else if (weaponId === 'MINIGUN') {
            this.tone('triangle', 460, 920, 0.08, 0.15);
            this.tone('sine', 920, 1380, 0.08, 0.14, 0.04);
        } else {
            this.tone('sine', 520, 780, 0.08, 0.14);
            this.tone('sine', 780, 1180, 0.09, 0.15, 0.06);
        }
    }

    playReloadReady(weaponId = 'PISTOL') {
        const base = weaponId === 'SHOTGUN' ? 320 : ((weaponId === 'ROCKET' || weaponId === 'MORTAR') ? 280 : (weaponId === 'RAILGUN' ? 580 : 440));
        this.tone('triangle', base, base * 1.5, 0.07, 0.11);
    }

    playRicochet(bounceCount = 1, weaponId = '') {
        const pitchMult = 1 + Math.min(3, Math.max(0, (bounceCount || 1) - 1)) * 0.14;
        if (weaponId === 'SAW') {
            this.tone('sawtooth', 1240 * pitchMult, 2020 * pitchMult, 0.08, 0.11);
            this.noiseBurst(0.03, 4400, 0.07, 2.5);
        } else if (weaponId === 'MAGNUM') {
            this.tone('sine', 820 * pitchMult, 1360 * pitchMult, 0.09, 0.15);
            this.tone('triangle', 1230 * pitchMult, 1840 * pitchMult, 0.07, 0.10, 0.01);
        } else {
            this.tone('sine', 960 * pitchMult, 1480 * pitchMult, 0.07, 0.12);
        }
    }

    playNearMiss(intensity = 1) {
        const scale = Math.max(0.85, Math.min(1.35, Number(intensity) || 1));
        this.noiseBurst(0.08, 2200 * scale, 0.085 * scale, 2.8, 'bandpass');
        this.tone('sine', 640 * scale, 380 * scale, 0.07, 0.055 * scale);
    }

    playCrateHit() {
        this.noiseBurst(0.08, 620, 0.18, 1.0);
        this.tone('square', 160, 70, 0.08, 0.12);
    }

    playPowerup() {
        this.tone('sine', 523.25, 659.25, 0.10, 0.15, 0.0);
        this.tone('sine', 659.25, 783.99, 0.10, 0.15, 0.07);
        this.tone('sine', 783.99, 1046.5, 0.16, 0.16, 0.14);
    }

    playCardPick() {
        this.tone('triangle', 440, 660, 0.09, 0.16, 0.0);
        this.tone('sine', 660, 990, 0.14, 0.17, 0.06);
    }

    playBossIntro() {
        this.duckMusic(0.38, 0.45);
        this.tone('sawtooth', 110, 55, 0.42, 0.25, 0.0);
        this.tone('sawtooth', 164, 82, 0.36, 0.2, 0.12);
        this.noiseBurst(0.28, 420, 0.22, 0.8, 'lowpass');
    }

    playBossAbility() {
        this.duckMusic(0.55, 0.25);
        this.tone('sawtooth', 260, 680, 0.16, 0.19);
        this.tone('sine', 520, 190, 0.22, 0.18, 0.06);
    }

    playShieldBreak() {
        this.duckMusic(0.65, 0.2);
        this.tone('sawtooth', 880, 220, 0.18, 0.19);
        this.noiseBurst(0.14, 2400, 0.22, 1.2);
    }

    playKillExplosion() {
        this.duckMusic(0.36, 0.38);
        this.noiseBurst(0.36, 420, 0.38, 0.7, 'lowpass');
        this.tone('sawtooth', 145, 36, 0.32, 0.28);
        this.tone('sine', 95, 28, 0.38, 0.24, 0.04);
    }

    playMatchWin(isBlueWinner) {
        this.duckMusic(0.35, 0.55);
        const notes = isBlueWinner ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 466.16, 587.33, 783.99];
        notes.forEach((f, idx) => {
            this.tone('triangle', f, f * 1.01, 0.18, 0.17, idx * 0.09);
        });
        if (isBlueWinner) {
            this.tone('sine', 523.25, 523.25, 0.34, 0.12, 0.27);
            this.tone('sine', 783.99, 783.99, 0.34, 0.1, 0.27);
        }
    }

    playShellClink() {
        const pitch = 2150 + Math.random() * 550;
        this.tone('sine', pitch, pitch * 1.12, 0.032, 0.036);
    }

    playPortalWarp() {
        this.tone('sine', 420, 1280, 0.14, 0.14);
        this.tone('triangle', 840, 420, 0.14, 0.10, 0.02);
    }

    playBarrelBlast() {
        this.duckMusic(0.32, 0.42);
        this.noiseBurst(0.38, 280, 0.44, 0.65, 'lowpass');
        this.tone('sawtooth', 98, 26, 0.36, 0.32);
    }

    playSynergyUnlock() {
        [440, 659.25, 880, 1318.5].forEach((f, idx) => {
            this.tone('sine', f, f * 1.02, 0.18, 0.15, idx * 0.055);
        });
    }

    playTrialClear() {
        [587.33, 783.99, 1174.66].forEach((f, idx) => {
            this.tone('triangle', f, f, 0.2, 0.16, idx * 0.08);
        });
    }

    playFocusSnap() {
        this.tone('sine', 660, 1320, 0.08, 0.14);
        this.tone('triangle', 990, 1760, 0.07, 0.11, 0.02);
    }

    playFocusArmed() {
        this.tone('sine', 1046.5, 1318.5, 0.055, 0.095);
        this.tone('triangle', 1568, 1760, 0.045, 0.055, 0.015);
    }

    playVentHeat() {
        this.noiseBurst(0.10, 1500, 0.10, 1.8, 'bandpass');
        this.tone('sawtooth', 320, 680, 0.09, 0.07);
    }

    playPrismSplit() {
        const j = 0.965 + Math.random() * 0.07;
        this.tone('triangle', 880 * j, 1760 * j, 0.09, 0.13);
        this.tone('sine', 1320 * j, 2240 * j, 0.11, 0.10, 0.02);
        this.tone('sine', 1760 * j, 2640 * j, 0.09, 0.08, 0.045);
    }

    playFlakBurst() {
        const j = 0.96 + Math.random() * 0.08;
        this.noiseBurst(0.13, 1850 * j, 0.22, 1.2, 'bandpass');
        this.tone('sawtooth', 540 * j, 190 * j, 0.11, 0.16);
        this.tone('triangle', 1180 * j, 480 * j, 0.09, 0.12, 0.018);
    }

    playSpeedGate() {
        const j = 0.965 + Math.random() * 0.07;
        this.tone('sine', 520 * j, 1480 * j, 0.11, 0.12);
        this.noiseBurst(0.08, 2600 * j, 0.09, 2.0, 'bandpass');
    }

    playAegisDeflect() {
        this.tone('sawtooth', 740, 1240, 0.11, 0.17);
        this.noiseBurst(0.06, 3800, 0.14, 1.8);
    }

    playCapacitorZap() {
        this.duckMusic(0.50, 0.25);
        this.tone('sawtooth', 1280, 190, 0.22, 0.18);
        this.tone('sine', 1960, 540, 0.18, 0.14, 0.02);
        this.noiseBurst(0.11, 2900, 0.16, 1.5);
    }

    playCritChambered() {
        this.tone('triangle', 1120, 1680, 0.055, 0.095);
        this.tone('sine', 2240, 2240, 0.07, 0.075, 0.02);
    }

    playShieldUp() {
        this.tone('sine', 360, 720, 0.14, 0.15);
        this.tone('triangle', 540, 1080, 0.14, 0.11, 0.03);
    }

    playWeaponPickup(weaponId = 'PISTOL') {
        const pitch = weaponId === 'RAILGUN' || weaponId === 'SHOCK' ? 1.15 : (weaponId === 'ROCKET' || weaponId === 'MORTAR' ? 0.88 : 1.0);
        this.noiseBurst(0.045, 2200 * pitch, 0.14, 1.4);
        this.tone('triangle', 480 * pitch, 720 * pitch, 0.08, 0.14, 0.02);
        this.tone('sine', 720 * pitch, 960 * pitch, 0.10, 0.13, 0.06);
    }

    playCapacitorReady() {
        this.tone('sine', 640, 1320, 0.11, 0.12);
        this.tone('triangle', 980, 1620, 0.09, 0.09, 0.03);
    }

    playMatchPoint(isTiebreaker = false) {
        this.duckMusic(0.55, 0.35);
        const f0 = isTiebreaker ? 220 : 196;
        this.tone('sawtooth', f0, f0 * 0.98, 0.18, 0.13);
        this.tone('triangle', f0 * 1.5, f0 * 2.0, 0.24, 0.16, 0.10);
    }

    playStyleCombo() {
        this.tone('sine', 783.99, 1174.66, 0.09, 0.14);
        this.tone('triangle', 1174.66, 1567.98, 0.12, 0.15, 0.05);
    }

    playClutchFanfare() {
        this.duckMusic(0.55, 0.30);
        this.tone('triangle', 587.33, 880, 0.11, 0.15, 0.0);
        this.tone('sine', 880, 1174.66, 0.12, 0.15, 0.06);
        this.tone('sine', 1174.66, 1760, 0.16, 0.14, 0.12);
    }

    playReloadSweetSpot() {
        this.tone('sine', 1046.5, 1396.91, 0.06, 0.11);
        this.tone('triangle', 1567.98, 2093.0, 0.055, 0.075, 0.015);
    }

    playSpawnShield() {
        this.tone('sine', 880, 1320, 0.06, 0.09);
        this.tone('triangle', 1320, 1046.5, 0.05, 0.06, 0.02);
    }

    playSdTick() {
        this.tone('sine', 1046.5, 880, 0.06, 0.12);
    }

    playSdStart() {
        this.duckMusic(0.58, 0.32);
        this.tone('sawtooth', 165, 110, 0.24, 0.16);
        this.tone('square', 330, 220, 0.22, 0.11, 0.05);
        this.noiseBurst(0.14, 900, 0.12, 1.2);
    }

    playBossPhase2() {
        this.duckMusic(0.5, 0.42);
        this.tone('sawtooth', 98, 293.66, 0.32, 0.18);
        this.tone('square', 146.83, 440, 0.28, 0.13, 0.08);
        this.noiseBurst(0.16, 1300, 0.14, 1.0);
    }

    playArenaSurge(arenaId = 'CYBER') {
        this.duckMusic(0.64, 0.28);
        if (arenaId === 'MIRROR_VAULT') {
            this.tone('sine', 523.25, 1567.98, 0.26, 0.14);
            this.tone('triangle', 783.99, 2093, 0.22, 0.11, 0.04);
            this.tone('sine', 1318.51, 2637.02, 0.16, 0.09, 0.09);
            this.noiseBurst(0.07, 4200, 0.07, 2.4);
        } else if (arenaId === 'CHRONO') {
            this.tone('sine', 392, 1174.66, 0.28, 0.15);
            this.tone('triangle', 783.99, 1567.98, 0.22, 0.12, 0.04);
            this.tone('sine', 1174.66, 2349.32, 0.18, 0.09, 0.09);
            this.noiseBurst(0.08, 3400, 0.08, 2.2);
        } else if (arenaId === 'FOUNDRY' || arenaId === 'REACTOR') {
            this.tone('sawtooth', 146.83, 440, 0.26, 0.16);
            this.tone('triangle', 220, 587.33, 0.22, 0.12, 0.05);
            this.noiseBurst(0.14, 980, 0.12, 1.0, 'lowpass');
        } else if (arenaId === 'ORBITAL' || arenaId === 'PORTAL_LAB') {
            this.tone('sine', 293.66, 987.77, 0.26, 0.15);
            this.tone('triangle', 587.33, 392, 0.22, 0.11, 0.05);
            this.tone('sine', 880, 1318.5, 0.16, 0.09, 0.10);
        } else if (arenaId === 'PRISM' || arenaId === 'SLIPSTREAM') {
            this.tone('triangle', 440, 1318.5, 0.20, 0.14);
            this.tone('sine', 659.25, 1760, 0.22, 0.12, 0.04);
            this.noiseBurst(0.11, 2800, 0.09, 1.8);
        } else {
            this.tone('triangle', 220, 659.25, 0.24, 0.15);
            this.tone('sine', 440, 880, 0.22, 0.12, 0.04);
            this.tone('sawtooth', 329.63, 987.77, 0.18, 0.075, 0.08);
            this.noiseBurst(0.10, 1800, 0.09, 1.4);
        }
    }

    playChronoTick(overclocked = false) {
        if (overclocked) {
            this.tone('triangle', 987.77, 1760, 0.065, 0.095);
            this.tone('sine', 1567.98, 2093, 0.05, 0.06, 0.015);
        } else {
            this.tone('sine', 880, 440, 0.075, 0.085);
            this.tone('triangle', 587.33, 392, 0.06, 0.055, 0.02);
        }
    }

    playRankUp() {
        this.duckMusic(0.45, 0.55);
        const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        fanfare.forEach((f, idx) => {
            this.tone('triangle', f, f * 1.01, 0.22, 0.15, idx * 0.065);
            if (idx >= 2) {
                this.tone('sine', f * 1.5, f * 1.51, 0.18, 0.075, idx * 0.065 + 0.015);
            }
        });
    }

    playMatchFinisher(killerIsBlue = true) {
        this.duckMusic(0.28, 0.55);
        const root = killerIsBlue ? 196 : 164.81;
        this.noiseBurst(0.28, 1200, 0.24, 0.9, 'bandpass');
        this.tone('sawtooth', root * 2, root * 0.5, 0.36, 0.22);
        this.tone('sine', root * 4, root * 6, 0.26, 0.14, 0.05);
        this.tone('triangle', root * 6, root * 8, 0.24, 0.11, 0.11);
    }

    playMirrorPing(overcharged = false) {
        const base = overcharged ? 1318.51 : 1046.5;
        this.tone('sine', base, base * 1.498, 0.14, 0.13);
        this.tone('triangle', base * 1.5, base * 2.0, 0.11, 0.08, 0.02);
        if (overcharged) this.noiseBurst(0.05, 4800, 0.06, 2.2);
    }

    playPhaseShift() {
        this.tone('sine', 640, 1280, 0.12, 0.12);
        this.tone('triangle', 960, 420, 0.14, 0.09, 0.02);
    }

    playBossChronoPulse() {
        this.duckMusic(0.42, 0.42);
        this.tone('sawtooth', 440, 110, 0.34, 0.16);
        this.tone('sine', 880, 293.66, 0.28, 0.12, 0.04);
        this.tone('triangle', 1318.51, 523.25, 0.22, 0.09, 0.10);
    }

    playDeflect(rallyCount = 1) {
        const lift = Math.pow(1.13, Math.min(6, Math.max(0, rallyCount - 1)));
        this.tone('triangle', 587.33 * lift, 1760 * lift, 0.15, 0.17);
        this.tone('sine', 1174.66 * lift, 2349.32 * lift, 0.11, 0.12, 0.02);
        this.noiseBurst(0.06, 3600 * lift, 0.11, 2.2);
    }

    playPerfectReload() {
        this.tone('triangle', 783.99, 1567.98, 0.11, 0.15);
        this.tone('sine', 1174.66, 2093.0, 0.12, 0.12, 0.035);
    }

    playUiTick() {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        this.pendingPanX = null;
        this.tone('sine', 620, 780, 0.035, 0.035);
    }

    playUiToggle(on = true) {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        this.pendingPanX = null;
        this.tone('triangle', on ? 480 : 620, on ? 720 : 380, 0.055, 0.045);
    }

    playUiConfirm() {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        this.pendingPanX = null;
        this.tone('triangle', 523.25, 783.99, 0.075, 0.055);
    }

    handleEvents(events) {
        if (!this.sfxEnabled || this.adMuted || this.platformMuted) return;
        const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        if (!this.lastShotAtMsBySide) this.lastShotAtMsBySide = { left: -1e9, right: -1e9 };
        if (!this.lastSfxByName) this.lastSfxByName = Object.create(null);
        if (typeof this.lastNearMissAtMs !== 'number') this.lastNearMissAtMs = -1e9;
        const canTrigger = (name, minGapMs) => {
            const prev = this.lastSfxByName[name] ?? -1e9;
            if (nowMs - prev < minGapMs) return false;
            this.lastSfxByName[name] = nowMs;
            return true;
        };
        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type !== 'SFX') continue;
            this.pendingPanX = typeof ev.x === 'number' ? ev.x : null;
            switch (ev.name) {
                case 'SHOT':
                    if (ev.weaponId === 'MINIGUN') {
                        const bucket = (typeof ev.x === 'number' && ev.x > 640) ? 'right' : 'left';
                        if (nowMs - this.lastShotAtMsBySide[bucket] < 40) break;
                        this.lastShotAtMsBySide[bucket] = nowMs;
                    }
                    this.playShot(ev.weaponId, ev.isCrit);
                    break;
                case 'PARRY': this.playParry(ev.combo || 1, Boolean(ev.isCrush)); break;
                case 'DEFLECT': this.playDeflect(ev.rally || 1); break;
                case 'PERFECT_RELOAD': this.playPerfectReload(); break;
                case 'ROCKET_BLAST': this.playRocketBlast(); break;
                case 'MINI_BLAST': this.playMiniBlast(); break;
                case 'GRAV_DEFLECT': this.playGravDeflect(); break;
                case 'BOOMERANG': this.playBoomerang(); break;
                case 'BARREL_BLAST': this.playBarrelBlast(); break;
                case 'PORTAL_WARP':
                    if (canTrigger('PORTAL_WARP', 45)) this.playPortalWarp();
                    break;
                case 'EMP_ZAP':
                    if (nowMs - this.lastEmpAtMs >= 40) {
                        this.lastEmpAtMs = nowMs;
                        this.playEmpZap();
                    }
                    break;
                case 'CAPACITOR_ZAP': this.playCapacitorZap(); break;
                case 'CAPACITOR_READY': this.playCapacitorReady(); break;
                case 'CRIT_CHAMBERED': this.playCritChambered(); break;
                case 'SHIELD_UP': this.playShieldUp(); break;
                case 'WEAPON_PICKUP': this.playWeaponPickup(ev.weaponId); break;
                case 'MATCH_POINT': this.playMatchPoint(Boolean(ev.isTiebreaker)); break;
                case 'STYLE_COMBO': this.playStyleCombo(); break;
                case 'CLUTCH': this.playClutchFanfare(); break;
                case 'SPAWN_SHIELD': this.playSpawnShield(); break;
                case 'FAST_RELOAD': this.playFastReload(ev.weaponId); break;
                case 'RELOAD_SWEET_SPOT': this.playReloadSweetSpot(); break;
                case 'RELOAD_READY': this.playReloadReady(ev.weaponId); break;
                case 'DRY_FIRE': this.playDryFire(ev.weaponId); break;
                case 'BOSS_ABILITY': this.playBossAbility(); break;
                case 'SHELL_CLINK':
                    if (nowMs - this.lastClinkAtMs >= 45) {
                        this.lastClinkAtMs = nowMs;
                        this.playShellClink();
                    }
                    break;
                case 'RICOCHET':
                    if (nowMs - this.lastRicochetAtMs >= 24) {
                        this.lastRicochetAtMs = nowMs;
                        this.playRicochet(ev.bounceCount || 1, ev.weaponId || '');
                    }
                    break;
                case 'NEAR_MISS':
                    if (nowMs - this.lastNearMissAtMs >= 65) {
                        this.lastNearMissAtMs = nowMs;
                        this.playNearMiss(ev.intensity || 1);
                    }
                    break;
                case 'CRATE_HIT':
                    if (canTrigger('CRATE_HIT', 40)) this.playCrateHit();
                    break;
                case 'POWERUP': this.playPowerup(); break;
                case 'CARD_PICK': this.playCardPick(); break;
                case 'SYNERGY_UNLOCK': this.playSynergyUnlock(); break;
                case 'BOSS_PHASE2': this.playBossPhase2(); break;
                case 'TRIAL_CLEAR': this.playTrialClear(); break;
                case 'FOCUS_SNAP': this.playFocusSnap(); break;
                case 'FOCUS_ARMED': this.playFocusArmed(); break;
                case 'VENT_HEAT':
                    if (canTrigger('VENT_HEAT', 45)) this.playVentHeat();
                    break;
                case 'PRISM_SPLIT':
                    if (canTrigger('PRISM_SPLIT', 45)) this.playPrismSplit();
                    break;
                case 'FLAK_BURST':
                    if (canTrigger('FLAK_BURST', 40)) this.playFlakBurst();
                    break;
                case 'SPEED_GATE':
                    if (canTrigger('SPEED_GATE', 42)) this.playSpeedGate();
                    break;
                case 'SD_TICK': this.playSdTick(); break;
                case 'SD_START': this.playSdStart(); break;
                case 'ARENA_SURGE': this.playArenaSurge(ev.arena || 'CYBER'); break;
                case 'CHRONO_TICK':
                    if (canTrigger('CHRONO_TICK', 60)) this.playChronoTick(Boolean(ev.overclocked));
                    break;
                case 'MIRROR_PING':
                    if (canTrigger('MIRROR_PING', 45)) this.playMirrorPing(Boolean(ev.overcharged));
                    break;
                case 'PHASE_SHIFT':
                    if (canTrigger('PHASE_SHIFT', 70)) this.playPhaseShift();
                    break;
                case 'BOSS_CHRONO_PULSE': this.playBossChronoPulse(); break;
                case 'RANK_UP': this.playRankUp(); break;
                case 'MATCH_FINISHER': this.playMatchFinisher(Boolean(ev.killerIsBlue)); break;
                case 'AEGIS_DEFLECT': this.playAegisDeflect(); break;
                case 'BOSS_INTRO': this.playBossIntro(); break;
                case 'SHIELD_BREAK': this.playShieldBreak(); break;
                case 'KILL_EXPLOSION': this.playKillExplosion(); break;
                case 'MATCH_WIN': this.playMatchWin(ev.blueWon); break;
                default: break;
            }
            this.pendingPanX = null;
        }
    }

    toggleMusic() {
        this.musicEnabled = !this.musicEnabled;
        this.syncAllGains();
        if (this.musicEnabled) {
            this.init();
            this.startMusicLoop();
        } else {
            this.stopMusicLoop();
        }
        return this.musicEnabled;
    }

    stopMusicLoop() {
        if (this.musicTimer) {
            clearInterval(this.musicTimer);
            this.musicTimer = null;
        }
    }

    _musicTone(out, t0, type, f0, f1, dur, vol, lpf0 = 0, lpf1 = 0, attackVol = 0) {
        const c = this.ctx;
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, t0);
        if (f1 > 0) osc.frequency.exponentialRampToValueAtTime(f1, t0 + dur * 0.9);
        if (attackVol > 0) {
            gain.gain.setValueAtTime(0.001, t0);
            gain.gain.linearRampToValueAtTime(attackVol, t0 + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        } else {
            gain.gain.setValueAtTime(vol, t0);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        }
        if (lpf0 > 0) {
            const flt = c.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(lpf0, t0);
            if (lpf1 > 0) flt.frequency.exponentialRampToValueAtTime(lpf1, t0 + dur * 0.88);
            osc.connect(flt);
            flt.connect(gain);
        } else {
            osc.connect(gain);
        }
        gain.connect(out);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
    }

    _musicNoise(out, t0, dur, filterType, freq, q, vol) {
        const nBuf = this.getNoiseBuffer();
        if (!nBuf) return;
        const c = this.ctx;
        const src = c.createBufferSource();
        src.buffer = nBuf;
        const flt = c.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(freq, t0);
        if (q > 0) flt.Q.setValueAtTime(q, t0);
        const gain = c.createGain();
        gain.gain.setValueAtTime(vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(out);
        src.start(t0);
        src.stop(t0 + dur + 0.01);
    }

    scheduleBeatStep(step, noteTime, isMatchPoint, isBoss, isSuddenDeath = false, arena = 'CYBER', bossPhase = 1, isArenaSurge = false) {
        if (!this.ctx || this.ctx.state !== 'running' || this.adMuted || this.platformMuted) return;
        const out = this.getMusicOutputNode();
        const tense = isMatchPoint || isBoss || isSuddenDeath || isArenaSurge;
        const isPhase2Boss = isBoss && bossPhase >= 2;
        const barStep = step % 32;
        const motifMap = {
            CYBER:      { mult: 1.0,     bassType: 'sawtooth', arpType: 'triangle', kickF: 115, scale: [0, 3, 7, 12, -2, 3, 7, 10] },
            FOUNDRY:    { mult: 0.8909,  bassType: 'sawtooth', arpType: 'sawtooth', kickF: 102, scale: [0, 1, 5, 7, 0, 1, 8, 7] },
            ORBITAL:    { mult: 1.12246, bassType: 'triangle', arpType: 'sine',     kickF: 122, scale: [0, 4, 7, 11, 2, 7, 11, 14] },
            CANYON:     { mult: 0.94387, bassType: 'sawtooth', arpType: 'triangle', kickF: 108, scale: [0, 3, 5, 7, 10, 7, 5, 3] },
            REACTOR:    { mult: 0.97,    bassType: 'square',   arpType: 'sawtooth', kickF: 110, scale: [0, 2, 6, 7, 0, 6, 10, 7] },
            PORTAL_LAB: { mult: 1.1892,  bassType: 'triangle', arpType: 'sine',     kickF: 126, scale: [0, 3, 6, 10, 3, 6, 12, 10] },
            SLIPSTREAM: { mult: 1.05946, bassType: 'sawtooth', arpType: 'triangle', kickF: 118, scale: [0, 5, 7, 12, 2, 7, 9, 14] },
            PRISM:      { mult: 1.25992, bassType: 'triangle', arpType: 'sine',     kickF: 124, scale: [0, 4, 7, 12, 4, 9, 12, 16] },
            CHRONO:     { mult: 1.088,   bassType: 'triangle', arpType: 'sine',     kickF: 120, scale: [0, 2, 7, 9, 12, 9, 7, 2] },
            MIRROR_VAULT: { mult: 1.15,  bassType: 'triangle', arpType: 'sine',     kickF: 122, scale: [0, 4, 7, 11, 12, 11, 7, 4] }
        };
        const motif = motifMap[arena] || motifMap.CYBER;
        const arenaPitchMult = motif.mult;
        const bassNotes = isBoss
            ? [
                55, 55, 69.3, 65.41, 55, 55, 82.41, 73.42, 55, 55, 69.3, 65.41, 51.91, 51.91, 73.42, 65.41,
                58.27, 58.27, 73.42, 69.3, 55, 55, 82.41, 73.42, 49.0, 49.0, 65.41, 73.42, 55, 65.41, 73.42, 82.41
            ]
            : [
                65.41, 65.41, 77.78, 73.42, 65.41, 65.41, 87.31, 77.78, 58.27, 58.27, 73.42, 65.41, 58.27, 58.27, 77.78, 73.42,
                51.91, 51.91, 65.41, 77.78, 51.91, 51.91, 77.78, 65.41, 58.27, 58.27, 73.42, 77.78, 65.41, 73.42, 77.78, 98.0
            ];
        const semi = motif.scale[barStep % motif.scale.length];
        const baseArpRoot = isBoss ? 220 : 261.63;
        const arpF = baseArpRoot * Math.pow(2, semi / 12) * arenaPitchMult;
        const lpfBase = (tense ? 580 : 380) + (isArenaSurge ? 240 : 0);

        this._musicTone(out, noteTime, motif.bassType, bassNotes[barStep] * arenaPitchMult, 0, 0.18, 0.06, lpfBase, 95);
        if (barStep % 2 === 0) this._musicTone(out, noteTime, 'sine', isBoss ? 128 : motif.kickF, 34, 0.10, 0.11);
        if (barStep % 8 === 4 || (isPhase2Boss && barStep % 8 === 2) || (arena === 'CHRONO' && barStep % 4 === 2)) {
            const snareFreq = arena === 'CHRONO' ? 2800 : (isPhase2Boss ? 1950 : 1650);
            this._musicNoise(out, noteTime, arena === 'CHRONO' ? 0.055 : 0.11, 'bandpass', snareFreq, arena === 'CHRONO' ? 2.6 : 0.9, tense ? 0.056 : 0.04);
        }
        if (barStep % 2 === 1 || isSuddenDeath || isArenaSurge) {
            this._musicNoise(out, noteTime, 0.045, 'highpass', (isSuddenDeath || isArenaSurge) && barStep % 2 === 0 ? 7800 : 6200, 0, isSuddenDeath ? 0.036 : 0.028);
        }
        if (tense || barStep % 4 === 2 || barStep >= 24 || arena === 'CHRONO' || arena === 'PRISM') {
            this._musicTone(out, noteTime, tense ? 'sawtooth' : motif.arpType, arpF, 0, 0.11, tense ? 0.04 : 0.025);
            if ((isPhase2Boss || isArenaSurge) && barStep % 2 === 0) {
                this._musicTone(out, noteTime, 'triangle', arpF * 1.498, 0, 0.08, 0.022);
            }
        }
    }

    startMusicLoop() {
        this.stopMusicLoop();
        if (!this.musicEnabled || !this.ctx) return;

        this.nextNoteTime = this.ctx.currentTime + 0.04;
        const scheduleAheadSec = 0.18;

        const scheduler = () => {
            if (!this.musicEnabled || !this.ctx || (typeof document !== 'undefined' && document.hidden)) return;
            if (this.adMuted || this.platformMuted) return;
            if (this.ctx.state !== 'running') {
                this.nextNoteTime = this.ctx.currentTime + 0.05;
                return;
            }
            const stateInfo = this.getContextState();
            const isCombat = stateInfo.gameState === 'PLAYING' || stateInfo.gameState === 'ROUND_OVER' || Boolean(stateInfo.isReplay);
            const isPhase2Boss = Boolean(stateInfo.isBoss && (stateInfo.bossPhase || 1) >= 2);
            const isSurge = Boolean(stateInfo.isArenaSurge);
            const stepSec = isCombat
                ? (isPhase2Boss ? 0.162 : ((stateInfo.isMatchPoint || stateInfo.isSuddenDeath) ? 0.175 : (isSurge ? 0.185 : 0.21)))
                : 0.28;

            if (this.nextNoteTime < this.ctx.currentTime - 0.3) {
                this.nextNoteTime = this.ctx.currentTime + 0.04;
            }

            let scheduledCount = 0;
            while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec && scheduledCount < 4) {
                if (isCombat) {
                    this.scheduleBeatStep(
                        this.beatStep,
                        this.nextNoteTime,
                        stateInfo.isMatchPoint,
                        stateInfo.isBoss,
                        stateInfo.isSuddenDeath,
                        stateInfo.arena || 'CYBER',
                        stateInfo.bossPhase || 1,
                        isSurge
                    );
                } else {
                    this.scheduleAmbientMenuStep(this.beatStep, this.nextNoteTime);
                }
                this.beatStep = (this.beatStep + 1) % 32;
                this.nextNoteTime += stepSec;
                scheduledCount++;
            }
        };

        this.musicTimer = setInterval(scheduler, 25);
    }

    scheduleAmbientMenuStep(step, noteTime) {
        if (!this.ctx || this.ctx.state !== 'running' || this.adMuted || this.platformMuted) return;
        const out = this.getMusicOutputNode();
        if (step % 4 === 0) {
            const padChords = [196.0, 233.08, 293.66, 349.23, 174.61, 220.0, 261.63, 311.13];
            const f = padChords[Math.floor(step / 4) % padChords.length];
            this._musicTone(out, noteTime, 'sine', f, 0, 0.96, 0.024, 720, 460, 0.024);
            this._musicTone(out, noteTime, 'triangle', f * 1.498, 0, 0.88, 0.014, 620, 380, 0.014);
        } else if (step % 8 === 6) {
            const shimmer = [392.0, 466.16, 523.25, 587.33];
            const sf = shimmer[Math.floor(step / 8) % shimmer.length];
            this._musicTone(out, noteTime, 'sine', sf, sf * 1.004, 0.42, 0.011, 900, 520, 0.011);
        }
    }
}
