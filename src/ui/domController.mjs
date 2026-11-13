import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    CARD_SYNERGIES,
    CONTROL_PRESETS,
    COSMETIC_THEMES,
    OVERDRIVE_CARDS,
    TRIAL_STAGES,
    WEAPONS,
    WEAPON_KEYS
} from '../core/constants.mjs';
import { isThemeUnlocked } from '../core/persistence.mjs';
import {
    getAiDifficultyTitle,
    localizeAccolade,
    localizeAchievement,
    localizeAiButton,
    localizeArcadeStage,
    localizeArena,
    localizeCard,
    localizeModeButton,
    localizeMutator,
    localizePresetName,
    localizeRuleButton,
    localizeSynergy,
    localizeTheme,
    localizeTrial,
    localizeWeaponButton,
    localizeWeaponName,
    localizeWeaponTip,
    uiStr
} from '../core/i18n.mjs';
import { BOSS_RUSH_STAGES, CUSTOM_PRESETS } from '../core/modes.mjs';
import { WEAPON_SVGS } from '../render/renderer.mjs';
import { generateRoomCode } from '../network/p2pSession.mjs';

const MENU_CONTROL_KEYS = {
    modeSelect: 'mode',
    ruleSelect: 'ruleMode',
    aiSelect: 'aiDifficulty',
    mutatorSelect: 'mutator',
    weaponSelect: 'weaponMode',
    arenaSelect: 'arena',
    scoreSelect: 'winScore'
};

export class DomController {
    constructor({
        sim,
        audio,
        renderer,
        inputManager,
        persistentState,
        onSaveState,
        replayRecorder = null,
        portal = null,
        p2p = null,
        onPlayKillcam = null,
        onCommercialBreak = null,
        onStartP2pHost = null,
        onJoinP2pGuest = null,
        onRequestP2pRematch = null
    }) {
        this.sim = sim;
        this.audio = audio;
        this.renderer = renderer;
        this.inputManager = inputManager;
        this.persistentState = persistentState;
        this.onSaveState = onSaveState;
        this.replayRecorder = replayRecorder;
        this.portal = portal;
        this.p2p = p2p;
        this.onPlayKillcam = onPlayKillcam;
        this.onCommercialBreak = onCommercialBreak;
        this.onStartP2pHost = onStartP2pHost;
        this.onJoinP2pGuest = onJoinP2pGuest;
        this.onRequestP2pRematch = onRequestP2pRematch;

        this.menuDraft = { ...sim.config };
        this.lang = this.persistentState.lang === 'en' ? 'en' : 'tr';
        this.selectedTrialIndex = sim.trialIndex || 0;
        this.bannerTimer = null;
        this.splitGuideTimer = null;
        this.lastGameOverAtMs = 0;
        this.p2pWasConnected = false;
        this.lastP2pStatus = null;
        this.p2pRematchState = { localVoted: false, remoteVoted: false };
        this.lastKeyTestState = { p1Down: false, p2Down: false, simultaneousSeen: false };

        this.inputManager.onPadChange = () => this.updateGamepadStatusNote();
        if (this.persistentState.controlPreset) {
            this.inputManager.setPreset(this.persistentState.controlPreset);
        }

        this.bindAllEvents();
        this.syncMenuControls();
        this.syncAudioButtons();
        this.syncReduceMotionButton();
        this.syncColorblindButton();
        this.renderPresetsRow();
        this.renderControlPresets();
        this.syncControlPresetHints();
        this.renderTrainingToolbar();
        this.renderWorkshop();
        this.applyLanguage(this.lang, false);
    }

    clearFocusedControl() {
        if (typeof document === 'undefined') return;
        const active = document.activeElement;
        if (active && active !== document.body && active.id !== 'gameCanvas' && typeof active.blur === 'function') {
            active.blur();
        }
    }

    focusCanvas() {
        if (typeof document === 'undefined') return;
        const canvas = document.getElementById('gameCanvas');
        if (canvas && typeof canvas.focus === 'function') {
            try {
                canvas.focus({ preventScroll: true });
            } catch {
                canvas.focus();
            }
        }
    }

    formatWeaponRuleLabel(weaponMode) {
        const w = WEAPONS[weaponMode];
        if (w) return localizeWeaponName(w, this.lang);
        const trFallback = {
            DYNAMIC: 'DİNAMİK',
            MIRROR: 'EŞİT',
            LADDER: 'SİLAH MERDİVENİ'
        }[weaponMode] || weaponMode;
        return localizeWeaponButton(weaponMode, trFallback, this.lang);
    }

    isMatchInProgress() {
        return this.sim.stateBeforeMenu === 'PLAYING' ||
            this.sim.stateBeforeMenu === 'ROUND_OVER' ||
            this.sim.stateBeforeMenu === 'CARD_DRAFT';
    }

    isMenuDraftDirty() {
        return Object.keys(MENU_CONTROL_KEYS).some(id => {
            const key = MENU_CONTROL_KEYS[id];
            return this.sim.config[key] !== this.menuDraft[key];
        });
    }

    applyModeBlockState(mode) {
        const ruleBlock = document.getElementById('ruleBlock');
        const aiBlock = document.getElementById('aiDiffBlock');
        const mutatorBlock = document.getElementById('mutatorBlock');
        const weaponBlock = document.getElementById('weaponBlock');
        const arenaScoreBlock = document.getElementById('arenaScoreBlock');
        const trialsBlock = document.getElementById('trialsPickerBlock');
        const dailyBlock = document.getElementById('dailyPickerBlock');
        const bossRushBlock = document.getElementById('bossRushBlock');
        const p2pBlock = document.getElementById('p2pRoomBlock');

        const ruleLocked = mode === 'TRIALS' || mode === 'TRAINING';
        if (ruleBlock) {
            ruleBlock.style.opacity = ruleLocked ? '0.35' : '1';
            ruleBlock.style.pointerEvents = ruleLocked ? 'none' : 'auto';
        }

        const aiLocked = mode === 'PVP' || mode === 'P2P' || mode === 'ARCADE' || mode === 'SURVIVAL' || mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH' || mode === 'TRAINING';
        aiBlock.style.opacity = aiLocked ? '0.35' : '1';
        aiBlock.style.pointerEvents = aiLocked ? 'none' : 'auto';

        if (mutatorBlock) {
            const mutLocked = mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
            mutatorBlock.style.opacity = mutLocked ? '0.35' : '1';
            mutatorBlock.style.pointerEvents = mutLocked ? 'none' : 'auto';
        }

        const weaponLocked = mode === 'ARCADE' || mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        weaponBlock.style.opacity = weaponLocked ? '0.35' : '1';
        weaponBlock.style.pointerEvents = weaponLocked ? 'none' : 'auto';

        const arenaLocked = mode === 'ARCADE' || mode === 'SURVIVAL' || mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        arenaScoreBlock.style.opacity = arenaLocked ? '0.35' : '1';
        arenaScoreBlock.style.pointerEvents = arenaLocked ? 'none' : 'auto';

        if (trialsBlock) {
            trialsBlock.classList.toggle('hidden', mode !== 'TRIALS');
            if (mode === 'TRIALS') this.renderTrialsPicker();
        }
        if (dailyBlock) {
            dailyBlock.classList.toggle('hidden', mode !== 'DAILY');
            if (mode === 'DAILY') this.renderDailyPreview();
        }
        if (bossRushBlock) {
            bossRushBlock.classList.toggle('hidden', mode !== 'BOSS_RUSH');
            if (mode === 'BOSS_RUSH') this.renderBossRushPreview();
        }
        if (p2pBlock) {
            p2pBlock.classList.toggle('hidden', mode !== 'P2P');
            if (mode === 'P2P') {
                const input = document.getElementById('p2pRoomCodeInput');
                if (input && !input.value.trim()) {
                    input.value = generateRoomCode();
                }
            }
        }
    }

