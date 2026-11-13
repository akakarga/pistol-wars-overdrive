export class SoundEngine {
    constructor(getContextState) {
        this.ctx = null;
        this.masterGain = null;
        this.sfxGain = null;
        this.musicGain = null;
        this.compressor = null;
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
        this.getContextState = getContextState || (() => ({ gameState: 'READY', isMatchPoint: false, isBoss: false, isSuddenDeath: false }));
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

            this.sfxGain.connect(this.masterGain);
            this.musicGain.connect(this.masterGain);
            this.masterGain.connect(this.shaper);
            this.shaper.connect(this.compressor);
            this.compressor.connect(this.ctx.destination);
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
        this.masterGain.gain.setValueAtTime(globalMuted ? 0 : 1, now);
        if (this.sfxGain) {
            this.sfxGain.gain.setValueAtTime(this.sfxEnabled ? this.sfxVolume : 0, now);
        }
        if (this.musicGain) {
            this.musicGain.gain.setValueAtTime(this.musicEnabled ? this.musicVolume : 0, now);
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
    }

    getOutputNode() {
        return this.sfxGain || this.masterGain || this.ctx?.destination;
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
        const t0 = startTime ?? this.ctx.currentTime;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.setValueAtTime(filterFreq, t0);
        filter.Q.setValueAtTime(qVal, t0);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(gainVal, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(this.getOutputNode());
        src.start(t0);
        src.stop(t0 + duration + 0.02);
    }

    tone(type, freqStart, freqEnd, duration, gainVal, delay = 0) {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const t0 = this.ctx.currentTime + delay;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freqStart, t0);
        if (freqEnd > 0) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
        }
        gain.gain.setValueAtTime(gainVal, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

        osc.connect(gain);
        gain.connect(this.getOutputNode());
        osc.start(t0);
        osc.stop(t0 + duration + 0.02);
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
        } else {
            this.noiseBurst(0.09, 1700 * jitter, 0.20, 1.1);
            this.tone('triangle', 320 * jitter, 75, 0.11, 0.19);
        }
        this.tone('square', 1480 * jitter, 480, 0.025, 0.045);
        if (isCrit) {
            this.tone('sine', 880, 1420, 0.12, 0.12, 0.01);
        }
    }

    playDryFire() {
        if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
        this.tone('triangle', 1450, 420, 0.03, 0.075);
        this.noiseBurst(0.025, 2800, 0.055, 2.2);
    }

    playParry(combo = 1) {
        // Ascending minor-pentatonic chime rewards mid-air parry streaks
        const pentatonic = [523.25, 622.25, 698.46, 783.99, 932.33, 1046.5];
        const baseFreq = pentatonic[Math.min(pentatonic.length - 1, Math.max(0, combo - 1))];
        this.tone('sine', baseFreq, baseFreq * 1.5, 0.14, 0.2);
        this.tone('triangle', baseFreq * 1.5, baseFreq * 2.0, 0.12, 0.14, 0.015);
        if (combo >= 2) {
            this.tone('sine', baseFreq * 2.0, baseFreq * 2.5, 0.11, 0.09, 0.03);
        }
        this.noiseBurst(0.04, 4200, 0.12, 2.0);
    }

    playRocketBlast() {
        this.noiseBurst(0.32, 340, 0.42, 0.65, 'lowpass');
        this.tone('sawtooth', 120, 32, 0.34, 0.3);
    }

    playEmpZap() {
        this.tone('square', 920, 240, 0.12, 0.14);
        this.tone('sine', 1480, 620, 0.11, 0.12, 0.02);
    }

    playFastReload() {
        this.tone('sine', 520, 780, 0.08, 0.14);
        this.tone('sine', 780, 1180, 0.09, 0.15, 0.06);
    }

    playReloadReady() {
        this.tone('triangle', 440, 660, 0.07, 0.11);
    }

    playRicochet() {
        this.tone('sine', 960, 1480, 0.07, 0.12);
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
        this.tone('sawtooth', 110, 55, 0.42, 0.25, 0.0);
        this.tone('sawtooth', 164, 82, 0.36, 0.2, 0.12);
        this.noiseBurst(0.28, 420, 0.22, 0.8, 'lowpass');
    }

    playShieldBreak() {
        this.tone('sawtooth', 880, 220, 0.18, 0.19);
        this.noiseBurst(0.14, 2400, 0.22, 1.2);
    }

    playKillExplosion() {
        this.noiseBurst(0.36, 420, 0.38, 0.7, 'lowpass');
        this.tone('sawtooth', 145, 36, 0.32, 0.28);
        this.tone('sine', 95, 28, 0.38, 0.24, 0.04);
    }

    playMatchWin(isBlueWinner) {
        const notes = isBlueWinner ? [523.25, 659.25, 783.99, 1046.5] : [392.0, 466.16, 587.33, 783.99];
        notes.forEach((f, idx) => {
            this.tone('triangle', f, f * 1.01, 0.18, 0.17, idx * 0.09);
        });
        if (isBlueWinner) {
            this.tone('sine', 523.25, 523.25, 0.34, 0.12, 0.27);
            this.tone('sine', 783.99, 783.99, 0.34, 0.1, 0.27);
        }
    }

    playPortalWarp() {
        this.tone('sine', 420, 1280, 0.14, 0.14);
        this.tone('triangle', 840, 420, 0.14, 0.10, 0.02);
    }

    playBarrelBlast() {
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

    handleEvents(events) {
        if (!this.sfxEnabled || this.adMuted || this.platformMuted) return;
        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type !== 'SFX') continue;
            switch (ev.name) {
                case 'SHOT': this.playShot(ev.weaponId, ev.isCrit); break;
                case 'PARRY': this.playParry(ev.combo || 1); break;
                case 'ROCKET_BLAST': this.playRocketBlast(); break;
                case 'BARREL_BLAST': this.playBarrelBlast(); break;
                case 'PORTAL_WARP': this.playPortalWarp(); break;
                case 'EMP_ZAP': this.playEmpZap(); break;
                case 'FAST_RELOAD': this.playFastReload(); break;
                case 'RELOAD_READY': this.playReloadReady(); break;
                case 'DRY_FIRE': this.playDryFire(); break;
                case 'RICOCHET': this.playRicochet(); break;
                case 'CRATE_HIT': this.playCrateHit(); break;
                case 'POWERUP': this.playPowerup(); break;
                case 'CARD_PICK': this.playCardPick(); break;
                case 'SYNERGY_UNLOCK': this.playSynergyUnlock(); break;
                case 'TRIAL_CLEAR': this.playTrialClear(); break;
                case 'BOSS_INTRO': this.playBossIntro(); break;
                case 'SHIELD_BREAK': this.playShieldBreak(); break;
                case 'KILL_EXPLOSION': this.playKillExplosion(); break;
                case 'MATCH_WIN': this.playMatchWin(ev.blueWon); break;
                default: break;
            }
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

    scheduleBeatStep(step, noteTime, isMatchPoint, isBoss, isSuddenDeath = false) {
        if (!this.ctx || this.ctx.state !== 'running' || this.adMuted || this.platformMuted) return;
        const out = this.getMusicOutputNode();
        const tense = isMatchPoint || isBoss || isSuddenDeath;
        const bassNotes = isBoss
            ? [55, 55, 69.3, 65.41, 55, 55, 82.41, 73.42]
            : [65.41, 65.41, 77.78, 73.42, 58.27, 58.27, 87.31, 77.78];
        const arpNotes = isBoss
            ? [220, 277.18, 329.63, 440, 220, 261.63, 392, 493.88]
            : [261.63, 311.13, 392.0, 523.25, 233.08, 311.13, 392.0, 466.16];

        const freq = bassNotes[step % bassNotes.length];
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const gain = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, noteTime);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(tense ? 540 : 360, noteTime);
        filter.frequency.exponentialRampToValueAtTime(95, noteTime + 0.16);
        gain.gain.setValueAtTime(0.062, noteTime);
        gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.18);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        osc.start(noteTime);
        osc.stop(noteTime + 0.19);

        if (step % 2 === 0) {
            const kick = this.ctx.createOscillator();
            const kGain = this.ctx.createGain();
            kick.type = 'sine';
            kick.frequency.setValueAtTime(isBoss ? 128 : 115, noteTime);
            kick.frequency.exponentialRampToValueAtTime(34, noteTime + 0.09);
            kGain.gain.setValueAtTime(0.11, noteTime);
            kGain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.1);
            kick.connect(kGain);
            kGain.connect(out);
            kick.start(noteTime);
            kick.stop(noteTime + 0.11);
        }

        const nBuf = this.getNoiseBuffer();
        if (nBuf && (step % 2 === 1 || isSuddenDeath)) {
            const hat = this.ctx.createBufferSource();
            hat.buffer = nBuf;
            const hp = this.ctx.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.setValueAtTime(isSuddenDeath && step % 2 === 0 ? 7800 : 6200, noteTime);
            const hGain = this.ctx.createGain();
            hGain.gain.setValueAtTime(isSuddenDeath ? 0.036 : 0.03, noteTime);
            hGain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.045);
            hat.connect(hp);
            hp.connect(hGain);
            hGain.connect(out);
            hat.start(noteTime);
            hat.stop(noteTime + 0.05);
        }

        if (tense || step % 4 === 2) {
            const arp = this.ctx.createOscillator();
            const aGain = this.ctx.createGain();
            arp.type = 'triangle';
            arp.frequency.setValueAtTime(arpNotes[step % arpNotes.length], noteTime);
            aGain.gain.setValueAtTime(tense ? 0.042 : 0.025, noteTime);
            aGain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.11);
            arp.connect(aGain);
            aGain.connect(out);
            arp.start(noteTime);
            arp.stop(noteTime + 0.12);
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
            const stepSec = (stateInfo.isMatchPoint || stateInfo.isSuddenDeath) ? 0.175 : 0.21;

            if (this.nextNoteTime < this.ctx.currentTime - 0.3) {
                this.nextNoteTime = this.ctx.currentTime + 0.04;
            }

            let scheduledCount = 0;
            while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec && scheduledCount < 4) {
                if (stateInfo.gameState === 'PLAYING' || stateInfo.gameState === 'ROUND_OVER') {
                    this.scheduleBeatStep(
                        this.beatStep,
                        this.nextNoteTime,
                        stateInfo.isMatchPoint,
                        stateInfo.isBoss,
                        stateInfo.isSuddenDeath
                    );
                    this.beatStep++;
                }
                this.nextNoteTime += stepSec;
                scheduledCount++;
            }
        };

        this.musicTimer = setInterval(scheduler, 25);
    }
}
