import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    ARENA_BOTTOM,
    ARENA_LEFT,
    ARENA_RIGHT,
    ARENA_TOP,
    ARENAS,
    BOSS_RUSH_HEAT_MODS,
    CARD_SYNERGIES,
    CONTROL_PRESETS,
    COSMETIC_THEMES,
    CROSSHAIR_STYLES,
    DEFAULT_CUSTOM_RULES,
    MUTATORS,
    OVERDRIVE_CARDS,
    PILOT_TITLES,
    TRIAL_STAGES,
    WEAPONS,
    WEAPON_KEYS,
    WEAPON_LADDER_ORDER,
    WORLD_H,
    WORLD_W
} from '../core/constants.mjs';
import { createArenaLayout, createArenaZones, isGunCritReady } from '../core/entities.mjs';
import {
    computeCareerRank,
    computeCombatAnalytics,
    computeDailyMedalTier,
    isReticleUnlocked,
    isThemeUnlocked,
    isTitleUnlocked
} from '../core/persistence.mjs';
import {
    getAiDifficultyTitle,
    getModeDescription,
    getWeaponRuleDescription,
    localizeAccolade,
    localizeAchievement,
    localizeAiButton,
    localizeArcadeStage,
    localizeArena,
    localizeCard,
    localizeHeatMod,
    localizeModeButton,
    localizeMutator,
    localizePilotTitle,
    localizePresetName,
    localizeReticle,
    localizeRuleButton,
    localizeSynergy,
    localizeTheme,
    localizeTrial,
    localizeWeaponButton,
    localizeWeaponName,
    localizeWeaponTip,
    uiStr
} from '../core/i18n.mjs';
import {
    BOSS_RUSH_STAGES,
    CUSTOM_PRESETS,
    buildDailyChallengeStages,
    computeDailyMedalTargets,
    createTournamentBracket,
    encodeMatchShareHash,
    getCurrentTournamentMatch,
    getLocalDateKey,
    getRecentDateKeys,
    getTournamentRoundLabel,
    parseMatchShareParams
} from '../core/modes.mjs';
import { WEAPON_SVGS } from '../render/renderer.mjs';
import { SynergyPreviewPlayer } from '../render/synergyPreview.mjs';
import { generateRoomCode } from '../network/p2pSession.mjs';
import { renderQrSvg } from '../network/qrSvg.mjs';

const $ = id => document.getElementById(id);

function mk(tag, cls = '', txt = null, parent = null) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== null && txt !== undefined) el.textContent = txt;
    if (parent) parent.appendChild(el);
    return el;
}

function mkSvgIcon(pathD, cls = '', vb = '0 0 24 24') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    if (cls) svg.setAttribute('class', cls);
    svg.setAttribute('viewBox', vb);
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathD);
    svg.appendChild(path);
    return svg;
}

function dcGetWeaponTraitTag(w, isEn) {
    if (w.isFlak) return isEn ? 'AIRBURST' : 'PARÇALANAN';
    if (w.isSaw) return `${w.bounces}x ${isEn ? 'SLICE' : 'KESER'}`;
    if (w.bulletGravity > 0) return isEn ? 'ARC+BLAST' : 'KAVİS+PATLAMA';
    if (w.spoolFire) return isEn ? 'SPOOL-UP' : 'ISINAN SERİ';
    if ((w.bounces || 0) > 0) return `${w.bounces}x ${isEn ? 'BOUNCE' : 'SEKME'}`;
    if (w.blastRadius > 0) return isEn ? 'BLAST' : 'PATLAMA';
    if (w.empRadius > 0) return 'EMP';
    if (w.pierceCrates) return isEn ? 'PIERCE' : 'DELİCİ';
    if ((w.burstCount || 1) > 1) return `${w.burstCount}x ${isEn ? 'BURST' : 'ÜÇLÜ'}`;
    if ((w.bulletCount || 1) > 1) return `${w.bulletCount}x ${isEn ? 'SPREAD' : 'SAÇMA'}`;
    if (w.fireDelay <= 115) return isEn ? 'RAPID' : 'SERİ';
    return isEn ? 'BALANCED' : 'DENGELİ';
}