    renderPresetsRow() {
        const grid = document.getElementById('presetsGrid');
        if (!grid) return;
        const nodes = CUSTOM_PRESETS.map(preset => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'preset-btn';
            btn.dataset.presetId = preset.id;

            const title = document.createElement('div');
            title.className = 'preset-title';
            title.textContent = this.lang === 'en' ? preset.labelEn : preset.label;

            const sub = document.createElement('div');
            sub.className = 'preset-sub';
            sub.textContent = this.lang === 'en' ? preset.descEn : preset.desc;

            btn.append(title, sub);
            btn.addEventListener('click', () => {
                Object.assign(this.menuDraft, preset.patch);
                this.syncMenuControls();
            });
            return btn;
        });
        grid.replaceChildren(...nodes);
    }

    renderDailyPreview() {
        const meta = document.getElementById('dailyMetaLine');
        const list = document.getElementById('dailyStagePreview');
        if (!meta || !list) return;
        const cs = this.sim.careerStats || {};
        const bestSec = cs.dailyBestMs > 0 ? `${(cs.dailyBestMs / 1000).toFixed(1)}s` : '--';
        if (this.lang === 'en') {
            meta.textContent = `SEED: ${this.sim.dailyDateKey} • CLEARS: ${cs.dailyClears || 0} • STREAK: ${cs.dailyStreak || 0}d • BEST: ${bestSec}`;
        } else {
            meta.textContent = `TOHUM: ${this.sim.dailyDateKey} • BİTİRME: ${cs.dailyClears || 0} • SERİ: ${cs.dailyStreak || 0} GÜN • REKOR: ${bestSec}`;
        }

        const chips = (this.sim.dailyStages || []).map(st => {
            const box = document.createElement('div');
            box.className = 'daily-stage-chip';
            const t = document.createElement('div');
            t.className = 'daily-stage-title';
            t.textContent = this.lang === 'en' ? st.titleEn : st.title;
            const s = document.createElement('div');
            s.className = 'daily-stage-sub';
            const arenaLoc = localizeArena({ id: st.arena, label: st.arena }, this.lang).label;
            const mutLoc = localizeMutator({ id: st.mutator, label: st.mutator }, this.lang).label;
            const wpnLoc = this.formatWeaponRuleLabel(st.weaponMode);
            s.textContent = `${arenaLoc} • ${mutLoc} • ${wpnLoc}`;
            box.append(t, s);
            return box;
        });
        list.replaceChildren(...chips);
    }

    renderBossRushPreview() {
        const grid = document.getElementById('bossRushPreview');
        if (!grid) return;
        const nodes = BOSS_RUSH_STAGES.map(st => {
            const box = document.createElement('div');
            box.className = 'boss-rush-card';
            const t = document.createElement('div');
            t.className = 'boss-rush-title';
            t.textContent = this.lang === 'en' ? st.titleEn : st.title;
            const s = document.createElement('div');
            s.className = 'boss-rush-sub';
            const arenaLoc = localizeArena({ id: st.arena, label: st.arena }, this.lang).label;
            const wpnLoc = this.formatWeaponRuleLabel(st.weaponMode);
            s.textContent = `${arenaLoc} • ${wpnLoc} • ${uiStr('targetWord', this.lang)}: ${st.winScore}`;
            box.append(t, s);
            return box;
        });
        grid.replaceChildren(...nodes);
    }

    renderControlPresets() {
        const container = document.getElementById('keyPresetSelect');
        if (!container) return;
        const activeId = this.persistentState.controlPreset || 'DEFAULT';
        container.querySelectorAll('.seg-btn').forEach(btn => {
            const id = btn.dataset.val;
            btn.classList.toggle('selected', id === activeId);
            btn.textContent = localizePresetName(id, this.lang);
        });
    }

    syncControlPresetHints() {
        const presetId = this.persistentState.controlPreset || 'DEFAULT';
        const preset = CONTROL_PRESETS[presetId] || CONTROL_PRESETS.DEFAULT;
        const p1Pill = document.getElementById('p1KeyPill');
        const p2Pill = document.getElementById('p2KeyPill');
        const guideL = document.getElementById('p2GuideLeftSub');
        const guideR = document.getElementById('p2GuideRightSub');
        if (p1Pill) p1Pill.textContent = preset.p1Hint;
        if (p2Pill) p2Pill.textContent = preset.p2Hint;
        if (guideL) {
            guideL.textContent = this.lang === 'en'
                ? `Tap left half / ${preset.p1Hint}`
                : `Sol ekrana dokun / ${preset.p1Hint}`;
        }
        if (guideR) {
            guideR.textContent = this.lang === 'en'
                ? `Tap right half / ${preset.p2Hint}`
                : `Sağ ekrana dokun / ${preset.p2Hint}`;
        }
    }

    updateKeyTestStatus(keyState) {
        this.lastKeyTestState = keyState || { p1Down: false, p2Down: false, simultaneousSeen: false };
        const badge = document.getElementById('keyTestBadge');
        if (!badge) return;
        const { p1Down, p2Down, simultaneousSeen } = this.lastKeyTestState;
        const bothOk = Boolean(simultaneousSeen || (p1Down && p2Down));
        const oneOk = !bothOk && Boolean(p1Down || p2Down);
        badge.classList.toggle('both-ok', bothOk);
        badge.classList.toggle('one-ok', oneOk);
        if (bothOk) {
            badge.textContent = uiStr('keyTestBothOk', this.lang);
        } else if (oneOk) {
            badge.textContent = uiStr('keyTestOne', this.lang);
        } else {
            badge.textContent = uiStr('keyTestIdle', this.lang);
        }
    }

    triggerSplitGuide() {
        const guide = document.getElementById('p2SplitGuide');
        if (!guide || this.sim.config.mode !== 'PVP') return;
        guide.classList.remove('hidden');
        void guide.offsetWidth;
        if (this.splitGuideTimer) clearTimeout(this.splitGuideTimer);
        this.splitGuideTimer = setTimeout(() => {
            guide.classList.add('hidden');
            this.splitGuideTimer = null;
        }, 1850);
    }

    renderTrialsPicker() {
        const grid = document.getElementById('trialsStageGrid');
        const descNote = document.getElementById('trialsDescNote');
        if (!grid) return;
        const completed = this.sim.careerStats?.completedTrials || [];
        const buttons = TRIAL_STAGES.map((stage, idx) => {
            const isCleared = completed.includes(stage.trial);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'trial-stage-btn' +
                (idx === this.selectedTrialIndex ? ' selected' : '') +
                (isCleared ? ' cleared' : '');
            btn.dataset.trialIdx = String(idx);
            const prefix = uiStr('trialWord', this.lang);
            btn.textContent = isCleared ? `${prefix} ${stage.trial} ✓` : `${prefix} ${stage.trial}`;
            btn.addEventListener('click', () => {
                this.selectedTrialIndex = idx;
                this.renderTrialsPicker();
            });
            return btn;
        });
        grid.replaceChildren(...buttons);
        const curRaw = TRIAL_STAGES[this.selectedTrialIndex] || TRIAL_STAGES[0];
        const cur = localizeTrial(curRaw, this.lang);
        if (descNote && cur) {
            descNote.textContent = `${cur.title}: ${cur.desc}`;
        }
    }

    syncP2pDisconnectBanner(statusObj = this.lastP2pStatus) {
        const banner = document.getElementById('p2pDisconnectBanner');
        if (!banner) return;
        const modeIsP2p = this.sim.config.mode === 'P2P';
        if (statusObj?.connected) {
            this.p2pWasConnected = true;
            banner.classList.add('hidden');
            return;
        }
        const lostStates = statusObj?.state === 'DISCONNECTED' || statusObj?.state === 'CLOSED' || statusObj?.state === 'ERROR';
        if (modeIsP2p && this.p2pWasConnected && lostStates && this.sim.gameState !== 'MENU') {
            const suffix = statusObj.detail ? ` • ${statusObj.detail}` : '';
            banner.textContent = `${uiStr('p2pDisconnectedBanner', this.lang)}${suffix}`;
            banner.classList.remove('hidden');
            return;
        }
        if (!modeIsP2p || !statusObj || statusObj.state === 'IDLE') {
            this.p2pWasConnected = false;
        }
        banner.classList.add('hidden');
    }

    updateP2pStatus(statusObj) {
        if (!statusObj) return;
        this.lastP2pStatus = statusObj;
        const el = document.getElementById('p2pStatusLine');
        if (el) {
            const pingText = statusObj.pingMs ? ` • ${statusObj.pingMs} ms` : '';
            const prefix = this.lang === 'en' ? 'Status' : 'Durum';
            el.textContent = `${prefix} (${statusObj.role || 'NONE'}): ${statusObj.detail || statusObj.state}${pingText}`;
            el.classList.toggle('connected', Boolean(statusObj.connected));
        }
        this.syncP2pDisconnectBanner(statusObj);
        this.updateHudLabels();
    }

    updateP2pRematchStatus({ localVoted = false, remoteVoted = false } = {}) {
        this.p2pRematchState = { localVoted: Boolean(localVoted), remoteVoted: Boolean(remoteVoted) };
        const note = document.getElementById('p2pRematchNote');
        const playBtn = document.getElementById('btnPlayAgain');
        const randBtn = document.getElementById('btnRandomRematch');
        const activeP2p = this.sim.config.mode === 'P2P' && Boolean(this.p2p?.connected);
        if (!activeP2p || (!localVoted && !remoteVoted)) {
            if (note) note.classList.add('hidden');
            if (playBtn) playBtn.disabled = false;
            if (randBtn) randBtn.disabled = false;
            return;
        }
        if (note) {
            note.classList.remove('hidden');
            note.textContent = localVoted && !remoteVoted
                ? uiStr('p2pRematchWaiting', this.lang)
                : uiStr('p2pRematchReady', this.lang);
        }
        if (playBtn) playBtn.disabled = Boolean(localVoted && !remoteVoted);
        if (randBtn) randBtn.disabled = Boolean(localVoted && !remoteVoted);
    }

    updateGamepadStatusNote() {
        const padCount = this.inputManager.countConnectedPads();
        const gpNote = document.getElementById('gamepadStatusNote');
        if (gpNote) {
            gpNote.textContent = padCount > 0
                ? `${uiStr('gamepadConnectedPrefix', this.lang)}${padCount}`
                : uiStr('gamepadNote', this.lang);
        }
    }

    updateMenuDirtyNote() {
        const show = this.isMatchInProgress() && this.isMenuDraftDirty();
        document.getElementById('menuDirtyNote').style.display = show ? 'block' : 'none';
    }

    syncMenuControls() {
        Object.keys(MENU_CONTROL_KEYS).forEach(containerId => {
            const key = MENU_CONTROL_KEYS[containerId];
            const el = document.getElementById(containerId);
            if (!el) return;
            el.querySelectorAll('.seg-btn').forEach(btn => {
                btn.classList.toggle('selected', btn.dataset.val === String(this.menuDraft[key]));
            });
        });
        this.applyModeBlockState(this.menuDraft.mode);
        this.updateMenuDirtyNote();
        this.updateGamepadStatusNote();
    }

    commitMenuDraft() {
        Object.assign(this.sim.config, this.menuDraft);
        this.persistentState.config = { ...this.sim.config };
        this.onSaveState();
    }

    hideRoundBanner() {
        if (this.bannerTimer) {
            clearTimeout(this.bannerTimer);
            this.bannerTimer = null;
        }
        document.getElementById('roundBanner').classList.remove('visible');
    }

    openPauseMenu() {
        this.clearFocusedControl();
        this.hideRoundBanner();
        if (this.sim.gameState === 'GAMEOVER') {
            document.getElementById('gameOverModal').classList.add('hidden');
            this.sim.stateBeforeMenu = 'GAMEOVER';
        } else if (this.sim.gameState === 'CARD_DRAFT') {
            document.getElementById('cardDraftModal').classList.add('hidden');
            this.sim.stateBeforeMenu = 'CARD_DRAFT';
        } else if (this.sim.gameState !== 'MENU') {
            this.sim.stateBeforeMenu = this.sim.gameState;
        }
        this.sim.gameState = 'MENU';
        this.menuDraft = { ...this.sim.config };
        this.selectedTrialIndex = this.sim.trialIndex || 0;
        this.syncMenuControls();
        this.renderControlPresets();
        this.renderTrainingToolbar();
        this.renderWorkshop();
        this.syncP2pDisconnectBanner();
        document.getElementById('menuModal').classList.remove('hidden');
    }

    closePauseMenu() {
        document.getElementById('menuModal').classList.add('hidden');
        this.clearFocusedControl();
        if (this.isMatchInProgress()) {
            this.sim.gameState = this.sim.stateBeforeMenu;
            this.renderTrainingToolbar();
            if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
                this.openCardDraftModal(this.sim.pendingCardDraft);
            } else {
                this.focusCanvas();
            }
            this.syncP2pDisconnectBanner();
            return;
        }
        if (this.sim.stateBeforeMenu === 'READY' && !this.isMenuDraftDirty()) {
            this.sim.gameState = 'READY';
            this.renderTrainingToolbar();
            this.focusCanvas();
            this.syncP2pDisconnectBanner();
            return;
        }
        if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
            this.p2p.close();
            this.p2pWasConnected = false;
        }
        this.commitMenuDraft();
        this.sim.restartMatch(false, {
            keepTrialStage: this.sim.config.mode === 'TRIALS',
            trialIndex: this.selectedTrialIndex
        });
        this.processEvents(this.sim.consumeEvents());
        this.focusCanvas();
        this.syncP2pDisconnectBanner();
    }

    switchMenuTab(tab) {
        const isMatch = tab === 'MATCH';
        document.getElementById('tabBtnMatch').classList.toggle('active', isMatch);
        document.getElementById('tabBtnWorkshop').classList.toggle('active', !isMatch);
        document.getElementById('tabPanelMatch').classList.toggle('hidden', !isMatch);
        document.getElementById('tabPanelWorkshop').classList.toggle('hidden', isMatch);
        if (!isMatch) this.renderWorkshop();
    }

    syncAudioButtons() {
        const sfxBtn = document.getElementById('btnSfx');
        const musicBtn = document.getElementById('btnMusic');
        sfxBtn.classList.toggle('active', this.audio.sfxEnabled);
        document.getElementById('sfxLabel').textContent = uiStr(this.audio.sfxEnabled ? 'sfxOn' : 'sfxOff', this.lang);
        musicBtn.classList.toggle('active', this.audio.musicEnabled);
        document.getElementById('musicLabel').textContent = uiStr(this.audio.musicEnabled ? 'musicOn' : 'musicOff', this.lang);

        const sfxPct = Math.round((this.audio.sfxVolume ?? 0.85) * 100);
        const musPct = Math.round((this.audio.musicVolume ?? 0.70) * 100);
        const sfxSlider = document.getElementById('sfxVolumeSlider');
        const musSlider = document.getElementById('musicVolumeSlider');
        const sfxVal = document.getElementById('sfxVolumeVal');
        const musVal = document.getElementById('musicVolumeVal');
        if (sfxSlider) sfxSlider.value = String(sfxPct);
        if (musSlider) musSlider.value = String(musPct);
        const pctFmt = (pct) => (this.lang === 'en' ? `${pct}%` : `%${pct}`);
        if (sfxVal) sfxVal.textContent = pctFmt(sfxPct);
        if (musVal) musVal.textContent = pctFmt(musPct);
    }

    syncReduceMotionButton() {
        const btn = document.getElementById('btnReduceMotion');
        const label = document.getElementById('reduceMotionLabel');
        const active = Boolean(this.persistentState.reduceMotion);
        btn.classList.toggle('active', active);
        label.textContent = uiStr(active ? 'onLabel' : 'offLabel', this.lang);
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('reduce-motion', active);
        }
        this.renderer.setAccessibility(active, this.persistentState.colorblindMode);
    }

    syncColorblindButton() {
        const btn = document.getElementById('btnColorblind');
        const label = document.getElementById('colorblindLabel');
        const active = Boolean(this.persistentState.colorblindMode);
        if (btn) btn.classList.toggle('active', active);
        if (label) label.textContent = uiStr(active ? 'onLabel' : 'offLabel', this.lang);
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('colorblind-mode', active);
        }
        this.renderer.setAccessibility(this.persistentState.reduceMotion, active);
    }

    applyLanguage(lang, save = true) {
        this.lang = lang === 'en' ? 'en' : 'tr';
        this.persistentState.lang = this.lang;
        this.sim.setLanguage(this.lang);
        this.renderer.setLanguage(this.lang);
        if (this.p2p && typeof this.p2p.setLanguage === 'function') {
            this.p2p.setLanguage(this.lang);
        }
        if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.lang = this.lang;
        }

        document.querySelectorAll('#langToggleGroup .lang-btn').forEach(btn => {
            btn.classList.toggle('selected', btn.dataset.lang === this.lang);
        });

        const setText = (id, key) => {
            const el = document.getElementById(id);
            if (el) el.textContent = uiStr(key, this.lang);
        };
        setText('menuSubtitle', 'appSubtitle');
        setText('tabBtnMatch', 'tabMatch');
        setText('tabBtnWorkshop', 'tabWorkshop');
        setText('modeSectionLabel', 'sectionMode');
        setText('ruleSectionLabel', 'sectionRule');
        setText('presetsSectionLabel', 'sectionPresets');
        setText('trialsSectionLabel', 'sectionTrials');
        setText('dailySectionLabel', 'sectionDaily');
        setText('bossRushSectionLabel', 'sectionBossRush');
        setText('p2pSectionLabel', 'sectionP2p');
        setText('p2pAdvSummary', 'p2pAdvanced');
        setText('btnP2pHostLocal', 'p2pHostBtn');
        setText('btnP2pJoinLocal', 'p2pJoinBtn');
        setText('btnP2pDisconnect', 'p2pDiscBtn');
        setText('btnP2pRtcOffer', 'p2pOfferBtn');
        setText('btnP2pRtcAnswer', 'p2pAnswerBtn');
        setText('btnP2pRtcComplete', 'p2pCompleteBtn');
        setText('btnP2pWsHost', 'p2pWsHostBtn');
        setText('btnP2pWsJoin', 'p2pWsJoinBtn');
        setText('aiSectionLabel', 'sectionAi');
        setText('mutatorSectionLabel', 'sectionMutator');
        setText('weaponSectionLabel', 'sectionWeapons');
        setText('arenaSectionLabel', 'sectionArena');
        setText('scoreSectionLabel', 'sectionScore');
        setText('menuDirtyNote', 'menuDirtyNote');
        setText('themeP1SectionLabel', 'themeP1Label');
        setText('themeP2SectionLabel', 'themeP2Label');
        setText('sfxVolLabel', 'sfxVolLabel');
        setText('musicVolLabel', 'musicVolLabel');
        setText('reduceMotionTitle', 'reduceMotionTitle');
        setText('reduceMotionDesc', 'reduceMotionDesc');
        setText('colorblindTitle', 'colorblindTitle');
        setText('colorblindDesc', 'colorblindDesc');
        setText('codexTitleLabel', 'codexTitle');
        setText('achTitleLabel', 'achievementsTitle');
        setText('btnStartMatch', 'btnStartMatch');
        setText('btnResumeMatch', 'btnResumeMatch');
        setText('btnMenuLabel', 'btnMenuLabel');
        setText('draftHeaderBadge', 'draftBadge');
        setText('draftSubhint', 'draftSubhint');
        setText('btnPlayAgain', 'btnPlayAgain');
        setText('btnRandomRematch', 'btnRandomRematch');
        setText('btnOpenConfigFromEnd', 'btnOpenConfigFromEnd');
        setText('btnKillcamReplay', 'btnKillcamReplay');
        setText('btnPortalRevive', 'btnPortalRevive');
        setText('keyPresetSectionLabel', 'sectionKeyPreset');
        setText('accoladesTitle', 'accoladesTitle');
        setText('p1CtrlAction', 'p1FireLabel');
        setText('p2CtrlAction', 'p2FireLabel');
        setText('escCtrlLabel', 'menuKeyLabel');
        setText('p2PointerHint', 'p2TouchSide');
        setText('p2GuideLeftTitle', 'p2GuideLeftTitle');
        setText('p2GuideRightTitle', 'p2GuideRightTitle');
        setText('btnTrainingAddCard', 'trainingAddCard');
        setText('btnTrainingClearCards', 'trainingClear');

        const statShotsLabel = document.getElementById('statShotsLabel');
        const statParriesLabel = document.getElementById('statParriesLabel');
        const statNearMissLabel = document.getElementById('statNearMissLabel');
        const statCratesLabel = document.getElementById('statCratesLabel');
        if (statShotsLabel) statShotsLabel.textContent = this.lang === 'en' ? 'Shots Fired' : 'Ateşlenen Mermi';
        if (statParriesLabel) statParriesLabel.textContent = this.lang === 'en' ? 'Bullet Parries' : 'Mermi Çarpışması (Parry)';
        if (statNearMissLabel) statNearMissLabel.textContent = this.lang === 'en' ? 'Close Escapes' : 'Kıl Payı Kaçış';
        if (statCratesLabel) statCratesLabel.textContent = this.lang === 'en' ? 'Crates Collected' : 'Toplanan İkmal';

        const localizeSegGroup = (id, fn) => {
            const container = document.getElementById(id);
            if (!container) return;
            container.querySelectorAll('.seg-btn').forEach(btn => {
                if (!btn.dataset.trText) btn.dataset.trText = btn.textContent;
                btn.textContent = fn(btn.dataset.val, btn.dataset.trText, this.lang);
            });
        };
        localizeSegGroup('modeSelect', localizeModeButton);
        localizeSegGroup('ruleSelect', localizeRuleButton);
        localizeSegGroup('aiSelect', localizeAiButton);
        localizeSegGroup('mutatorSelect', (v, tr, l) => localizeMutator({ id: v, label: tr }, l).label);
        localizeSegGroup('weaponSelect', localizeWeaponButton);
        localizeSegGroup('arenaSelect', (v, tr, l) => localizeArena({ id: v, label: tr }, l).label);
        localizeSegGroup('scoreSelect', (v, tr, l) => l === 'en' ? `${v} PTS` : tr);

        this.renderPresetsRow();
        this.renderControlPresets();
        this.syncControlPresetHints();
        this.updateKeyTestStatus(this.lastKeyTestState);
        this.renderTrialsPicker();
        this.renderDailyPreview();
        this.renderBossRushPreview();
        this.updateGamepadStatusNote();
        this.syncAudioButtons();
        this.syncReduceMotionButton();
        this.syncColorblindButton();
        this.renderWorkshop();
        this.renderTrainingToolbar(true);
        this.updateHudLabels();
        this.syncP2pDisconnectBanner();
        if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
            this.openCardDraftModal(this.sim.pendingCardDraft);
        }
        if (this.sim.gameState === 'GAMEOVER' && this.sim.lastMatchSummary) {
            this.showGameOverModal(this.sim.lastMatchSummary);
        }
        if (save) this.onSaveState();
    }

    renderWorkshop() {
        const themeGrid = document.getElementById('themeGrid');
        const p2ThemeGrid = document.getElementById('p2ThemeGrid');
        const codexGrid = document.getElementById('codexGrid');
        const synergiesList = document.getElementById('synergiesList');
        const achGrid = document.getElementById('achievementsList');
        const unlocked = this.persistentState.achievements || [];

        const buildThemeButtons = (selectedId, itemClass, onPick) => Object.values(COSMETIC_THEMES).map(rawTheme => {
            const theme = localizeTheme(rawTheme, this.lang);
            const canUse = isThemeUnlocked(theme.id, unlocked);
            const isSelected = selectedId === theme.id;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = itemClass + (isSelected ? ' selected' : '') + (!canUse ? ' locked' : '');
            btn.dataset.themeId = theme.id;

            const row = document.createElement('div');
            row.className = 'theme-swatch-row';

            const dotBlue = document.createElement('span');
            dotBlue.className = 'swatch-dot';
            dotBlue.style.background = itemClass === 'p2-theme-item theme-item' ? theme.p2Body : theme.p1Body;

            const nameSpan = document.createElement('span');
            nameSpan.textContent = theme.name;

            row.append(dotBlue, nameSpan);

            const desc = document.createElement('div');
            desc.className = 'theme-meta';
            desc.textContent = canUse ? theme.desc : theme.unlockHint;

            btn.append(row, desc);
            btn.addEventListener('click', () => {
                if (!canUse) return;
                onPick(theme.id);
            });
            return btn;
        });

        themeGrid.replaceChildren(...buildThemeButtons(this.persistentState.selectedTheme, 'theme-item', (id) => {
            this.persistentState.selectedTheme = id;
            this.renderer.setTheme(id, this.persistentState.p2Theme || 'CLASSIC');
            this.onSaveState();
            this.renderWorkshop();
        }));

        if (p2ThemeGrid) {
            p2ThemeGrid.replaceChildren(...buildThemeButtons(this.persistentState.p2Theme || 'CLASSIC', 'p2-theme-item theme-item', (id) => {
                this.persistentState.p2Theme = id;
                this.renderer.setTheme(this.persistentState.selectedTheme, id);
                this.onSaveState();
                this.renderWorkshop();
            }));
        }

        if (codexGrid) {
            const codexNodes = WEAPON_KEYS.map(key => {
                const w = WEAPONS[key];
                const card = document.createElement('div');
                card.className = 'codex-item';

                const head = document.createElement('div');
                head.className = 'codex-head';

                const titleWrap = document.createElement('div');
                const wName = localizeWeaponName(w, this.lang);
                const nameEl = document.createElement('div');
                nameEl.className = 'codex-name';
                nameEl.textContent = wName;
                const statsEl = document.createElement('div');
                statsEl.className = 'codex-stats';
                const sp = w.bulletSpeed;
                const isEn = this.lang === 'en';
                const bounceTag = (w.bounces || 0) > 0
                    ? `${w.bounces}x ${isEn ? 'BOUNCE' : 'SEKME'}`
                    : (w.blastRadius > 0 ? (isEn ? 'BLAST' : 'PATLAMA') : (w.empRadius > 0 ? 'EMP' : (isEn ? 'PIERCE' : 'DELİCİ')));
                statsEl.textContent = isEn
                    ? `Speed ${sp} • Mag ${w.maxAmmo} • ${(w.reloadTime / 1000).toFixed(1)}s • ${bounceTag}`
                    : `Hız ${sp} • Şarjör ${w.maxAmmo} • ${(w.reloadTime / 1000).toFixed(1)}s • ${bounceTag}`;
                titleWrap.append(nameEl, statsEl);

                const img = document.createElement('img');
                img.className = 'codex-svg';
                img.alt = wName;
                img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(WEAPON_SVGS[key] || '');

                head.append(titleWrap, img);

                const tipEl = document.createElement('div');
                tipEl.className = 'codex-tip';
                tipEl.textContent = localizeWeaponTip(key, w.tip || '', this.lang);

                card.append(head, tipEl);
                return card;
            });
            codexGrid.replaceChildren(...codexNodes);
        }

        if (synergiesList) {
            const synNodes = CARD_SYNERGIES.map(rawSyn => {
                const syn = localizeSynergy(rawSyn, this.lang);
                const box = document.createElement('div');
                box.className = 'synergy-card';
                const reqNames = rawSyn.requires.map(id => {
                    const cardObj = OVERDRIVE_CARDS.find(c => c.id === id);
                    return cardObj ? localizeCard(cardObj, this.lang).name : id;
                });
                const titleEl = document.createElement('div');
                titleEl.className = 'synergy-card-title';
                titleEl.textContent = `${syn.name} (${reqNames.join(' + ')})`;
                const descEl = document.createElement('div');
                descEl.className = 'synergy-card-desc';
                descEl.textContent = syn.desc;
                box.append(titleEl, descEl);
                return box;
            });
            synergiesList.replaceChildren(...synNodes);
        }

        const achNodes = ACHIEVEMENTS.map(rawAch => {
            const ach = localizeAchievement(rawAch, this.lang);
            const done = unlocked.includes(ach.id);
            const box = document.createElement('div');
            box.className = 'ach-item' + (done ? ' unlocked' : '');

            const titleRow = document.createElement('div');
            titleRow.className = 'ach-title';
            const titleText = document.createElement('span');
            titleText.textContent = ach.title;
            const statusText = document.createElement('span');
            statusText.className = 'ach-status';
            statusText.textContent = uiStr(done ? 'unlockedBadge' : 'lockedBadge', this.lang);
            titleRow.append(titleText, statusText);

            const desc = document.createElement('div');
            desc.className = 'ach-desc';
            desc.textContent = ach.desc;

            box.append(titleRow, desc);
            return box;
        });
        achGrid.replaceChildren(...achNodes);
    }

    showRoundBanner(title, subtitle, color = '#f8fafc', duration = 1600) {
        const banner = document.getElementById('roundBanner');
        const titleEl = document.getElementById('bannerTitle');
        const subEl = document.getElementById('bannerSub');
        titleEl.textContent = title;
        titleEl.style.color = color;
        subEl.textContent = subtitle;
        banner.classList.add('visible');
        if (this.bannerTimer) clearTimeout(this.bannerTimer);
        if (duration === null) return;
        this.bannerTimer = setTimeout(() => {
            banner.classList.remove('visible');
        }, duration);
    }

    updateScoreBoard() {
        const blueEl = document.getElementById('scoreBlue');
        const redEl = document.getElementById('scoreRed');
        blueEl.textContent = String(this.sim.blueScore);
        redEl.textContent = this.sim.config.mode === 'SURVIVAL'
            ? String(this.sim.survivalLives)
            : String(this.sim.redScore);
        const pill = document.querySelector('.score-pill');
        if (pill) {
            const mode = this.sim.config.mode;
            const winTarget = this.sim.getEffectiveWinScore();
            const isMatchPoint = mode !== 'SURVIVAL' && mode !== 'TRAINING' && winTarget > 1 &&
                (this.sim.blueScore === winTarget - 1 || this.sim.redScore === winTarget - 1);
            pill.classList.toggle('match-point', isMatchPoint);
        }
        blueEl.style.transform = 'scale(1.28)';
        redEl.style.transform = 'scale(1.28)';
        setTimeout(() => {
            blueEl.style.transform = 'scale(1)';
            redEl.style.transform = 'scale(1)';
        }, 180);
    }

    renderCardChips(containerId, cardIds) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const maxVisible = 3;
        const visibleIds = cardIds.slice(0, maxVisible);
        const nodes = visibleIds.map(id => {
            const rawCard = OVERDRIVE_CARDS.find(c => c.id === id);
            const card = rawCard ? localizeCard(rawCard, this.lang) : null;
            const chip = document.createElement('span');
            chip.className = 'card-chip';
            chip.textContent = card ? card.badge : id;
            return chip;
        });
        if (cardIds.length > maxVisible) {
            const extra = document.createElement('span');
            extra.className = 'card-chip';
            extra.textContent = `+${cardIds.length - maxVisible}`;
            nodes.push(extra);
        }
        el.replaceChildren(...nodes);
    }

    renderSynergyChips(containerId, synergyIds) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const nodes = (synergyIds || []).map(sid => {
            const rawSyn = CARD_SYNERGIES.find(s => s.id === sid);
            const syn = rawSyn ? localizeSynergy(rawSyn, this.lang) : null;
            const chip = document.createElement('span');
            chip.className = 'synergy-chip';
            chip.textContent = syn ? syn.badge : sid;
            return chip;
        });
        el.replaceChildren(...nodes);
    }

    renderTrainingToolbar(forceRebuildSelect = false) {
        const bar = document.getElementById('trainingBar');
        const weaponsRow = document.getElementById('trainingWeaponsRow');
        const cardSel = document.getElementById('trainingCardSelect');
        const dummyBtn = document.getElementById('btnTrainingDummy');
        if (!bar) return;

        if (cardSel && (cardSel.options.length === 0 || forceRebuildSelect)) {
            const prevVal = cardSel.value;
            cardSel.replaceChildren();
            OVERDRIVE_CARDS.forEach(rawCard => {
                const c = localizeCard(rawCard, this.lang);
                const opt = document.createElement('option');
                opt.value = c.id;
                opt.textContent = `${c.name} (${c.badge})`;
                cardSel.appendChild(opt);
            });
            if (prevVal) cardSel.value = prevVal;
        }

        const visible = this.sim.config.mode === 'TRAINING' && this.sim.gameState !== 'MENU';
        bar.classList.toggle('hidden', !visible);
        if (!visible) return;

        if (weaponsRow) {
            const nodes = WEAPON_KEYS.map(key => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'training-wpn-btn' + (this.sim.blueGun.weapon.id === key ? ' active' : '');
                btn.dataset.weaponKey = key;
                btn.textContent = localizeWeaponName(WEAPONS[key], this.lang);
                btn.addEventListener('click', (e) => {
                    this.audio.init();
                    this.sim.setTrainingWeapon(key);
                    this.processEvents(this.sim.consumeEvents());
                    this.renderTrainingToolbar();
                    e.currentTarget.blur();
                    this.focusCanvas();
                });
                return btn;
            });
            weaponsRow.replaceChildren(...nodes);
        }

        if (dummyBtn) {
            dummyBtn.textContent = uiStr(this.sim.trainingDummyActive ? 'trainingDummyOn' : 'trainingDummyOff', this.lang);
            dummyBtn.classList.toggle('active', this.sim.trainingDummyActive);
        }
    }

    updateHudLabels() {
        const { blueGun, redGun, config } = this.sim;
        const l = this.lang;
        const isEn = l === 'en';
        document.getElementById('blueNameLabel').textContent = uiStr('bluePlayerName', l);
        document.getElementById('blueWeaponBadge').textContent = localizeWeaponName(blueGun.weapon, l);
        document.getElementById('redWeaponBadge').textContent = localizeWeaponName(redGun.weapon, l);

        const stagePill = document.getElementById('arcadeStageBanner');
        const roundPrefix = uiStr('roundWord', l);
        const goalPrefix = uiStr('targetWord', l);
        const aiName = getAiDifficultyTitle(this.sim.getEffectiveDifficulty(), l);

        if (config.mode === 'SURVIVAL') {
            document.getElementById('roundLabel').textContent = `${uiStr('waveWord', l)} ${this.sim.survivalWave}`;
            document.getElementById('winTargetLabel').textContent = `${uiStr('livesWord', l)} (${this.sim.survivalLives}/3)`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = this.sim.isBossEncounter()
                ? `BOSS ${uiStr('waveWord', l)} • ${this.sim.survivalWave}`
                : `${isEn ? 'SURVIVAL' : 'HAYATTA KALMA'} • ${uiStr('waveWord', l)} ${this.sim.survivalWave}`;
            document.getElementById('redNameLabel').textContent = aiName;
        } else if (config.mode === 'ARCADE') {
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            const stage = localizeArcadeStage(ARCADE_STAGES[this.sim.arcadeStageIndex] || ARCADE_STAGES[0], l);
            stagePill.style.display = 'inline-block';
            stagePill.textContent = stage.title;
            document.getElementById('redNameLabel').textContent = stage.enemyName;
        } else if (config.mode === 'TRIALS') {
            const trial = localizeTrial(this.sim.getCurrentTrial() || TRIAL_STAGES[0], l);
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = trial.title;
            document.getElementById('redNameLabel').textContent = aiName;
        } else if (config.mode === 'DAILY') {
            const dl = this.sim.getCurrentDailyStage();
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = isEn ? dl.titleEn : dl.title;
            document.getElementById('redNameLabel').textContent = isEn ? dl.enemyNameEn : dl.enemyName;
        } else if (config.mode === 'BOSS_RUSH') {
            const br = this.sim.getCurrentBossRushStage();
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = isEn ? br.titleEn : br.title;
            document.getElementById('redNameLabel').textContent = isEn ? br.enemyNameEn : br.enemyName;
        } else if (config.mode === 'TRAINING') {
            document.getElementById('roundLabel').textContent = isEn ? 'RANGE' : 'POLİGON';
            document.getElementById('winTargetLabel').textContent = isEn ? 'FREE PLAY' : 'SERBEST ATIŞ';
            stagePill.style.display = 'inline-block';
            stagePill.textContent = isEn ? 'FREE RANGE • UNLIMITED SANDBOX' : 'SERBEST POLİGON • SINIRSIZ DENEME';
            document.getElementById('redNameLabel').textContent = this.sim.trainingDummyActive
                ? (isEn ? 'ACTIVE BOT' : 'AKTİF HEDEF')
                : (isEn ? 'STATIC DUMMY' : 'SABİT HEDEF');
        } else if (config.mode === 'P2P') {
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            const pingPart = this.p2p?.pingMs ? ` • ${this.p2p.pingMs} ms` : '';
            stagePill.textContent = this.p2p?.connected
                ? `ONLINE 1v1 (${this.p2p.role || 'P2P'})${pingPart}`
                : (isEn ? 'ONLINE 1v1 • WAITING' : 'ONLINE 1v1 • BAĞLANTI BEKLENİYOR');
            document.getElementById('redNameLabel').textContent = this.p2p?.role === 'GUEST'
                ? (isEn ? 'HOST (P1) / YOU P2' : 'EV SAHİBİ (P1) / SEN P2')
                : (isEn ? 'GUEST (P2)' : 'MİSAFİR (P2)');
        } else {
            document.getElementById('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'none';
            document.getElementById('redNameLabel').textContent =
                config.mode === 'PVP' ? uiStr('redPlayerName', l) : getAiDifficultyTitle(config.aiDifficulty, l);
        }

        document.getElementById('p2ControlHint').style.display = config.mode === 'PVP' ? 'inline' : 'none';
        document.getElementById('p1PointerHint').textContent = config.mode === 'PVP'
            ? (isEn ? 'LEFT HALF' : 'SOL EKRAN')
            : (config.mode === 'P2P' && this.p2p?.role === 'GUEST' ? uiStr('p2Touch', l) : uiStr('tapTouch', l));

        const activeMut = this.sim.getEffectiveMutator();
        const formatBuffs = (gun) => {
            const list = [];
            if (gun.hasShield) list.push(uiStr('buffShield', l));
            if (gun.empSlowTimer > 0) list.push(`EMP ${uiStr('buffSlow', l)}`);
            if (gun.overchargeTimer > 0) list.push(uiStr('buffOvercharge', l));
            if (gun.laserTimer > 0 || gun.mods.permanentLaser) list.push(uiStr('buffLaser', l));
            if (gun.giantAmmoTimer > 0) list.push(uiStr('buffGiant', l));
            if (gun.speedBoostTimer > 0) list.push(uiStr('buffSpeed', l));
            const ammoText = gun.isReloading
                ? uiStr('reloadingLabel', l)
                : `${uiStr('ammoPrefix', l)} ${gun.ammo}/${gun.getEffectiveMaxAmmo(activeMut)}`;
            return list.length > 0 ? `${ammoText} • ${list.join(' • ')}` : ammoText;
        };

        document.getElementById('blueBuffText').textContent = formatBuffs(blueGun);
        document.getElementById('redBuffText').textContent = formatBuffs(redGun);

        this.renderCardChips('blueCardsRow', blueGun.cards);
        this.renderCardChips('redCardsRow', redGun.cards);
        this.renderSynergyChips('blueSynergyRow', blueGun.mods?.activeSynergies || []);
        this.renderSynergyChips('redSynergyRow', redGun.mods?.activeSynergies || []);
        this.renderTrainingToolbar();
    }

    openCardDraftModal(draft) {
        this.clearFocusedControl();
        this.hideRoundBanner();
        const modal = document.getElementById('cardDraftModal');
        const label = document.getElementById('draftRecipientLabel');
        const subhint = document.getElementById('draftSubhint');
        const grid = document.getElementById('draftCardsGrid');
        const rerollBtn = document.getElementById('btnDraftReroll');

        const isP2p = this.sim.config.mode === 'P2P';
        const isMyTurn = !isP2p ||
            (this.p2p?.role === 'HOST' && draft.recipientSide === 'blue') ||
            (this.p2p?.role === 'GUEST' && draft.recipientSide === 'red');

        label.textContent = draft.recipientLabel;
        label.style.color = draft.recipientSide === 'blue' ? '#38bdf8' : '#f43f5e';
        if (subhint) {
            subhint.textContent = uiStr(isMyTurn ? 'draftSubhint' : 'draftWaitingOpponent', this.lang);
        }

        const tierLabelMap = this.lang === 'en'
            ? { common: 'BOOST', rare: 'RARE', overdrive: 'OVERDRIVE' }
            : { common: 'TAKVİYE', rare: 'NADİR', overdrive: 'OVERDRIVE' };

        const cards = draft.cards.map((rawCard, idx) => {
            const card = localizeCard(rawCard, this.lang);
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'draft-card';
            btn.dataset.cardIndex = String(idx);
            btn.disabled = !isMyTurn;

            const top = document.createElement('div');
            top.className = 'draft-card-top';
            const tierSpan = document.createElement('span');
            tierSpan.className = 'draft-tier';
            tierSpan.style.color = card.accent;
            tierSpan.textContent = tierLabelMap[card.tier] || 'KART';
            const keySpan = document.createElement('span');
            keySpan.className = 'draft-hotkey';
            keySpan.textContent = `[${idx + 1}]`;
            top.append(tierSpan, keySpan);

            const title = document.createElement('div');
            title.className = 'draft-card-title';
            title.textContent = card.name;

            const badge = document.createElement('div');
            badge.className = 'draft-card-badge';
            badge.style.color = card.accent;
            badge.textContent = card.badge;

            const desc = document.createElement('div');
            desc.className = 'draft-card-desc';
            desc.textContent = card.desc;

            btn.append(top, title, badge, desc);
            btn.addEventListener('click', (e) => {
                if (!isMyTurn) return;
                this.audio.init();
                e.currentTarget.blur();
                if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'GUEST') {
                    this.p2p.send({ t: 'DRAFT_PICK', index: idx });
                    return;
                }
                this.sim.pickDraftCard(idx);
                this.processEvents(this.sim.consumeEvents());
                if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'HOST' && this.p2p.connected) {
                    this.p2p.send({ t: 'STATE', snap: this.sim.getSnapshot() });
                }
            });
            return btn;
        });

        grid.replaceChildren(...cards);

        if (rerollBtn) {
            const rerolls = draft.rerollsLeft ?? this.sim.draftRerollsLeft ?? 0;
            rerollBtn.style.display = this.sim.config.mode === 'TRAINING' ? 'none' : 'inline-flex';
            rerollBtn.disabled = !isMyTurn || rerolls <= 0;
            rerollBtn.textContent = `${uiStr('draftRerollBtn', this.lang)} (${rerolls})`;
        }

        modal.classList.remove('hidden');
    }

    closeCardDraftModal() {
        document.getElementById('cardDraftModal').classList.add('hidden');
        this.clearFocusedControl();
        this.focusCanvas();
    }

    setSplitStat(elementId, pair) {
        const blueSpan = document.createElement('span');
        blueSpan.className = 'stat-blue';
        blueSpan.textContent = String(pair.blue);
        const sepSpan = document.createElement('span');
        sepSpan.className = 'stat-sep';
        sepSpan.textContent = ' / ';
        const redSpan = document.createElement('span');
        redSpan.className = 'stat-red';
        redSpan.textContent = String(pair.red);
        document.getElementById(elementId).replaceChildren(blueSpan, sepSpan, redSpan);
    }

    showGameOverModal(summary) {
        this.hideRoundBanner();
        this.lastGameOverAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const modal = document.getElementById('gameOverModal');
        const badge = document.getElementById('matchOutcomeBadge');
        const headline = document.getElementById('winnerHeadline');
        const subline = document.getElementById('winnerSubline');
        const careerEl = document.getElementById('careerSummaryLine');
        const unlockBanner = document.getElementById('newlyUnlockedBanner');
        const nextStageBtn = document.getElementById('btnNextStage');
        const replayBtn = document.getElementById('btnKillcamReplay');
        const reviveBtn = document.getElementById('btnPortalRevive');

        const {
            blueWon,
            blueScore,
            redScore,
            mode,
            survivalWave,
            arcadeStageIndex,
            arcadeHasNextStage,
            arcadeWonTournament,
            trialIndex,
            trialHasNext,
            completedAllTrials,
            dailyStageIndex,
            dailyHasNext,
            completedDaily,
            dailyTotalElapsedMs,
            bossRushIndex,
            bossRushHasNext,
            bossRushWonTournament,
            newlyUnlocked,
            accolades = [],
            sessionSetScore = null
        } = summary;
        const { careerStats, matchStats } = this.sim;
        const isEn = this.lang === 'en';
        this.clearFocusedControl();

        if (mode === 'SURVIVAL') {
            badge.textContent = (survivalWave || 1) >= 5
                ? (isEn ? 'SURVIVAL • LEGEND RUN' : 'HAYATTA KALMA • EFSANE KOŞU')
                : (isEn ? 'SURVIVAL ENDED' : 'HAYATTA KALMA SONU');
            headline.textContent = isEn ? `REACHED WAVE ${survivalWave || 1}!` : `${survivalWave || 1}. DALGAYA ULAŞTIN!`;
            headline.style.color = (survivalWave || 1) >= 5 ? '#34d399' : '#38bdf8';
            subline.textContent = isEn
                ? `WAVES CLEARED: ${blueScore} • BEST: WAVE ${careerStats.bestSurvivalWave || survivalWave || 1}`
                : `TEMİZLENEN DALGA: ${blueScore} • REKOR: ${careerStats.bestSurvivalWave || survivalWave || 1}. DALGA`;
        } else if (mode === 'TRIALS' && completedAllTrials) {
            badge.textContent = isEn ? 'TRIAL MASTER • 8/8' : 'GÖREV USTASI • 8/8';
            headline.textContent = isEn ? 'ALL TRIALS CLEARED!' : 'TÜM GÖREVLER TAMAMLANDI!';
            headline.style.color = '#34d399';
            subline.textContent = isEn
                ? `SCORE: ${blueScore} - ${redScore} • PRISM DAWN THEME UNLOCKED`
                : `SKOR: ${blueScore} - ${redScore} • PRİZMİK ÇEKİRDEK TEMASI AÇILDI`;
        } else if (mode === 'TRIALS' && blueWon) {
            badge.textContent = isEn ? `TRIAL ${(trialIndex || 0) + 1}/8 CLEARED` : `GÖREV ${(trialIndex || 0) + 1}/8 TAMAMLANDI`;
            headline.textContent = isEn ? 'TRIAL CLEARED!' : 'GÖREV BAŞARILI!';
            headline.style.color = '#38bdf8';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore} • NEXT TRIAL READY` : `SKOR: ${blueScore} - ${redScore} • SIRADAKİ GÖREV AÇILDI`;
        } else if (mode === 'DAILY' && completedDaily) {
            const sec = ((dailyTotalElapsedMs || 1) / 1000).toFixed(1);
            const days = careerStats.dailyStreak || 1;
            badge.textContent = isEn ? 'DAILY CONQUERED • 3/3' : 'GÜNLÜK ZAFER • 3/3';
            headline.textContent = isEn ? 'DAILY RUN COMPLETE!' : 'GÜNLÜK MÜCADELE TAMAMLANDI!';
            headline.style.color = '#34d399';
            subline.textContent = isEn
                ? `TIME: ${sec}s • STREAK: ${days} ${days === 1 ? 'DAY' : 'DAYS'}`
                : `SÜRE: ${sec}s • SERİ: ${days} GÜN`;
        } else if (mode === 'DAILY' && blueWon) {
            badge.textContent = isEn ? `DAILY ${(dailyStageIndex || 0) + 1}/3 CLEARED` : `GÜNLÜK ${(dailyStageIndex || 0) + 1}/3 TAMAMLANDI`;
            headline.textContent = isEn ? 'DAILY STAGE CLEARED!' : 'GÜNLÜK AŞAMA GEÇİLDİ!';
            headline.style.color = '#38bdf8';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore}` : `SKOR: ${blueScore} - ${redScore}`;
        } else if (mode === 'BOSS_RUSH' && bossRushWonTournament) {
            badge.textContent = isEn ? 'BOSS RUSH CHAMPION • 3/3' : 'BOSS RUSH ŞAMPİYONU • 3/3';
            headline.textContent = isEn ? 'ALL BOSSES DEFEATED!' : 'TÜM BOSSLAR DÜŞTÜ!';
            headline.style.color = '#34d399';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore} • BOSS HUNTER` : `SKOR: ${blueScore} - ${redScore} • BOSS AVCISI`;
        } else if (mode === 'BOSS_RUSH' && blueWon) {
            badge.textContent = isEn ? `BOSS ${(bossRushIndex || 0) + 1}/3 DEFEATED` : `BOSS ${(bossRushIndex || 0) + 1}/3 DÜŞTÜ`;
            headline.textContent = isEn ? 'BOSS SLAIN!' : 'BOSS AVLANDI!';
            headline.style.color = '#38bdf8';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore}` : `SKOR: ${blueScore} - ${redScore}`;
        } else if (arcadeWonTournament) {
            badge.textContent = isEn ? 'ARCADE CHAMPION • 5/5' : 'ARCADE ŞAMPİYONU • 5/5';
            headline.textContent = isEn ? 'OMEGA AEGIS DEFEATED!' : 'OMEGA AEGIS DÜŞTÜ!';
            headline.style.color = '#34d399';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore} • ARENA LEGEND` : `SKOR: ${blueScore} - ${redScore} • ARENA EFSANESİ ÜNVANI KAZANILDI`;
        } else if (mode === 'ARCADE' && blueWon) {
            badge.textContent = isEn ? `STAGE ${arcadeStageIndex + 1}/5 CLEARED` : `AŞAMA ${arcadeStageIndex + 1}/5 TEMİZLENDİ`;
            headline.textContent = isEn ? 'STAGE VICTORY!' : 'AŞAMA ZAFERİ!';
            headline.style.color = '#38bdf8';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore} • NEXT RIVAL READY` : `SKOR: ${blueScore} - ${redScore} • SIRADAKİ RAKİP HAZIR`;
        } else if (blueWon) {
            badge.textContent = isEn ? 'VICTORY' : 'ZAFER';
            headline.textContent = (mode === 'PVP' || mode === 'P2P')
                ? (isEn ? 'BLUE DUELIST (P1) WINS!' : 'MAVİ NİŞANCI (P1) KAZANDI!')
                : (isEn ? 'VICTORY IS YOURS!' : 'ZAFER SENİN!');
            headline.style.color = '#38bdf8';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore} • RECOIL MASTERY` : `SKOR: ${blueScore} - ${redScore} • ÜSTÜN GERİ TEPME HAKİMİYETİ`;
        } else {
            badge.textContent = mode === 'ARCADE'
                ? (isEn ? `STAGE ${arcadeStageIndex + 1}/5 DEFEAT` : `AŞAMA ${arcadeStageIndex + 1}/5 MAĞLUBİYET`)
                : (mode === 'TRIALS'
                    ? (isEn ? `TRIAL ${(trialIndex || 0) + 1}/8 FAILED` : `GÖREV ${(trialIndex || 0) + 1}/8 BAŞARISIZ`)
                    : (isEn ? 'DEFEAT' : 'MAĞLUBİYET'));
            headline.textContent = (mode === 'PVP' || mode === 'P2P')
                ? (isEn ? 'CRIMSON DUELIST (P2) WINS!' : 'KIRMIZI NİŞANCI (P2) KAZANDI!')
                : (isEn ? 'AI WINS!' : 'YAPAY ZEKA KAZANDI!');
            headline.style.color = '#f43f5e';
            subline.textContent = isEn ? `SCORE: ${blueScore} - ${redScore}` : `SKOR: ${blueScore} - ${redScore} • BALİSTİK HESAPLAMA ÜSTÜNLÜĞÜ`;
        }

        if (newlyUnlocked && newlyUnlocked.length > 0) {
            const names = newlyUnlocked.map(id => {
                const rawAch = ACHIEVEMENTS.find(a => a.id === id);
                return rawAch ? localizeAchievement(rawAch, this.lang).title : id;
            });
            unlockBanner.style.display = 'block';
            unlockBanner.textContent = isEn
                ? `UNLOCKED: ${names.join(' • ')}`
                : `YENİ BAŞARIM AÇILDI: ${names.join(' • ')}`;
        } else {
            unlockBanner.style.display = 'none';
        }

        careerEl.textContent = isEn
            ? `CAREER: ${careerStats.matches} MATCHES • WINS: ${careerStats.aiWins} • DAILY: ${careerStats.dailyClears || 0} (${careerStats.dailyStreak || 0}d) • PARRIES: ${careerStats.totalParries}`
            : `KARİYER: ${careerStats.matches} MAÇ • AI ZAFER: ${careerStats.aiWins} • GÜNLÜK: ${careerStats.dailyClears || 0} (${careerStats.dailyStreak || 0}g) • PARRY: ${careerStats.totalParries}`;

        this.setSplitStat('statShots', matchStats.shotsFired);
        document.getElementById('statParries').textContent = String(matchStats.bulletParries);
        this.setSplitStat('statNearMiss', matchStats.nearMisses);
        this.setSplitStat('statCrates', matchStats.cratesCollected);

        if (trialHasNext) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = isEn ? `START TRIAL ${(trialIndex || 0) + 2}/8` : `GÖREV ${(trialIndex || 0) + 2}/8 BAŞLAT`;
        } else if (dailyHasNext) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = isEn ? `START DAILY ${(dailyStageIndex || 0) + 2}/3` : `GÜNLÜK ${(dailyStageIndex || 0) + 2}/3 BAŞLAT`;
        } else if (bossRushHasNext) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = isEn ? `NEXT BOSS ${(bossRushIndex || 0) + 2}/3` : `SONRAKİ BOSS ${(bossRushIndex || 0) + 2}/3`;
        } else if (arcadeHasNextStage) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = isEn ? `START STAGE ${arcadeStageIndex + 2}/5` : `AŞAMA ${arcadeStageIndex + 2}/5 BAŞLAT`;
        } else {
            nextStageBtn.style.display = 'none';
        }

        if (replayBtn) {
            replayBtn.style.display = (this.replayRecorder && this.replayRecorder.hasReplay()) ? 'inline-flex' : 'none';
        }
        if (reviveBtn) {
            const showRevive = Boolean(this.portal && this.portal.canRewardedRevive() && mode === 'SURVIVAL');
            reviveBtn.style.display = showRevive ? 'inline-flex' : 'none';
        }

        const setLine = document.getElementById('sessionSetLine');
        if (setLine) {
            const set = sessionSetScore || this.sim.sessionSetScore || { blue: 0, red: 0 };
            const showSet = (mode === 'AI' || mode === 'PVP' || mode === 'P2P') && (set.blue + set.red > 0);
            setLine.classList.toggle('hidden', !showSet);
            if (showSet) {
                setLine.textContent = `${uiStr('sessionSetPrefix', this.lang)}: ${set.blue} - ${set.red}`;
            }
        }

        const accWrap = document.getElementById('accoladesWrap');
        const accRow = document.getElementById('accoladesRow');
        if (accWrap && accRow) {
            const list = Array.isArray(accolades) ? accolades : [];
            accWrap.classList.toggle('hidden', list.length === 0);
            if (list.length > 0) {
                const nodes = list.map(id => {
                    const loc = localizeAccolade(id, this.lang);
                    const chip = document.createElement('span');
                    chip.className = 'accolade-chip';
                    chip.textContent = loc.badge;
                    chip.title = loc.title;
                    return chip;
                });
                accRow.replaceChildren(...nodes);
            } else {
                accRow.replaceChildren();
            }
        }

        const randRematchBtn = document.getElementById('btnRandomRematch');
        if (randRematchBtn) {
            const allowRandom = mode === 'AI' || mode === 'PVP' || mode === 'P2P';
            randRematchBtn.style.display = allowRandom ? 'inline-flex' : 'none';
        }
        this.updateP2pRematchStatus(this.p2pRematchState);

        this.renderWorkshop();
        modal.classList.remove('hidden');
    }

    processEvents(events) {
        this.renderer.processEvents(events);
        this.audio.handleEvents(events);

        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type === 'HUD_DIRTY') {
                this.updateHudLabels();
            } else if (ev.type === 'SCORE_UPDATED') {
                this.updateScoreBoard();
            } else if (ev.type === 'BANNER') {
                this.showRoundBanner(ev.title, ev.subtitle, ev.color, ev.duration);
            } else if (ev.type === 'CARD_DRAFT_OPEN') {
                this.openCardDraftModal(ev.draft);
            } else if (ev.type === 'CARD_DRAFT_CLOSE') {
                this.closeCardDraftModal();
            } else if (ev.type === 'GAME_OVER') {
                this.showGameOverModal(ev.summary);
            } else if (ev.type === 'CONFIG_SYNC' && ev.config) {
                this.menuDraft = { ...ev.config };
                this.persistentState.config = { ...this.sim.config };
                this.syncMenuControls();
                this.onSaveState();
            } else if (ev.type === 'RESET_VISUALS') {
                this.closeCardDraftModal();
                document.getElementById('gameOverModal').classList.add('hidden');
                document.getElementById('menuModal').classList.add('hidden');
                this.updateP2pRematchStatus({ localVoted: false, remoteVoted: false });
                this.updateScoreBoard();
                this.updateHudLabels();
                this.clearFocusedControl();
                this.focusCanvas();
            }
        }
    }

    async handleRematchRequest(randomArena = false) {
        this.audio.init();
        this.clearFocusedControl();
        if (this.sim.config.mode === 'P2P' && this.p2p?.connected && this.onRequestP2pRematch) {
            this.onRequestP2pRematch(randomArena);
            return;
        }
        if (this.onCommercialBreak) await this.onCommercialBreak();
        if (randomArena) {
            this.sim.triggerRematch({ randomArena: true });
        } else {
            const sum = this.sim.lastMatchSummary;
            const keepStage = this.sim.config.mode === 'ARCADE' && !sum?.arcadeWonTournament;
            const keepTrial = this.sim.config.mode === 'TRIALS';
            const keepDaily = this.sim.config.mode === 'DAILY' && !sum?.completedDaily;
            const keepBossRush = this.sim.config.mode === 'BOSS_RUSH' && !sum?.bossRushWonTournament;
            this.sim.restartMatch(true, {
                keepArcadeStage: keepStage,
                arcadeStageIndex: this.sim.arcadeStageIndex,
                keepTrialStage: keepTrial,
                trialIndex: this.sim.trialIndex,
                keepDailyStage: keepDaily,
                dailyStageIndex: keepDaily ? this.sim.dailyStageIndex : 0,
                keepBossRushStage: keepBossRush,
                bossRushIndex: keepBossRush ? this.sim.bossRushIndex : 0
            });
        }
        this.processEvents(this.sim.consumeEvents());
        this.triggerSplitGuide();
        this.focusCanvas();
    }

    bindSegmentedControl(containerId, configKey, parseValue = (val) => val) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const buttons = container.querySelectorAll('.seg-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                buttons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.menuDraft[configKey] = parseValue(btn.dataset.val);
                if (configKey === 'mode') this.applyModeBlockState(this.menuDraft.mode);
                this.updateMenuDirtyNote();
            });
        });
    }

    bindAllEvents() {
        this.bindSegmentedControl('modeSelect', 'mode');
        this.bindSegmentedControl('ruleSelect', 'ruleMode');
        this.bindSegmentedControl('aiSelect', 'aiDifficulty');
        this.bindSegmentedControl('mutatorSelect', 'mutator');
        this.bindSegmentedControl('weaponSelect', 'weaponMode');
        this.bindSegmentedControl('arenaSelect', 'arena');
        this.bindSegmentedControl('scoreSelect', 'winScore', (val) => parseInt(val, 10));

        const keyPresetSelect = document.getElementById('keyPresetSelect');
        if (keyPresetSelect) {
            keyPresetSelect.querySelectorAll('.seg-btn').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    const presetId = btn.dataset.val || 'DEFAULT';
                    this.persistentState.controlPreset = presetId;
                    this.inputManager.setPreset(presetId);
                    this.inputManager.simultaneousSeen = false;
                    this.onSaveState();
                    this.renderControlPresets();
                    this.syncControlPresetHints();
                    this.updateKeyTestStatus(this.inputManager.getHeldKeyState());
                    e.currentTarget.blur();
                });
            });
        }

        document.getElementById('tabBtnMatch').addEventListener('click', () => this.switchMenuTab('MATCH'));
        document.getElementById('tabBtnWorkshop').addEventListener('click', () => this.switchMenuTab('WORKSHOP'));

        document.getElementById('btnMenu').addEventListener('click', (e) => {
            if (this.sim.gameState === 'MENU') this.closePauseMenu();
            else this.openPauseMenu();
            e.currentTarget.blur();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        document.getElementById('btnResumeMatch').addEventListener('click', (e) => {
            e.currentTarget.blur();
            this.closePauseMenu();
        });

        document.getElementById('btnStartMatch').addEventListener('click', async (e) => {
            this.audio.init();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
                this.p2p.close();
                this.p2pWasConnected = false;
            }
            if (this.onCommercialBreak) await this.onCommercialBreak();
            this.commitMenuDraft();
            if (this.sim.config.mode === 'P2P' && this.p2p && this.p2p.transport === 'NONE' && this.onStartP2pHost) {
                const code = document.getElementById('p2pRoomCodeInput')?.value || generateRoomCode();
                this.onStartP2pHost({ transport: 'BROADCAST', roomCode: code });
            } else {
                this.sim.restartMatch(true, {
                    arcadeStageIndex: 0,
                    dailyStageIndex: 0,
                    bossRushIndex: 0,
                    keepTrialStage: this.sim.config.mode === 'TRIALS',
                    trialIndex: this.selectedTrialIndex
                });
                this.processEvents(this.sim.consumeEvents());
                this.triggerSplitGuide();
                this.focusCanvas();
            }
            this.renderTrainingToolbar();
        });

        document.getElementById('btnPlayAgain').addEventListener('click', (e) => {
            e.currentTarget.blur();
            this.handleRematchRequest(false);
        });

        const randRematchBtn = document.getElementById('btnRandomRematch');
        if (randRematchBtn) {
            randRematchBtn.addEventListener('click', (e) => {
                e.currentTarget.blur();
                this.handleRematchRequest(true);
            });
        }

        const draftRerollBtn = document.getElementById('btnDraftReroll');
        if (draftRerollBtn) {
            draftRerollBtn.addEventListener('click', (e) => {
                this.audio.init();
                e.currentTarget.blur();
                if (this.sim.gameState !== 'CARD_DRAFT' || !this.sim.pendingCardDraft) return;
                if (this.sim.config.mode === 'P2P') {
                    if (this.p2p?.role === 'GUEST') {
                        if (this.sim.pendingCardDraft.recipientSide === 'red') {
                            this.p2p.send({ t: 'DRAFT_REROLL' });
                        }
                        return;
                    }
                    if (this.p2p?.role === 'HOST' && this.sim.pendingCardDraft.recipientSide !== 'blue') {
                        return;
                    }
                }
                if (this.sim.rerollDraftCards()) {
                    this.processEvents(this.sim.consumeEvents());
                    if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'HOST' && this.p2p.connected) {
                        this.p2p.send({ t: 'STATE', snap: this.sim.getSnapshot() });
                    }
                }
            });
        }

        document.getElementById('btnNextStage').addEventListener('click', (e) => {
            this.audio.init();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.config.mode === 'TRIALS') {
                this.sim.advanceTrialStage();
            } else if (this.sim.config.mode === 'DAILY') {
                this.sim.advanceDailyStage();
            } else if (this.sim.config.mode === 'BOSS_RUSH') {
                this.sim.advanceBossRushStage();
            } else {
                this.sim.advanceArcadeStage();
            }
            this.processEvents(this.sim.consumeEvents());
            this.focusCanvas();
        });

        const replayBtn = document.getElementById('btnKillcamReplay');
        if (replayBtn) {
            replayBtn.addEventListener('click', () => {
                if (this.onPlayKillcam) this.onPlayKillcam();
            });
        }

        const reviveBtn = document.getElementById('btnPortalRevive');
        if (reviveBtn) {
            reviveBtn.addEventListener('click', async () => {
                if (!this.portal || !this.portal.canRewardedRevive()) return;
                this.audio.setAdMuted(true);
                const res = await this.portal.requestRewardedBreak({
                    onAdStart: () => this.audio.setAdMuted(true),
                    onAdEnd: () => this.audio.setAdMuted(false)
                });
                this.audio.setAdMuted(false);
                if (res.granted) {
                    this.sim.reviveSurvivalFromPortal();
                    this.processEvents(this.sim.consumeEvents());
                }
            });
        }

        const addCardBtn = document.getElementById('btnTrainingAddCard');
        const trainingCardSel = document.getElementById('trainingCardSelect');
        if (trainingCardSel) {
            trainingCardSel.addEventListener('change', (e) => {
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        }
        if (addCardBtn) {
            addCardBtn.addEventListener('click', (e) => {
                this.audio.init();
                const sel = document.getElementById('trainingCardSelect');
                if (sel && sel.value) {
                    this.sim.addTrainingCard(sel.value);
                    this.processEvents(this.sim.consumeEvents());
                }
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        }

        const clearCardsBtn = document.getElementById('btnTrainingClearCards');
        if (clearCardsBtn) {
            clearCardsBtn.addEventListener('click', (e) => {
                this.sim.clearTrainingCards();
                this.processEvents(this.sim.consumeEvents());
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        }

        const dummyBtn = document.getElementById('btnTrainingDummy');
        if (dummyBtn) {
            dummyBtn.addEventListener('click', (e) => {
                this.sim.toggleTrainingDummyAi();
                this.processEvents(this.sim.consumeEvents());
                this.renderTrainingToolbar();
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        }

        const p2pHostBtn = document.getElementById('btnP2pHostLocal');
        if (p2pHostBtn) {
            p2pHostBtn.addEventListener('click', () => {
                this.audio.init();
                this.commitMenuDraft();
                const code = document.getElementById('p2pRoomCodeInput')?.value || generateRoomCode();
                if (this.onStartP2pHost) this.onStartP2pHost({ transport: 'BROADCAST', roomCode: code });
            });
        }

        const p2pJoinBtn = document.getElementById('btnP2pJoinLocal');
        if (p2pJoinBtn) {
            p2pJoinBtn.addEventListener('click', () => {
                this.audio.init();
                this.commitMenuDraft();
                const code = document.getElementById('p2pRoomCodeInput')?.value || '';
                if (this.onJoinP2pGuest) this.onJoinP2pGuest({ transport: 'BROADCAST', roomCode: code });
            });
        }

        const p2pDiscBtn = document.getElementById('btnP2pDisconnect');
        if (p2pDiscBtn) {
            p2pDiscBtn.addEventListener('click', () => {
                if (this.p2p) this.p2p.close();
            });
        }

        const rtcOfferBtn = document.getElementById('btnP2pRtcOffer');
        if (rtcOfferBtn) {
            rtcOfferBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                this.commitMenuDraft();
                try {
                    const code = await this.p2p.createWebRtcOffer();
                    const ta = document.getElementById('p2pSignalText');
                    if (ta) ta.value = code;
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const rtcAnswerBtn = document.getElementById('btnP2pRtcAnswer');
        if (rtcAnswerBtn) {
            rtcAnswerBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                this.commitMenuDraft();
                const ta = document.getElementById('p2pSignalText');
                try {
                    const ans = await this.p2p.acceptWebRtcOfferAndCreateAnswer(ta?.value || '');
                    if (ta) ta.value = ans;
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const rtcCompleteBtn = document.getElementById('btnP2pRtcComplete');
        if (rtcCompleteBtn) {
            rtcCompleteBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                const ta = document.getElementById('p2pSignalText');
                try {
                    await this.p2p.completeWebRtcAnswer(ta?.value || '');
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const wsHostBtn = document.getElementById('btnP2pWsHost');
        if (wsHostBtn) {
            wsHostBtn.addEventListener('click', () => {
                this.commitMenuDraft();
                const url = document.getElementById('p2pWsUrlInput')?.value || '';
                const code = document.getElementById('p2pRoomCodeInput')?.value || generateRoomCode();
                if (this.onStartP2pHost) this.onStartP2pHost({ transport: 'WS', url, roomCode: code });
            });
        }

        const wsJoinBtn = document.getElementById('btnP2pWsJoin');
        if (wsJoinBtn) {
            wsJoinBtn.addEventListener('click', () => {
                this.commitMenuDraft();
                const url = document.getElementById('p2pWsUrlInput')?.value || '';
                const code = document.getElementById('p2pRoomCodeInput')?.value || '';
                if (this.onJoinP2pGuest) this.onJoinP2pGuest({ transport: 'WS', url, roomCode: code });
            });
        }

        const sfxSlider = document.getElementById('sfxVolumeSlider');
        if (sfxSlider) {
            sfxSlider.addEventListener('input', (e) => {
                this.audio.init();
                const vol = this.audio.setSfxVolume(Number(e.target.value) / 100);
                this.persistentState.sfxVolume = vol;
                this.syncAudioButtons();
                this.onSaveState();
            });
        }

        const musSlider = document.getElementById('musicVolumeSlider');
        if (musSlider) {
            musSlider.addEventListener('input', (e) => {
                this.audio.init();
                const vol = this.audio.setMusicVolume(Number(e.target.value) / 100);
                this.persistentState.musicVolume = vol;
                this.syncAudioButtons();
                this.onSaveState();
            });
        }

        document.getElementById('btnOpenConfigFromEnd').addEventListener('click', () => {
            this.openPauseMenu();
        });

        document.getElementById('btnSfx').addEventListener('click', (e) => {
            this.audio.sfxEnabled = !this.audio.sfxEnabled;
            this.persistentState.sfxEnabled = this.audio.sfxEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        document.getElementById('btnMusic').addEventListener('click', (e) => {
            this.audio.toggleMusic();
            this.persistentState.musicEnabled = this.audio.musicEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        document.getElementById('btnReduceMotion').addEventListener('click', () => {
            this.persistentState.reduceMotion = !this.persistentState.reduceMotion;
            this.syncReduceMotionButton();
            this.onSaveState();
        });

        const cbBtn = document.getElementById('btnColorblind');
        if (cbBtn) {
            cbBtn.addEventListener('click', () => {
                this.persistentState.colorblindMode = !this.persistentState.colorblindMode;
                this.syncColorblindButton();
                this.onSaveState();
            });
        }

        document.querySelectorAll('#langToggleGroup .lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.applyLanguage(btn.dataset.lang);
            });
        });
    }
}