const LANG_BINDS = [
    ['menuSubtitle', 'appSubtitle'], ['tabBtnMatch', 'tabMatch'], ['tabBtnWorkshop', 'tabWorkshop'],
    ['modeSectionLabel', 'sectionMode'], ['ruleSectionLabel', 'sectionRule'], ['presetsSectionLabel', 'sectionPresets'],
    ['trialsSectionLabel', 'sectionTrials'], ['dailySectionLabel', 'sectionDaily'], ['bossRushSectionLabel', 'sectionBossRush'],
    ['tournamentSectionLabel', 'sectionTournament'], ['tournamentPlayersLabel', 'tournamentPlayersLabel'],
    ['p2pSectionLabel', 'sectionP2p'], ['p2pAdvSummary', 'p2pAdvanced'], ['btnP2pHostLocal', 'p2pHostBtn'],
    ['btnP2pJoinLocal', 'p2pJoinBtn'], ['btnP2pDisconnect', 'p2pDiscBtn'], ['btnP2pCopyLink', 'p2pCopyLinkBtn'],
    ['btnP2pRtcOffer', 'p2pOfferBtn'], ['btnP2pCopyOfferLink', 'p2pCopyOfferLinkBtn'], ['btnP2pRtcAnswer', 'p2pAnswerBtn'],
    ['btnP2pRtcComplete', 'p2pCompleteBtn'], ['btnP2pWsHost', 'p2pWsHostBtn'], ['btnP2pWsJoin', 'p2pWsJoinBtn'],
    ['quickSectionLabel', 'sectionQuickLaunch'], ['menuRulesHeader', 'customRulesTitle'], ['btnQuickDuel', 'quickStartDuel'],
    ['btnQuick2P', 'quickStart2P'], ['btnQuickArcade', 'quickStartArcade'], ['btnQuickTraining', 'quickStartTraining'],
    ['aiSectionLabel', 'sectionAi'], ['mutatorSectionLabel', 'sectionMutator'], ['weaponSectionLabel', 'sectionWeapons'],
    ['arenaSectionLabel', 'sectionArena'], ['scoreSectionLabel', 'sectionScore'], ['menuDirtyNote', 'menuDirtyNote'],
    ['themeP1SectionLabel', 'themeP1Label'], ['themeP2SectionLabel', 'themeP2Label'], ['sfxVolLabel', 'sfxVolLabel'],
    ['musicVolLabel', 'musicVolLabel'], ['gfxTitle', 'gfxTitle'], ['gfxDesc', 'gfxDesc'],
    ['reduceMotionTitle', 'reduceMotionTitle'], ['reduceMotionDesc', 'reduceMotionDesc'],
    ['colorblindTitle', 'colorblindTitle'], ['colorblindDesc', 'colorblindDesc'],
    ['codexTitleLabel', 'codexTitle'], ['achTitleLabel', 'achievementsTitle'],
    ['btnStartMatch', 'btnStartMatch'], ['btnCopyRuleLink', 'btnCopyRuleLink'], ['btnResumeMatch', 'btnResumeMatch'],
    ['btnMenuLabel', 'btnMenuLabel'], ['draftHeaderBadge', 'draftBadge'], ['draftSubhint', 'draftSubhint'],
    ['btnPlayAgain', 'btnPlayAgain'], ['btnRandomRematch', 'btnRandomRematch'], ['btnOpenConfigFromEnd', 'btnOpenConfigFromEnd'],
    ['btnKillcamReplay', 'btnKillcamReplay'], ['btnExportKillcam', 'btnExportKillcam'], ['btnPortalRevive', 'btnPortalRevive'],
    ['keyPresetSectionLabel', 'sectionKeyPreset'], ['accoladesTitle', 'accoladesTitle'],
    ['p1CtrlAction', 'p1FireLabel'], ['p2CtrlAction', 'p2FireLabel'], ['escCtrlLabel', 'menuKeyLabel'],
    ['p2PointerHint', 'p2TouchSide'], ['p2GuideLeftTitle', 'p2GuideLeftTitle'], ['p2GuideRightTitle', 'p2GuideRightTitle'],
    ['btnTrainingAddCard', 'trainingAddCard'], ['btnTrainingClearCards', 'trainingClear'],
    ['reticleSectionLabel', 'reticleSectionLabel'], ['statFastReloadsLabel', 'statFastReloadsLabel'],
    ['statStyleKillsLabel', 'statStyleKillsLabel'], ['liveStageBadge', 'liveStageBadge'],
    ['p2WeaponLabel', 'p2WeaponLabel'], ['customLabSummary', 'customLabSummary'],
    ['btnCustomReset', 'customLabReset'], ['customGravLabel', 'customGravLabel'],
    ['customSpeedLabel', 'customSpeedLabel'], ['customBounceLabel', 'customBounceLabel'],
    ['customShieldLabel', 'customShieldLabel'], ['btnP2pShowQr', 'p2pQrBtn'],
    ['btnDownloadShareCard', 'btnDownloadShareCard'], ['matchHistoryTitle', 'matchHistoryTitle'],
    ['masteryTitle', 'masteryTitle'], ['pilotTitleSectionLabel', 'pilotTitleSectionLabel'],
    ['analyticsTitleLabel', 'analyticsTitleLabel'], ['bossHeatSectionLabel', 'bossHeatSectionLabel'],
    ['btnPlayOfMatch', 'playOfMatchBtn']
];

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
        initialShare = null,
        onPlayKillcam = null,
        onExportKillcam = null,
        onDownloadShareCard = null,
        onCommercialBreak = null,
        onStartP2pHost = null,
        onJoinP2pGuest = null,
        onGuestP2pReady = null,
        onRequestP2pRematch = null,
        onMenuToggle = null,
        onMenuDraftPreview = null,
        onFlushEvents = null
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
        this.initialShare = initialShare;
        this.onPlayKillcam = onPlayKillcam;
        this.onExportKillcam = onExportKillcam;
        this.onDownloadShareCard = onDownloadShareCard;
        this.onCommercialBreak = onCommercialBreak;
        this.onStartP2pHost = onStartP2pHost;
        this.onJoinP2pGuest = onJoinP2pGuest;
        this.onGuestP2pReady = onGuestP2pReady;
        this.onRequestP2pRematch = onRequestP2pRematch;
        this.onMenuToggle = onMenuToggle;
        this.onMenuDraftPreview = onMenuDraftPreview;
        this.onFlushEvents = onFlushEvents;
        this._lastScoreKey = '';

        this.menuDraft = {
            ...sim.config,
            p2WeaponMode: sim.config.p2WeaponMode || 'SAME',
            customRules: { ...DEFAULT_CUSTOM_RULES, ...(sim.config.customRules || {}) }
        };
        this.lang = this.persistentState.lang === 'en' ? 'en' : 'tr';
        this.selectedTrialIndex = sim.trialIndex || 0;
        this.tournamentSize = sim.tournamentSize === 8 ? 8 : 4;
        this.tournamentPlayersRaw = sim.tournamentPlayersRaw || '';
        this.tournamentCupFormat = ['COUCH_2P', 'SOLO_CUP', 'MIXED'].includes(sim.tournamentCupFormat) ? sim.tournamentCupFormat : 'COUCH_2P';
        this.bossRushHeatMods = Array.isArray(sim.bossRushHeatMods) ? [...sim.bossRushHeatMods] : [];
        this._lastSurgeSig = '';
        this._lastDailyPaceSig = '';
        this.bannerTimer = null;
        this.splitGuideTimer = null;
        this.lastGameOverAtMs = 0;
        this.p2pWasConnected = false;
        this.lastP2pStatus = null;
        this.p2pRematchState = { localVoted: false, remoteVoted: false };
        this.lastKeyTestState = { p1Down: false, p2Down: false, simultaneousSeen: false };
        this.onboardingStage = this.persistentState.tutorialCompleted ? 2 : 0;
        this.onboardingDoneTimer = null;
        this.synPopAnchor = null;
        this.synPopId = null;
        this.synPopContext = {};
        this.synPopPinned = false;
        this.synHideTimer = null;
        const synCanvas = $('synergyPreviewCanvas');
        this.synPlayer = synCanvas ? new SynergyPreviewPlayer(synCanvas) : null;

        this.inputManager.onPadChange = () => this.updateGamepadStatusNote();
        if (this.persistentState.controlPreset) {
            this.inputManager.setPreset(this.persistentState.controlPreset);
        }

        this.applyRoomFromLocation();
        this.bindAllEvents();
        this.syncMenuControls();
        const wsInput = $('p2pWsUrlInput');
        if (wsInput && !wsInput.value) {
            wsInput.value = this.persistentState.p2pRelayUrl || 'ws://localhost:8787';
        }
        this.syncAudioButtons();
        this.syncGfxModeButton();
        this.syncReduceMotionButton();
        this.syncColorblindButton();
        this.renderPresetsRow();
        this.renderControlPresets();
        this.syncControlPresetHints();
        this.renderTrainingToolbar();
        this.renderWorkshop();
        this.applyLanguage(this.lang, false);
        this.syncOnboardingStrip();
        if (this.pendingOpenOfferModal) {
            this.openPauseMenu();
        }
    }

    applyRoomFromLocation() {
        if (typeof window === 'undefined' || !window.location) return;
        let parsed = this.initialShare;
        if (!parsed) {
            const s = parseMatchShareParams(window.location.search || '');
            const h = parseMatchShareParams(window.location.hash || '');
            parsed = {
                configPatch: { ...s.configPatch, ...h.configPatch },
                hasConfigParams: s.hasConfigParams || h.hasConfigParams,
                roomCode: h.roomCode || s.roomCode,
                offerCode: h.offerCode || s.offerCode,
                matchSeed: h.matchSeed || s.matchSeed,
                tournamentSize: h.tournamentSize || s.tournamentSize,
                tournamentPlayersRaw: h.tournamentPlayersRaw || s.tournamentPlayersRaw
            };
        }

        if (parsed.configPatch && Object.keys(parsed.configPatch).length > 0) {
            const nextCustom = parsed.configPatch.customRules
                ? { ...DEFAULT_CUSTOM_RULES, ...(this.menuDraft.customRules || {}), ...parsed.configPatch.customRules }
                : { ...DEFAULT_CUSTOM_RULES, ...(this.menuDraft.customRules || {}) };
            Object.assign(this.menuDraft, parsed.configPatch);
            this.menuDraft.customRules = nextCustom;
        }
        if (parsed.tournamentSize === 4 || parsed.tournamentSize === 8) {
            this.tournamentSize = parsed.tournamentSize;
        }
        if (['COUCH_2P', 'SOLO_CUP', 'MIXED'].includes(parsed.tournamentCupFormat)) {
            this.tournamentCupFormat = parsed.tournamentCupFormat;
        }
        if (parsed.tournamentPlayersRaw) {
            this.tournamentPlayersRaw = parsed.tournamentPlayersRaw;
            const tInput = $('tournamentPlayersInput');
            if (tInput) tInput.value = parsed.tournamentPlayersRaw;
        }
        if (parsed.roomCode) {
            const input = $('p2pRoomCodeInput');
            if (input) input.value = parsed.roomCode;
            this.menuDraft.mode = 'P2P';
            this.pendingOpenOfferModal = true;
        }
        if (parsed.offerCode) {
            this.menuDraft.mode = 'P2P';
            const sig = $('p2pSignalText');
            if (sig) sig.value = parsed.offerCode;
            const adv = document.querySelector('#p2pRoomBlock details.p2p-advanced');
            if (adv) adv.open = true;
            this.pendingOpenOfferModal = true;
        }
    }

    flush() {
        if (this.onFlushEvents) {
            this.onFlushEvents();
        } else {
            this.processEvents(this.sim.consumeEvents());
        }
        if (this.sim.gameState === 'PLAYING' && (this.sim.blueGun?.isReloading || this.sim.redGun?.isReloading)) {
            this.updateReloadPctTags();
        }
    }

    updateReloadPctTags() {
        const activeMut = this.sim.getEffectiveMutator();
        const isEn = this.lang === 'en';
        const l = this.lang;
        const syncSide = (id, gun) => {
            if (!gun || !gun.isReloading) return;
            const tag = document.querySelector(`#${id} .buff-tag.reload`);
            if (!tag) return;
            const rDur = typeof gun.getEffectiveReloadTime === 'function' ? gun.getEffectiveReloadTime(activeMut) : 1000;
            const rPct = Math.min(99, Math.max(0, Math.round(((this.sim.simTimeMs - gun.reloadStart) / Math.max(1, rDur)) * 100)));
            const txt = isEn ? `${uiStr('reloadingPctFmt', l)} (${rPct}%)` : `${uiStr('reloadingPctFmt', l)} (%${rPct})`;
            if (tag.textContent !== txt) tag.textContent = txt;
        };
        syncSide('blueBuffText', this.sim.blueGun);
        syncSide('redBuffText', this.sim.redGun);
    }

    updateSurgeAndPaceHud() {
        const pill = $('surgeHudPill');
        if (pill) {
            const st = typeof this.sim.getArenaSurgeState === 'function' ? this.sim.getArenaSurgeState() : null;
            const show = Boolean(st && st.enabled && this.sim.gameState === 'PLAYING');
            if (!show) {
                if (this._lastSurgeSig !== 'HIDDEN') {
                    this._lastSurgeSig = 'HIDDEN';
                    pill.classList.add('hidden');
                    pill.classList.remove('imminent', 'active');
                }
            } else {
                const remSec = (st.remainingMs / 1000).toFixed(1);
                const stateKey = st.triggered ? 'ACTIVE' : (st.remainingMs <= 3000 ? 'IMMINENT' : 'COUNT');
                const sig = `${this.lang}|${stateKey}|${st.triggered ? '1' : remSec}`;
                if (sig !== this._lastSurgeSig) {
                    this._lastSurgeSig = sig;
                    pill.classList.remove('hidden');
                    pill.classList.toggle('active', Boolean(st.triggered));
                    pill.classList.toggle('imminent', !st.triggered && st.remainingMs <= 3000);
                    pill.textContent = st.triggered
                        ? uiStr('surgeHudActive', this.lang)
                        : `${uiStr('surgeHudCountdown', this.lang)}: ${remSec}s`;
                }
            }
        }
        if (this.sim.config.mode === 'DAILY' && this.sim.gameState === 'PLAYING') {
            const stagePill = $('arcadeStageBanner');
            const dl = this.sim.getCurrentDailyStage();
            if (stagePill && dl) {
                const secStr = ((this.sim.dailyTotalElapsedMs || 0) / 1000).toFixed(1);
                const targets = computeDailyMedalTargets(this.sim.dailyStages);
                const stageFrac = (this.sim.dailyStageIndex + 1) / Math.max(1, this.sim.dailyStages.length);
                const paceGoalSec = (targets.goldMs * stageFrac) / 1000;
                const delta = ((this.sim.dailyTotalElapsedMs || 0) / 1000) - paceGoalSec;
                const deltaStr = `${delta <= 0 ? '' : '+'}${delta.toFixed(1)}s`;
                const sig = `${this.lang}|${this.sim.dailyStageIndex}|${secStr}|${deltaStr}`;
                if (sig !== this._lastDailyPaceSig) {
                    this._lastDailyPaceSig = sig;
                    stagePill.textContent = `${this.lang === 'en' ? dl.titleEn : dl.title} • ${secStr}s (${deltaStr})`;
                }
            }
        } else {
            this._lastDailyPaceSig = '';
        }
    }

    syncOnboardingStrip() {
        const strip = $('onboardingStrip');
        const stepEl = $('onboardStepText');
        const dismissBtn = $('btnDismissOnboarding');
        if (!strip || !stepEl) return;

        const replayEl = $('replayControls');
        const isReplayActive = Boolean(replayEl && !replayEl.classList.contains('hidden'));
        const isPlaying = this.sim.gameState === 'PLAYING' && !isReplayActive && this.sim.config.mode !== 'TRAINING';
        const showingDone = Boolean(this.onboardingDoneTimer);
        const visible = isPlaying && ((!this.persistentState.tutorialCompleted && this.onboardingStage < 2) || showingDone);
        strip.classList.toggle('hidden', !visible);
        strip.classList.toggle('done', showingDone);
        if (!visible) return;

        if (showingDone) {
            stepEl.textContent = uiStr('onboardDoneLabel', this.lang);
        } else {
            stepEl.textContent = uiStr(this.onboardingStage === 0 ? 'onboardTapPrompt' : 'onboardHoldPrompt', this.lang);
        }
        if (dismissBtn) {
            dismissBtn.title = uiStr('onboardDoneLabel', this.lang);
        }
    }

    advanceOnboarding(step) {
        if (this.persistentState.tutorialCompleted || this.onboardingStage >= 2) return;
        if (step === 'TAP' && this.onboardingStage === 0) {
            this.onboardingStage = 1;
            this.syncOnboardingStrip();
        } else if (step === 'HOLD' && this.onboardingStage <= 1) {
            this.onboardingStage = 2;
            this.persistentState.tutorialCompleted = true;
            this.onSaveState();
            if (this.onboardingDoneTimer) clearTimeout(this.onboardingDoneTimer);
            this.onboardingDoneTimer = setTimeout(() => {
                this.onboardingDoneTimer = null;
                this.syncOnboardingStrip();
            }, 1600);
            this.syncOnboardingStrip();
        }
    }

    dismissOnboarding() {
        if (this.onboardingDoneTimer) {
            clearTimeout(this.onboardingDoneTimer);
            this.onboardingDoneTimer = null;
        }
        this.onboardingStage = 2;
        this.persistentState.tutorialCompleted = true;
        this.onSaveState();
        this.syncOnboardingStrip();
        this.clearFocusedControl();
        if (this.sim.gameState !== 'MENU') this.focusCanvas();
    }

    updateTrainingTelemetry() {
        const el = $('trainingTelemetry');
        if (!el) return;
        const t = this.sim.trainingTelemetry;
        if (!t || !t.shots) {
            el.textContent = uiStr('trainingTelemetryIdle', this.lang);
            return;
        }
        const accPct = Math.round((t.hits / Math.max(1, t.shots)) * 100);
        if (this.lang === 'en') {
            el.textContent = `SHOTS: ${t.shots} • HITS: ${t.hits} (${accPct}%) • TRICK: ${t.trickShots} • PARRY: ${t.parries || 0} • FAST: ${t.fastReloads || 0} • ${t.lastSpeedPx} px/s`;
        } else {
            el.textContent = `ATIŞ: ${t.shots} • İSABET: ${t.hits} (%${accPct}) • SEKME: ${t.trickShots} • PARRY: ${t.parries || 0} • HIZLI: ${t.fastReloads || 0} • ${t.lastSpeedPx} px/s`;
        }
    }

    async launchQuickMode(patch = {}) {
        this.audio.init();
        this.clearFocusedControl();
        const { matchSeed = null, runSeed = null, ...draftPatch } = patch;
        const normalizedPatch = {
            p2WeaponMode: 'SAME',
            customRules: { ...DEFAULT_CUSTOM_RULES },
            ...draftPatch
        };
        if (draftPatch.customRules) {
            normalizedPatch.customRules = { ...DEFAULT_CUSTOM_RULES, ...draftPatch.customRules };
        }
        Object.assign(this.menuDraft, normalizedPatch);
        this.syncMenuControls();
        if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
            this.p2p.close();
            this.p2pWasConnected = false;
        }
        if (this.onCommercialBreak) await this.onCommercialBreak();
        this.commitMenuDraft();
        const restartOpts = {
            arcadeStageIndex: 0,
            dailyStageIndex: 0,
            bossRushIndex: 0,
            bossRushHeatMods: [...this.bossRushHeatMods],
            keepTrialStage: this.sim.config.mode === 'TRIALS',
            trialIndex: this.selectedTrialIndex,
            tournamentSize: this.tournamentSize,
            tournamentPlayersRaw: this.tournamentPlayersRaw,
            tournamentCupFormat: this.tournamentCupFormat
        };
        if (runSeed) {
            restartOpts.runSeed = runSeed;
            restartOpts.matchSeed = null;
        } else if (matchSeed) {
            restartOpts.matchSeed = matchSeed;
        } else {
            restartOpts.matchSeed = null;
        }
        this.sim.restartMatch(true, restartOpts);
        this.flush();
        this.renderTrainingToolbar();
        this.syncOnboardingStrip();
        this.triggerSplitGuide();
        this.focusCanvas();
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
        const canvas = $('gameCanvas');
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
        if (weaponMode === 'BOSS_ARSENAL') {
            return this.lang === 'en' ? 'BOSS ARSENAL' : 'BOSS CEPHANESİ';
        }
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
        const baseDirty = Object.keys(MENU_CONTROL_KEYS).some(id => {
            const key = MENU_CONTROL_KEYS[id];
            return this.sim.config[key] !== this.menuDraft[key];
        });
        if (baseDirty) return true;
        if ((this.sim.config.p2WeaponMode || 'SAME') !== (this.menuDraft.p2WeaponMode || 'SAME')) return true;
        const sc = this.sim.config.customRules || DEFAULT_CUSTOM_RULES;
        const dc = this.menuDraft.customRules || DEFAULT_CUSTOM_RULES;
        return sc.gravityScale !== dc.gravityScale ||
            sc.bulletSpeedScale !== dc.bulletSpeedScale ||
            sc.extraBounces !== dc.extraBounces ||
            Boolean(sc.startShield) !== Boolean(dc.startShield);
    }

    updateMenuSummary() {
        const card = $('menuSummaryCard');
        const modeEl = $('menuSummaryMode');
        const descEl = $('menuSummaryDesc');
        const chipsEl = $('menuSummaryChips');
        if (!card || !modeEl || !descEl || !chipsEl) return;

        const segTr = (gid, val) => {
            const btn = $(gid)?.querySelector(`.seg-btn[data-val="${val}"]`);
            return btn ? (btn.dataset.trText || btn.textContent || String(val)) : String(val);
        };
        const d = this.menuDraft;
        const mode = d.mode || 'AI';

        modeEl.textContent = localizeModeButton(mode, segTr('modeSelect', mode), this.lang);
        descEl.textContent = getModeDescription(mode, this.lang);

        const ruleLabel = localizeRuleButton(d.ruleMode, d.ruleMode === 'CLASSIC' ? 'KLASİK' : 'KART DÜELLOSU', this.lang);
        const aiLabel = localizeAiButton(d.aiDifficulty, segTr('aiSelect', d.aiDifficulty), this.lang);
        const mutLabel = localizeMutator({ id: d.mutator, label: segTr('mutatorSelect', d.mutator) }, this.lang).label;
        const weaponLabel = this.formatWeaponRuleLabel(d.weaponMode);
        const arenaLabel = localizeArena(ARENAS[d.arena] || { id: d.arena, label: segTr('arenaSelect', d.arena) }, this.lang).label;
        const cr = d.customRules || DEFAULT_CUSTOM_RULES;
        const hasCustomLab = Math.abs((cr.gravityScale ?? 1) - 1) > 0.005 ||
            Math.abs((cr.bulletSpeedScale ?? 1) - 1) > 0.005 ||
            (cr.extraBounces || 0) > 0 ||
            Boolean(cr.startShield);
        const buildLabChip = () => {
            const parts = [];
            if (Math.abs((cr.gravityScale ?? 1) - 1) > 0.005) parts.push(`G${Number(cr.gravityScale).toFixed(2)}x`);
            if (Math.abs((cr.bulletSpeedScale ?? 1) - 1) > 0.005) parts.push(`V${Number(cr.bulletSpeedScale).toFixed(2)}x`);
            if ((cr.extraBounces || 0) > 0) parts.push(`+${cr.extraBounces}B`);
            if (cr.startShield) parts.push('🛡️');
            return `LAB: ${parts.join(' ')}`;
        };

        const chips = [];
        if (mode === 'TRIALS') {
            const st = localizeTrial(TRIAL_STAGES[this.selectedTrialIndex] || TRIAL_STAGES[0], this.lang);
            if (st && st.title) chips.push(st.title);
            chips.push(uiStr('summaryLockedTag', this.lang));
        } else if (mode === 'DAILY') {
            chips.push(`${uiStr('dailyWord', this.lang)} • 3 ${uiStr('stageWord', this.lang)}`, ruleLabel, uiStr('summaryLockedTag', this.lang));
        } else if (mode === 'BOSS_RUSH') {
            chips.push(`${BOSS_RUSH_STAGES.length} ${uiStr('bossRushWord', this.lang)}`, ruleLabel, uiStr('summaryLockedTag', this.lang));
        } else if (mode === 'ARCADE') {
            chips.push(`5 ${uiStr('stageWord', this.lang)}`, ruleLabel);
            if (d.mutator !== 'NONE') chips.push(mutLabel);
        } else if (mode === 'SURVIVAL') {
            chips.push(uiStr('wavesWord', this.lang), ruleLabel, weaponLabel);
            if (d.mutator !== 'NONE') chips.push(mutLabel);
        } else if (mode === 'TRAINING') {
            chips.push(weaponLabel, arenaLabel);
            if (d.mutator !== 'NONE') chips.push(mutLabel);
            if (hasCustomLab) chips.push(buildLabChip());
        } else {
            chips.push(ruleLabel);
            if (mode === 'AI') chips.push(aiLabel);
            if (mode === 'TOURNAMENT') chips.push(`${this.tournamentSize}P`);
            const p2Wpn = WEAPONS[d.weaponMode] && d.p2WeaponMode && d.p2WeaponMode !== 'SAME' && d.p2WeaponMode !== d.weaponMode && WEAPONS[d.p2WeaponMode]
                ? localizeWeaponName(WEAPONS[d.p2WeaponMode], this.lang)
                : null;
            chips.push(p2Wpn ? `${weaponLabel} vs ${p2Wpn}` : weaponLabel, arenaLabel, `${d.winScore} ${uiStr('ptsWord', this.lang)}`);
            if (d.mutator !== 'NONE') chips.push(mutLabel);
            if (hasCustomLab) chips.push(buildLabChip());
        }

        chipsEl.textContent = '';
        for (let i = 0; i < chips.length; i++) {
            const span = document.createElement('span');
            span.className = 'summary-chip';
            span.textContent = chips[i];
            chipsEl.appendChild(span);
        }
        this.updateWeaponDescNote();
        this.syncCustomLabControls();
        this.refreshP2pQrIfOpen();
        this.onMenuDraftPreview?.(this.menuDraft);
    }

    updateWeaponDescNote() {
        const noteEl = $('weaponDescNote');
        const imgEl = $('weaponDescImg');
        const nameEl = $('weaponDescName');
        const badgeEl = $('weaponDescBadge');
        const textEl = $('weaponDescText');
        const statBarsEl = $('weaponStatBars');
        const p2RowEl = $('p2WeaponRow');
        const p2SelectEl = $('p2WeaponSelect');
        if (!noteEl || !nameEl || !textEl) return;

        const wMode = this.menuDraft?.weaponMode || 'DYNAMIC';
        const mode = this.menuDraft?.mode || 'AI';
        const w = WEAPONS[wMode];
        const isEn = this.lang === 'en';
        if (w) {
            const wName = localizeWeaponName(w, this.lang);
            nameEl.textContent = wName;
            textEl.textContent = localizeWeaponTip(wMode, w.tip || '', this.lang);
            if (badgeEl) {
                const trait = dcGetWeaponTraitTag(w, isEn);
                badgeEl.textContent = isEn
                    ? `Speed ${w.bulletSpeed} • Mag ${w.maxAmmo} • ${trait}`
                    : `Hız ${w.bulletSpeed} • Şarjör ${w.maxAmmo} • ${trait}`;
                badgeEl.classList.remove('hidden');
            }
            if (imgEl) {
                imgEl.alt = wName;
                imgEl.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(WEAPON_SVGS[wMode] || '');
                imgEl.classList.remove('hidden');
            }
            if (statBarsEl) {
                const spdPct = Math.min(100, Math.max(15, Math.round((w.bulletSpeed / 30) * 100)));
                const rofVal = +(1000 / Math.max(80, w.fireDelay)).toFixed(1);
                const rofPct = Math.min(100, Math.max(15, Math.round((rofVal / 10.5) * 100)));
                const magPct = Math.min(100, Math.max(15, Math.round((w.maxAmmo / 14) * 100)));
                const rldSec = +(w.reloadTime / 1000).toFixed(2);
                const rldPct = Math.min(100, Math.max(15, Math.round(((2200 - Math.min(2000, w.reloadTime)) / 1500) * 100)));
                const specs = [
                    { label: isEn ? 'SPD' : 'HIZ', val: String(w.bulletSpeed), pct: spdPct, color: '#38bdf8' },
                    { label: isEn ? 'ROF' : 'SERİ', val: `${rofVal}/s`, pct: rofPct, color: '#34d399' },
                    { label: isEn ? 'MAG' : 'ŞARJÖR', val: String(w.maxAmmo), pct: magPct, color: '#fbbf24' },
                    { label: isEn ? 'RLD' : 'DOLUM', val: `${rldSec}s`, pct: rldPct, color: '#c084fc' }
                ];
                const barNodes = specs.map(sp => {
                    const row = mk('div', 'wstat-row');
                    mk('span', 'wstat-label', sp.label, row);
                    const track = mk('div', 'wstat-track', null, row);
                    const fill = mk('div', 'wstat-fill', null, track);
                    fill.style.width = `${sp.pct}%`;
                    fill.style.background = sp.color;
                    mk('span', 'wstat-val', sp.val, row);
                    return row;
                });
                statBarsEl.replaceChildren(...barNodes);
                statBarsEl.classList.remove('hidden');
            }
        } else {
            const fallback = { DYNAMIC: 'DİNAMİK', MIRROR: 'EŞİT', LADDER: 'SİLAH MERDİVENİ' }[wMode] || wMode;
            nameEl.textContent = localizeWeaponButton(wMode, fallback, this.lang);
            textEl.textContent = getWeaponRuleDescription(wMode, this.lang);
            if (badgeEl) badgeEl.classList.add('hidden');
            if (imgEl) {
                imgEl.alt = '';
                imgEl.removeAttribute('src');
                imgEl.classList.add('hidden');
            }
            if (statBarsEl) {
                statBarsEl.replaceChildren();
                statBarsEl.classList.add('hidden');
            }
        }

        const allowP2Weapon = Boolean(w) && ['AI', 'PVP', 'TOURNAMENT', 'P2P'].includes(mode);
        if (p2RowEl) p2RowEl.classList.toggle('hidden', !allowP2Weapon);
        if (p2SelectEl && allowP2Weapon) {
            const langSig = `${this.lang}:${WEAPON_KEYS.length}`;
            if (p2SelectEl.dataset.langSig !== langSig) {
                p2SelectEl.dataset.langSig = langSig;
                p2SelectEl.replaceChildren();
                const sameOpt = document.createElement('option');
                sameOpt.value = 'SAME';
                sameOpt.textContent = uiStr('p2WeaponSame', this.lang);
                p2SelectEl.appendChild(sameOpt);
                WEAPON_KEYS.forEach(k => {
                    const opt = document.createElement('option');
                    opt.value = k;
                    opt.textContent = localizeWeaponName(WEAPONS[k], this.lang);
                    p2SelectEl.appendChild(opt);
                });
            }
            const curP2 = this.menuDraft.p2WeaponMode || 'SAME';
            p2SelectEl.value = (curP2 === 'SAME' || WEAPONS[curP2]) ? curP2 : 'SAME';
        }
    }

    syncCustomLabControls() {
        const cr = this.menuDraft.customRules || DEFAULT_CUSTOM_RULES;
        const gravSlider = $('customGravSlider');
        const gravVal = $('customGravVal');
        const speedSlider = $('customSpeedSlider');
        const speedVal = $('customSpeedVal');
        const bounceSel = $('customBounceSelect');
        const shieldBtn = $('btnCustomShield');
        const shieldVal = $('customShieldVal');
        const gScale = Number.isFinite(Number(cr.gravityScale)) ? Number(cr.gravityScale) : 1;
        const sScale = Number.isFinite(Number(cr.bulletSpeedScale)) ? Number(cr.bulletSpeedScale) : 1;
        const eBounces = Math.max(0, Math.min(3, Math.round(Number(cr.extraBounces) || 0)));
        const sShield = Boolean(cr.startShield);

        if (gravSlider) gravSlider.value = String(Math.round(gScale * 100));
        if (gravVal) gravVal.textContent = `${gScale.toFixed(2)}x`;
        if (speedSlider) speedSlider.value = String(Math.round(sScale * 100));
        if (speedVal) speedVal.textContent = `${sScale.toFixed(2)}x`;
        if (bounceSel) bounceSel.value = String(eBounces);
        if (shieldBtn) shieldBtn.classList.toggle('active', sShield);
        if (shieldVal) shieldVal.textContent = uiStr(sShield ? 'onLabel' : 'offLabel', this.lang);

        const labSummary = $('customLabSummary');
        if (labSummary) {
            let activeCount = 0;
            if (Math.abs(gScale - 1) > 0.005) activeCount++;
            if (Math.abs(sScale - 1) > 0.005) activeCount++;
            if (eBounces > 0) activeCount++;
            if (sShield) activeCount++;
            const baseText = uiStr('customLabSummary', this.lang);
            labSummary.textContent = activeCount > 0
                ? `${baseText} • ${activeCount} ${uiStr('customLabActiveWord', this.lang)}`
                : baseText;
        }
    }

    applyModeBlockState(mode) {
        const menuRulesGroup = $('menuRulesGroup');
        const ruleBlock = $('ruleBlock');
        const aiBlock = $('aiDiffBlock');
        const mutatorBlock = $('mutatorBlock');
        const weaponBlock = $('weaponBlock');
        const arenaScoreBlock = $('arenaScoreBlock');
        const arenaBlock = $('arenaBlock');
        const scoreBlock = $('scoreBlock');
        const customLabBlock = $('customLabBlock');
        const keyPresetBlock = $('keyPresetBlock');
        const trialsBlock = $('trialsPickerBlock');
        const dailyBlock = $('dailyPickerBlock');
        const bossRushBlock = $('bossRushBlock');
        const tournamentBlock = $('tournamentBlock');
        const p2pBlock = $('p2pRoomBlock');

        const ruleLocked = mode === 'TRIALS' || mode === 'TRAINING' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        if (ruleBlock) ruleBlock.classList.toggle('hidden', ruleLocked);
        if ((mode === 'DAILY' || mode === 'BOSS_RUSH') && this.menuDraft.ruleMode !== 'CARDS') {
            this.menuDraft.ruleMode = 'CARDS';
        }

        const aiLocked = mode !== 'AI';
        if (aiBlock) aiBlock.classList.toggle('hidden', aiLocked);

        const mutLocked = mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        if (mutatorBlock) mutatorBlock.classList.toggle('hidden', mutLocked);

        const weaponLocked = mode === 'ARCADE' || mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        if (weaponBlock) weaponBlock.classList.toggle('hidden', weaponLocked);

        const arenaHidden = mode === 'ARCADE' || mode === 'SURVIVAL' || mode === 'TRIALS' || mode === 'DAILY' || mode === 'BOSS_RUSH';
        const scoreHidden = arenaHidden || mode === 'TRAINING';
        const arenaScoreHidden = arenaHidden && scoreHidden;
        if (arenaBlock) arenaBlock.classList.toggle('hidden', arenaHidden);
        if (scoreBlock) scoreBlock.classList.toggle('hidden', scoreHidden);
        if (arenaScoreBlock) arenaScoreBlock.classList.toggle('hidden', arenaScoreHidden);

        const customLabHidden = arenaHidden;
        if (customLabBlock) customLabBlock.classList.toggle('hidden', customLabHidden);

        const keyPresetHidden = mode !== 'PVP' && mode !== 'TOURNAMENT';
        if (keyPresetBlock) keyPresetBlock.classList.toggle('hidden', keyPresetHidden);

        if (menuRulesGroup) {
            menuRulesGroup.classList.toggle('hidden', ruleLocked && aiLocked && mutLocked && weaponLocked && arenaScoreHidden);
        }

        this.updateMenuSummary();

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
        const arcadeBlock = $('arcadePreviewBlock');
        if (arcadeBlock) {
            arcadeBlock.classList.toggle('hidden', mode !== 'ARCADE');
            if (mode === 'ARCADE') this.renderArcadePreview();
        }
        const mutDesc = $('mutatorDescNote');
        if (mutDesc) {
            const mutObj = localizeMutator(MUTATORS[this.menuDraft.mutator] || MUTATORS.NONE, this.lang);
            mutDesc.textContent = mutObj.desc;
        }
        const arenaDescEl = $('arenaDescNote');
        if (arenaDescEl) {
            this.renderArenaMiniNote(arenaDescEl, this.menuDraft.arena);
        }
        if (tournamentBlock) {
            tournamentBlock.classList.toggle('hidden', mode !== 'TOURNAMENT');
            if (mode === 'TOURNAMENT') this.renderTournamentBracketPreview();
        }
        if (p2pBlock) {
            p2pBlock.classList.toggle('hidden', mode !== 'P2P');
            if (mode === 'P2P') {
                const input = $('p2pRoomCodeInput');
                if (input && !input.value.trim()) {
                    input.value = generateRoomCode();
                }
            } else {
                $('p2pQrWrap')?.classList.add('hidden');
            }
        }
    }

    renderPresetsRow() {
        const grid = $('presetsGrid');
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
                if (preset.patch.customRules) {
                    this.menuDraft.customRules = { ...DEFAULT_CUSTOM_RULES, ...preset.patch.customRules };
                }
                this.syncMenuControls();
            });
            return btn;
        });
        grid.replaceChildren(...nodes);
    }

    renderDailyPreview() {
        const meta = $('dailyMetaLine');
        const targetsEl = $('dailyMedalTargetsLine');
        const calStrip = $('dailyCalendarStrip');
        const list = $('dailyStagePreview');
        if (!meta || !list) return;
        const todayKey = getLocalDateKey();
        if (todayKey && todayKey !== this.sim.dailyDateKey && this.sim.gameState !== 'PLAYING') {
            this.sim.dailyDateKey = todayKey;
            this.sim.dailyStages = buildDailyChallengeStages(todayKey);
        }
        const cs = this.sim.careerStats || {};
        const bestSec = cs.dailyBestMs > 0 ? `${(cs.dailyBestMs / 1000).toFixed(1)}s` : '--';
        if (this.lang === 'en') {
            meta.textContent = `SEED: ${this.sim.dailyDateKey} • CLEARS: ${cs.dailyClears || 0} • STREAK: ${cs.dailyStreak || 0}d • BEST: ${bestSec}`;
        } else {
            meta.textContent = `TOHUM: ${this.sim.dailyDateKey} • BİTİRME: ${cs.dailyClears || 0} • SERİ: ${cs.dailyStreak || 0} GÜN • REKOR: ${bestSec}`;
        }
        const targets = computeDailyMedalTargets(this.sim.dailyStages);
        if (targetsEl) {
            const gS = Math.round(targets.goldMs / 1000);
            const sS = Math.round(targets.silverMs / 1000);
            const bS = Math.round(targets.bronzeMs / 1000);
            targetsEl.textContent = `🥇 ${uiStr('dailyMedalGold', this.lang)} <= ${gS}s • 🥈 ${uiStr('dailyMedalSilver', this.lang)} <= ${sS}s • 🥉 ${uiStr('dailyMedalBronze', this.lang)} <= ${bS}s`;
        }
        if (calStrip) {
            const days = getRecentDateKeys(7);
            const log = cs.dailyLog || {};
            const cells = days.map((dk) => {
                const entry = log[dk];
                const medal = entry?.medal || 'NONE';
                const isToday = dk === todayKey;
                const cls = 'daily-cal-cell'
                    + (isToday ? ' today' : '')
                    + (medal === 'GOLD' ? ' gold' : (medal === 'SILVER' ? ' silver' : (medal === 'BRONZE' ? ' bronze' : '')));
                const cell = mk('div', cls);
                cell.dataset.dateKey = dk;
                mk('span', '', dk.slice(5), cell);
                const icon = medal === 'GOLD' ? '★' : (medal === 'SILVER' ? '◆' : (medal === 'BRONZE' ? '●' : (isToday ? '•' : '–')));
                mk('span', 'daily-cal-medal', icon, cell);
                if (entry?.bestMs > 0) {
                    cell.title = `${dk}: ${(entry.bestMs / 1000).toFixed(1)}s (${medal})`;
                }
                return cell;
            });
            calStrip.replaceChildren(...cells);
        }

        const chips = (this.sim.dailyStages || []).map(st => {
            const box = document.createElement('div');
            box.className = 'daily-stage-chip';
            const t = document.createElement('div');
            t.className = 'daily-stage-title';
            t.textContent = this.lang === 'en' ? st.titleEn : st.title;
            const s = document.createElement('div');
            s.className = 'daily-stage-sub';
            const arenaLoc = localizeArena(ARENAS[st.arena] || { id: st.arena, label: st.arena }, this.lang).label;
            const mutLoc = localizeMutator(MUTATORS[st.mutator] || { id: st.mutator, label: st.mutator }, this.lang).label;
            const wpnLoc = this.formatWeaponRuleLabel(st.weaponMode);
            s.textContent = `${arenaLoc} • ${mutLoc} • ${wpnLoc}`;
            box.append(t, s);
            return box;
        });
        list.replaceChildren(...chips);
    }

    renderArcadePreview() {
        const meta = $('arcadeBestMeta');
        const list = $('arcadeStagePreview');
        if (!list) return;
        const st = this.sim.careerStats || {};
        if (meta) {
            meta.textContent = this.lang === 'en'
                ? `CLEARS: ${st.arcadeClears || 0} • BEST STAGE: ${st.arcadeBestStage || 0}/${ARCADE_STAGES.length}`
                : `KUPA: ${st.arcadeClears || 0} • EN YÜKSEK AŞAMA: ${st.arcadeBestStage || 0}/${ARCADE_STAGES.length}`;
        }
        const nodes = ARCADE_STAGES.map(raw => {
            const loc = localizeArcadeStage(raw, this.lang);
            const box = document.createElement('div');
            box.className = 'daily-stage-chip';
            const t = document.createElement('div');
            t.className = 'daily-stage-title';
            t.textContent = loc.title;
            const s = document.createElement('div');
            s.className = 'daily-stage-sub';
            const arenaLoc = localizeArena(ARENAS[raw.arena] || { id: raw.arena, label: raw.arena }, this.lang).label;
            const wpnLoc = this.formatWeaponRuleLabel(raw.weaponMode);
            s.textContent = `${arenaLoc} • ${wpnLoc}${raw.isBoss ? ' • BOSS' : ''}`;
            box.append(t, s);
            return box;
        });
        list.replaceChildren(...nodes);
    }

    renderArenaMiniNote(container, arenaId) {
        const rawArena = ARENAS[arenaId] || ARENAS.CYBER;
        const loc = localizeArena(rawArena, this.lang);
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', `0 0 ${WORLD_W} ${WORLD_H}`);
        svg.setAttribute('class', 'arena-mini-svg');
        svg.setAttribute('aria-hidden', 'true');

        const mkSvg = (tag, attrs) => {
            const el = document.createElementNS(svgNS, tag);
            Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
            return el;
        };

        svg.appendChild(mkSvg('rect', {
            x: ARENA_LEFT, y: ARENA_TOP, width: ARENA_RIGHT - ARENA_LEFT, height: ARENA_BOTTOM - ARENA_TOP,
            rx: 12, fill: 'rgba(15, 23, 42, 0.85)', stroke: 'rgba(56, 189, 248, 0.45)', 'stroke-width': 10
        }));

        const zones = createArenaZones(arenaId);
        zones.forEach(z => {
            if (z.kind === 'GRAV_WELL') {
                svg.appendChild(mkSvg('circle', {
                    cx: z.cx, cy: z.cy, r: z.radius,
                    fill: 'rgba(168, 85, 247, 0.28)', stroke: '#c084fc', 'stroke-width': 8, 'stroke-dasharray': '16 12'
                }));
            } else if (z.kind === 'CHRONO_FIELD') {
                svg.appendChild(mkSvg('circle', {
                    cx: z.cx, cy: z.cy, r: z.radius,
                    fill: 'rgba(129, 140, 248, 0.28)', stroke: '#818cf8', 'stroke-width': 8, 'stroke-dasharray': '14 10'
                }));
                svg.appendChild(mkSvg('line', {
                    x1: z.cx, y1: z.cy, x2: z.cx, y2: z.cy - z.radius * 0.6,
                    stroke: '#fbbf24', 'stroke-width': 8, 'stroke-linecap': 'round'
                }));
                svg.appendChild(mkSvg('line', {
                    x1: z.cx, y1: z.cy, x2: z.cx + z.radius * 0.45, y2: z.cy + z.radius * 0.2,
                    stroke: '#c7d2fe', 'stroke-width': 7, 'stroke-linecap': 'round'
                }));
            } else if (z.kind === 'SPEED_GATE') {
                svg.appendChild(mkSvg('rect', {
                    x: z.x, y: z.y, width: z.w, height: z.h, rx: 14,
                    fill: 'rgba(16, 185, 129, 0.28)', stroke: '#34d399', 'stroke-width': 8, 'stroke-dasharray': '18 10'
                }));
            } else {
                svg.appendChild(mkSvg('rect', {
                    x: z.x, y: z.y, width: z.w, height: z.h, rx: 10,
                    fill: z.kind === 'HEAT_VENT' ? 'rgba(249, 115, 22, 0.30)' : 'rgba(34, 211, 238, 0.26)',
                    stroke: z.color || '#22d3ee', 'stroke-width': 6
                }));
            }
        });

        const obsList = createArenaLayout(arenaId);
        obsList.forEach(o => {
            if (o.type === 'PORTAL') {
                svg.appendChild(mkSvg('circle', {
                    cx: o.x + o.w / 2, cy: o.y + o.h / 2, r: Math.max(22, o.w * 0.52),
                    fill: 'rgba(192, 132, 252, 0.25)', stroke: o.color || '#c084fc', 'stroke-width': 9
                }));
            } else if (o.type === 'PRISM') {
                const pcx = o.x + o.w / 2;
                const pcy = o.y + o.h / 2;
                const pr = o.w * 0.62;
                svg.appendChild(mkSvg('polygon', {
                    points: `${pcx},${pcy - pr} ${pcx + pr},${pcy} ${pcx},${pcy + pr} ${pcx - pr},${pcy}`,
                    fill: 'rgba(16, 185, 129, 0.45)', stroke: '#6ee7b7', 'stroke-width': 9
                }));
            } else if (o.type === 'MIRROR') {
                const mcx = o.x + o.w / 2;
                const mcy = o.y + o.h / 2;
                const mr = o.w * 0.46;
                const sgn = o.mirrorSlope >= 0 ? 1 : -1;
                svg.appendChild(mkSvg('rect', {
                    x: o.x, y: o.y, width: o.w, height: o.h, rx: 10,
                    fill: 'rgba(15, 23, 42, 0.72)', stroke: 'rgba(56, 189, 248, 0.5)', 'stroke-width': 5
                }));
                svg.appendChild(mkSvg('line', {
                    x1: mcx - mr, y1: mcy - mr * sgn,
                    x2: mcx + mr, y2: mcy + mr * sgn,
                    stroke: '#e0f2fe', 'stroke-width': 13, 'stroke-linecap': 'round'
                }));
                svg.appendChild(mkSvg('line', {
                    x1: mcx - mr * 0.85, y1: mcy - mr * 0.85 * sgn,
                    x2: mcx + mr * 0.85, y2: mcy + mr * 0.85 * sgn,
                    stroke: o.color || '#38bdf8', 'stroke-width': 5, 'stroke-linecap': 'round'
                }));
            } else if (o.type === 'BARREL') {
                svg.appendChild(mkSvg('rect', {
                    x: o.x, y: o.y, width: o.w, height: o.h, rx: 10,
                    fill: '#ef4444', stroke: '#fca5a5', 'stroke-width': 6
                }));
            } else if (o.type === 'CAPACITOR') {
                svg.appendChild(mkSvg('rect', {
                    x: o.x, y: o.y, width: o.w, height: o.h, rx: 10,
                    fill: '#22d3ee', stroke: '#e0f2fe', 'stroke-width': 6
                }));
            } else {
                svg.appendChild(mkSvg('rect', {
                    x: o.x, y: o.y, width: o.w, height: o.h, rx: 10,
                    fill: o.type === 'CRATE' ? '#f59e0b' : '#475569',
                    stroke: o.color || '#38bdf8', 'stroke-width': 6
                }));
            }
        });

        const body = document.createElement('div');
        body.className = 'arena-desc-body';
        const t = document.createElement('div');
        t.className = 'arena-desc-title';
        t.textContent = loc.label;
        const d = document.createElement('div');
        d.className = 'arena-desc-text';
        d.textContent = loc.desc;
        body.append(t, d);

        container.replaceChildren(svg, body);
    }

    renderBossRushPreview() {
        const grid = $('bossRushPreview');
        if (!grid) return;
        const nodes = BOSS_RUSH_STAGES.map(st => {
            const box = document.createElement('div');
            box.className = 'boss-rush-card';
            const t = document.createElement('div');
            t.className = 'boss-rush-title';
            t.textContent = this.lang === 'en' ? st.titleEn : st.title;
            const s = document.createElement('div');
            s.className = 'boss-rush-sub';
            const arenaLoc = localizeArena(ARENAS[st.arena] || { id: st.arena, label: st.arena }, this.lang).label;
            const wpnLoc = this.formatWeaponRuleLabel(st.weaponMode);
            s.textContent = `${arenaLoc} • ${wpnLoc} • ${uiStr('targetWord', this.lang)}: ${st.winScore}`;
            box.append(t, s);
            return box;
        });
        grid.replaceChildren(...nodes);

        const heatGrid = $('bossHeatGrid');
        const heatTitle = $('bossHeatSectionLabel');
        if (heatTitle) {
            const lvl = this.bossRushHeatMods.length;
            const bestH = this.sim.careerStats?.bossRushBestHeat || 0;
            const suffix = this.lang === 'en'
                ? ` (${lvl}/4 • Best: ${bestH}/4)`
                : ` (${lvl}/4 • Rekor: ${bestH}/4)`;
            heatTitle.textContent = `${uiStr('bossHeatSectionLabel', this.lang)}${suffix}`;
        }
        if (heatGrid) {
            const heatBtns = Object.values(BOSS_RUSH_HEAT_MODS).map((rawMod) => {
                const loc = localizeHeatMod(rawMod, this.lang);
                const active = this.bossRushHeatMods.includes(rawMod.id);
                const btn = mk('button', 'heat-pill' + (active ? ' selected' : ''));
                btn.type = 'button';
                btn.dataset.heatId = rawMod.id;
                btn.setAttribute('aria-pressed', String(active));
                mk('span', 'heat-pill-title', `${active ? '🔥 ' : ''}${loc.label}`, btn);
                mk('span', 'heat-pill-desc', loc.desc, btn);
                btn.addEventListener('click', () => {
                    if (this.bossRushHeatMods.includes(rawMod.id)) {
                        this.bossRushHeatMods = this.bossRushHeatMods.filter(x => x !== rawMod.id);
                    } else {
                        this.bossRushHeatMods = [...this.bossRushHeatMods, rawMod.id];
                    }
                    this.sim.bossRushHeatMods = [...this.bossRushHeatMods];
                    this.renderBossRushPreview();
                    this.updateMenuSummary();
                });
                return btn;
            });
            heatGrid.replaceChildren(...heatBtns);
        }
    }

    renderControlPresets() {
        const container = $('keyPresetSelect');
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
        const p1Pill = $('p1KeyPill');
        const p2Pill = $('p2KeyPill');
        const guideL = $('p2GuideLeftSub');
        const guideR = $('p2GuideRightSub');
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
        const badge = $('keyTestBadge');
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
        const guide = $('p2SplitGuide');
        if (!guide || !this.sim.isLocalTwoPlayerMode()) return;
        guide.style.animation = 'none';
        guide.classList.remove('hidden');
        void guide.offsetWidth;
        guide.style.animation = '';
        if (this.splitGuideTimer) clearTimeout(this.splitGuideTimer);
        this.splitGuideTimer = setTimeout(() => {
            guide.classList.add('hidden');
            this.splitGuideTimer = null;
        }, 1850);
    }

    renderBracketTree(container, bracket) {
        if (!container || !bracket || !Array.isArray(bracket.rounds)) return;
        const active = getCurrentTournamentMatch(bracket);
        const totalRounds = bracket.rounds.length;
        const tbdText = 'TBD';

        const cols = bracket.rounds.map((roundMatches, rIdx) => {
            const col = document.createElement('div');
            col.className = 'tournament-round-col';

            const heading = document.createElement('div');
            heading.className = 'tournament-round-title';
            heading.textContent = getTournamentRoundLabel(rIdx, totalRounds, this.lang);
            col.appendChild(heading);

            roundMatches.forEach((m, mIdx) => {
                const isActive = Boolean(active && active.roundIndex === rIdx && active.matchIndex === mIdx);
                const isDone = Boolean(m.winnerSide);
                const card = document.createElement('div');
                card.className = 'tournament-match-card' + (isActive ? ' active' : '') + (isDone ? ' done' : '');

                const makeSlot = (name, score, won, isBot) => {
                    const row = document.createElement('div');
                    row.className = 'tournament-slot' + (won ? ' winner' : '') + (!name ? ' tbd' : '');
                    const nEl = document.createElement('span');
                    nEl.textContent = name ? (isBot ? `🤖 ${name}` : name) : tbdText;
                    const sEl = document.createElement('span');
                    sEl.textContent = score !== null && score !== undefined ? String(score) : '-';
                    row.append(nEl, sEl);
                    return row;
                };

                card.append(
                    makeSlot(m.blueName, m.blueScore, m.winnerSide === 'blue', m.blueIsBot),
                    makeSlot(m.redName, m.redScore, m.winnerSide === 'red', m.redIsBot)
                );
                if (m.simulated) {
                    mk('span', 'tournament-cpu-tag', uiStr('tournamentCpuSimTag', this.lang), card);
                }
                col.appendChild(card);
            });

            return col;
        });

        container.replaceChildren(...cols);
    }

    renderTournamentBracketPreview() {
        const formatWrap = $('tournamentFormatSelect');
        if (formatWrap) {
            formatWrap.querySelectorAll('.seg-btn').forEach(btn => {
                const v = btn.dataset.val;
                const sel = v === this.tournamentCupFormat;
                btn.classList.toggle('selected', sel);
                btn.setAttribute('aria-pressed', String(sel));
                const k = v === 'SOLO_CUP' ? 'tournamentFormatSolo' : (v === 'MIXED' ? 'tournamentFormatMixed' : 'tournamentFormatCouch');
                btn.textContent = uiStr(k, this.lang);
            });
        }
        const sizeWrap = $('tournamentSizeSelect');
        if (sizeWrap) {
            sizeWrap.querySelectorAll('.seg-btn').forEach(btn => {
                btn.classList.toggle('selected', Number(btn.dataset.val) === this.tournamentSize);
            });
        }
        const input = $('tournamentPlayersInput');
        if (input && input.value !== this.tournamentPlayersRaw && document.activeElement !== input) {
            input.value = this.tournamentPlayersRaw;
        }
        const preview = $('tournamentPreviewBracket');
        if (!preview) return;
        const bracket = createTournamentBracket(this.tournamentPlayersRaw, this.tournamentSize, this.lang, {
            cupFormat: this.tournamentCupFormat
        });
        this.renderBracketTree(preview, bracket);
    }

    renderTrialsPicker() {
        const grid = $('trialsStageGrid');
        const descNote = $('trialsDescNote');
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
        const banner = $('p2pDisconnectBanner');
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
        const el = $('p2pStatusLine');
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
        const note = $('p2pRematchNote');
        const playBtn = $('btnPlayAgain');
        const randBtn = $('btnRandomRematch');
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
        const gpNote = $('gamepadStatusNote');
        if (gpNote) {
            gpNote.textContent = padCount > 0
                ? `${uiStr('gamepadConnectedPrefix', this.lang)}${padCount}`
                : uiStr('gamepadNote', this.lang);
        }
    }

    updateMenuDirtyNote() {
        const show = this.isMatchInProgress() && this.isMenuDraftDirty();
        $('menuDirtyNote').style.display = show ? 'block' : 'none';
    }

    syncMenuControls() {
        Object.keys(MENU_CONTROL_KEYS).forEach(containerId => {
            const key = MENU_CONTROL_KEYS[containerId];
            const el = document.getElementById(containerId);
            if (!el) return;
            el.querySelectorAll('.seg-btn').forEach(btn => {
                const isSelected = btn.dataset.val === String(this.menuDraft[key]);
                btn.classList.toggle('selected', isSelected);
                btn.setAttribute('aria-pressed', String(isSelected));
            });
        });
        this.applyModeBlockState(this.menuDraft.mode);
        this.updateMenuDirtyNote();
        this.updateGamepadStatusNote();
    }

    commitMenuDraft() {
        Object.assign(this.sim.config, this.menuDraft, {
            p2WeaponMode: this.menuDraft.p2WeaponMode || 'SAME',
            customRules: { ...DEFAULT_CUSTOM_RULES, ...(this.menuDraft.customRules || {}) }
        });
        this.persistentState.config = {
            ...this.sim.config,
            customRules: { ...this.sim.config.customRules }
        };
        this.onSaveState();
    }

    hideRoundBanner() {
        if (this.bannerTimer) {
            clearTimeout(this.bannerTimer);
            this.bannerTimer = null;
        }
        $('roundBanner').classList.remove('visible');
    }

    openPauseMenu() {
        this.hideSynergyPopover();
        this.clearFocusedControl();
        this.hideRoundBanner();
        if (this.sim.gameState === 'GAMEOVER') {
            $('gameOverModal').classList.add('hidden');
            this.sim.stateBeforeMenu = 'GAMEOVER';
        } else if (this.sim.gameState === 'CARD_DRAFT') {
            $('cardDraftModal').classList.add('hidden');
            this.sim.stateBeforeMenu = 'CARD_DRAFT';
        } else if (this.sim.gameState !== 'MENU') {
            this.sim.stateBeforeMenu = this.sim.gameState;
        }
        this.sim.gameState = 'MENU';
        this.menuDraft = {
            ...this.sim.config,
            p2WeaponMode: this.sim.config.p2WeaponMode || 'SAME',
            customRules: { ...DEFAULT_CUSTOM_RULES, ...(this.sim.config.customRules || {}) }
        };
        this.selectedTrialIndex = this.sim.trialIndex || 0;
        this.syncMenuControls();
        this.renderControlPresets();
        this.renderTrainingToolbar();
        this.renderWorkshop();
        this.syncP2pDisconnectBanner();
        this.syncOnboardingStrip();
        $('menuShareNote')?.classList.add('hidden');
        $('menuModal').classList.remove('hidden');
        try { $('btnStartMatch')?.focus({ preventScroll: true }); } catch (_) { /* noop */ }
        this.onMenuToggle?.(true);
    }

    closePauseMenu() {
        this.hideSynergyPopover();
        $('menuModal').classList.add('hidden');
        this.clearFocusedControl();
        try {
            if (this.isMatchInProgress()) {
                const dirtyDraft = this.isMenuDraftDirty();
                this.sim.gameState = this.sim.stateBeforeMenu;
                this.renderTrainingToolbar();
                if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
                    this.openCardDraftModal(this.sim.pendingCardDraft);
                } else {
                    this.focusCanvas();
                    if (dirtyDraft && this.sim.gameState !== 'GAMEOVER') {
                        this.showRoundBanner(uiStr('menuDirtyResumeNote', this.lang), '', '#fbbf24', 1800);
                    }
                }
                this.syncP2pDisconnectBanner();
                this.syncOnboardingStrip();
                return;
            }
            if (this.sim.stateBeforeMenu === 'GAMEOVER') {
                this.sim.gameState = 'GAMEOVER';
                $('gameOverModal')?.classList.remove('hidden');
                this.renderTrainingToolbar();
                this.syncP2pDisconnectBanner();
                this.syncOnboardingStrip();
                return;
            }
            if (this.sim.stateBeforeMenu === 'READY' && !this.isMenuDraftDirty()) {
                this.sim.gameState = 'READY';
                this.renderTrainingToolbar();
                this.focusCanvas();
                this.syncP2pDisconnectBanner();
                this.syncOnboardingStrip();
                return;
            }
            if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
                this.p2p.close();
                this.p2pWasConnected = false;
            }
            this.commitMenuDraft();
            const tourInput = $('tournamentPlayersInput');
            if (tourInput) this.tournamentPlayersRaw = tourInput.value;
            this.sim.restartMatch(false, {
                matchSeed: null,
                bossRushHeatMods: [...this.bossRushHeatMods],
                keepTrialStage: this.sim.config.mode === 'TRIALS',
                trialIndex: this.selectedTrialIndex,
                tournamentSize: this.tournamentSize,
                tournamentPlayersRaw: this.tournamentPlayersRaw,
                tournamentCupFormat: this.tournamentCupFormat
            });
            this.processEvents(this.sim.consumeEvents());
            this.focusCanvas();
            this.syncP2pDisconnectBanner();
            this.syncOnboardingStrip();
        } finally {
            this.onMenuToggle?.(false);
        }
    }

    switchMenuTab(tab) {
        this.hideSynergyPopover();
        const isMatch = tab === 'MATCH';
        const matchBtn = $('tabBtnMatch');
        const wsBtn = $('tabBtnWorkshop');
        matchBtn.classList.toggle('active', isMatch);
        wsBtn.classList.toggle('active', !isMatch);
        matchBtn.setAttribute('aria-selected', String(isMatch));
        wsBtn.setAttribute('aria-selected', String(!isMatch));
        $('tabPanelMatch').classList.toggle('hidden', !isMatch);
        $('tabPanelWorkshop').classList.toggle('hidden', isMatch);
        if (!isMatch) this.renderWorkshop();
    }

    syncAudioButtons() {
        const sfxBtn = $('btnSfx');
        const musicBtn = $('btnMusic');
        sfxBtn.classList.toggle('active', this.audio.sfxEnabled);
        sfxBtn.setAttribute('aria-pressed', String(Boolean(this.audio.sfxEnabled)));
        $('sfxLabel').textContent = uiStr(this.audio.sfxEnabled ? 'sfxOn' : 'sfxOff', this.lang);
        musicBtn.classList.toggle('active', this.audio.musicEnabled);
        musicBtn.setAttribute('aria-pressed', String(Boolean(this.audio.musicEnabled)));
        $('musicLabel').textContent = uiStr(this.audio.musicEnabled ? 'musicOn' : 'musicOff', this.lang);

        const sfxPct = Math.round((this.audio.sfxVolume ?? 0.85) * 100);
        const musPct = Math.round((this.audio.musicVolume ?? 0.70) * 100);
        const sfxSlider = $('sfxVolumeSlider');
        const musSlider = $('musicVolumeSlider');
        const sfxVal = $('sfxVolumeVal');
        const musVal = $('musicVolumeVal');
        if (sfxSlider) sfxSlider.value = String(sfxPct);
        if (musSlider) musSlider.value = String(musPct);
        const pctFmt = (pct) => (this.lang === 'en' ? `${pct}%` : `%${pct}`);
        if (sfxVal) sfxVal.textContent = pctFmt(sfxPct);
        if (musVal) musVal.textContent = pctFmt(musPct);
    }

    syncGfxModeButton(userInitiated = false) {
        const btn = $('btnGfxMode');
        const label = $('gfxModeLabel');
        const mode = ['ULTRA', 'CRT', 'CLEAN'].includes(this.persistentState.gfxMode) ? this.persistentState.gfxMode : 'ULTRA';
        this.renderer.setGfxMode(mode, userInitiated);
        const glActive = Boolean(this.renderer.postProcessor && this.renderer.postProcessor.isActive());
        const crtCssFallback = mode === 'CRT' && !glActive;
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('crt-fallback', crtCssFallback);
        }
        if (btn) {
            btn.classList.toggle('active', mode !== 'CLEAN');
            btn.setAttribute('aria-pressed', String(mode !== 'CLEAN'));
            btn.dataset.crtFallback = String(crtCssFallback);
            btn.title = crtCssFallback ? (this.lang === 'en' ? 'CSS CRT scanlines active (WebGL inactive)' : 'CSS CRT tarama çizgileri aktif (WebGL pasif)') : '';
        }
        if (label) {
            const key = mode === 'CRT' ? 'gfxCrt' : (mode === 'CLEAN' ? 'gfxClean' : 'gfxUltra');
            label.textContent = uiStr(key, this.lang);
        }
    }

    syncReduceMotionButton() {
        const btn = $('btnReduceMotion');
        const label = $('reduceMotionLabel');
        const active = Boolean(this.persistentState.reduceMotion);
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
        label.textContent = uiStr(active ? 'onLabel' : 'offLabel', this.lang);
        const liveBadge = $('liveStageBadge');
        if (liveBadge) {
            liveBadge.textContent = uiStr(active ? 'staticStageBadge' : 'liveStageBadge', this.lang);
        }
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('reduce-motion', active);
        }
        this.renderer.setAccessibility(active, this.persistentState.colorblindMode);
        this.refreshSynergyPopover();
    }

    syncColorblindButton() {
        const btn = $('btnColorblind');
        const label = $('colorblindLabel');
        const active = Boolean(this.persistentState.colorblindMode);
        if (btn) {
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        }
        if (label) label.textContent = uiStr(active ? 'onLabel' : 'offLabel', this.lang);
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('colorblind-mode', active);
        }
        this.renderer.setAccessibility(this.persistentState.reduceMotion, active);
        this.refreshSynergyPopover();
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
            const isSel = btn.dataset.lang === this.lang;
            btn.classList.toggle('selected', isSel);
            btn.setAttribute('aria-pressed', String(isSel));
        });

        for (const [id, key] of LANG_BINDS) {
            const el = $(id);
            if (el) el.textContent = uiStr(key, this.lang);
        }
        this.updateMenuSummary();
        const isEn = this.lang === 'en';
        const inlineTrEn = [
            ['careerStatsTitleLabel', 'Career Summary & Records', 'Kariyer Özeti & Rekorlar'],
            ['cardsCodexTitleLabel', `Overdrive Cards (${OVERDRIVE_CARDS.length} Cards — Hover/Tap Preview)`, `Overdrive Kartları (${OVERDRIVE_CARDS.length} Kart — Üzerine Gel/Dokun Önizle)`],
            ['wsJumpCosmetics', uiStr('workshopNavCosmetics', this.lang), uiStr('workshopNavCosmetics', this.lang)],
            ['wsJumpProgress', uiStr('workshopNavProgress', this.lang), uiStr('workshopNavProgress', this.lang)],
            ['wsJumpCodex', uiStr('workshopNavCodex', this.lang), uiStr('workshopNavCodex', this.lang)],
            ['arcadePreviewTitleLabel', 'Arcade Cup Route (5 Stages)', 'Arcade Kupa Rotası (5 Aşama)'],
            ['statShotsLabel', 'Shots Fired', 'Ateşlenen Mermi'],
            ['statParriesLabel', 'Bullet Parries', 'Mermi Çarpışması (Parry)'],
            ['statNearMissLabel', 'Close Escapes', 'Kıl Payı Kaçış'],
            ['statCratesLabel', 'Crates Collected', 'Toplanan İkmal']
        ];
        for (const [id, enTxt, trTxt] of inlineTrEn) {
            const el = $(id);
            if (el) el.textContent = isEn ? enTxt : trTxt;
        }
        const tourInput = $('tournamentPlayersInput');
        if (tourInput) {
            tourInput.placeholder = uiStr('tournamentPlayersPlaceholder', this.lang);
            tourInput.setAttribute('aria-label', isEn ? 'Tournament player names' : 'Turnuva oyuncu isimleri');
        }
        const ariaMap = [
            ['trainingArenaSelect', isEn ? 'Training arena' : 'Poligon arenası'],
            ['trainingMutatorSelect', isEn ? 'Training mutator' : 'Poligon mutatorü'],
            ['trainingCardSelect', isEn ? 'Select test card' : 'Test kartı seç'],
            ['trainingDummyWeaponSelect', isEn ? 'Dummy bot weapon' : 'Bot silahı'],
            ['p2pRoomCodeInput', isEn ? 'P2P room code' : 'P2P oda kodu'],
            ['p2pWsUrlInput', isEn ? 'WebSocket relay URL' : 'WebSocket relay adresi'],
            ['p2pSignalText', isEn ? 'WebRTC offer or answer code' : 'WebRTC teklif veya yanıt kodu'],
            ['btnCloseSynPop', isEn ? 'Close preview' : 'Önizlemeyi kapat'],
            ['replayControls', isEn ? 'Killcam replay controls' : 'Killcam oynatma kontrolleri']
        ];
        for (const [id, labelTxt] of ariaMap) {
            const el = $(id);
            if (el) el.setAttribute('aria-label', labelTxt);
        }
        const roomIn = $('p2pRoomCodeInput');
        if (roomIn) roomIn.placeholder = isEn ? 'ROOM CODE (e.g. A7K9)' : 'ODA KODU (Örn: A7K9)';
        const sigTa = $('p2pSignalText');
        if (sigTa) sigTa.placeholder = isEn ? 'Paste or copy PW1:... offer/answer code here...' : 'PW1:... teklif/yanıt kodunu buraya kopyala veya yapıştır...';
        const wsIn = $('p2pWsUrlInput');
        if (wsIn) wsIn.placeholder = isEn ? 'ws://localhost:8787 (Optional LAN Relay)' : 'ws://localhost:8787 (Opsiyonel LAN Relay)';
        const hostPausePill = $('p2pHostPausePill');
        if (hostPausePill && !hostPausePill.classList.contains('hidden')) {
            hostPausePill.textContent = uiStr('hostPausedBanner', this.lang);
        }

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
        localizeSegGroup('tournamentSizeSelect', (v, tr, l) => l === 'en' ? `${v} PLAYERS` : `${v} OYUNCU`);
        const clipLastBtn = $('btnReplayClipLast');
        if (clipLastBtn) clipLastBtn.textContent = uiStr('lastKillBtn', this.lang);
        const clipBestBtn = $('btnReplayClipBest');
        if (clipBestBtn) clipBestBtn.textContent = uiStr('playOfMatchBtn', this.lang);

        this.renderPresetsRow();
        this.renderControlPresets();
        this.syncControlPresetHints();
        this.updateKeyTestStatus(this.lastKeyTestState);
        this.renderTrialsPicker();
        this.renderDailyPreview();
        this.renderBossRushPreview();
        this.renderArcadePreview();
        const mutDescEl = $('mutatorDescNote');
        if (mutDescEl) {
            mutDescEl.textContent = localizeMutator(MUTATORS[this.menuDraft.mutator] || MUTATORS.NONE, this.lang).desc;
        }
        const arenaDescEl = $('arenaDescNote');
        if (arenaDescEl) {
            this.renderArenaMiniNote(arenaDescEl, this.menuDraft.arena);
        }
        this.renderTournamentBracketPreview();
        this.updateGamepadStatusNote();
        this.syncAudioButtons();
        this.syncGfxModeButton();
        this.syncReduceMotionButton();
        this.syncColorblindButton();
        this.renderWorkshop();
        this.refreshP2pQrIfOpen();
        this.renderTrainingToolbar(true);
        this.updateHudLabels();
        this.syncP2pDisconnectBanner();
        this.syncOnboardingStrip();
        this.updateTrainingTelemetry();
        if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
            this.openCardDraftModal(this.sim.pendingCardDraft);
        }
        if (this.sim.gameState === 'GAMEOVER' && this.sim.lastMatchSummary) {
            this.showGameOverModal(this.sim.lastMatchSummary);
        }
        this.refreshSynergyPopover();
        if (save) this.onSaveState();
    }

    cancelHideSynergyPopover() {
        if (this.synHideTimer) {
            clearTimeout(this.synHideTimer);
            this.synHideTimer = null;
        }
    }

    scheduleHideSynergyPopover(delayMs = 140) {
        this.cancelHideSynergyPopover();
        this.synHideTimer = setTimeout(() => {
            this.synHideTimer = null;
            if (!this.synPopPinned) this.hideSynergyPopover();
        }, delayMs);
    }

    hideSynergyPopover(suppressHoverMs = 0) {
        this.cancelHideSynergyPopover();
        if (suppressHoverMs > 0) {
            this.suppressSynHoverUntil = Date.now() + suppressHoverMs;
        }
        this.synPopPinned = false;
        this.synPopId = null;
        this.synPopAnchor = null;
        this.synPlayer?.stop();
        const pop = $('synergyPopover');
        if (pop) {
            pop.classList.add('hidden');
            pop.setAttribute('aria-hidden', 'true');
        }
        document.querySelectorAll('#synergiesList .synergy-card.active, #cardsCodexGrid .card-codex-item.active').forEach(el => {
            el.classList.remove('active');
        });
    }

    closeSynergyPopover() {
        this.hideSynergyPopover(260);
    }

    setRemotePaused(paused) {
        const pill = $('p2pHostPausePill');
        if (!pill) return;
        const show = Boolean(paused) && this.sim.config.mode === 'P2P';
        pill.classList.toggle('hidden', !show);
        if (show) {
            pill.textContent = uiStr('hostPausedBanner', this.lang);
        }
    }

    positionSynergyPopover(anchorEl) {
        const pop = $('synergyPopover');
        if (!pop || !anchorEl || !anchorEl.isConnected || typeof anchorEl.getBoundingClientRect !== 'function') return;
        const rect = anchorEl.getBoundingClientRect();
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
        const pw = pop.offsetWidth || 254;
        const ph = pop.offsetHeight || 215;

        let left = Math.max(8, Math.min(vw - pw - 8, rect.left + rect.width / 2 - pw / 2));
        let top;
        if (rect.bottom + 8 + ph <= vh - 8) {
            top = rect.bottom + 8;
        } else if (rect.top - 8 - ph >= 8) {
            top = rect.top - 8 - ph;
        } else {
            top = Math.max(8, Math.min(vh - ph - 8, rect.top + rect.height / 2 - ph / 2));
            if (rect.right + 10 + pw <= vw - 8) left = rect.right + 10;
            else if (rect.left - 10 - pw >= 8) left = rect.left - 10 - pw;
        }
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    showSynergyPopover(featureId, anchorEl, context = {}, pinned = false) {
        this.cancelHideSynergyPopover();
        const pop = $('synergyPopover');
        const isOverflow = featureId === 'OVERFLOW_LIST';
        const rawSyn = !isOverflow ? CARD_SYNERGIES.find(s => s.id === featureId) : null;
        const rawCard = (!isOverflow && !rawSyn) ? OVERDRIVE_CARDS.find(c => c.id === featureId) : null;
        if (!pop || (!isOverflow && !rawSyn && !rawCard) || !anchorEl) return;

        const compact = Boolean(context.compact);
        const ownedCards = Array.isArray(context.ownedCards) ? context.ownedCards : [];
        const pendingCardId = context.pendingCardId || null;

        this.synPopId = featureId;
        this.synPopAnchor = anchorEl;
        this.synPopContext = { ...context, ownedCards: [...ownedCards] };
        if (pinned) this.synPopPinned = true;

        const titleEl = $('synPopTitle');
        const reqsEl = $('synPopReqs');
        const descEl = $('synPopDesc');
        const boltEl = pop.querySelector('.syn-pop-bolt');
        let previewFeatureId = featureId;

        if (isOverflow) {
            if (titleEl) {
                titleEl.textContent = uiStr('overflowCardsTitle', this.lang);
                titleEl.style.color = '#fbbf24';
            }
            if (boltEl) boltEl.style.color = '#fbbf24';
            pop.style.borderColor = 'rgba(251, 191, 36, 0.5)';
            const listCards = ownedCards.map(cid => OVERDRIVE_CARDS.find(c => c.id === cid)).filter(Boolean);
            if (reqsEl) {
                const reqNodes = listCards.map(rc => {
                    const lc = localizeCard(rc, this.lang);
                    const p = mk('span', 'syn-req-pill owned', lc.name);
                    p.style.borderColor = `${rc.accent || '#38bdf8'}66`;
                    return p;
                });
                reqsEl.replaceChildren(...reqNodes);
            }
            if (descEl) {
                descEl.textContent = listCards.map(rc => {
                    const lc = localizeCard(rc, this.lang);
                    return `• ${lc.name}: ${lc.desc}`;
                }).join('\n');
            }
            previewFeatureId = ownedCards[ownedCards.length - 1] || OVERDRIVE_CARDS[0].id;
        } else if (rawSyn) {
            const syn = localizeSynergy(rawSyn, this.lang);
            if (titleEl) {
                titleEl.textContent = syn.name;
                titleEl.style.color = '#6ee7b7';
            }
            if (descEl) descEl.textContent = syn.desc;
            if (boltEl) boltEl.style.color = '#fbbf24';
            pop.style.borderColor = 'rgba(52, 211, 153, 0.46)';
            if (reqsEl) {
                const reqNodes = rawSyn.requires.map(reqId => {
                    const cRaw = OVERDRIVE_CARDS.find(c => c.id === reqId);
                    const cName = cRaw ? localizeCard(cRaw, this.lang).name : reqId;
                    const isPick = pendingCardId === reqId;
                    const isOwned = ownedCards.includes(reqId);
                    let cls = 'syn-req-pill';
                    let label = cName;
                    if (isPick) {
                        cls += ' pick';
                        label = `${cName} (${uiStr('synFormulaPick', this.lang)})`;
                    } else if (isOwned) {
                        cls += ' owned';
                        label = `✓ ${cName}`;
                    }
                    return mk('span', cls, label);
                });
                reqsEl.replaceChildren(...reqNodes);
            }
        } else if (rawCard) {
            const card = localizeCard(rawCard, this.lang);
            const tierLabelMap = this.lang === 'en'
                ? { common: 'BOOST', rare: 'RARE', overdrive: 'OVERDRIVE' }
                : { common: 'TAKVİYE', rare: 'NADİR', overdrive: 'OVERDRIVE' };
            if (titleEl) {
                titleEl.textContent = card.name;
                titleEl.style.color = card.accent || '#38bdf8';
            }
            if (descEl) descEl.textContent = card.desc;
            if (boltEl) boltEl.style.color = card.accent || '#38bdf8';
            pop.style.borderColor = `${card.accent || '#38bdf8'}78`;
            if (reqsEl) {
                const pills = [];
                const tierPill = mk('span', 'syn-req-pill', tierLabelMap[rawCard.tier] || 'KART');
                tierPill.style.color = card.accent || '#38bdf8';
                tierPill.style.borderColor = `${card.accent || '#38bdf8'}55`;
                pills.push(tierPill);
                const badgePill = mk('span', 'syn-req-pill', card.badge);
                pills.push(badgePill);
                const pairedSyns = CARD_SYNERGIES.filter(s => s.requires.includes(rawCard.id));
                pairedSyns.forEach(s => {
                    const ls = localizeSynergy(s, this.lang);
                    pills.push(mk('span', 'syn-req-pill pick', `⚡ ${ls.name}`));
                });
                reqsEl.replaceChildren(...pills);
            }
        }

        document.querySelectorAll('#synergiesList .synergy-card.active, #cardsCodexGrid .card-codex-item.active').forEach(el => {
            el.classList.toggle('active', el === anchorEl);
        });

        pop.classList.toggle('compact', compact);
        pop.classList.remove('hidden');
        pop.setAttribute('aria-hidden', 'false');

        if (!compact && this.synPlayer) {
            this.synPlayer.setFeature(previewFeatureId, {
                lang: this.lang,
                reduceMotion: Boolean(this.persistentState.reduceMotion),
                colorblindMode: Boolean(this.persistentState.colorblindMode)
            });
            this.synPlayer.start();
        } else {
            this.synPlayer?.stop();
        }
        this.positionSynergyPopover(anchorEl);
    }

    refreshSynergyPopover() {
        const pop = $('synergyPopover');
        if (!pop || pop.classList.contains('hidden')) return;
        if (!this.synPopId || !this.synPopAnchor || !this.synPopAnchor.isConnected) {
            this.hideSynergyPopover();
            return;
        }
        this.showSynergyPopover(this.synPopId, this.synPopAnchor, this.synPopContext, this.synPopPinned);
    }

    bindSynergyTrigger(el, getPayload, { clickToggle = false, stopProp = false } = {}) {
        if (!el) return;
        let lastPointerWasTouch = false;
        el.addEventListener('pointerdown', (e) => {
            lastPointerWasTouch = e.pointerType === 'touch';
        });
        el.addEventListener('pointerenter', (e) => {
            if (e.pointerType === 'touch') return;
            if (Date.now() < (this.suppressSynHoverUntil || 0)) return;
            const payload = getPayload();
            if (!payload?.id) return;
            this.cancelHideSynergyPopover();
            this.showSynergyPopover(payload.id, el, payload.context, this.synPopPinned && this.synPopAnchor === el);
        });
        el.addEventListener('pointerleave', (e) => {
            if (e.pointerType === 'touch') return;
            if (!this.synPopPinned) this.scheduleHideSynergyPopover();
        });
        el.addEventListener('focusin', () => {
            const payload = getPayload();
            if (!payload?.id) return;
            if (!this.synPopPinned) this.showSynergyPopover(payload.id, el, payload.context, false);
        });
        el.addEventListener('focusout', () => {
            if (!this.synPopPinned) this.scheduleHideSynergyPopover();
        });
        if (clickToggle) {
            el.addEventListener('click', (e) => {
                if (stopProp) e.stopPropagation();
                const payload = getPayload();
                if (!payload?.id) return;
                const isOverflowBtn = payload.id === 'OVERFLOW_LIST';
                const isKeyboardClick = e.detail === 0;
                const isCoarseTouch = lastPointerWasTouch || (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches);
                if (payload.context?.compact && !isOverflowBtn && !isCoarseTouch && !isKeyboardClick) {
                    e.currentTarget.blur();
                    this.focusCanvas();
                    return;
                }
                const samePinned = this.synPopPinned && this.synPopAnchor === el && this.synPopId === payload.id;
                if (samePinned) {
                    this.hideSynergyPopover();
                } else {
                    this.synPopPinned = true;
                    this.showSynergyPopover(payload.id, el, payload.context, true);
                }
            });
        }
    }

    syncWorkshopCosmeticSelection() {
        const p1Sel = this.persistentState.selectedTheme;
        const p2Sel = this.persistentState.p2Theme || 'CLASSIC';
        const retSel = this.persistentState.selectedReticle || 'CLASSIC';
        const titleSel = this.persistentState.selectedTitle || 'ROOKIE_PILOT';
        $('themeGrid')?.querySelectorAll('.theme-item').forEach(b => {
            b.classList.toggle('selected', b.dataset.themeId === p1Sel);
        });
        $('p2ThemeGrid')?.querySelectorAll('.theme-item').forEach(b => {
            b.classList.toggle('selected', b.dataset.themeId === p2Sel);
        });
        $('reticleGrid')?.querySelectorAll('.theme-item').forEach(b => {
            b.classList.toggle('selected', b.dataset.reticleId === retSel);
        });
        $('pilotTitleGrid')?.querySelectorAll('.theme-item').forEach(b => {
            const on = b.dataset.titleId === titleSel;
            b.classList.toggle('selected', on);
            b.setAttribute('aria-pressed', String(on));
        });
    }

    getEquippedPilotTitleLabel() {
        const id = this.persistentState?.selectedTitle || 'ROOKIE_PILOT';
        const raw = PILOT_TITLES[id] || PILOT_TITLES.ROOKIE_PILOT;
        return localizePilotTitle(raw, this.lang).name;
    }

    createRankEmblemSvg(tierIndex, accent) {
        const paths = [
            'M12 5l7 7-2.2 2.2L12 9.4l-4.8 4.8L5 12z',
            'M12 3l7 6.5-2 2L12 7l-5 4.5-2-2zm0 7l7 6.5-2 2L12 14l-5 4.5-2-2z',
            'M12 2l8 10-8 10L4 12zm0 5.5L8.5 12 12 16.5 15.5 12z',
            'M12 2l2.9 6.2 6.8.9-5 4.8 1.2 6.8L12 17.4 6.1 20.7l1.2-6.8-5-4.8 6.8-.9z',
            'M3 18h18v2H3zm0-2l2-9 5 4 2-6 2 6 5-4 2 9z',
            'M12 2l3 5.5 6 .8-4.4 4.2 1.1 6-5.7-3-5.7 3 1.1-6L3 8.3l6-.8zm-7 18h14v2H5z',
            'M12 1.5l3.2 5.4 6.3 1.2-4.4 4.6.9 6.3L12 16.2 6 19l.9-6.3-4.4-4.6 6.3-1.2zM12 6.8l-1.5 2.7-3 .6 2.1 2.2-.4 3L12 13.9l2.8 1.4-.4-3 2.1-2.2-3-.6z'
        ];
        const svg = mkSvgIcon(paths[Math.max(0, Math.min(paths.length - 1, tierIndex || 0))], 'rank-emblem-svg');
        svg.style.color = accent || '#38bdf8';
        return svg;
    }

    getLocalizedCareerRank() {
        const info = computeCareerRank(
            this.sim.careerStats || this.persistentState.careerStats,
            this.sim.achievements || this.persistentState.achievements
        );
        const isEn = this.lang === 'en';
        return {
            ...info,
            title: isEn ? info.rank.labelEn : info.rank.labelTr,
            nextTitle: info.nextRank ? (isEn ? info.nextRank.labelEn : info.nextRank.labelTr) : null,
            color: info.rank.accent || '#38bdf8'
        };
    }

    renderCareerRankWidgets() {
        const rk = this.getLocalizedCareerRank();
        const pilotTitle = this.getEquippedPilotTitleLabel();
        const menuPill = $('menuRankPill');
        if (menuPill) {
            menuPill.replaceChildren(
                this.createRankEmblemSvg(rk.tierIndex, rk.color),
                document.createTextNode(`${rk.title} • ${rk.points} XP`)
            );
            menuPill.style.borderColor = `${rk.color}66`;
            menuPill.style.color = rk.color;
            menuPill.title = `${uiStr('careerRankLabel', this.lang)}: ${rk.title} • ${pilotTitle}`;
        }

        const wsCard = $('workshopRankCard');
        if (wsCard) {
            const isEn = this.lang === 'en';
            wsCard.style.borderColor = `${rk.color}55`;
            const top = mk('div', 'rank-card-top');
            const badge = mk('div', 'rank-card-badge', null, top);
            badge.style.color = rk.color;
            badge.appendChild(this.createRankEmblemSvg(rk.tierIndex, rk.color));
            badge.appendChild(document.createTextNode(`${uiStr('careerRankLabel', this.lang)}: ${rk.title} • ${pilotTitle}`));

            const nextMeta = rk.nextRank
                ? `${rk.points} / ${rk.nextRank.minScore} XP → ${rk.nextTitle}`
                : `${rk.points} XP • ${isEn ? 'MAX TIER' : 'AZAMİ RÜTBE'}`;
            mk('span', 'rank-card-meta', nextMeta, top);

            const track = mk('div', 'rank-progress-track');
            const fill = mk('div', 'rank-progress-fill', null, track);
            fill.style.width = `${rk.progressPct}%`;
            fill.style.background = rk.color;

            wsCard.replaceChildren(top, track);
        }
    }

    renderMatchHistory() {
        const listEl = $('matchHistoryList');
        if (!listEl) return;
        const history = Array.isArray(this.sim.matchHistory) && this.sim.matchHistory.length > 0
            ? this.sim.matchHistory
            : (Array.isArray(this.persistentState.matchHistory) ? this.persistentState.matchHistory : []);
        const isEn = this.lang === 'en';
        if (history.length === 0) {
            listEl.replaceChildren(mk('div', 'history-empty', uiStr('matchHistoryEmpty', this.lang)));
            return;
        }
        const trModeMap = {
            AI: 'VS AI', PVP: '2P EKRAN', ARCADE: 'ARCADE KUPA', SURVIVAL: 'HAYATTA KALMA',
            TRIALS: 'GÖREVLER', DAILY: 'GÜNLÜK', BOSS_RUSH: 'BOSS RUSH', TOURNAMENT: 'TURNUVA', P2P: 'ONLINE 1v1'
        };
        const rows = history.map((entry, idx) => {
            const outcomeClass = entry.mode === 'SURVIVAL' ? 'survival' : (entry.blueWon ? 'win' : 'loss');
            const row = mk('div', `history-row ${outcomeClass}`);
            row.dataset.historyIdx = String(idx);
            const main = mk('div', 'history-main', null, row);

            const top = mk('div', 'history-top-line', null, main);
            const outcomeTxt = entry.mode === 'SURVIVAL'
                ? (isEn ? `WAVE ${entry.survivalWave || 1}` : `DALGA ${entry.survivalWave || 1}`)
                : (entry.blueWon ? (isEn ? 'WIN' : 'ZAFER') : (isEn ? 'LOSS' : 'MAĞLUBİYET'));
            mk('span', `history-outcome ${outcomeClass}`, outcomeTxt, top);
            const modeLabel = localizeModeButton(entry.mode, trModeMap[entry.mode] || entry.mode, this.lang);
            const arenaLabel = localizeArena(ARENAS[entry.arena] || ARENAS.CYBER, this.lang).label;
            const scoreStr = entry.mode === 'SURVIVAL'
                ? `${entry.blueScore} KO`
                : `${entry.blueScore}-${entry.redScore}`;
            mk('span', '', `${modeLabel} • ${arenaLabel} • ${scoreStr}`, top);

            const bWpn = localizeWeaponName(WEAPONS[entry.blueWeapon] || WEAPONS.PISTOL, this.lang);
            const rWpn = localizeWeaponName(WEAPONS[entry.redWeapon] || WEAPONS.PISTOL, this.lang);
            const subParts = [bWpn === rWpn ? bWpn : `${bWpn} vs ${rWpn}`];
            if (entry.mutator && entry.mutator !== 'NONE' && MUTATORS[entry.mutator]) {
                subParts.push(localizeMutator(MUTATORS[entry.mutator], this.lang).label);
            }
            if (entry.dailyMedal) {
                const medalKey = entry.dailyMedal === 'GOLD'
                    ? 'dailyMedalGold'
                    : (entry.dailyMedal === 'SILVER' ? 'dailyMedalSilver' : 'dailyMedalBronze');
                subParts.push(`★ ${uiStr(medalKey, this.lang)}`);
            }
            if (entry.heatLevel > 0) subParts.push(`🔥 HEAT ${entry.heatLevel}/4`);
            if (entry.durationSec > 0) subParts.push(`${entry.durationSec}s`);
            if (entry.seed) subParts.push(`SEED #${entry.seed}`);
            mk('div', 'history-sub-line', subParts.join(' • '), main);

            const actions = mk('div', 'history-actions', null, row);
            const replayBtn = mk('button', 'history-mini-btn', uiStr('replaySeedBtn', this.lang), actions);
            replayBtn.type = 'button';
            replayBtn.dataset.replaySeed = entry.seed || '';
            replayBtn.addEventListener('click', () => {
                const replayMode = entry.mode === 'P2P' ? 'AI' : entry.mode;
                this.launchQuickMode({
                    mode: replayMode,
                    ruleMode: entry.ruleMode || 'CARDS',
                    aiDifficulty: entry.aiDifficulty || 'SMART',
                    arena: entry.arena || 'CYBER',
                    mutator: entry.mutator || 'NONE',
                    weaponMode: entry.weaponMode || entry.blueWeapon || 'DYNAMIC',
                    p2WeaponMode: entry.p2WeaponMode || 'SAME',
                    winScore: entry.winScore || 5,
                    customRules: entry.customRules || { ...DEFAULT_CUSTOM_RULES },
                    runSeed: entry.seed || null,
                    tournamentCupFormat: entry.cupFormat || this.tournamentCupFormat
                });
            });

            if (this.onDownloadShareCard) {
                const pngBtn = mk('button', 'history-mini-btn', uiStr('exportCardMiniBtn', this.lang), actions);
                pngBtn.type = 'button';
                pngBtn.dataset.exportHistory = String(idx);
                pngBtn.addEventListener('click', async () => {
                    pngBtn.disabled = true;
                    try {
                        const rk = this.getLocalizedCareerRank();
                        const res = await this.onDownloadShareCard({
                            summary: {
                                mode: entry.mode,
                                arena: entry.arena,
                                mutator: entry.mutator,
                                blueWon: entry.blueWon,
                                blueScore: entry.blueScore,
                                redScore: entry.redScore,
                                survivalWave: entry.survivalWave,
                                blueWeapon: entry.blueWeapon,
                                redWeapon: entry.redWeapon,
                                matchSeed: entry.seed,
                                dailyMedal: entry.dailyMedal || 'NONE',
                                bossRushHeatLevel: entry.heatLevel || 0,
                                blueCards: entry.blueCards || [],
                                redCards: entry.redCards || [],
                                accolades: entry.accolades || [],
                                roundHistory: entry.roundHistory || [],
                                matchStats: {
                                    shotsFired: { blue: entry.shotsBlue || 0, red: entry.shotsRed || 0 },
                                    bulletParries: entry.bulletParries || 0,
                                    ricochetKills: { blue: entry.styleKillsBlue || 0, red: 0 },
                                    airKills: { blue: 0, red: 0 },
                                    matchElapsedMs: (entry.durationSec || 0) * 1000
                                }
                            },
                            lang: this.lang,
                            colorblindMode: Boolean(this.persistentState.colorblindMode),
                            careerRank: { title: rk.title, color: rk.color },
                            pilotTitle: this.getEquippedPilotTitleLabel(),
                            badgeText: `${modeLabel} • ${outcomeTxt}`,
                            headlineText: entry.mode === 'SURVIVAL'
                                ? (isEn ? `SURVIVAL WAVE ${entry.survivalWave || 1}` : `HAYATTA KALMA DALGA ${entry.survivalWave || 1}`)
                                : (entry.blueWon
                                    ? (isEn ? 'VICTORY RECORD' : 'ZAFER KAYDI')
                                    : (isEn ? 'MATCH DOSSIER' : 'MAÇ DOSYASI')),
                            sublineText: subParts.join(' • ')
                        });
                        const note = $('menuShareNote');
                        if (note) {
                            note.textContent = uiStr(res?.ok ? 'shareCardSaved' : 'shareCardFailed', this.lang);
                            note.classList.remove('hidden');
                        }
                    } finally {
                        pngBtn.disabled = false;
                    }
                });
            }
            return row;
        });
        listEl.replaceChildren(...rows);
    }

    renderP2pQr(showIfHidden = false) {
        const wrap = $('p2pQrWrap');
        if (!wrap) return;
        if (!showIfHidden && wrap.classList.contains('hidden')) return;
        const input = $('p2pRoomCodeInput');
        const code = (input?.value?.trim() || generateRoomCode()).toUpperCase();
        if (input && !input.value.trim()) input.value = code;
        const shareHash = encodeMatchShareHash(this.menuDraft, this.sim.activeMatchSeed, { roomCode: code });
        const loc = typeof window !== 'undefined' ? window.location : null;
        const isFileProtocol = Boolean(loc && loc.protocol === 'file:');
        const baseHref = loc ? loc.href.split('#')[0] : '';
        const candidateUrl = isFileProtocol ? shareHash : `${baseHref}${shareHash}`;
        const utf8Len = typeof TextEncoder !== 'undefined'
            ? new TextEncoder().encode(candidateUrl).length
            : candidateUrl.length;
        const targetPayload = (!isFileProtocol && utf8Len <= 265) ? candidateUrl : shareHash;
        const qr = renderQrSvg(targetPayload, {
            size: 156,
            quiet: 4,
            ariaLabel: uiStr('qrAriaLabel', this.lang)
        });
        wrap.replaceChildren();
        if (!qr.ok) {
            mk('div', 'p2p-qr-note', uiStr('p2pQrTooLong', this.lang), wrap);
        } else {
            const box = mk('div', 'p2p-qr-box', null, wrap);
            box.innerHTML = qr.svg;
            const noteLine = isFileProtocol
                ? `${code} • ${shareHash} — ${uiStr('p2pQrFileNote', this.lang)}`
                : `${code} • ${shareHash}`;
            mk('div', 'p2p-qr-note', noteLine, wrap);
        }
        wrap.classList.remove('hidden');
    }

    refreshP2pQrIfOpen() {
        const wrap = $('p2pQrWrap');
        if (wrap && !wrap.classList.contains('hidden')) {
            this.renderP2pQr(false);
        }
    }

    renderPilotTitles() {
        const titleGrid = $('pilotTitleGrid');
        if (!titleGrid) return;
        const unlocked = this.persistentState.achievements || [];
        const careerStats = this.sim.careerStats || this.persistentState.careerStats || {};
        const selectedId = this.persistentState.selectedTitle || 'ROOKIE_PILOT';
        const buttons = Object.values(PILOT_TITLES).map((rawTitle) => {
            const loc = localizePilotTitle(rawTitle, this.lang);
            const canUse = isTitleUnlocked(rawTitle.id, unlocked, careerStats);
            const isSelected = selectedId === rawTitle.id;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'theme-item' + (isSelected ? ' selected' : '') + (!canUse ? ' locked' : '');
            btn.dataset.titleId = rawTitle.id;
            btn.setAttribute('aria-pressed', String(isSelected));

            const row = document.createElement('div');
            row.className = 'theme-swatch-row';
            const dot = document.createElement('span');
            dot.className = 'swatch-dot';
            dot.style.background = rawTitle.accent || '#38bdf8';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = loc.name;
            row.append(dot, nameSpan);

            const desc = document.createElement('div');
            desc.className = 'theme-meta';
            desc.textContent = canUse ? loc.desc : loc.unlockHint;

            btn.append(row, desc);
            btn.addEventListener('click', () => {
                if (!canUse) return;
                this.persistentState.selectedTitle = rawTitle.id;
                this.onSaveState();
                this.syncWorkshopCosmeticSelection();
                this.renderCareerRankWidgets();
            });
            return btn;
        });
        titleGrid.replaceChildren(...buttons);
    }

    renderWorkshopAnalytics() {
        const wrap = $('workshopAnalyticsWrap');
        if (!wrap) return;
        const st = this.sim.careerStats || this.persistentState.careerStats || {};
        const history = Array.isArray(this.sim.matchHistory) && this.sim.matchHistory.length > 0
            ? this.sim.matchHistory
            : (Array.isArray(this.persistentState.matchHistory) ? this.persistentState.matchHistory : []);
        const analytics = computeCombatAnalytics(st, history);
        const isEn = this.lang === 'en';
        const cb = Boolean(this.persistentState.colorblindMode);
        const svgNS = 'http://www.w3.org/2000/svg';
        const mkSvgEl = (tag, attrs = {}, text = null) => {
            const el = document.createElementNS(svgNS, tag);
            for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
            if (text !== null && text !== undefined) el.textContent = String(text);
            return el;
        };

        // Card 1: Top 6 Weapon Mastery Horizontal Bar Chart
        const wCard = mk('div', 'analytics-card');
        const wHead = mk('div', 'analytics-card-head', null, wCard);
        mk('span', '', isEn ? 'TOP WEAPON MASTERY' : 'EN İYİ SİLAH USTALIĞI', wHead);
        mk('span', '', `${analytics.topWeapons.length}/12`, wHead);

        const wSvg = mkSvgEl('svg', {
            class: 'analytics-svg',
            viewBox: '0 0 320 156',
            role: 'img',
            'aria-label': isEn ? 'Top weapon eliminations chart' : 'En iyi silah eleme grafiği'
        });
        wSvg.appendChild(mkSvgEl('rect', { x: 0, y: 0, width: 320, height: 156, rx: 8, fill: 'rgba(15, 23, 42, 0.72)' }));
        if (analytics.topWeapons.length === 0) {
            wSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 72, 'text-anchor': 'middle', fill: '#cbd5e1',
                'font-size': 10.5, 'font-weight': '700', 'font-family': 'monospace'
            }, isEn ? 'No solo weapon KOs yet' : 'Henüz tek kişilik silah KO yok'));
            wSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 92, 'text-anchor': 'middle', fill: '#64748b',
                'font-size': 9.5, 'font-family': 'monospace'
            }, isEn ? 'Score kills to unlock mastery bars' : 'İlk zaferinle grafik açılır'));
        } else {
            const maxK = Math.max(5, ...analytics.topWeapons.map(w => w.kills));
            const tierColor = { gold: '#fbbf24', silver: '#e2e8f0', bronze: '#f59e0b', none: '#38bdf8' };
            analytics.topWeapons.forEach((item, idx) => {
                const y = 14 + idx * 23;
                const wName = localizeWeaponName(WEAPONS[item.id] || WEAPONS.PISTOL, this.lang);
                const shortName = wName.length > 13 ? `${wName.slice(0, 12)}…` : wName;
                const col = tierColor[item.tier] || '#38bdf8';
                const barW = Math.max(8, Math.round((item.kills / maxK) * 168));
                wSvg.appendChild(mkSvgEl('text', {
                    x: 8, y: y + 11, fill: '#cbd5e1', 'font-size': 9.5, 'font-weight': '700', 'font-family': 'monospace'
                }, shortName));
                wSvg.appendChild(mkSvgEl('rect', {
                    x: 108, y: y + 2, width: 168, height: 12, rx: 4, fill: 'rgba(30, 41, 59, 0.92)'
                }));
                wSvg.appendChild(mkSvgEl('rect', {
                    x: 108, y: y + 2, width: barW, height: 12, rx: 4, fill: col
                }));
                wSvg.appendChild(mkSvgEl('text', {
                    x: 282, y: y + 11, fill: col, 'font-size': 9.5, 'font-weight': '800', 'font-family': 'monospace'
                }, `${item.kills}`));
            });
        }
        wCard.appendChild(wSvg);

        // Card 2: Last 12 Match Form Timeline + Combat KPI Chips
        const fCard = mk('div', 'analytics-card');
        const fHead = mk('div', 'analytics-card-head', null, fCard);
        mk('span', '', uiStr('analyticsFormLabel', this.lang), fHead);
        mk('span', '', analytics.recentSampleCount > 0 ? `${analytics.recentWinRatePct}% WR` : '--', fHead);

        const fSvg = mkSvgEl('svg', {
            class: 'analytics-svg',
            viewBox: '0 0 320 112',
            role: 'img',
            'aria-label': uiStr('analyticsFormLabel', this.lang)
        });
        fSvg.appendChild(mkSvgEl('rect', { x: 0, y: 0, width: 320, height: 112, rx: 8, fill: 'rgba(15, 23, 42, 0.72)' }));
        fSvg.appendChild(mkSvgEl('line', { x1: 12, y1: 60, x2: 308, y2: 60, stroke: 'rgba(148,163,184,0.22)', 'stroke-width': 1 }));
        const formSlice = analytics.recentForm.slice().reverse();
        const lossFill = cb ? '#f59e0b' : '#f43f5e';
        if (formSlice.length === 0) {
            fSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 49, 'text-anchor': 'middle', fill: '#cbd5e1',
                'font-size': 10, 'font-weight': '700', 'font-family': 'monospace'
            }, isEn ? 'No completed matches yet' : 'Henüz tamamlanan maç yok'));
            fSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 78, 'text-anchor': 'middle', fill: '#64748b',
                'font-size': 9.5, 'font-family': 'monospace'
            }, isEn ? 'Play matches to populate form chart' : 'Form grafiği için maç tamamla'));
        } else {
            const slotW = 24;
            const gap = 2;
            const totalW = formSlice.length * (slotW + gap) - gap;
            const startX = Math.max(12, Math.round((320 - totalW) / 2));
            formSlice.forEach((m, idx) => {
                const x = startX + idx * (slotW + gap);
                const fill = m.isSurvival ? '#10b981' : (m.won ? '#38bdf8' : lossFill);
                const mag = Math.min(38, 12 + Math.abs(m.diff || 1) * 4);
                const y = (m.isSurvival || m.won) ? (60 - mag) : 60;
                fSvg.appendChild(mkSvgEl('rect', {
                    x, y, width: slotW - 4, height: mag, rx: 3, fill
                }));
                const lbl = m.isSurvival ? `W${m.diff}` : (m.won ? 'W' : 'L');
                fSvg.appendChild(mkSvgEl('text', {
                    x: x + (slotW - 4) / 2, y: 102, 'text-anchor': 'middle',
                    fill, 'font-size': 8.5, 'font-weight': '800', 'font-family': 'monospace'
                }, lbl));
            });
        }
        fCard.appendChild(fSvg);

        const kpiRow = mk('div', 'analytics-kpi-row', null, fCard);
        const topArenaLabel = analytics.topArena
            ? localizeArena(ARENAS[analytics.topArena], this.lang).label
            : '--';
        mk('span', 'analytics-kpi-chip', `${isEn ? 'STYLE KO' : 'STİL KO'}: ${analytics.styleKillPct}%`, kpiRow);
        mk('span', 'analytics-kpi-chip', `${isEn ? 'SHOTS/KO' : 'ATIŞ/KO'}: ${analytics.shotsPerKill || '--'}`, kpiRow);
        mk('span', 'analytics-kpi-chip', `${isEn ? 'TOP ARENA' : 'FAVORİ'}: ${topArenaLabel}`, kpiRow);

        // Card 3: Daily Medal Crest & Gauntlet Milestones (equal 2x2 tile, 320x156)
        const mCard = mk('div', 'analytics-card');
        const mHead = mk('div', 'analytics-card-head', null, mCard);
        mk('span', '', `${uiStr('analyticsDailyMedalLabel', this.lang)} & ${isEn ? 'MILESTONES' : 'REKORLAR'}`, mHead);
        const medal = analytics.dailyMedal || 'NONE';
        const medalColors = { GOLD: '#facc15', SILVER: '#e2e8f0', BRONZE: '#fb923c', NONE: '#64748b' };
        const medalColor = medalColors[medal] || '#64748b';
        const medalLabel = medal === 'GOLD'
            ? uiStr('dailyMedalGold', this.lang)
            : (medal === 'SILVER'
                ? uiStr('dailyMedalSilver', this.lang)
                : (medal === 'BRONZE' ? uiStr('dailyMedalBronze', this.lang) : (isEn ? 'NO MEDAL' : 'MADALYA YOK')));
        mk('span', '', medalLabel, mHead).style.color = medalColor;

        const mSvg = mkSvgEl('svg', {
            class: 'analytics-svg',
            viewBox: '0 0 320 156',
            role: 'img',
            'aria-label': uiStr('analyticsDailyMedalLabel', this.lang)
        });
        mSvg.appendChild(mkSvgEl('rect', { x: 0, y: 0, width: 320, height: 156, rx: 8, fill: 'rgba(15, 23, 42, 0.72)' }));
        // Hexagonal medal crest
        mSvg.appendChild(mkSvgEl('polygon', {
            points: '46,36 74,52 74,88 46,104 18,88 18,52',
            fill: `${medalColor}24`,
            stroke: medalColor,
            'stroke-width': 2.2
        }));
        mSvg.appendChild(mkSvgEl('text', {
            x: 46, y: 78, 'text-anchor': 'middle', fill: medalColor,
            'font-size': 22, 'font-weight': '900', 'font-family': 'sans-serif'
        }, medal === 'NONE' ? '◇' : '★'));
        mSvg.appendChild(mkSvgEl('text', {
            x: 46, y: 124, 'text-anchor': 'middle', fill: '#94a3b8',
            'font-size': 8.5, 'font-weight': '700', 'font-family': 'monospace'
        }, medalLabel));

        const bestSec = analytics.dailyBestMs > 0 ? `${(analytics.dailyBestMs / 1000).toFixed(1)}s` : '--';
        const heatBest = st.bossRushBestHeat || 0;
        const cupsWon = st.tournamentCupsWon || 0;
        const milestoneRows = [
            { label: isEn ? 'DAILY BEST' : 'GÜNLÜK REKOR', val: bestSec, col: '#facc15' },
            { label: isEn ? 'DAILY STREAK' : 'GÜNLÜK SERİ', val: `${analytics.dailyStreak}`, col: '#38bdf8' },
            { label: isEn ? 'FAST RELOADS' : 'HIZLI DOLUM', val: `${analytics.totalFastReloads}`, col: '#34d399' },
            { label: isEn ? 'BOSS HEAT' : 'BOSS HEAT', val: `${heatBest}/4`, col: '#fb7185' },
            { label: isEn ? 'SOLO CUPS' : 'KUPA ZAFERİ', val: `${cupsWon}`, col: '#c084fc' }
        ];
        milestoneRows.forEach((row, idx) => {
            const ry = 22 + idx * 26;
            mSvg.appendChild(mkSvgEl('rect', {
                x: 92, y: ry - 11, width: 214, height: 20, rx: 5, fill: 'rgba(30, 41, 59, 0.72)'
            }));
            mSvg.appendChild(mkSvgEl('text', {
                x: 100, y: ry + 2, fill: '#94a3b8', 'font-size': 9, 'font-weight': '700', 'font-family': 'monospace'
            }, row.label));
            mSvg.appendChild(mkSvgEl('text', {
                x: 298, y: ry + 2, 'text-anchor': 'end', fill: row.col, 'font-size': 10, 'font-weight': '800', 'font-family': 'monospace'
            }, row.val));
        });
        mCard.appendChild(mSvg);

        // Card 4: Arena Performance (Top 5 Played Arenas, 320x156)
        const aCard = mk('div', 'analytics-card');
        const aHead = mk('div', 'analytics-card-head', null, aCard);
        mk('span', '', uiStr('analyticsArenaLabel', this.lang), aHead);
        const arenaList = Array.isArray(analytics.arenaBreakdown) ? analytics.arenaBreakdown : [];
        mk('span', '', `${arenaList.length}/${Object.keys(ARENAS).length}`, aHead);

        const aSvg = mkSvgEl('svg', {
            class: 'analytics-svg',
            viewBox: '0 0 320 156',
            role: 'img',
            'aria-label': uiStr('analyticsArenaLabel', this.lang)
        });
        aSvg.appendChild(mkSvgEl('rect', { x: 0, y: 0, width: 320, height: 156, rx: 8, fill: 'rgba(15, 23, 42, 0.72)' }));
        if (arenaList.length === 0) {
            aSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 72, 'text-anchor': 'middle', fill: '#cbd5e1',
                'font-size': 10.5, 'font-weight': '700', 'font-family': 'monospace'
            }, isEn ? 'No arena history yet' : 'Henüz arena kaydı yok'));
            aSvg.appendChild(mkSvgEl('text', {
                x: 160, y: 92, 'text-anchor': 'middle', fill: '#64748b',
                'font-size': 9.5, 'font-family': 'monospace'
            }, isEn ? 'Win rate by arena appears here' : 'Arena kazanma oranları burada görünür'));
        } else {
            arenaList.forEach((item, idx) => {
                const y = 16 + idx * 27;
                const arenaName = localizeArena(ARENAS[item.id] || { id: item.id, label: item.id }, this.lang).label;
                const shortName = arenaName.length > 9 ? `${arenaName.slice(0, 8)}…` : arenaName;
                const barCol = item.winRatePct >= 60 ? '#34d399' : (item.winRatePct >= 40 ? '#38bdf8' : '#f59e0b');
                const barW = Math.max(6, Math.round((item.winRatePct / 100) * 142));
                aSvg.appendChild(mkSvgEl('text', {
                    x: 8, y: y + 11, fill: '#cbd5e1', 'font-size': 9.5, 'font-weight': '700', 'font-family': 'monospace'
                }, shortName));
                aSvg.appendChild(mkSvgEl('rect', {
                    x: 84, y: y + 2, width: 142, height: 12, rx: 4, fill: 'rgba(30, 41, 59, 0.92)'
                }));
                aSvg.appendChild(mkSvgEl('rect', {
                    x: 84, y: y + 2, width: barW, height: 12, rx: 4, fill: barCol
                }));
                aSvg.appendChild(mkSvgEl('text', {
                    x: 312, y: y + 11, 'text-anchor': 'end', fill: barCol, 'font-size': 9, 'font-weight': '800', 'font-family': 'monospace'
                }, `${item.wins}/${item.matches} ${item.winRatePct}%`));
            });
        }
        aCard.appendChild(aSvg);

        wrap.replaceChildren(wCard, fCard, mCard, aCard);
    }

    renderWorkshop() {
        this.renderCareerRankWidgets();
        this.renderPilotTitles();
        this.renderWorkshopAnalytics();
        this.renderMatchHistory();
        const themeGrid = $('themeGrid');
        const p2ThemeGrid = $('p2ThemeGrid');
        const codexGrid = $('codexGrid');
        const synergiesList = $('synergiesList');
        const achGrid = $('achievementsList');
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
            this.syncWorkshopCosmeticSelection();
        }));

        if (p2ThemeGrid) {
            p2ThemeGrid.replaceChildren(...buildThemeButtons(this.persistentState.p2Theme || 'CLASSIC', 'p2-theme-item theme-item', (id) => {
                this.persistentState.p2Theme = id;
                this.renderer.setTheme(this.persistentState.selectedTheme, id);
                this.onSaveState();
                this.syncWorkshopCosmeticSelection();
            }));
        }

        const reticleGrid = $('reticleGrid');
        if (reticleGrid) {
            const retButtons = Object.values(CROSSHAIR_STYLES).map(rawRet => {
                const ret = localizeReticle(rawRet, this.lang);
                const canUse = isReticleUnlocked(ret.id, unlocked);
                const isSelected = (this.persistentState.selectedReticle || 'CLASSIC') === ret.id;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'theme-item' + (isSelected ? ' selected' : '') + (!canUse ? ' locked' : '');
                btn.dataset.reticleId = ret.id;

                const row = document.createElement('div');
                row.className = 'theme-swatch-row';
                const nameSpan = document.createElement('span');
                nameSpan.textContent = ret.name;
                row.appendChild(nameSpan);

                const desc = document.createElement('div');
                desc.className = 'theme-meta';
                desc.textContent = canUse ? ret.desc : ret.unlockHint;

                btn.append(row, desc);
                btn.addEventListener('click', () => {
                    if (!canUse) return;
                    this.persistentState.selectedReticle = ret.id;
                    if (typeof this.renderer.setReticleStyle === 'function') {
                        this.renderer.setReticleStyle(ret.id);
                    }
                    this.onSaveState();
                    this.syncWorkshopCosmeticSelection();
                });
                return btn;
            });
            reticleGrid.replaceChildren(...retButtons);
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
                const bounceTag = dcGetWeaponTraitTag(w, isEn);
                const rof = +(1000 / Math.max(80, w.fireDelay)).toFixed(1);
                const rofUnit = uiStr('codexRateUnit', this.lang);
                statsEl.textContent = isEn
                    ? `Spd ${sp} • ${rof} ${rofUnit} • Mag ${w.maxAmmo} • ${(w.reloadTime / 1000).toFixed(1)}s • ${bounceTag}`
                    : `Hız ${sp} • ${rof} ${rofUnit} • Şarjör ${w.maxAmmo} • ${(w.reloadTime / 1000).toFixed(1)}s • ${bounceTag}`;
                titleWrap.append(nameEl, statsEl);

                const img = document.createElement('img');
                img.className = 'codex-svg';
                img.alt = wName;
                img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(WEAPON_SVGS[key] || '');

                head.append(titleWrap, img);

                const tipEl = document.createElement('div');
                tipEl.className = 'codex-tip';
                tipEl.textContent = localizeWeaponTip(key, w.tip || '', this.lang);

                const footRow = document.createElement('div');
                footRow.className = 'codex-foot';
                const wKills = Number(this.persistentState?.careerStats?.weaponKills?.[key] || 0);
                const masteryTier = wKills >= 25 ? 'gold' : (wKills >= 10 ? 'silver' : (wKills >= 3 ? 'bronze' : 'none'));
                const masteryLabels = isEn
                    ? { gold: 'GOLD', silver: 'SILVER', bronze: 'BRONZE', none: 'KO' }
                    : { gold: 'ALTIN', silver: 'GÜMÜŞ', bronze: 'BRONZ', none: 'KO' };
                const masteryPill = document.createElement('span');
                masteryPill.className = `codex-mastery-pill tier-${masteryTier}`;
                masteryPill.dataset.weaponMastery = key;
                masteryPill.textContent = masteryTier === 'none'
                    ? `${wKills} KO`
                    : `★ ${masteryLabels[masteryTier]} • ${wKills} KO`;
                const testBtn = document.createElement('button');
                testBtn.type = 'button';
                testBtn.className = 'codex-practice-btn';
                testBtn.dataset.weaponTest = key;
                testBtn.textContent = uiStr('codexPracticeBtn', this.lang);
                testBtn.addEventListener('click', () => {
                    this.launchQuickMode({ mode: 'TRAINING', weaponMode: key });
                });
                footRow.append(masteryPill, testBtn);

                card.append(head, tipEl, footRow);
                return card;
            });
            codexGrid.replaceChildren(...codexNodes);
        }

        if (synergiesList) {
            const prevSynId = this.synPopId;
            const prevAnchorInside = Boolean(this.synPopAnchor && synergiesList.contains(this.synPopAnchor));
            const synNodes = CARD_SYNERGIES.map(rawSyn => {
                const syn = localizeSynergy(rawSyn, this.lang);
                const box = document.createElement('button');
                box.type = 'button';
                box.className = 'synergy-card' + (prevAnchorInside && prevSynId === rawSyn.id ? ' active' : '');
                box.dataset.synId = rawSyn.id;
                const reqNames = rawSyn.requires.map(id => {
                    const cardObj = OVERDRIVE_CARDS.find(c => c.id === id);
                    return cardObj ? localizeCard(cardObj, this.lang).name : id;
                });
                const head = document.createElement('div');
                head.className = 'synergy-card-head';
                const titleEl = document.createElement('div');
                titleEl.className = 'synergy-card-title';
                titleEl.textContent = `${syn.name} (${reqNames.join(' + ')})`;
                const pill = document.createElement('span');
                pill.className = 'synergy-play-pill';
                pill.appendChild(mkSvgIcon('M7 5l12 7-12 7z'));
                pill.firstChild.style.width = '8px';
                pill.firstChild.style.height = '8px';
                pill.appendChild(document.createTextNode(uiStr('synPreviewLabel', this.lang)));
                head.append(titleEl, pill);

                const descEl = document.createElement('div');
                descEl.className = 'synergy-card-desc';
                descEl.textContent = syn.desc;
                box.append(head, descEl);
                this.bindSynergyTrigger(box, () => ({
                    id: rawSyn.id,
                    context: {
                        ownedCards: this.sim.blueGun?.cards || [],
                        compact: false
                    }
                }), { clickToggle: true });
                return box;
            });
            synergiesList.replaceChildren(...synNodes);
        }

        const careerStrip = $('workshopCareerStats');
        if (careerStrip) {
            const st = this.persistentState.careerStats || {};
            const isEn = this.lang === 'en';
            const fmtMs = (ms) => ms > 0 ? `${(ms / 1000).toFixed(1)}s` : '--';
            const kpis = [
                { val: `${st.matches || 0}`, label: isEn ? 'Matches Played' : 'Toplam Maç' },
                { val: `${st.aiWins || 0} (${st.bestAiStreak || 0})`, label: isEn ? 'AI Wins (Best Streak)' : 'AI Zafer (Rekor Seri)' },
                { val: `${(st.completedTrials || []).length}/${TRIAL_STAGES.length}`, label: uiStr('trialsProgressLabel', this.lang) },
                { val: `${st.arcadeClears || 0} (${st.arcadeBestStage || 0}/5)`, label: isEn ? 'Arcade Clears (Best)' : 'Arcade Kupa (Aşama)' },
                { val: `${st.bestSurvivalWave || 0}`, label: isEn ? 'Best Survival Wave' : 'En Yüksek Dalga' },
                { val: `${st.dailyClears || 0} • ${fmtMs(st.dailyBestMs)}`, label: isEn ? 'Daily Clears / Best' : 'Günlük Zafer / Rekor' },
                { val: `${st.bossRushClears || 0} • ${fmtMs(st.bossRushBestMs)}`, label: isEn ? 'Boss Rush / Best' : 'Boss Rush / Rekor' },
                { val: `${st.totalKills || 0}`, label: uiStr('careerKillsLabel', this.lang) },
                { val: `${st.totalRicochetKills || 0} / ${st.totalAirKills || 0}`, label: uiStr('careerStyleLabel', this.lang) }
            ];
            careerStrip.replaceChildren(...kpis.map(k => {
                const box = document.createElement('div');
                box.className = 'career-kpi';
                const vEl = document.createElement('div');
                vEl.className = 'career-kpi-val';
                vEl.textContent = k.val;
                const lEl = document.createElement('div');
                lEl.className = 'career-kpi-label';
                lEl.textContent = k.label;
                box.append(vEl, lEl);
                return box;
            }));
        }

        const cardsCodexGrid = $('cardsCodexGrid');
        if (cardsCodexGrid) {
            const cNodes = OVERDRIVE_CARDS.map(rawCard => {
                const card = localizeCard(rawCard, this.lang);
                const box = mk('button', 'card-codex-item');
                box.type = 'button';
                box.dataset.cardId = rawCard.id;
                box.style.borderColor = `${card.accent || '#38bdf8'}44`;
                const head = mk('div', 'card-codex-head', null, box);
                mk('span', '', card.name, head);
                const rightWrap = mk('span', '', null, head);
                rightWrap.style.display = 'inline-flex';
                rightWrap.style.alignItems = 'center';
                rightWrap.style.gap = '4px';
                const bEl = mk('span', 'card-codex-badge', card.badge, rightWrap);
                bEl.style.color = card.accent || '#38bdf8';
                const playPill = mk('span', 'card-play-pill', null, rightWrap);
                playPill.appendChild(mkSvgIcon('M8 5v14l11-7z'));
                playPill.firstChild.style.width = '7px';
                playPill.firstChild.style.height = '7px';
                playPill.appendChild(document.createTextNode(uiStr('synPreviewLabel', this.lang)));
                mk('div', 'card-codex-desc', card.desc, box);
                this.bindSynergyTrigger(box, () => ({
                    id: rawCard.id,
                    context: {
                        ownedCards: this.sim.blueGun?.cards || [],
                        compact: false
                    }
                }), { clickToggle: true });
                return box;
            });
            cardsCodexGrid.replaceChildren(...cNodes);
        }

        const achTitleEl = $('achTitleLabel');
        if (achTitleEl) {
            achTitleEl.textContent = this.lang === 'en'
                ? `Career Achievements (${unlocked.length}/${ACHIEVEMENTS.length})`
                : `Kariyer Başarımları (${unlocked.length}/${ACHIEVEMENTS.length})`;
        }
        const stAch = this.persistentState.careerStats || {};
        const distinctWpnKills = Object.values(stAch.weaponKills || {}).filter(v => Number(v) > 0).length;
        const getAchProgress = (id, done) => {
            if (done) return null;
            switch (id) {
                case 'STREAK_FIVE': return `${Math.min(5, stAch.bestAiStreak || 0)}/5`;
                case 'SURVIVAL_5': return `${Math.min(5, stAch.bestSurvivalWave || 0)}/5`;
                case 'ARCADE_CHAMP': return `${Math.min(5, stAch.arcadeBestStage || 0)}/5`;
                case 'TRIALS_MASTER': return `${(stAch.completedTrials || []).length}/${TRIAL_STAGES.length}`;
                case 'CENTURY_MARK': return `${Math.min(25, stAch.totalKills || 0)}/25`;
                case 'ARSENAL_ACE': return `${Math.min(6, distinctWpnKills)}/6`;
                default: return null;
            }
        };
        const achNodes = ACHIEVEMENTS.map(rawAch => {
            const ach = localizeAchievement(rawAch, this.lang);
            const done = unlocked.includes(ach.id);
            const prog = getAchProgress(ach.id, done);
            const box = document.createElement('div');
            box.className = 'ach-item' + (done ? ' unlocked' : '');

            const titleRow = document.createElement('div');
            titleRow.className = 'ach-title';
            const titleText = document.createElement('span');
            titleText.textContent = ach.title;
            const statusText = document.createElement('span');
            statusText.className = 'ach-status';
            statusText.textContent = prog ? `${uiStr(done ? 'unlockedBadge' : 'lockedBadge', this.lang)} (${prog})` : uiStr(done ? 'unlockedBadge' : 'lockedBadge', this.lang);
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
        const banner = $('roundBanner');
        const titleEl = $('bannerTitle');
        const subEl = $('bannerSub');
        titleEl.textContent = title;
        titleEl.style.color = color;
        subEl.textContent = subtitle;
        banner.classList.toggle('upper-band', this.sim.gameState === 'PLAYING');
        banner.classList.add('visible');
        if (this.bannerTimer) clearTimeout(this.bannerTimer);
        if (duration === null) return;
        this.bannerTimer = setTimeout(() => {
            banner.classList.remove('visible');
        }, duration);
    }

    syncMatchPointHud() {
        const pill = document.querySelector('.score-pill');
        const winTargetEl = $('winTargetLabel');
        const winTarget = this.sim.getEffectiveWinScore();
        const mode = this.sim.config.mode;
        const isMatchPoint = mode !== 'SURVIVAL' && mode !== 'TRAINING' && winTarget > 1 &&
            (this.sim.blueScore === winTarget - 1 || this.sim.redScore === winTarget - 1);
        if (pill) {
            pill.classList.toggle('match-point', isMatchPoint);
        }
        if (winTargetEl) {
            winTargetEl.classList.toggle('match-point', isMatchPoint);
            if (mode !== 'SURVIVAL' && mode !== 'TRAINING') {
                const goalPrefix = uiStr('targetWord', this.lang);
                const isTiebreak = isMatchPoint && this.sim.blueScore === winTarget - 1 && this.sim.redScore === winTarget - 1;
                const mpTag = isMatchPoint
                    ? (isTiebreak
                        ? (this.lang === 'en' ? 'TIEBREAKER • ' : 'SON RAUND • ')
                        : (this.lang === 'en' ? 'MATCH POINT • ' : 'MAÇ SAYISI • '))
                    : '';
                winTargetEl.textContent = `${mpTag}${goalPrefix}: ${winTarget}`;
            }
        }
        const parryPill = $('parryComboPill');
        if (parryPill) {
            const combo = this.sim.parryCombo || 0;
            const showParry = this.sim.gameState === 'PLAYING' && combo >= 2;
            parryPill.classList.toggle('hidden', !showParry);
            if (showParry) {
                parryPill.textContent = this.lang === 'en' ? `PARRY ${combo}x!` : `PARRY ${combo}x!`;
            }
        }
        return winTarget;
    }

    updateScoreBoard() {
        const blueEl = $('scoreBlue');
        const redEl = $('scoreRed');
        const blueTxt = String(this.sim.blueScore);
        const redTxt = this.sim.config.mode === 'SURVIVAL'
            ? String(this.sim.survivalLives)
            : String(this.sim.redScore);
        blueEl.textContent = blueTxt;
        redEl.textContent = redTxt;
        const winTarget = this.syncMatchPointHud();
        const showPips = this.sim.config.mode !== 'SURVIVAL' && this.sim.config.mode !== 'TRAINING' && winTarget >= 2 && winTarget <= 7;
        const renderPips = (elId, score) => {
            const box = $(elId);
            if (!box) return;
            const sig = showPips ? `${winTarget}:${score}` : 'OFF';
            if (box.dataset.pipSig === sig) return;
            box.dataset.pipSig = sig;
            if (!showPips) {
                box.replaceChildren();
                return;
            }
            const nodes = [];
            for (let i = 0; i < winTarget; i++) {
                nodes.push(mk('span', 'round-pip' + (i < score ? ' filled' : '')));
            }
            box.replaceChildren(...nodes);
        };
        renderPips('blueRoundPips', this.sim.blueScore);
        renderPips('redRoundPips', this.sim.redScore);
        const scoreKey = `${this.sim.config.mode}:${blueTxt}:${redTxt}:${winTarget}`;
        if (scoreKey === this._lastScoreKey) return;
        this._lastScoreKey = scoreKey;
        blueEl.style.transform = 'scale(1.28)';
        redEl.style.transform = 'scale(1.28)';
        setTimeout(() => {
            blueEl.style.transform = 'scale(1)';
            redEl.style.transform = 'scale(1)';
        }, 180);
    }

    renderCardChips(containerId, cardIds) {
        const el = $(containerId);
        if (!el) return;
        const isTrainingRemovable = this.sim.config.mode === 'TRAINING' && containerId === 'blueCardsRow';
        const sig = `${this.lang}|${isTrainingRemovable ? 1 : 0}|${cardIds.join(',')}`;
        if (el.dataset.cardsSig === sig) return;
        if (this.synPopAnchor && el.contains(this.synPopAnchor)) {
            this.hideSynergyPopover();
        }
        el.dataset.cardsSig = sig;
        const maxVisible = isTrainingRemovable ? cardIds.length : 3;
        const visibleIds = cardIds.slice(0, maxVisible);
        const nodes = visibleIds.map((id, idx) => {
            const rawCard = OVERDRIVE_CARDS.find(c => c.id === id);
            const card = rawCard ? localizeCard(rawCard, this.lang) : null;
            const chip = mk(
                'button',
                'card-chip' + (isTrainingRemovable ? ' removable' : ''),
                isTrainingRemovable ? `${card ? card.badge : id} ×` : (card ? card.badge : id)
            );
            chip.type = 'button';
            chip.dataset.cardId = id;
            chip.title = isTrainingRemovable
                ? (this.lang === 'en' ? `Click to remove • ${card ? card.desc : id}` : `Kaldırmak için tıkla • ${card ? card.desc : id}`)
                : (card ? `${card.name}: ${card.desc}` : id);
            this.bindSynergyTrigger(chip, () => ({
                id,
                context: {
                    ownedCards: cardIds,
                    compact: this.sim.gameState === 'PLAYING' && this.sim.config.mode !== 'TRAINING'
                }
            }), { clickToggle: !isTrainingRemovable });
            if (isTrainingRemovable) {
                chip.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.hideSynergyPopover();
                    this.audio.init();
                    this.sim.removeTrainingCardAt(idx);
                    this.flush();
                    this.renderTrainingToolbar();
                    this.focusCanvas();
                });
            }
            return chip;
        });
        if (!isTrainingRemovable && cardIds.length > maxVisible) {
            const extra = mk('button', 'card-chip card-chip-overflow', `+${cardIds.length - maxVisible}`);
            extra.type = 'button';
            extra.title = cardIds.slice(maxVisible).map(id => {
                const rawCard = OVERDRIVE_CARDS.find(c => c.id === id);
                return rawCard ? localizeCard(rawCard, this.lang).name : id;
            }).join(', ');
            this.bindSynergyTrigger(extra, () => ({
                id: 'OVERFLOW_LIST',
                context: {
                    ownedCards: cardIds,
                    compact: this.sim.gameState === 'PLAYING' && this.sim.config.mode !== 'TRAINING'
                }
            }), { clickToggle: true, stopProp: true });
            nodes.push(extra);
        }
        el.replaceChildren(...nodes);
    }

    renderSynergyChips(containerId, synergyIds) {
        const el = $(containerId);
        if (!el) return;
        const list = synergyIds || [];
        const sig = `${this.lang}|${list.join(',')}`;
        if (el.dataset.synSig === sig) return;
        if (this.synPopAnchor && el.contains(this.synPopAnchor)) {
            this.hideSynergyPopover();
        }
        el.dataset.synSig = sig;
        const nodes = list.map(sid => {
            const rawSyn = CARD_SYNERGIES.find(s => s.id === sid);
            const syn = rawSyn ? localizeSynergy(rawSyn, this.lang) : null;
            const chip = mk('button', 'synergy-chip', syn ? syn.badge : sid);
            chip.type = 'button';
            chip.dataset.synId = sid;
            if (syn) chip.title = `${syn.name}: ${syn.desc}`;
            this.bindSynergyTrigger(chip, () => {
                const gun = containerId === 'blueSynergyRow' ? this.sim.blueGun : this.sim.redGun;
                return {
                    id: sid,
                    context: {
                        ownedCards: gun?.cards || [],
                        compact: this.sim.gameState === 'PLAYING' && this.sim.config.mode !== 'TRAINING'
                    }
                };
            }, { clickToggle: true, stopProp: true });
            return chip;
        });
        el.replaceChildren(...nodes);
    }

    renderTrainingToolbar(forceRebuildSelect = false) {
        const bar = $('trainingBar');
        const arenaSel = $('trainingArenaSelect');
        const mutSel = $('trainingMutatorSelect');
        const spawnCrateBtn = $('btnTrainingSpawnCrate');
        const weaponsRow = $('trainingWeaponsRow');
        const cardSel = $('trainingCardSelect');
        const fastCdBtn = $('btnTrainingFastCd');
        const resetStatsBtn = $('btnTrainingResetStats');
        const dummyWeaponSel = $('trainingDummyWeaponSelect');
        const dummyShieldBtn = $('btnTrainingDummyShield');
        const dummyBtn = $('btnTrainingDummy');
        if (!bar) return;

        if (arenaSel && (arenaSel.options.length === 0 || forceRebuildSelect)) {
            arenaSel.replaceChildren();
            Object.keys(ARENAS).forEach(aid => {
                const opt = document.createElement('option');
                opt.value = aid;
                opt.textContent = localizeArena(ARENAS[aid], this.lang).label;
                arenaSel.appendChild(opt);
            });
        }
        if (arenaSel) {
            arenaSel.value = this.sim.getEffectiveArena();
        }
        if (mutSel && (mutSel.options.length === 0 || forceRebuildSelect)) {
            mutSel.replaceChildren();
            Object.keys(MUTATORS).forEach(mid => {
                const opt = document.createElement('option');
                opt.value = mid;
                opt.textContent = localizeMutator(MUTATORS[mid], this.lang).label;
                mutSel.appendChild(opt);
            });
        }
        if (mutSel) {
            mutSel.value = this.sim.config.mutator || 'NONE';
        }
        if (spawnCrateBtn) {
            spawnCrateBtn.textContent = uiStr('trainingSpawnCrate', this.lang);
        }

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

        if (dummyWeaponSel && (dummyWeaponSel.options.length === 0 || forceRebuildSelect)) {
            dummyWeaponSel.replaceChildren();
            WEAPON_KEYS.forEach(key => {
                const opt = document.createElement('option');
                opt.value = key;
                opt.textContent = localizeWeaponName(WEAPONS[key], this.lang);
                dummyWeaponSel.appendChild(opt);
            });
        }
        if (dummyWeaponSel) {
            dummyWeaponSel.value = this.sim.trainingDummyWeapon || this.sim.redGun?.weapon?.id || 'PISTOL';
        }

        const visible = this.sim.config.mode === 'TRAINING' && this.sim.gameState !== 'MENU';
        bar.classList.toggle('hidden', !visible);
        const toggleBtn = $('btnTrainingToggle');
        if (toggleBtn) {
            const collapsed = bar.classList.contains('collapsed');
            toggleBtn.setAttribute('aria-expanded', String(!collapsed));
            toggleBtn.textContent = uiStr(collapsed ? 'trainingToggleClosed' : 'trainingToggleOpen', this.lang);
        }
        if (!visible) return;

        if (weaponsRow) {
            if (weaponsRow.children.length === 0 || forceRebuildSelect) {
                const nodes = WEAPON_KEYS.map(key => {
                    const btn = mk('button', 'training-wpn-btn', localizeWeaponName(WEAPONS[key], this.lang));
                    btn.type = 'button';
                    btn.dataset.weaponKey = key;
                    btn.addEventListener('click', (e) => {
                        this.audio.init();
                        this.sim.setTrainingWeapon(key);
                        this.flush();
                        this.renderTrainingToolbar();
                        e.currentTarget.blur();
                        this.focusCanvas();
                    });
                    return btn;
                });
                weaponsRow.replaceChildren(...nodes);
            }
            const curWpn = this.sim.blueGun.weapon.id;
            weaponsRow.querySelectorAll('.training-wpn-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.weaponKey === curWpn);
            });
        }

        if (dummyShieldBtn) {
            dummyShieldBtn.textContent = uiStr(this.sim.trainingDummyShield ? 'trainingDummyShieldOn' : 'trainingDummyShieldOff', this.lang);
            dummyShieldBtn.classList.toggle('active', Boolean(this.sim.trainingDummyShield));
        }

        if (dummyBtn) {
            const mode = this.sim.trainingDummyMode || (this.sim.trainingDummyActive ? 'FIGHT' : 'OFF');
            const labelKey = mode === 'DODGE'
                ? 'trainingDummyDodge'
                : (mode === 'FIGHT' ? 'trainingDummyOn' : 'trainingDummyOff');
            dummyBtn.textContent = uiStr(labelKey, this.lang);
            dummyBtn.classList.toggle('active', mode !== 'OFF');
        }
        if (fastCdBtn) {
            const on = Boolean(this.sim.trainingFastCooldown);
            fastCdBtn.textContent = this.lang === 'en'
                ? `FAST CD: ${on ? 'ON' : 'OFF'}`
                : `SERİ MOD: ${on ? 'AÇIK' : 'KAPALI'}`;
            fastCdBtn.classList.toggle('active', on);
        }
        const contBtn = $('btnTrainingContinuous');
        if (contBtn) {
            const on = Boolean(this.sim.trainingContinuousMode);
            contBtn.textContent = uiStr(on ? 'trainingContinuousOn' : 'trainingContinuousOff', this.lang);
            contBtn.classList.toggle('active', on);
        }
        if (resetStatsBtn) {
            resetStatsBtn.textContent = this.lang === 'en' ? 'RESET STATS' : 'SIFIRLA';
        }
        this.updateTrainingTelemetry();
    }

    updateHudLabels() {
        const { blueGun, redGun, config } = this.sim;
        const l = this.lang;
        const isEn = l === 'en';
        $('blueNameLabel').textContent = uiStr('bluePlayerName', l);
        $('blueWeaponBadge').textContent = localizeWeaponName(blueGun.weapon, l);
        $('redWeaponBadge').textContent = localizeWeaponName(redGun.weapon, l);
        const bannerEl = $('roundBanner');
        if (bannerEl) bannerEl.classList.toggle('upper-band', this.sim.gameState === 'PLAYING');

        const stagePill = $('arcadeStageBanner');
        const roundPrefix = uiStr('roundWord', l);
        const goalPrefix = uiStr('targetWord', l);
        const bossArchNames = {
            IRON_TURTLE: isEn ? 'IRON TURTLE' : 'DEMİR KAPLUMBAĞA',
            VOLT_PHANTOM: isEn ? 'VOLT PHANTOM' : 'VOLT HAYALET',
            OMEGA_AEGIS: 'OMEGA AEGIS',
            PRISM_WEAVER: isEn ? 'PRISM WEAVER' : 'PRİZMA MİMARI',
            CHRONO_WARDEN: isEn ? 'CHRONO WARDEN' : 'ZAMAN BEKÇİSİ'
        };
        const bossLabel = redGun.isBoss && redGun.bossArchetype
            ? `${bossArchNames[redGun.bossArchetype] || redGun.bossArchetype.replace('_', ' ')}${redGun.bossPhase > 1 ? ' F2' : ''}`
            : null;
        const aiName = bossLabel || getAiDifficultyTitle(this.sim.getEffectiveDifficulty(), l);

        if (config.mode === 'SURVIVAL') {
            $('roundLabel').textContent = `${uiStr('waveWord', l)} ${this.sim.survivalWave}`;
            $('winTargetLabel').textContent = `${uiStr('livesWord', l)} (${this.sim.survivalLives}/3)`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = this.sim.isBossEncounter()
                ? `BOSS ${uiStr('waveWord', l)} • ${this.sim.survivalWave}`
                : `${isEn ? 'SURVIVAL' : 'HAYATTA KALMA'} • ${uiStr('waveWord', l)} ${this.sim.survivalWave}`;
            $('redNameLabel').textContent = aiName;
        } else if (config.mode === 'ARCADE') {
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            const stage = localizeArcadeStage(ARCADE_STAGES[this.sim.arcadeStageIndex] || ARCADE_STAGES[0], l);
            stagePill.style.display = 'inline-block';
            stagePill.textContent = stage.title;
            $('redNameLabel').textContent = bossLabel || stage.enemyName;
        } else if (config.mode === 'TRIALS') {
            const trial = localizeTrial(this.sim.getCurrentTrial() || TRIAL_STAGES[0], l);
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = trial.title;
            $('redNameLabel').textContent = aiName;
        } else if (config.mode === 'DAILY') {
            const dl = this.sim.getCurrentDailyStage();
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            const dailySec = (this.sim.dailyTotalElapsedMs || 0) > 0 ? ` • ${(this.sim.dailyTotalElapsedMs / 1000).toFixed(1)}s` : '';
            stagePill.textContent = `${isEn ? dl.titleEn : dl.title}${dailySec}`;
            $('redNameLabel').textContent = isEn ? dl.enemyNameEn : dl.enemyName;
        } else if (config.mode === 'BOSS_RUSH') {
            const br = this.sim.getCurrentBossRushStage();
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = isEn ? br.titleEn : br.title;
            $('redNameLabel').textContent = bossLabel || (isEn ? br.enemyNameEn : br.enemyName);
        } else if (config.mode === 'TRAINING') {
            $('roundLabel').textContent = isEn ? 'RANGE' : 'POLİGON';
            $('winTargetLabel').textContent = isEn ? 'FREE PLAY' : 'SERBEST ATIŞ';
            stagePill.style.display = 'inline-block';
            stagePill.textContent = isEn ? 'FREE RANGE • UNLIMITED SANDBOX' : 'SERBEST POLİGON • SINIRSIZ DENEME';
            $('redNameLabel').textContent = this.sim.trainingDummyActive
                ? (isEn ? 'ACTIVE BOT' : 'AKTİF HEDEF')
                : (isEn ? 'STATIC DUMMY' : 'SABİT HEDEF');
        } else if (config.mode === 'TOURNAMENT') {
            const pair = this.sim.getCurrentTournamentPair();
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = pair
                ? `${pair.roundLabel} • ${pair.matchNumberOverall}/${pair.totalMatches}`
                : uiStr('tournamentWord', l);
            $('blueNameLabel').textContent = pair ? pair.blueName : uiStr('bluePlayerName', l);
            $('redNameLabel').textContent = pair ? pair.redName : uiStr('redPlayerName', l);
        } else if (config.mode === 'P2P') {
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            const pingPart = this.p2p?.pingMs ? ` • ${this.p2p.pingMs} ms` : '';
            stagePill.textContent = this.p2p?.connected
                ? `ONLINE 1v1 (${this.p2p.role || 'P2P'})${pingPart}`
                : (isEn ? 'ONLINE 1v1 • WAITING' : 'ONLINE 1v1 • BAĞLANTI BEKLENİYOR');
            if (this.p2p?.role === 'GUEST') {
                $('blueNameLabel').textContent = isEn ? 'HOST (P1)' : 'EV SAHİBİ (P1)';
                $('redNameLabel').textContent = isEn ? 'YOU (P2)' : 'SEN (P2)';
            } else {
                $('blueNameLabel').textContent = isEn ? 'YOU (P1)' : 'SEN (P1)';
                $('redNameLabel').textContent = isEn ? 'GUEST (P2)' : 'MİSAFİR (P2)';
            }
        } else {
            $('roundLabel').textContent = `${roundPrefix} ${this.sim.currentRound}`;
            $('winTargetLabel').textContent = `${goalPrefix}: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'none';
            $('redNameLabel').textContent =
                config.mode === 'PVP' ? uiStr('redPlayerName', l) : getAiDifficultyTitle(config.aiDifficulty, l);
        }
        this.syncMatchPointHud();

        const isLocal2P = this.sim.isLocalTwoPlayerMode();
        $('p2ControlHint').style.display = isLocal2P ? 'inline' : 'none';
        $('p1PointerHint').textContent = isLocal2P
            ? (isEn ? 'LEFT HALF' : 'SOL EKRAN')
            : (config.mode === 'P2P' && this.p2p?.role === 'GUEST' ? uiStr('p2Touch', l) : uiStr('tapTouch', l));

        const activeMut = this.sim.getEffectiveMutator();
        const mutHudPill = $('mutatorHudPill');
        if (mutHudPill) {
            const showActiveMut = Boolean(activeMut && activeMut !== 'NONE' && MUTATORS[activeMut]);
            mutHudPill.classList.toggle('hidden', !showActiveMut);
            if (showActiveMut) {
                mutHudPill.textContent = localizeMutator(MUTATORS[activeMut], l).label;
            }
        }
        const renderBuffs = (elId, gun) => {
            const el = $(elId);
            if (!el) return;
            const maxA = gun.getEffectiveMaxAmmo(activeMut);
            const isCrit = isGunCritReady(gun, activeMut);
            let ammoText;
            if (gun.isReloading) {
                const rDur = typeof gun.getEffectiveReloadTime === 'function' ? gun.getEffectiveReloadTime(activeMut) : 1000;
                const rPct = Math.min(99, Math.max(0, Math.round(((this.sim.simTimeMs - gun.reloadStart) / Math.max(1, rDur)) * 100)));
                ammoText = isEn ? `${uiStr('reloadingPctFmt', l)} (${rPct}%)` : `${uiStr('reloadingPctFmt', l)} (%${rPct})`;
            } else {
                ammoText = `${uiStr('ammoPrefix', l)} ${gun.ammo}/${maxA}`;
            }
            const nodes = [mk('span', `buff-tag ${gun.isReloading ? 'reload' : (isCrit ? 'crit' : 'ammo')}`, ammoText)];
            const tags = [];
            if (gun.hasShield) tags.push([uiStr('buffShield', l), 'shield']);
            if (gun.empSlowTimer > 0) tags.push([`EMP ${uiStr('buffSlow', l)}`, 'slow']);
            if (gun.overchargeTimer > 0) tags.push([uiStr('buffOvercharge', l), 'crit']);
            if (gun.laserTimer > 0 || gun.mods.permanentLaser) tags.push([uiStr('buffLaser', l), 'reload']);
            if (gun.giantAmmoTimer > 0) tags.push([uiStr('buffGiant', l), 'crit']);
            if (gun.speedBoostTimer > 0) tags.push([uiStr('buffSpeed', l), 'shield']);
            for (const [txt, cls] of tags) {
                nodes.push(document.createTextNode(' • '), mk('span', `buff-tag ${cls}`, txt));
            }
            el.replaceChildren(...nodes);
        };

        renderBuffs('blueBuffText', blueGun);
        renderBuffs('redBuffText', redGun);

        this.renderCardChips('blueCardsRow', blueGun.cards);
        this.renderCardChips('redCardsRow', redGun.cards);
        this.renderSynergyChips('blueSynergyRow', blueGun.mods?.activeSynergies || []);
        this.renderSynergyChips('redSynergyRow', redGun.mods?.activeSynergies || []);
        this.renderTrainingToolbar();
    }

    openCardDraftModal(draft) {
        if (!draft) return;
        this.hideSynergyPopover();
        this.clearFocusedControl();
        this.hideRoundBanner();
        this.syncOnboardingStrip();
        const modal = $('cardDraftModal');
        const headerBadge = $('draftHeaderBadge');
        const label = $('draftRecipientLabel');
        const subhint = $('draftSubhint');
        const selfBuildEl = $('draftSelfBuild');
        const oppBuildEl = $('draftOpponentBuild');
        const grid = $('draftCardsGrid');
        const rerollBtn = $('btnDraftReroll');
        const pivotBtn = $('btnDraftSurvivalPivot');

        const isP2p = this.sim.config.mode === 'P2P';
        if (isP2p && this.p2p?.role === 'GUEST') {
            this.sim.pendingCardDraft = draft;
        }
        const isMyTurn = !isP2p ||
            (this.p2p?.role === 'HOST' && draft.recipientSide === 'blue') ||
            (this.p2p?.role === 'GUEST' && draft.recipientSide === 'red');

        if (headerBadge) {
            const isEn = this.lang === 'en';
            if (draft.kind === 'STAGE_CLEAR') {
                headerBadge.textContent = draft.flawlessBonus
                    ? (isEn ? 'FLAWLESS STAGE CLEAR • RARE+ & +1 REROLL' : 'KUSURSUZ AŞAMA ZAFERİ • NADİR+ & +1 YENİLEME')
                    : (isEn ? 'STAGE CLEAR • VICTORY DRAFT' : 'AŞAMA ZAFERİ • KART ÖDÜLÜ');
            } else if (draft.kind === 'SURVIVAL_WAVE' && draft.archetypeLabel) {
                headerBadge.textContent = isEn
                    ? `SURVIVAL WAVE • NEXT FOE: ${draft.archetypeLabel}`
                    : `HAYATTA KALMA • SIRADAKİ: ${draft.archetypeLabel}`;
            } else {
                headerBadge.textContent = uiStr('draftBadge', this.lang);
            }
        }

        label.textContent = draft.recipientLabel;
        label.style.color = draft.recipientSide === 'blue' ? '#38bdf8' : (this.persistentState.colorblindMode ? '#f59e0b' : '#f43f5e');
        const recipientGun = draft.recipientSide === 'red' ? this.sim.redGun : this.sim.blueGun;
        const oppGun = draft.recipientSide === 'red' ? this.sim.blueGun : this.sim.redGun;
        if (subhint) {
            if (!isMyTurn) {
                subhint.textContent = uiStr('draftWaitingOpponent', this.lang);
            } else {
                const winTarget = this.sim.getEffectiveWinScore();
                const isEn = this.lang === 'en';
                const weaponMode = this.sim.getEffectiveWeaponMode();
                let nextWeaponNote = '';
                if (weaponMode === 'DYNAMIC') {
                    nextWeaponNote = isEn ? 'Random Weapon' : 'Rastgele Silah';
                } else if (weaponMode === 'MIRROR') {
                    nextWeaponNote = isEn ? 'Mirror Random' : 'Eşit Rastgele';
                } else if (weaponMode === 'BOSS_ARSENAL') {
                    nextWeaponNote = isEn ? 'Random Pool' : 'Karışık Havuz';
                } else if (weaponMode === 'LADDER') {
                    const stepScore = draft.recipientSide === 'red'
                        ? (this.sim.config.mode === 'SURVIVAL' ? Math.max(0, this.sim.survivalWave - 1) : this.sim.redScore)
                        : this.sim.blueScore;
                    const nextKey = WEAPON_LADDER_ORDER[Math.min(WEAPON_LADDER_ORDER.length - 1, Math.max(0, stepScore))];
                    nextWeaponNote = localizeWeaponName(WEAPONS[nextKey], this.lang);
                } else if (WEAPONS[weaponMode]) {
                    const redP2Wpn = draft.recipientSide === 'red' && this.sim.config.p2WeaponMode && this.sim.config.p2WeaponMode !== 'SAME' && WEAPONS[this.sim.config.p2WeaponMode]
                        ? WEAPONS[this.sim.config.p2WeaponMode]
                        : WEAPONS[weaponMode];
                    nextWeaponNote = localizeWeaponName(redP2Wpn, this.lang);
                }
                const scoreSummary = this.sim.config.mode === 'SURVIVAL'
                    ? `${isEn ? 'WAVE' : 'DALGA'} ${this.sim.survivalWave} • ${isEn ? 'LIVES' : 'CAN'} ${this.sim.survivalLives}/3`
                    : `${isEn ? 'SCORE' : 'SKOR'} ${this.sim.blueScore}-${this.sim.redScore} (${isEn ? 'GOAL' : 'HEDEF'} ${winTarget})`;
                const weaponPart = nextWeaponNote ? ` • ${isEn ? 'Next' : 'Sıradaki'}: ${nextWeaponNote}` : '';
                subhint.textContent = `${scoreSummary}${weaponPart} — ${uiStr('draftSubhint', this.lang)}`;
            }
        }
        const formatCardBadges = (ids) => ids.map(id => {
            const rc = OVERDRIVE_CARDS.find(c => c.id === id);
            return rc ? localizeCard(rc, this.lang).badge : id;
        }).join(' • ');
        if (selfBuildEl) {
            const ownCards = recipientGun?.cards || [];
            const synBadges = (recipientGun?.mods?.activeSynergies || []).map(sid => {
                const rs = CARD_SYNERGIES.find(s => s.id === sid);
                return rs ? localizeSynergy(rs, this.lang).badge : sid;
            });
            if (ownCards.length > 0) {
                const ownText = `${formatCardBadges(ownCards)}${synBadges.length > 0 ? ` | ⚡ ${synBadges.join(' • ')}` : ''}`;
                selfBuildEl.textContent = this.lang === 'en'
                    ? `YOUR BUILD (${localizeWeaponName(recipientGun.weapon, this.lang)}): ${ownText}`
                    : `SENİN DİZİLİMİN (${localizeWeaponName(recipientGun.weapon, this.lang)}): ${ownText}`;
                selfBuildEl.classList.remove('hidden');
            } else {
                selfBuildEl.classList.add('hidden');
            }
        }
        if (oppBuildEl) {
            const oppCards = oppGun?.cards || [];
            if (oppCards.length > 0) {
                const oppBadges = formatCardBadges(oppCards);
                oppBuildEl.textContent = this.lang === 'en'
                    ? `OPPONENT BUILD (${localizeWeaponName(oppGun.weapon, this.lang)}): ${oppBadges}`
                    : `RAKİP DİZİLİMİ (${localizeWeaponName(oppGun.weapon, this.lang)}): ${oppBadges}`;
                oppBuildEl.classList.remove('hidden');
            } else {
                oppBuildEl.classList.add('hidden');
            }
        }
        const tierLabelMap = this.lang === 'en'
            ? { common: 'BOOST', rare: 'RARE', overdrive: 'OVERDRIVE' }
            : { common: 'TAKVİYE', rare: 'NADİR', overdrive: 'OVERDRIVE' };

        const ownedCards = recipientGun?.cards || [];
        const activeSynergies = recipientGun?.mods?.activeSynergies || [];
        const oppCards = oppGun?.cards || [];
        const oppHasShieldBuild = Boolean(oppGun?.hasShield || oppCards.includes('AEGIS_CORE') || oppCards.includes('VAMPIRIC_SHIELD'));
        const oppHasSwarmBuild = oppCards.some(cid => ['SPLIT_BARREL', 'HOMING_ARC', 'TURBO_CHAMBER', 'RICOCHET_PLUS'].includes(cid));
        const oppHasHeavyBuild = oppCards.some(cid => ['HEAVY_CALIBER', 'BLAST_CORE', 'GROWTH_SHOT'].includes(cid));

        const cards = draft.cards.map((rawCard, idx) => {
            const card = localizeCard(rawCard, this.lang);
            const wrap = document.createElement('div');
            wrap.className = 'draft-card-wrap';
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'draft-card';
            btn.dataset.cardIndex = String(idx);
            btn.dataset.tier = rawCard.tier || 'common';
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

            const isCounterPick = (oppHasShieldBuild && rawCard.id === 'SHIELD_PIERCE') ||
                (oppHasSwarmBuild && ['HEAVY_CALIBER', 'BLAST_CORE', 'VAMPIRIC_SHIELD', 'AEGIS_CORE'].includes(rawCard.id)) ||
                (oppHasHeavyBuild && ['AEGIS_CORE', 'FEATHER_FRAME', 'REVERSAL_ROUND', 'VAMPIRIC_SHIELD'].includes(rawCard.id));
            if (isCounterPick && (oppCards.length > 0 || oppGun?.hasShield)) {
                const counterEl = document.createElement('div');
                counterEl.className = 'draft-card-badge draft-counter-badge';
                counterEl.textContent = uiStr('counterCardBadge', this.lang);
                btn.appendChild(counterEl);
            }

            const cardPayload = () => ({
                id: rawCard.id,
                context: {
                    ownedCards,
                    pendingCardId: rawCard.id,
                    compact: false
                }
            });
            this.bindSynergyTrigger(btn, cardPayload, { clickToggle: false });

            const cardPreviewBtn = document.createElement('button');
            cardPreviewBtn.type = 'button';
            cardPreviewBtn.className = 'draft-card-preview-btn';
            cardPreviewBtn.appendChild(mkSvgIcon('M8 5v14l11-7z', 'syn-pop-bolt'));
            cardPreviewBtn.appendChild(document.createTextNode(`${card.name} • ${uiStr('synPreviewLabel', this.lang)}`));
            this.bindSynergyTrigger(cardPreviewBtn, cardPayload, { clickToggle: true, stopProp: true });

            const completingSyns = CARD_SYNERGIES.filter(syn =>
                !activeSynergies.includes(syn.id) &&
                syn.requires.includes(rawCard.id) &&
                syn.requires.every(req => req === rawCard.id || ownedCards.includes(req))
            );
            const synPreviewBtns = [];
            if (completingSyns.length > 0) {
                btn.classList.add('draft-syn-complete');
            }
            for (let si = 0; si < completingSyns.length; si++) {
                const completingSyn = completingSyns[si];
                const locSyn = localizeSynergy(completingSyn, this.lang);
                if (si === 0) btn.dataset.synergyId = completingSyn.id;
                const synHint = document.createElement('div');
                synHint.className = 'draft-card-badge draft-synergy-hint';
                synHint.style.color = '#fbbf24';
                synHint.style.marginTop = '4px';
                synHint.textContent = `⚡ ${locSyn.badge}`;
                btn.appendChild(synHint);

                const synPayload = () => ({
                    id: completingSyn.id,
                    context: {
                        ownedCards,
                        pendingCardId: rawCard.id,
                        compact: false
                    }
                });

                const pBtn = document.createElement('button');
                pBtn.type = 'button';
                pBtn.className = 'draft-syn-preview-btn';
                pBtn.appendChild(mkSvgIcon('M13 2L4 14h6l-1 8 9-12h-6l1-8z', 'syn-pop-bolt'));
                pBtn.appendChild(document.createTextNode(`${locSyn.name} • ${uiStr('synPreviewLabel', this.lang)}`));
                this.bindSynergyTrigger(pBtn, synPayload, { clickToggle: true, stopProp: true });
                synPreviewBtns.push(pBtn);
            }
            btn.addEventListener('click', (e) => {
                if (!isMyTurn) return;
                this.hideSynergyPopover();
                this.audio.init();
                e.currentTarget.blur();
                if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'GUEST') {
                    this.p2p.send({ t: 'DRAFT_PICK', index: idx });
                    return;
                }
                this.sim.pickDraftCard(idx);
                this.flush();
                if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'HOST' && this.p2p.connected) {
                    this.p2p.send({ t: 'STATE', snap: this.sim.getSnapshot(), reliable: true });
                }
            });
            wrap.appendChild(btn);
            const actionsWrap = document.createElement('div');
            actionsWrap.className = 'draft-preview-actions';
            actionsWrap.appendChild(cardPreviewBtn);
            for (let pi = 0; pi < synPreviewBtns.length; pi++) {
                actionsWrap.appendChild(synPreviewBtns[pi]);
            }
            wrap.appendChild(actionsWrap);
            return wrap;
        });

        grid.replaceChildren(...cards);

        if (rerollBtn) {
            const rerolls = draft.rerollsLeft ?? this.sim.draftRerollsLeft ?? 0;
            rerollBtn.style.display = this.sim.config.mode === 'TRAINING' ? 'none' : 'inline-flex';
            rerollBtn.disabled = !isMyTurn || rerolls <= 0;
            rerollBtn.textContent = `${uiStr('draftRerollBtn', this.lang)} (${rerolls})`;
        }

        if (pivotBtn) {
            const pivot = draft.survivalPivot;
            const showPivot = Boolean(pivot && isMyTurn && this.sim.config.mode === 'SURVIVAL');
            pivotBtn.classList.toggle('hidden', !showPivot);
            pivotBtn.disabled = !showPivot;
            if (showPivot) {
                const isEn = this.lang === 'en';
                pivotBtn.textContent = pivot === 'LIFE'
                    ? (isEn ? '+1 LIFE (SKIP CARD)' : '+1 CAN AL (KART YERİNE)')
                    : (isEn ? 'SHIELD + REROLL (SKIP CARD)' : 'KALKAN + YENİLEME (KART YERİNE)');
            }
        }

        modal.classList.remove('hidden');
    }

    closeCardDraftModal() {
        this.hideSynergyPopover();
        $('cardDraftModal').classList.add('hidden');
        if (this.sim.gameState !== 'CARD_DRAFT') {
            this.sim.pendingCardDraft = null;
        }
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
        this.hideSynergyPopover();
        this.hideRoundBanner();
        if (summary) this.sim.lastMatchSummary = summary;
        this.lastGameOverAtMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const modal = $('gameOverModal');
        const badge = $('matchOutcomeBadge');
        const headline = $('winnerHeadline');
        const subline = $('winnerSubline');
        const careerEl = $('careerSummaryLine');
        const unlockBanner = $('newlyUnlockedBanner');
        const nextStageBtn = $('btnNextStage');
        const replayBtn = $('btnKillcamReplay');
        const exportBtn = $('btnExportKillcam');
        const exportNote = $('killcamExportNote');
        const reviveBtn = $('btnPortalRevive');
        const playAgainBtn = $('btnPlayAgain');
        const tourEndWrap = $('tournamentEndWrap');
        const tourEndBracket = $('tournamentEndBracket');
        if (exportNote) exportNote.classList.add('hidden');

        const {
            blueWon, blueScore, redScore, mode, survivalWave, arcadeStageIndex,
            arcadeHasNextStage, arcadeWonTournament, trialIndex, trialHasNext,
            completedAllTrials, dailyStageIndex, dailyHasNext, completedDaily,
            dailyTotalElapsedMs, dailyMedal = 'NONE', bossRushIndex, bossRushHasNext,
            bossRushWonTournament, bossRushHeatLevel = 0,
            tournamentSummary = null, newlyUnlocked, accolades = [], sessionSetScore = null,
            rankProgress = null
        } = summary;
        const careerStats = this.sim.careerStats;
        const matchStats = summary.matchStats || this.sim.matchStats;
        const isEn = this.lang === 'en';
        const lossCol = this.persistentState.colorblindMode ? '#f59e0b' : '#f43f5e';
        this.clearFocusedControl();

        const setEnd = (bTxt, hTxt, hCol, sTxt) => {
            badge.textContent = bTxt;
            headline.textContent = hTxt;
            headline.style.color = hCol;
            subline.textContent = sTxt;
        };
        const scTxt = `${isEn ? 'SCORE' : 'SKOR'}: ${blueScore} - ${redScore}`;
        const medalLabel = dailyMedal === 'GOLD'
            ? uiStr('dailyMedalGold', this.lang)
            : (dailyMedal === 'SILVER'
                ? uiStr('dailyMedalSilver', this.lang)
                : (dailyMedal === 'BRONZE' ? uiStr('dailyMedalBronze', this.lang) : ''));
        const heatSuffix = bossRushHeatLevel > 0 ? ` • 🔥 HEAT ${bossRushHeatLevel}/4` : '';

        if (mode === 'SURVIVAL') {
            setEnd(
                (survivalWave || 1) >= 5 ? (isEn ? 'SURVIVAL • LEGEND RUN' : 'HAYATTA KALMA • EFSANE KOŞU') : (isEn ? 'SURVIVAL ENDED' : 'HAYATTA KALMA SONU'),
                isEn ? `REACHED WAVE ${survivalWave || 1}!` : `${survivalWave || 1}. DALGAYA ULAŞTIN!`,
                (survivalWave || 1) >= 5 ? '#34d399' : '#38bdf8',
                isEn ? `WAVES CLEARED: ${blueScore} • BEST: WAVE ${careerStats.bestSurvivalWave || survivalWave || 1}` : `TEMİZLENEN DALGA: ${blueScore} • REKOR: ${careerStats.bestSurvivalWave || survivalWave || 1}. DALGA`
            );
        } else if (mode === 'TRIALS' && completedAllTrials) {
            setEnd(
                isEn ? `TRIAL MASTER • ${TRIAL_STAGES.length}/${TRIAL_STAGES.length}` : `GÖREV USTASI • ${TRIAL_STAGES.length}/${TRIAL_STAGES.length}`,
                isEn ? 'ALL TRIALS CLEARED!' : 'TÜM GÖREVLER TAMAMLANDI!',
                '#34d399',
                `${scTxt} • ${isEn ? 'PRISM DAWN THEME UNLOCKED' : 'PRİZMA ŞAFAĞI TEMASI AÇILDI'}`
            );
        } else if (mode === 'TRIALS' && blueWon) {
            setEnd(
                isEn ? `TRIAL ${(trialIndex || 0) + 1}/${TRIAL_STAGES.length} CLEARED` : `GÖREV ${(trialIndex || 0) + 1}/${TRIAL_STAGES.length} TAMAMLANDI`,
                isEn ? 'TRIAL CLEARED!' : 'GÖREV BAŞARILI!',
                '#38bdf8',
                `${scTxt} • ${isEn ? 'NEXT TRIAL READY' : 'SIRADAKİ GÖREV AÇILDI'}`
            );
        } else if (mode === 'DAILY' && completedDaily) {
            const sec = ((dailyTotalElapsedMs || 1) / 1000).toFixed(1);
            const days = careerStats.dailyStreak || 1;
            const medalCol = dailyMedal === 'GOLD' ? '#facc15' : (dailyMedal === 'SILVER' ? '#e2e8f0' : '#34d399');
            setEnd(
                (isEn ? 'DAILY CONQUERED • 3/3' : 'GÜNLÜK ZAFER • 3/3') + (medalLabel ? ` • ★ ${medalLabel}` : ''),
                isEn ? 'DAILY RUN COMPLETE!' : 'GÜNLÜK MÜCADELE TAMAMLANDI!',
                medalCol,
                isEn ? `TIME: ${sec}s • STREAK: ${days} ${days === 1 ? 'DAY' : 'DAYS'}` : `SÜRE: ${sec}s • SERİ: ${days} GÜN`
            );
        } else if (mode === 'DAILY' && blueWon) {
            setEnd(isEn ? `DAILY ${(dailyStageIndex || 0) + 1}/3 CLEARED` : `GÜNLÜK ${(dailyStageIndex || 0) + 1}/3 TAMAMLANDI`, isEn ? 'DAILY STAGE CLEARED!' : 'GÜNLÜK AŞAMA GEÇİLDİ!', '#38bdf8', scTxt);
        } else if (mode === 'BOSS_RUSH' && bossRushWonTournament) {
            setEnd(
                (isEn ? `BOSS RUSH CHAMPION • ${BOSS_RUSH_STAGES.length}/${BOSS_RUSH_STAGES.length}` : `BOSS RUSH ŞAMPİYONU • ${BOSS_RUSH_STAGES.length}/${BOSS_RUSH_STAGES.length}`) + heatSuffix,
                isEn ? 'ALL BOSSES DEFEATED!' : 'TÜM BOSSLAR DÜŞTÜ!',
                bossRushHeatLevel >= 3 ? '#fbbf24' : '#34d399',
                `${scTxt} • ${isEn ? 'BOSS HUNTER' : 'BOSS AVCISI'}${heatSuffix}`
            );
        } else if (mode === 'BOSS_RUSH' && blueWon) {
            setEnd(
                (isEn ? `BOSS ${(bossRushIndex || 0) + 1}/${BOSS_RUSH_STAGES.length} DEFEATED` : `BOSS ${(bossRushIndex || 0) + 1}/${BOSS_RUSH_STAGES.length} DÜŞTÜ`) + heatSuffix,
                isEn ? 'BOSS SLAIN!' : 'BOSS AVLANDI!',
                '#38bdf8',
                `${scTxt}${heatSuffix}`
            );
        } else if (arcadeWonTournament) {
            setEnd(isEn ? 'ARCADE CHAMPION • 5/5' : 'ARCADE ŞAMPİYONU • 5/5', isEn ? 'OMEGA AEGIS DEFEATED!' : 'OMEGA AEGIS DÜŞTÜ!', '#34d399', `${scTxt} • ${isEn ? 'ARENA LEGEND' : 'ARENA EFSANESİ ÜNVANI KAZANILDI'}`);
        } else if (mode === 'TOURNAMENT' && tournamentSummary) {
            if (tournamentSummary.champion) {
                setEnd(
                    `${uiStr('tournamentChampionBadge', this.lang)} • ${tournamentSummary.size}P`,
                    `🏆 ${tournamentSummary.champion}!`,
                    '#fbbf24',
                    `${tournamentSummary.completedMatch?.blueName || 'P1'} ${blueScore} - ${redScore} ${tournamentSummary.completedMatch?.redName || 'P2'}`
                );
            } else {
                const winnerName = tournamentSummary.completedMatch?.winnerName || (blueWon ? 'P1' : 'P2');
                const nextMatchObj = tournamentSummary.nextMatch?.match;
                const nextLabel = nextMatchObj ? `${nextMatchObj.blueName || 'TBD'} vs ${nextMatchObj.redName || 'TBD'}` : '';
                setEnd(
                    `${uiStr('tournamentWord', this.lang)} • ${tournamentSummary.size}P`,
                    isEn ? `${winnerName} ADVANCES!` : `${winnerName} TUR ATLADI!`,
                    blueWon ? '#38bdf8' : lossCol,
                    `${blueScore} - ${redScore}${nextLabel ? ` • ${isEn ? 'NEXT:' : 'SIRADAKİ:'} ${nextLabel}` : ''}`
                );
            }
        } else if (mode === 'ARCADE' && blueWon) {
            setEnd(isEn ? `STAGE ${arcadeStageIndex + 1}/5 CLEARED` : `AŞAMA ${arcadeStageIndex + 1}/5 TEMİZLENDİ`, isEn ? 'STAGE VICTORY!' : 'AŞAMA ZAFERİ!', '#38bdf8', `${scTxt} • ${isEn ? 'NEXT RIVAL READY' : 'SIRADAKİ RAKİP HAZIR'}`);
        } else if (blueWon) {
            setEnd(
                isEn ? 'VICTORY' : 'ZAFER',
                (mode === 'PVP' || mode === 'P2P') ? (isEn ? 'BLUE DUELIST (P1) WINS!' : 'MAVİ NİŞANCI (P1) KAZANDI!') : (isEn ? 'VICTORY IS YOURS!' : 'ZAFER SENİN!'),
                '#38bdf8',
                `${scTxt} • ${isEn ? 'RECOIL MASTERY' : 'ÜSTÜN GERİ TEPME HAKİMİYETİ'}`
            );
        } else {
            setEnd(
                mode === 'ARCADE'
                    ? (isEn ? `STAGE ${arcadeStageIndex + 1}/5 DEFEAT` : `AŞAMA ${arcadeStageIndex + 1}/5 MAĞLUBİYET`)
                    : (mode === 'TRIALS' ? (isEn ? `TRIAL ${(trialIndex || 0) + 1}/${TRIAL_STAGES.length} FAILED` : `GÖREV ${(trialIndex || 0) + 1}/${TRIAL_STAGES.length} BAŞARISIZ`) : (isEn ? 'DEFEAT' : 'MAĞLUBİYET')),
                (mode === 'PVP' || mode === 'P2P') ? (isEn ? 'CRIMSON DUELIST (P2) WINS!' : 'KIRMIZI NİŞANCI (P2) KAZANDI!') : (isEn ? 'AI WINS!' : 'YAPAY ZEKA KAZANDI!'),
                lossCol,
                isEn ? scTxt : `${scTxt} • BALİSTİK HESAPLAMA ÜSTÜNLÜĞÜ`
            );
        }

        const rankUpEl = $('rankUpBanner');
        if (rankUpEl) {
            const rkNow = this.getLocalizedCareerRank();
            if (rankProgress?.promoted) {
                rankUpEl.textContent = `★ ${uiStr('rankUpHeadline', this.lang)} → ${rkNow.title} (+${rankProgress.pointsDelta || 0} XP)`;
                rankUpEl.style.borderColor = `${rkNow.color}aa`;
                rankUpEl.classList.remove('hidden');
            } else if ((rankProgress?.pointsDelta || 0) > 0) {
                rankUpEl.textContent = `+${rankProgress.pointsDelta} XP • ${rkNow.title} (${rkNow.points} XP)`;
                rankUpEl.style.borderColor = `${rkNow.color}55`;
                rankUpEl.classList.remove('hidden');
            } else {
                rankUpEl.classList.add('hidden');
            }
        }

        if (newlyUnlocked && newlyUnlocked.length > 0) {
            const names = newlyUnlocked.map(id => {
                const rawAch = ACHIEVEMENTS.find(a => a.id === id);
                return rawAch ? localizeAchievement(rawAch, this.lang).title : id;
            });
            unlockBanner.style.display = 'block';
            unlockBanner.textContent = isEn ? `UNLOCKED: ${names.join(' • ')}` : `YENİ BAŞARIM AÇILDI: ${names.join(' • ')}`;
        } else {
            unlockBanner.style.display = 'none';
        }

        careerEl.textContent = isEn
            ? `CAREER: ${careerStats.matches} MATCHES • WINS: ${careerStats.aiWins} • DAILY: ${careerStats.dailyClears || 0} (${careerStats.dailyStreak || 0}d) • PARRIES: ${careerStats.totalParries}`
            : `KARİYER: ${careerStats.matches} MAÇ • AI ZAFER: ${careerStats.aiWins} • GÜNLÜK: ${careerStats.dailyClears || 0} (${careerStats.dailyStreak || 0}g) • PARRY: ${careerStats.totalParries}`;

        this.setSplitStat('statShots', matchStats.shotsFired || { blue: 0, red: 0 });
        $('statParries').textContent = String(matchStats.bulletParries || 0);
        this.setSplitStat('statNearMiss', matchStats.nearMisses || { blue: 0, red: 0 });
        this.setSplitStat('statCrates', matchStats.cratesCollected || { blue: 0, red: 0 });
        this.setSplitStat('statFastReloads', matchStats.fastReloads || { blue: 0, red: 0 });
        this.setSplitStat('statStyleKills', {
            blue: (matchStats.ricochetKills?.blue || 0) + (matchStats.airKills?.blue || 0),
            red: (matchStats.ricochetKills?.red || 0) + (matchStats.airKills?.red || 0)
        });

        if (tourEndWrap && tourEndBracket) {
            const hasTourBracket = mode === 'TOURNAMENT' && Boolean(tournamentSummary?.bracket);
            tourEndWrap.classList.toggle('hidden', !hasTourBracket);
            if (hasTourBracket) this.renderBracketTree(tourEndBracket, tournamentSummary.bracket);
            else tourEndBracket.replaceChildren();
        }

        if (playAgainBtn) {
            playAgainBtn.textContent = mode === 'TOURNAMENT' ? uiStr('tournamentNewBtn', this.lang) : uiStr('btnPlayAgain', this.lang);
        }

        const setNext = (txt) => {
            nextStageBtn.style.display = txt ? 'inline-flex' : 'none';
            if (txt) nextStageBtn.textContent = txt;
        };
        if (trialHasNext) setNext(isEn ? `START TRIAL ${(trialIndex || 0) + 2}/${TRIAL_STAGES.length}` : `GÖREV ${(trialIndex || 0) + 2}/${TRIAL_STAGES.length} BAŞLAT`);
        else if (dailyHasNext) setNext(isEn ? `START DAILY ${(dailyStageIndex || 0) + 2}/3` : `GÜNLÜK ${(dailyStageIndex || 0) + 2}/3 BAŞLAT`);
        else if (bossRushHasNext) setNext(isEn ? `NEXT BOSS ${(bossRushIndex || 0) + 2}/${BOSS_RUSH_STAGES.length}` : `SONRAKİ BOSS ${(bossRushIndex || 0) + 2}/${BOSS_RUSH_STAGES.length}`);
        else if (arcadeHasNextStage) setNext(isEn ? `START STAGE ${arcadeStageIndex + 2}/5` : `AŞAMA ${arcadeStageIndex + 2}/5 BAŞLAT`);
        else if (mode === 'TOURNAMENT' && tournamentSummary?.hasNextMatch && tournamentSummary.nextMatch?.match) {
            const nm = tournamentSummary.nextMatch.match;
            setNext(`${uiStr('tournamentNextMatchBtn', this.lang)} (${nm.blueName} vs ${nm.redName})`);
        } else {
            setNext('');
        }

        const hasKillcam = Boolean(this.replayRecorder && this.replayRecorder.hasReplay());
        const hasBestClip = Boolean(this.replayRecorder && typeof this.replayRecorder.hasBestHighlight === 'function' && this.replayRecorder.hasBestHighlight());
        const playOfMatchBtn = $('btnPlayOfMatch');
        if (playOfMatchBtn) {
            playOfMatchBtn.style.display = hasBestClip ? 'inline-flex' : 'none';
            playOfMatchBtn.textContent = `★ ${uiStr('playOfMatchBtn', this.lang)}`;
        }
        if (replayBtn) {
            replayBtn.style.display = hasKillcam ? 'inline-flex' : 'none';
        }
        if (exportBtn) {
            exportBtn.style.display = hasKillcam ? 'inline-flex' : 'none';
            exportBtn.disabled = false;
            exportBtn.textContent = uiStr('btnExportKillcam', this.lang);
        }
        if (reviveBtn) {
            const showRevive = Boolean(this.portal && this.portal.canRewardedRevive() && mode === 'SURVIVAL' && !summary?.survivalReviveUsed);
            reviveBtn.style.display = showRevive ? 'inline-flex' : 'none';
        }
        if (playAgainBtn) {
            const hasHigherPriorityPrimary =
                Boolean(nextStageBtn && nextStageBtn.style.display !== 'none') ||
                Boolean(reviveBtn && reviveBtn.style.display !== 'none');
            playAgainBtn.classList.toggle('primary-btn', !hasHigherPriorityPrimary);
            playAgainBtn.classList.toggle('secondary-btn', hasHigherPriorityPrimary);
        }

        const recapEl = $('gameOverRecap');
        if (recapEl) {
            const roundHistory = Array.isArray(summary.roundHistory) ? summary.roundHistory : (this.sim.roundHistory || []);
            const shieldsBroken = matchStats.shieldsBroken || { blue: 0, red: 0 };
            const bestParry = matchStats.bestParryCombo || 0;
            const blueCards = Array.isArray(summary.blueCards) ? summary.blueCards : (this.sim.blueGun?.cards || []);
            const redCards = Array.isArray(summary.redCards) ? summary.redCards : (this.sim.redGun?.cards || []);
            const blueSyns = Array.isArray(summary.blueSynergies) ? summary.blueSynergies : (this.sim.blueGun?.mods?.activeSynergies || []);
            const redSyns = Array.isArray(summary.redSynergies) ? summary.redSynergies : (this.sim.redGun?.mods?.activeSynergies || []);
            const hasRecap = roundHistory.length > 0 || shieldsBroken.blue > 0 || shieldsBroken.red > 0 || bestParry >= 2 || blueCards.length > 0 || redCards.length > 0;
            recapEl.classList.toggle('hidden', !hasRecap);
            if (hasRecap) {
                const sections = [];
                const isRedHuman = mode === 'PVP' || mode === 'P2P' || (mode === 'TOURNAMENT' && !tournamentSummary?.completedMatch?.redIsBot);
                if (roundHistory.length > 0) {
                    const roundsWrap = document.createElement('div');
                    roundsWrap.className = 'recap-rounds';
                    const tagLabels = isEn
                        ? { RICOCHET: 'BANK', AIR: 'AIR', AIR_SNIPE: 'AIR', BARREL: 'BARREL', PARRY: 'PARRY', RALLY: 'RALLY', FAST: 'BLITZ', CRIT: 'CRIT', COMEBACK: 'COMEBACK', CLUTCH: 'CLUTCH' }
                        : { RICOCHET: 'SEKME', AIR: 'HAVA', AIR_SNIPE: 'HAVA', BARREL: 'VARİL', PARRY: 'PARRY', RALLY: 'RALLİ', FAST: 'HIZLI', CRIT: 'KRİTİK', COMEBACK: 'DÖNÜŞ', CLUTCH: 'CLUTCH' };
                    const slice = roundHistory.slice(-10);
                    if (roundHistory.length > slice.length) {
                        roundsWrap.appendChild(mk('span', 'recap-pill', `+${roundHistory.length - slice.length}`));
                    }
                    slice.forEach((r) => {
                        const isBlueWin = r.winner === 'blue';
                        const wpnId = r.killerWeapon || (isBlueWin ? r.blueWeapon : r.redWeapon);
                        const wpnObj = wpnId && WEAPONS[wpnId] ? localizeWeaponName(WEAPONS[wpnId], this.lang) : '';
                        const wpnShort = wpnObj ? ` • ${wpnObj.split(' ')[0]}` : '';
                        const durTxt = r.durationSec ? ` ${r.durationSec}s` : '';
                        const tags = Array.isArray(r.tags) ? r.tags.map(t => tagLabels[t] || t).filter(Boolean) : [];
                        const tagsTxt = tags.length > 0 ? ` ⚡${tags.join('/')}` : '';
                        const sideLabel = isBlueWin ? 'P1' : (isRedHuman ? 'P2' : 'AI');
                        const tag = `R${r.round} ${sideLabel}${wpnShort}${durTxt}${tagsTxt}`;
                        roundsWrap.appendChild(mk('span', `recap-pill ${isBlueWin ? 'blue' : 'red'}`, tag));
                    });
                    sections.push(roundsWrap);
                }
                const metaParts = [];
                if ((matchStats.matchElapsedMs || 0) >= 1000) {
                    const totSec = Math.round(matchStats.matchElapsedMs / 1000);
                    const mm = Math.floor(totSec / 60);
                    const ss = String(totSec % 60).padStart(2, '0');
                    metaParts.push(`${isEn ? 'DURATION' : 'SÜRE'}: ${mm}:${ss}`);
                }
                const shotsBlue = matchStats.shotsFired?.blue || 0;
                const shotsRed = matchStats.shotsFired?.red || 0;
                if (shotsBlue > 0 || shotsRed > 0) {
                    metaParts.push(`${isEn ? 'SHOTS' : 'ATIŞ'}: ${shotsBlue} / ${shotsRed}`);
                }
                if (shieldsBroken.blue > 0 || shieldsBroken.red > 0) {
                    metaParts.push(`${isEn ? 'SHIELDS BROKEN' : 'KIRILAN KALKAN'}: ${shieldsBroken.blue} / ${shieldsBroken.red}`);
                }
                if (bestParry >= 2) {
                    metaParts.push(`${isEn ? 'BEST PARRY STREAK' : 'EN İYİ PARRY SERİSİ'}: ${bestParry}x`);
                }
                if ((matchStats.capacitorOverloads || 0) > 0) {
                    metaParts.push(`EMP: ${matchStats.capacitorOverloads}`);
                }
                if (metaParts.length > 0) {
                    sections.push(mk('div', 'recap-meta', metaParts.join(' • ')));
                }
                if (blueCards.length > 0 || redCards.length > 0) {
                    const fmtBuild = (cards, syns) => {
                        const cBadges = cards.map(id => {
                            const rc = OVERDRIVE_CARDS.find(c => c.id === id);
                            return rc ? localizeCard(rc, this.lang).badge : id;
                        }).join(', ');
                        const sBadges = syns.map(sid => {
                            const rs = CARD_SYNERGIES.find(s => s.id === sid);
                            return rs ? localizeSynergy(rs, this.lang).badge : sid;
                        }).join(', ');
                        return sBadges ? `${cBadges} ⚡${sBadges}` : cBadges;
                    };
                    const buildRow = document.createElement('div');
                    buildRow.className = 'recap-build-row';
                    if (blueCards.length > 0) {
                        buildRow.appendChild(mk('span', 'recap-pill blue', `P1: ${fmtBuild(blueCards, blueSyns)}`));
                    }
                    if (redCards.length > 0) {
                        const redTag = isRedHuman ? 'P2' : 'AI';
                        buildRow.appendChild(mk('span', 'recap-pill red', `${redTag}: ${fmtBuild(redCards, redSyns)}`));
                    }
                    sections.push(buildRow);
                }
                recapEl.replaceChildren(...sections);
            } else {
                recapEl.replaceChildren();
            }
        }

        const setLine = $('sessionSetLine');
        if (setLine) {
            const set = sessionSetScore || this.sim.sessionSetScore || { blue: 0, red: 0 };
            const showSet = (mode === 'AI' || mode === 'PVP' || mode === 'P2P') && (set.blue + set.red > 0);
            setLine.classList.toggle('hidden', !showSet);
            if (showSet) {
                setLine.textContent = `${uiStr('sessionSetPrefix', this.lang)}: ${set.blue} - ${set.red}`;
            }
        }

        const accWrap = $('accoladesWrap');
        const accRow = $('accoladesRow');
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

        const masteryWrap = $('gameOverMasteryWrap');
        const masteryRow = $('gameOverMastery');
        if (masteryWrap && masteryRow) {
            const isSoloProgressMode = mode !== 'PVP' && mode !== 'TOURNAMENT' && mode !== 'P2P' && mode !== 'TRAINING';
            const gainMap = isSoloProgressMode ? (summary.weaponKillsByBlue || {}) : {};
            const usedIds = isSoloProgressMode ? Object.keys(gainMap).filter(k => WEAPONS[k]) : [];
            const curBlueWpn = summary.blueWeapon || this.sim.blueGun?.weapon?.id;
            if (isSoloProgressMode && curBlueWpn && WEAPONS[curBlueWpn] && !usedIds.includes(curBlueWpn)) {
                usedIds.unshift(curBlueWpn);
            }
            const topIds = usedIds.slice(0, 4);
            masteryWrap.classList.toggle('hidden', !isSoloProgressMode || topIds.length === 0);
            if (isSoloProgressMode && topIds.length > 0) {
                const nodes = topIds.map(wId => {
                    const wObj = WEAPONS[wId];
                    const wName = localizeWeaponName(wObj, this.lang);
                    const totalKo = Number(careerStats.weaponKills?.[wId] || 0);
                    const gainKo = Number(gainMap[wId] || 0);
                    const tierInfo = totalKo >= 25
                        ? { label: isEn ? '★ GOLD' : '★ ALTIN', target: 25, color: '#fbbf24', maxed: true }
                        : (totalKo >= 10
                            ? { label: isEn ? 'SILVER → GOLD' : 'GÜMÜŞ → ALTIN', target: 25, color: '#e2e8f0', maxed: false }
                            : (totalKo >= 3
                                ? { label: isEn ? 'BRONZE → SILVER' : 'BRONZ → GÜMÜŞ', target: 10, color: '#f59e0b', maxed: false }
                                : { label: isEn ? '→ BRONZE' : '→ BRONZ', target: 3, color: '#38bdf8', maxed: false }));
                    const pct = Math.min(100, Math.round((totalKo / Math.max(1, tierInfo.target)) * 100));
                    const box = mk('div', 'mastery-bar-item');
                    const head = mk('div', 'mastery-bar-head', null, box);
                    mk('span', 'mastery-bar-name', wName, head);
                    const progTxt = tierInfo.maxed ? `${totalKo} KO` : `${totalKo}/${tierInfo.target}`;
                    const metaTxt = `${gainKo > 0 ? `+${gainKo} KO • ` : ''}${progTxt} (${tierInfo.label})`;
                    mk('span', 'mastery-bar-meta', metaTxt, head);
                    const track = mk('div', 'mastery-bar-track', null, box);
                    const fill = mk('div', 'mastery-bar-fill', null, track);
                    fill.style.width = `${pct}%`;
                    fill.style.background = tierInfo.color;
                    return box;
                });
                masteryRow.replaceChildren(...nodes);
            } else {
                masteryRow.replaceChildren();
            }
        }
        this.renderCareerRankWidgets();

        const randRematchBtn = $('btnRandomRematch');
        if (randRematchBtn) {
            const allowRandom = mode === 'AI' || mode === 'PVP' || mode === 'P2P';
            randRematchBtn.style.display = allowRandom ? 'inline-flex' : 'none';
        }
        this.updateP2pRematchStatus(this.p2pRematchState);

        this.syncOnboardingStrip();
        modal.classList.remove('hidden');
    }

    processEvents(events) {
        this.renderer.processEvents(events);
        this.audio.handleEvents(events);

        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            if (ev.type === 'HUD_DIRTY') {
                this.updateHudLabels();
                if (this.sim.config.mode === 'TRAINING') this.updateTrainingTelemetry();
                this.syncOnboardingStrip();
            } else if (ev.type === 'SFX') {
                if (ev.name === 'SHOT') {
                    if (this.sim.config.mode === 'TRAINING') this.updateTrainingTelemetry();
                    if (this.sim.matchStats?.shotsFired?.blue > 0) this.advanceOnboarding('TAP');
                } else if (ev.name === 'FOCUS_SNAP' && ev.isBlue !== false) {
                    this.advanceOnboarding('HOLD');
                }
            } else if (ev.type === 'SCORE_UPDATED') {
                this.updateScoreBoard();
                this.syncOnboardingStrip();
            } else if (ev.type === 'BANNER') {
                this.showRoundBanner(ev.title, ev.subtitle, ev.color, ev.duration);
                this.syncOnboardingStrip();
            } else if (ev.type === 'CARD_DRAFT_OPEN') {
                this.openCardDraftModal(ev.draft);
            } else if (ev.type === 'CARD_DRAFT_CLOSE') {
                this.closeCardDraftModal();
                this.syncOnboardingStrip();
            } else if (ev.type === 'GAME_OVER') {
                this.showGameOverModal(ev.summary);
            } else if (ev.type === 'CONFIG_SYNC' && ev.config) {
                const isRemoteGuestSync = this.sim.config.mode === 'P2P' && this.p2p?.role === 'GUEST';
                this.menuDraft = {
                    ...ev.config,
                    p2WeaponMode: ev.config.p2WeaponMode || 'SAME',
                    customRules: { ...DEFAULT_CUSTOM_RULES, ...(ev.config.customRules || {}) }
                };
                this.syncMenuControls();
                if (!isRemoteGuestSync) {
                    this.persistentState.config = {
                        ...this.sim.config,
                        customRules: { ...DEFAULT_CUSTOM_RULES, ...(this.sim.config.customRules || {}) }
                    };
                    this.onSaveState();
                }
            } else if (ev.type === 'RESET_VISUALS') {
                this.hideSynergyPopover();
                this.closeCardDraftModal();
                $('gameOverModal').classList.add('hidden');
                if (this.sim.gameState !== 'MENU') {
                    $('menuModal').classList.add('hidden');
                }
                this.updateP2pRematchStatus({ localVoted: false, remoteVoted: false });
                this.updateScoreBoard();
                this.updateHudLabels();
                if (this.sim.config.mode === 'TRAINING') this.updateTrainingTelemetry();
                this.syncOnboardingStrip();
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
                arcadeStageIndex: keepStage ? this.sim.arcadeStageIndex : 0,
                keepTrialStage: keepTrial,
                trialIndex: this.sim.trialIndex,
                keepDailyStage: keepDaily,
                dailyStageIndex: keepDaily ? this.sim.dailyStageIndex : 0,
                keepBossRushStage: keepBossRush,
                bossRushIndex: keepBossRush ? this.sim.bossRushIndex : 0,
                bossRushHeatMods: [...this.bossRushHeatMods],
                restoreStageCards: Boolean(keepStage || keepDaily || keepBossRush),
                keepStageCards: false,
                matchSeed: null,
                tournamentSize: this.tournamentSize,
                tournamentPlayersRaw: this.tournamentPlayersRaw,
                tournamentCupFormat: this.tournamentCupFormat
            });
        }
        this.flush();
        this.triggerSplitGuide();
        this.focusCanvas();
    }

    bindSegmentedControl(containerId, configKey, parseValue = (val) => val) {
        const container = document.getElementById(containerId);
        if (!container) return;
        const buttons = container.querySelectorAll('.seg-btn');
        buttons.forEach(btn => {
            btn.addEventListener('click', () => {
                this.audio?.init?.();
                this.audio?.playUiTick?.();
                buttons.forEach(b => {
                    b.classList.remove('selected');
                    b.setAttribute('aria-pressed', 'false');
                });
                btn.classList.add('selected');
                btn.setAttribute('aria-pressed', 'true');
                this.menuDraft[configKey] = parseValue(btn.dataset.val);
                if (configKey === 'mode' || configKey === 'mutator' || configKey === 'arena') {
                    this.applyModeBlockState(this.menuDraft.mode);
                }
                if (configKey === 'weaponMode') this.updateWeaponDescNote();
                this.updateMenuSummary();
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

        const p2WpnSelect = $('p2WeaponSelect');
        if (p2WpnSelect) {
            p2WpnSelect.addEventListener('change', (e) => {
                const val = e.currentTarget.value || 'SAME';
                this.menuDraft.p2WeaponMode = (val === 'SAME' || WEAPONS[val]) ? val : 'SAME';
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }

        const ensureDraftCustomRules = () => {
            if (!this.menuDraft.customRules || typeof this.menuDraft.customRules !== 'object') {
                this.menuDraft.customRules = { ...DEFAULT_CUSTOM_RULES };
            }
            return this.menuDraft.customRules;
        };
        const gravSlider = $('customGravSlider');
        if (gravSlider) {
            gravSlider.addEventListener('input', (e) => {
                const cr = ensureDraftCustomRules();
                cr.gravityScale = Math.round(Math.max(50, Math.min(150, Number(e.currentTarget.value) || 100))) / 100;
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }
        const speedSlider = $('customSpeedSlider');
        if (speedSlider) {
            speedSlider.addEventListener('input', (e) => {
                const cr = ensureDraftCustomRules();
                cr.bulletSpeedScale = Math.round(Math.max(70, Math.min(140, Number(e.currentTarget.value) || 100))) / 100;
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }
        const bounceSelect = $('customBounceSelect');
        if (bounceSelect) {
            bounceSelect.addEventListener('change', (e) => {
                const cr = ensureDraftCustomRules();
                cr.extraBounces = Math.max(0, Math.min(3, parseInt(e.currentTarget.value, 10) || 0));
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }
        const customShieldBtn = $('btnCustomShield');
        if (customShieldBtn) {
            customShieldBtn.addEventListener('click', () => {
                const cr = ensureDraftCustomRules();
                cr.startShield = !cr.startShield;
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }
        const customResetBtn = $('btnCustomReset');
        if (customResetBtn) {
            customResetBtn.addEventListener('click', () => {
                this.menuDraft.customRules = { ...DEFAULT_CUSTOM_RULES };
                this.updateMenuSummary();
                this.updateMenuDirtyNote();
            });
        }

        const keyPresetSelect = $('keyPresetSelect');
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

        $('tabBtnMatch').addEventListener('click', () => this.switchMenuTab('MATCH'));
        $('tabBtnWorkshop').addEventListener('click', () => this.switchMenuTab('WORKSHOP'));

        $('btnMenu').addEventListener('click', (e) => {
            if (this.sim.gameState === 'MENU') this.closePauseMenu();
            else this.openPauseMenu();
            e.currentTarget.blur();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        $('btnResumeMatch').addEventListener('click', (e) => {
            e.currentTarget.blur();
            this.closePauseMenu();
        });

        $('btnStartMatch').addEventListener('click', async (e) => {
            this.audio.init();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
                this.p2p.close();
                this.p2pWasConnected = false;
            }
            if (this.onCommercialBreak) await this.onCommercialBreak();
            this.commitMenuDraft();
            const tourInput = $('tournamentPlayersInput');
            if (tourInput) this.tournamentPlayersRaw = tourInput.value;
            if (this.sim.config.mode === 'P2P' && this.p2p && this.p2p.role === 'GUEST') {
                this.closePauseMenu();
                return;
            }
            if (this.sim.config.mode === 'P2P' && this.p2p && this.p2p.transport === 'NONE' && this.onStartP2pHost) {
                const code = $('p2pRoomCodeInput')?.value || generateRoomCode();
                this.onStartP2pHost({ transport: 'BROADCAST', roomCode: code });
            } else {
                this.sim.restartMatch(true, {
                    arcadeStageIndex: 0,
                    dailyStageIndex: 0,
                    bossRushIndex: 0,
                    bossRushHeatMods: [...this.bossRushHeatMods],
                    keepTrialStage: this.sim.config.mode === 'TRIALS',
                    trialIndex: this.selectedTrialIndex,
                    matchSeed: null,
                    tournamentSize: this.tournamentSize,
                    tournamentPlayersRaw: this.tournamentPlayersRaw,
                    tournamentCupFormat: this.tournamentCupFormat
                });
                this.flush();
                this.triggerSplitGuide();
                this.focusCanvas();
            }
            this.renderTrainingToolbar();
        });

        const tourFormatSelect = $('tournamentFormatSelect');
        if (tourFormatSelect) {
            tourFormatSelect.querySelectorAll('.seg-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const fmt = ['SOLO_CUP', 'COUCH_2P', 'MIXED'].includes(btn.dataset.val) ? btn.dataset.val : 'COUCH_2P';
                    this.tournamentCupFormat = fmt;
                    this.sim.tournamentCupFormat = fmt;
                    this.renderTournamentBracketPreview();
                    this.updateMenuSummary();
                });
            });
        }

        const tourSizeSelect = $('tournamentSizeSelect');
        if (tourSizeSelect) {
            tourSizeSelect.querySelectorAll('.seg-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.tournamentSize = Number(btn.dataset.val) === 8 ? 8 : 4;
                    this.sim.tournamentSize = this.tournamentSize;
                    this.renderTournamentBracketPreview();
                });
            });
        }

        const tourPlayersInput = $('tournamentPlayersInput');
        if (tourPlayersInput) {
            tourPlayersInput.addEventListener('input', () => {
                this.tournamentPlayersRaw = tourPlayersInput.value;
                this.sim.tournamentPlayersRaw = this.tournamentPlayersRaw;
                this.renderTournamentBracketPreview();
            });
        }

        const copyRuleBtn = $('btnCopyRuleLink');
        if (copyRuleBtn) {
            copyRuleBtn.addEventListener('click', async () => {
                const tourInput = $('tournamentPlayersInput');
                if (tourInput) this.tournamentPlayersRaw = tourInput.value;
                const roomInput = $('p2pRoomCodeInput');
                const extras = {};
                if (this.menuDraft.mode === 'TOURNAMENT') {
                    extras.tournamentSize = this.tournamentSize;
                    extras.tournamentPlayersRaw = this.tournamentPlayersRaw;
                    extras.tournamentCupFormat = this.tournamentCupFormat;
                } else if (this.menuDraft.mode === 'P2P' && roomInput?.value?.trim()) {
                    extras.roomCode = roomInput.value.trim();
                }
                const shareHash = encodeMatchShareHash(this.menuDraft, this.sim.activeMatchSeed, extras);
                const baseHref = typeof window !== 'undefined' && window.location ? window.location.href.split('#')[0] : '';
                const shareUrl = `${baseHref}${shareHash}`;
                try {
                    if (typeof window !== 'undefined' && window.location) {
                        window.location.hash = shareHash;
                    }
                } catch (_) { /* noop */ }
                try {
                    if (navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(shareUrl);
                    }
                } catch (_) { /* Clipboard access may be blocked on local origins */ }
                const note = $('menuShareNote');
                if (note) {
                    note.textContent = `${uiStr('ruleLinkCopied', this.lang)} (${shareHash})`;
                    note.classList.remove('hidden');
                }
            });
        }

        $('btnPlayAgain').addEventListener('click', (e) => {
            e.currentTarget.blur();
            this.handleRematchRequest(false);
        });

        const randRematchBtn = $('btnRandomRematch');
        if (randRematchBtn) {
            randRematchBtn.addEventListener('click', (e) => {
                e.currentTarget.blur();
                this.handleRematchRequest(true);
            });
        }

        const draftRerollBtn = $('btnDraftReroll');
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
                    this.flush();
                    if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'HOST' && this.p2p.connected) {
                        this.p2p.send({ t: 'STATE', snap: this.sim.getSnapshot(), reliable: true });
                    }
                }
            });
        }

        const draftPivotBtn = $('btnDraftSurvivalPivot');
        if (draftPivotBtn) {
            draftPivotBtn.addEventListener('click', (e) => {
                this.audio.init();
                e.currentTarget.blur();
                if (this.sim.claimSurvivalDraftPivot()) {
                    this.flush();
                }
            });
        }

        $('btnNextStage').addEventListener('click', (e) => {
            this.audio.init();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.config.mode === 'TRIALS') {
                this.sim.advanceTrialStage();
            } else if (this.sim.config.mode === 'DAILY') {
                this.sim.advanceDailyStage({ withVictoryDraft: true });
            } else if (this.sim.config.mode === 'BOSS_RUSH') {
                this.sim.advanceBossRushStage({ withVictoryDraft: true });
            } else if (this.sim.config.mode === 'TOURNAMENT') {
                this.sim.advanceTournamentMatch();
                this.triggerSplitGuide();
            } else {
                this.sim.advanceArcadeStage({ withVictoryDraft: true });
            }
            this.flush();
            this.focusCanvas();
        });

        const replayBtn = $('btnKillcamReplay');
        if (replayBtn) {
            replayBtn.addEventListener('click', () => {
                if (this.onPlayKillcam) this.onPlayKillcam('LAST');
            });
        }

        const playOfMatchBtn = $('btnPlayOfMatch');
        if (playOfMatchBtn) {
            playOfMatchBtn.addEventListener('click', () => {
                if (this.onPlayKillcam) this.onPlayKillcam('BEST');
            });
        }

        const exportKillcamBtn = $('btnExportKillcam');
        if (exportKillcamBtn) {
            exportKillcamBtn.addEventListener('click', async () => {
                if (!this.onExportKillcam) return;
                const note = $('killcamExportNote');
                if (note) note.classList.add('hidden');
                exportKillcamBtn.disabled = true;
                exportKillcamBtn.textContent = uiStr('killcamExporting', this.lang);
                try {
                    const res = await this.onExportKillcam();
                    if (note && res && res.format !== 'busy' && res.format !== 'cancelled') {
                        const key = res.format === 'webm'
                            ? 'killcamSavedWebm'
                            : (res.format === 'json' ? 'killcamSavedJsonFallback' : 'killcamNoData');
                        note.textContent = uiStr(key, this.lang);
                        note.classList.remove('hidden');
                    }
                } finally {
                    exportKillcamBtn.disabled = false;
                    exportKillcamBtn.textContent = uiStr('btnExportKillcam', this.lang);
                }
            });
        }

        const shareCardBtn = $('btnDownloadShareCard');
        if (shareCardBtn) {
            shareCardBtn.addEventListener('click', async () => {
                if (!this.onDownloadShareCard) return;
                const note = $('killcamExportNote');
                shareCardBtn.disabled = true;
                try {
                    const rk = this.getLocalizedCareerRank();
                    const res = await this.onDownloadShareCard({
                        summary: this.sim.lastMatchSummary || {
                            mode: this.sim.config.mode,
                            blueWon: this.sim.blueScore >= this.sim.redScore,
                            blueScore: this.sim.blueScore,
                            redScore: this.sim.redScore,
                            arena: this.sim.getEffectiveArena(),
                            mutator: this.sim.getEffectiveMutator(),
                            blueWeapon: this.sim.blueGun?.weapon?.id || 'PISTOL',
                            redWeapon: this.sim.redGun?.weapon?.id || 'PISTOL',
                            matchStats: this.sim.matchStats,
                            accolades: []
                        },
                        lang: this.lang,
                        colorblindMode: Boolean(this.persistentState.colorblindMode),
                        careerRank: { title: rk.title, color: rk.color },
                        pilotTitle: this.getEquippedPilotTitleLabel(),
                        badgeText: $('matchOutcomeBadge')?.textContent || '',
                        headlineText: $('winnerHeadline')?.textContent || '',
                        sublineText: $('winnerSubline')?.textContent || ''
                    });
                    if (note) {
                        note.textContent = uiStr(res?.ok ? 'shareCardSaved' : 'shareCardFailed', this.lang);
                        note.classList.remove('hidden');
                    }
                } finally {
                    shareCardBtn.disabled = false;
                }
            });
        }

        const reviveBtn = $('btnPortalRevive');
        if (reviveBtn) {
            reviveBtn.addEventListener('click', async () => {
                if (reviveBtn.disabled || !this.portal || !this.portal.canRewardedRevive()) return;
                reviveBtn.disabled = true;
                try {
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
                } finally {
                    reviveBtn.disabled = false;
                }
            });
        }

        const bindTr = (id, evName, fn, skipToolbar = false) => {
            const el = $(id);
            if (!el) return;
            el.addEventListener(evName, (e) => {
                this.audio.init();
                fn(e);
                this.flush();
                if (!skipToolbar) this.renderTrainingToolbar();
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        };

        const trainingCardSel = $('trainingCardSelect');
        if (trainingCardSel) {
            trainingCardSel.addEventListener('change', (e) => {
                e.currentTarget.blur();
                this.clearFocusedControl();
                this.focusCanvas();
            });
        }
        bindTr('btnTrainingAddCard', 'click', () => {
            const sel = $('trainingCardSelect');
            if (sel?.value) this.sim.addTrainingCard(sel.value);
        }, true);
        bindTr('btnTrainingClearCards', 'click', () => { this.sim.clearTrainingCards(); }, true);
        bindTr('trainingDummyWeaponSelect', 'change', (e) => { this.sim.setTrainingDummyWeapon(e.currentTarget.value); });
        bindTr('btnTrainingDummyShield', 'click', () => { this.sim.toggleTrainingDummyShield(); });
        bindTr('btnTrainingDummy', 'click', () => { this.sim.toggleTrainingDummyAi(); });
        bindTr('trainingArenaSelect', 'change', (e) => { this.sim.setTrainingArena(e.currentTarget.value); });
        bindTr('trainingMutatorSelect', 'change', (e) => { this.sim.setTrainingMutator(e.currentTarget.value); });
        bindTr('btnTrainingSpawnCrate', 'click', () => { this.sim.spawnTrainingCrate(); }, true);
        bindTr('btnTrainingFastCd', 'click', () => { this.sim.toggleTrainingFastCooldown(); });
        bindTr('btnTrainingContinuous', 'click', () => { this.sim.toggleTrainingContinuous(); });
        bindTr('btnTrainingResetStats', 'click', () => {
            this.sim.resetTrainingTelemetry();
            this.updateTrainingTelemetry();
        }, true);

        const wsJumpMap = [
            ['wsJumpCosmetics', 'wsSectionCosmetics'],
            ['wsJumpProgress', 'wsSectionProgress'],
            ['wsJumpCodex', 'wsSectionCodex']
        ];
        for (let ji = 0; ji < wsJumpMap.length; ji++) {
            const [btnId, targetId] = wsJumpMap[ji];
            $(btnId)?.addEventListener('click', (e) => {
                document.querySelectorAll('#workshopJumpBar .sub-tab-btn').forEach(b => b.classList.remove('active'));
                e.currentTarget.classList.add('active');
                $(targetId)?.scrollIntoView?.({ behavior: this.persistentState.reduceMotion ? 'auto' : 'smooth', block: 'start' });
            });
        }
        const wsPanelEl = $('tabPanelWorkshop');
        const wsMenuCardEl = document.querySelector('#menuModal .menu-card');
        const syncWsJumpActive = () => {
            if (!wsPanelEl || wsPanelEl.classList.contains('hidden')) return;
            const barRect = $('workshopJumpBar')?.getBoundingClientRect();
            const threshold = (barRect ? barRect.bottom : 140) + 28;
            let activeBtnId = wsJumpMap[0][0];
            for (let ji = 0; ji < wsJumpMap.length; ji++) {
                const secEl = $(wsJumpMap[ji][1]);
                if (secEl && secEl.getBoundingClientRect().top <= threshold) {
                    activeBtnId = wsJumpMap[ji][0];
                }
            }
            document.querySelectorAll('#workshopJumpBar .sub-tab-btn').forEach(b => {
                b.classList.toggle('active', b.id === activeBtnId);
            });
        };
        wsPanelEl?.addEventListener('scroll', syncWsJumpActive, { passive: true });
        wsMenuCardEl?.addEventListener('scroll', syncWsJumpActive, { passive: true });

        const p2pHostBtn = $('btnP2pHostLocal');
        if (p2pHostBtn) {
            p2pHostBtn.addEventListener('click', () => {
                this.audio.init();
                this.commitMenuDraft();
                const code = $('p2pRoomCodeInput')?.value || generateRoomCode();
                if (this.onStartP2pHost) this.onStartP2pHost({ transport: 'BROADCAST', roomCode: code });
            });
        }

        const p2pJoinBtn = $('btnP2pJoinLocal');
        if (p2pJoinBtn) {
            p2pJoinBtn.addEventListener('click', () => {
                this.audio.init();
                this.commitMenuDraft();
                const code = $('p2pRoomCodeInput')?.value || '';
                if (this.onJoinP2pGuest) this.onJoinP2pGuest({ transport: 'BROADCAST', roomCode: code });
            });
        }

        const p2pDiscBtn = $('btnP2pDisconnect');
        if (p2pDiscBtn) {
            p2pDiscBtn.addEventListener('click', () => {
                if (this.p2p) this.p2p.close();
            });
        }

        const p2pCopyBtn = $('btnP2pCopyLink');
        if (p2pCopyBtn) {
            p2pCopyBtn.addEventListener('click', async () => {
                const input = $('p2pRoomCodeInput');
                const code = (input?.value?.trim() || generateRoomCode()).toUpperCase();
                if (input) input.value = code;
                let inviteUrl = `#room=${encodeURIComponent(code)}`;
                try {
                    const u = new URL(window.location.href);
                    u.searchParams.set('room', code);
                    inviteUrl = u.toString();
                } catch {
                    inviteUrl = `${window.location.href.split('#')[0]}#room=${encodeURIComponent(code)}`;
                }
                try {
                    if (navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(inviteUrl);
                    }
                } catch {
                    // Clipboard access can be restricted on local origins; surface the code in status.
                }
                const statusEl = $('p2pStatusLine');
                if (statusEl) {
                    statusEl.textContent = `${uiStr('p2pLinkCopied', this.lang)} (${code})`;
                }
            });
        }

        const p2pRoomInput = $('p2pRoomCodeInput');
        if (p2pRoomInput) {
            p2pRoomInput.addEventListener('input', () => {
                this.refreshP2pQrIfOpen();
            });
        }

        const p2pQrBtn = $('btnP2pShowQr');
        if (p2pQrBtn) {
            p2pQrBtn.addEventListener('click', () => {
                const wrap = $('p2pQrWrap');
                if (!wrap) return;
                if (!wrap.classList.contains('hidden')) {
                    wrap.classList.add('hidden');
                    return;
                }
                this.renderP2pQr(true);
            });
        }

        const rtcOfferBtn = $('btnP2pRtcOffer');
        if (rtcOfferBtn) {
            rtcOfferBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                this.commitMenuDraft();
                try {
                    const code = await this.p2p.createWebRtcOffer();
                    const ta = $('p2pSignalText');
                    if (ta) ta.value = code;
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const rtcCopyOfferLinkBtn = $('btnP2pCopyOfferLink');
        if (rtcCopyOfferLinkBtn) {
            rtcCopyOfferLinkBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                this.commitMenuDraft();
                const ta = $('p2pSignalText');
                let code = (ta?.value || '').trim();
                if (!code || !code.startsWith('PW1:')) {
                    try {
                        code = await this.p2p.createWebRtcOffer();
                        if (ta) ta.value = code;
                    } catch (err) {
                        this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                        return;
                    }
                }
                const offerHash = encodeMatchShareHash(this.menuDraft, this.sim.activeMatchSeed, { offerCode: code });
                const baseHref = typeof window !== 'undefined' && window.location ? window.location.href.split('#')[0] : '';
                const inviteUrl = `${baseHref}${offerHash}`;
                try {
                    if (navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(inviteUrl);
                    }
                } catch (_) { /* noop */ }
                const statusEl = $('p2pStatusLine');
                if (statusEl) {
                    statusEl.textContent = uiStr('p2pOfferLinkCopied', this.lang);
                }
            });
        }

        const rtcAnswerBtn = $('btnP2pRtcAnswer');
        if (rtcAnswerBtn) {
            rtcAnswerBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                this.commitMenuDraft();
                const ta = $('p2pSignalText');
                try {
                    const ans = await this.p2p.acceptWebRtcOfferAndCreateAnswer(ta?.value || '');
                    if (ta) ta.value = ans;
                    this.onGuestP2pReady?.();
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const rtcCompleteBtn = $('btnP2pRtcComplete');
        if (rtcCompleteBtn) {
            rtcCompleteBtn.addEventListener('click', async () => {
                if (!this.p2p) return;
                const ta = $('p2pSignalText');
                try {
                    await this.p2p.completeWebRtcAnswer(ta?.value || '');
                } catch (err) {
                    this.updateP2pStatus({ state: 'ERROR', detail: err.message });
                }
            });
        }

        const wsUrlInput = $('p2pWsUrlInput');
        if (wsUrlInput) {
            wsUrlInput.addEventListener('change', () => {
                this.persistentState.p2pRelayUrl = (wsUrlInput.value || '').trim().slice(0, 200);
                this.onSaveState();
            });
        }

        const bindWs = (id, fn) => {
            const btn = $(id);
            if (!btn) return;
            btn.addEventListener('click', () => {
                this.audio.init();
                const url = ($('p2pWsUrlInput')?.value || '').trim();
                if (/^wss?:\/\//i.test(url)) {
                    this.commitMenuDraft();
                    this.persistentState.p2pRelayUrl = url.slice(0, 200);
                    this.onSaveState();
                }
                const code = $('p2pRoomCodeInput')?.value || '';
                if (fn) fn(url, code);
            });
        };
        bindWs('btnP2pWsHost', (url, code) => {
            if (this.onStartP2pHost) this.onStartP2pHost({ transport: 'WS', url, roomCode: code || generateRoomCode() });
        });
        bindWs('btnP2pWsJoin', (url, code) => {
            if (this.onJoinP2pGuest) this.onJoinP2pGuest({ transport: 'WS', url, roomCode: code });
        });

        const sfxSlider = $('sfxVolumeSlider');
        if (sfxSlider) {
            sfxSlider.addEventListener('input', (e) => {
                this.audio.init();
                const vol = this.audio.setSfxVolume(Number(e.target.value) / 100);
                this.persistentState.sfxVolume = vol;
                this.syncAudioButtons();
                this.onSaveState();
            });
        }

        const musSlider = $('musicVolumeSlider');
        if (musSlider) {
            musSlider.addEventListener('input', (e) => {
                this.audio.init();
                const vol = this.audio.setMusicVolume(Number(e.target.value) / 100);
                this.persistentState.musicVolume = vol;
                this.syncAudioButtons();
                this.onSaveState();
            });
        }

        $('btnOpenConfigFromEnd').addEventListener('click', () => {
            this.openPauseMenu();
        });

        $('btnSfx').addEventListener('click', (e) => {
            this.audio.init();
            this.audio.sfxEnabled = !this.audio.sfxEnabled;
            this.audio.syncAllGains();
            this.persistentState.sfxEnabled = this.audio.sfxEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        $('btnMusic').addEventListener('click', (e) => {
            this.audio.toggleMusic();
            this.persistentState.musicEnabled = this.audio.musicEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            e.currentTarget.blur();
            this.clearFocusedControl();
            if (this.sim.gameState !== 'MENU') this.focusCanvas();
        });

        const gfxBtn = $('btnGfxMode');
        if (gfxBtn) {
            gfxBtn.addEventListener('click', () => {
                const order = ['ULTRA', 'CRT', 'CLEAN'];
                const cur = order.includes(this.persistentState.gfxMode) ? this.persistentState.gfxMode : 'ULTRA';
                const next = order[(order.indexOf(cur) + 1) % order.length];
                this.persistentState.gfxMode = next;
                this.syncGfxModeButton(true);
                this.onSaveState();
            });
        }

        $('btnReduceMotion').addEventListener('click', () => {
            this.persistentState.reduceMotion = !this.persistentState.reduceMotion;
            this.syncReduceMotionButton();
            this.onSaveState();
        });

        const cbBtn = $('btnColorblind');
        if (cbBtn) {
            cbBtn.addEventListener('click', () => {
                this.persistentState.colorblindMode = !this.persistentState.colorblindMode;
                this.syncColorblindButton();
                this.renderWorkshopAnalytics();
                this.onSaveState();
            });
        }

        document.querySelectorAll('#langToggleGroup .lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                this.applyLanguage(btn.dataset.lang);
            });
        });

        const quickActions = [
            ['btnQuickDuel', { mode: 'AI', ruleMode: 'CARDS' }],
            ['btnQuick2P', { mode: 'PVP', ruleMode: 'CARDS' }],
            ['btnQuickArcade', { mode: 'ARCADE', ruleMode: 'CARDS' }],
            ['btnQuickTraining', { mode: 'TRAINING' }]
        ];
        for (let i = 0; i < quickActions.length; i++) {
            const [btnId, patch] = quickActions[i];
            const el = document.getElementById(btnId);
            if (el) {
                el.addEventListener('click', (e) => {
                    e.currentTarget.blur();
                    this.launchQuickMode(patch);
                });
            }
        }

        const dismissOnboardBtn = $('btnDismissOnboarding');
        if (dismissOnboardBtn) {
            dismissOnboardBtn.addEventListener('click', (e) => {
                e.currentTarget.blur();
                this.dismissOnboarding();
            });
        }

        const menuModalEl = $('menuModal');
        if (menuModalEl) {
            menuModalEl.addEventListener('click', (e) => {
                if (e.target && e.target.closest('button')) {
                    queueMicrotask(() => this.updateMenuSummary());
                }
            });
            menuModalEl.addEventListener('scroll', (e) => {
                if (!this.synPopId || !this.synPopAnchor) return;
                const scroller = e.target;
                const r = this.synPopAnchor.getBoundingClientRect();
                const cr = scroller && typeof scroller.getBoundingClientRect === 'function'
                    ? scroller.getBoundingClientRect()
                    : { top: 0, bottom: window.innerHeight };
                const inView = r.bottom > cr.top && r.top < cr.bottom;
                if (!inView || (!this.synPopPinned && !this.synPopAnchor.matches?.(':hover'))) {
                    this.hideSynergyPopover();
                } else {
                    this.positionSynergyPopover(this.synPopAnchor);
                }
            }, { capture: true, passive: true });
        }

        const synPop = $('synergyPopover');
        if (synPop) {
            synPop.addEventListener('pointerenter', () => this.cancelHideSynergyPopover());
            synPop.addEventListener('pointerleave', (e) => {
                if (e.pointerType !== 'touch' && !this.synPopPinned) this.scheduleHideSynergyPopover();
            });
        }
        $('btnTrainingToggle')?.addEventListener('click', (e) => {
            const bar = $('trainingBar');
            if (!bar) return;
            const collapsed = bar.classList.toggle('collapsed');
            e.currentTarget.setAttribute('aria-expanded', String(!collapsed));
            e.currentTarget.textContent = uiStr(collapsed ? 'trainingToggleClosed' : 'trainingToggleOpen', this.lang);
            e.currentTarget.blur();
            this.focusCanvas();
        });
        $('btnCloseSynPop')?.addEventListener('click', (e) => {
            e.stopPropagation();
            e.currentTarget?.blur?.();
            this.hideSynergyPopover(360);
        });
        if (typeof document !== 'undefined') {
            document.addEventListener('keydown', (e) => {
                if (e.key !== 'Tab') return;
                const activeModal = ['#synergyPopover', '#cardDraftModal', '#gameOverModal', '#menuModal']
                    .map(sel => document.querySelector(sel))
                    .find(el => {
                        if (!el || el.classList.contains('hidden')) return false;
                        if (el.id === 'synergyPopover' && el.classList.contains('compact')) return false;
                        return el.querySelectorAll('button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex]:not([tabindex="-1"])').length > 0;
                    });
                if (!activeModal) return;
                const focusables = Array.from(activeModal.querySelectorAll('button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])'))
                    .filter(el => !el.disabled && el.getAttribute('aria-hidden') !== 'true' && el.offsetParent !== null && !el.closest('.hidden, .hidden-btn'));
                if (focusables.length === 0) return;
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                const cur = document.activeElement;
                if (!activeModal.contains(cur)) {
                    e.preventDefault();
                    (e.shiftKey ? last : first).focus({ preventScroll: true });
                    return;
                }
                if (e.shiftKey && cur === first) {
                    e.preventDefault();
                    last.focus({ preventScroll: true });
                } else if (!e.shiftKey && cur === last) {
                    e.preventDefault();
                    first.focus({ preventScroll: true });
                }
            });
            document.addEventListener('pointerdown', (e) => {
                if (!this.synPopId) return;
                const t = e.target;
                if (t && t.closest?.('#synergyPopover, .synergy-card, .synergy-chip, .card-codex-item, .card-chip, .draft-card, .draft-card-preview-btn, .draft-syn-preview-btn')) return;
                this.hideSynergyPopover();
            });
        }
        if (typeof window !== 'undefined') {
            window.addEventListener('resize', () => {
                if (this.synPopId && this.synPopAnchor) this.positionSynergyPopover(this.synPopAnchor);
            });
        }
    }
}
