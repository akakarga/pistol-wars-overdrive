import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    COSMETIC_THEMES,
    OVERDRIVE_CARDS
} from '../core/constants.mjs';
import { isThemeUnlocked } from '../core/persistence.mjs';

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
    constructor({ sim, audio, renderer, inputManager, persistentState, onSaveState }) {
        this.sim = sim;
        this.audio = audio;
        this.renderer = renderer;
        this.inputManager = inputManager;
        this.persistentState = persistentState;
        this.onSaveState = onSaveState;
        this.menuDraft = { ...sim.config };
        this.bannerTimer = null;
        this.lastGameOverAtMs = 0;

        this.inputManager.onPadChange = () => this.updateGamepadStatusNote();

        this.bindAllEvents();
        this.syncMenuControls();
        this.syncAudioButtons();
        this.syncReduceMotionButton();
        this.renderWorkshop();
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
        const aiBlock = document.getElementById('aiDiffBlock');
        const weaponBlock = document.getElementById('weaponBlock');
        const arenaScoreBlock = document.getElementById('arenaScoreBlock');

        const aiLocked = mode === 'PVP' || mode === 'ARCADE' || mode === 'SURVIVAL';
        aiBlock.style.opacity = aiLocked ? '0.35' : '1';
        aiBlock.style.pointerEvents = aiLocked ? 'none' : 'auto';

        const weaponLocked = mode === 'ARCADE';
        weaponBlock.style.opacity = weaponLocked ? '0.35' : '1';
        weaponBlock.style.pointerEvents = weaponLocked ? 'none' : 'auto';

        const arenaLocked = mode === 'ARCADE' || mode === 'SURVIVAL';
        arenaScoreBlock.style.opacity = arenaLocked ? '0.35' : '1';
        arenaScoreBlock.style.pointerEvents = arenaLocked ? 'none' : 'auto';
    }

    updateGamepadStatusNote() {
        const padCount = this.inputManager.countConnectedPads();
        const gpNote = document.getElementById('gamepadStatusNote');
        if (gpNote) {
            gpNote.textContent = padCount > 0
                ? `Gamepad algılandı: ${padCount} aktif kontrolcü bağlı.`
                : 'Gamepad desteği aktif: Bağlı kontrolcü otomatik algılanır.';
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
        this.syncMenuControls();
        this.renderWorkshop();
        document.getElementById('menuModal').classList.remove('hidden');
    }

    closePauseMenu() {
        document.getElementById('menuModal').classList.add('hidden');
        if (this.isMatchInProgress()) {
            this.sim.gameState = this.sim.stateBeforeMenu;
            if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
                this.openCardDraftModal(this.sim.pendingCardDraft);
            }
            return;
        }
        if (this.sim.stateBeforeMenu === 'READY' && !this.isMenuDraftDirty()) {
            this.sim.gameState = 'READY';
            return;
        }
        this.commitMenuDraft();
        this.sim.restartMatch(false);
        this.processEvents(this.sim.consumeEvents());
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
        document.getElementById('sfxLabel').textContent = this.audio.sfxEnabled ? 'SES: AÇIK' : 'SES: KAPALI';
        musicBtn.classList.toggle('active', this.audio.musicEnabled);
        document.getElementById('musicLabel').textContent = this.audio.musicEnabled ? 'RİTİM: AÇIK' : 'RİTİM: KAPALI';
    }

    syncReduceMotionButton() {
        const btn = document.getElementById('btnReduceMotion');
        const label = document.getElementById('reduceMotionLabel');
        const active = Boolean(this.persistentState.reduceMotion);
        btn.classList.toggle('active', active);
        label.textContent = active ? 'AÇIK' : 'KAPALI';
        if (typeof document !== 'undefined' && document.body) {
            document.body.classList.toggle('reduce-motion', active);
        }
        this.renderer.setAccessibility(active);
    }

    renderWorkshop() {
        const themeGrid = document.getElementById('themeGrid');
        const achGrid = document.getElementById('achievementsList');
        const unlocked = this.persistentState.achievements || [];

        const themeNodes = Object.values(COSMETIC_THEMES).map(theme => {
            const canUse = isThemeUnlocked(theme.id, unlocked);
            const isSelected = this.persistentState.selectedTheme === theme.id;

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'theme-item' + (isSelected ? ' selected' : '') + (!canUse ? ' locked' : '');
            btn.dataset.themeId = theme.id;

            const row = document.createElement('div');
            row.className = 'theme-swatch-row';

            const dotBlue = document.createElement('span');
            dotBlue.className = 'swatch-dot';
            dotBlue.style.background = theme.p1Body;

            const nameSpan = document.createElement('span');
            nameSpan.textContent = theme.name;

            row.append(dotBlue, nameSpan);

            const desc = document.createElement('div');
            desc.className = 'theme-meta';
            desc.textContent = canUse ? theme.desc : theme.unlockHint;

            btn.append(row, desc);
            btn.addEventListener('click', () => {
                if (!canUse) return;
                this.persistentState.selectedTheme = theme.id;
                this.renderer.setTheme(theme.id);
                this.onSaveState();
                this.renderWorkshop();
            });
            return btn;
        });
        themeGrid.replaceChildren(...themeNodes);

        const achNodes = ACHIEVEMENTS.map(ach => {
            const done = unlocked.includes(ach.id);
            const box = document.createElement('div');
            box.className = 'ach-item' + (done ? ' unlocked' : '');

            const titleRow = document.createElement('div');
            titleRow.className = 'ach-title';
            const titleText = document.createElement('span');
            titleText.textContent = ach.title;
            const statusText = document.createElement('span');
            statusText.className = 'ach-status';
            statusText.textContent = done ? 'AÇILDI' : 'KİLİTLİ';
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
            const card = OVERDRIVE_CARDS.find(c => c.id === id);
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

    updateHudLabels() {
        const { blueGun, redGun, config } = this.sim;
        document.getElementById('blueWeaponBadge').textContent = blueGun.weapon.name;
        document.getElementById('redWeaponBadge').textContent = redGun.weapon.name;

        const stagePill = document.getElementById('arcadeStageBanner');
        const aiTitleMap = { ROOKIE: 'ÇAYLAK AI', SMART: 'USTA AI', GOD: 'EFSANE AI', BOSS: 'OMEGA AEGIS' };

        if (config.mode === 'SURVIVAL') {
            document.getElementById('roundLabel').textContent = `DALGA ${this.sim.survivalWave}`;
            document.getElementById('winTargetLabel').textContent = `SKOR • CAN (${this.sim.survivalLives}/3)`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = this.sim.isBossEncounter()
                ? `BOSS DALGASI • ${this.sim.survivalWave}`
                : `HAYATTA KALMA • DALGA ${this.sim.survivalWave}`;
            document.getElementById('redNameLabel').textContent = aiTitleMap[this.sim.getEffectiveDifficulty()];
        } else if (config.mode === 'ARCADE') {
            document.getElementById('roundLabel').textContent = `RAUND ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `HEDEF: ${this.sim.getEffectiveWinScore()}`;
            const stage = ARCADE_STAGES[this.sim.arcadeStageIndex] || ARCADE_STAGES[0];
            stagePill.style.display = 'inline-block';
            stagePill.textContent = stage.title;
            document.getElementById('redNameLabel').textContent = stage.enemyName;
        } else {
            document.getElementById('roundLabel').textContent = `RAUND ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `HEDEF: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'none';
            document.getElementById('redNameLabel').textContent =
                config.mode === 'PVP' ? 'KIRMIZI NİŞANCI (P2)' : aiTitleMap[config.aiDifficulty];
        }

        document.getElementById('p2ControlHint').style.display = config.mode === 'PVP' ? 'inline' : 'none';
        document.getElementById('p1PointerHint').textContent = config.mode === 'PVP' ? 'SOL EKRAN' : 'TIK / DOKUN';

        const formatBuffs = (gun) => {
            const list = [];
            if (gun.hasShield) list.push('KALKAN AKTİF');
            if (gun.empSlowTimer > 0) list.push('EMP YAVAŞ');
            if (gun.overchargeTimer > 0) list.push('SERİ ATIŞ');
            if (gun.laserTimer > 0 || gun.mods.permanentLaser) list.push('LAZER');
            if (gun.giantAmmoTimer > 0) list.push('DEV MERMİ');
            if (gun.speedBoostTimer > 0) list.push('TURBO');
            if (gun.isReloading) list.push('DOLDURULUYOR...');
            return list.length > 0
                ? list.join(' • ')
                : `MERMİ: ${gun.ammo}/${gun.getEffectiveMaxAmmo(config.mutator)}`;
        };

        document.getElementById('blueBuffText').textContent = formatBuffs(blueGun);
        document.getElementById('redBuffText').textContent = formatBuffs(redGun);

        this.renderCardChips('blueCardsRow', blueGun.cards);
        this.renderCardChips('redCardsRow', redGun.cards);
    }

    openCardDraftModal(draft) {
        this.hideRoundBanner();
        const modal = document.getElementById('cardDraftModal');
        const label = document.getElementById('draftRecipientLabel');
        const grid = document.getElementById('draftCardsGrid');

        label.textContent = draft.recipientLabel;
        label.style.color = draft.recipientSide === 'blue' ? '#38bdf8' : '#f43f5e';

        const tierLabelMap = { common: 'TAKVİYE', rare: 'NADİR', overdrive: 'OVERDRIVE' };

        const cards = draft.cards.map((card, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'draft-card';
            btn.dataset.cardIndex = String(idx);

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
            btn.addEventListener('click', () => {
                this.audio.init();
                this.sim.pickDraftCard(idx);
                this.processEvents(this.sim.consumeEvents());
            });
            return btn;
        });

        grid.replaceChildren(...cards);
        modal.classList.remove('hidden');
    }

    closeCardDraftModal() {
        document.getElementById('cardDraftModal').classList.add('hidden');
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

        const { blueWon, blueScore, redScore, mode, survivalWave, arcadeStageIndex, arcadeHasNextStage, arcadeWonTournament, newlyUnlocked } = summary;
        const { careerStats, matchStats } = this.sim;

        if (mode === 'SURVIVAL') {
            badge.textContent = (survivalWave || 1) >= 5 ? 'HAYATTA KALMA • EFSANE KOŞU' : 'HAYATTA KALMA SONU';
            headline.textContent = `${survivalWave || 1}. DALGAYA ULAŞTIN!`;
            headline.style.color = (survivalWave || 1) >= 5 ? '#34d399' : '#38bdf8';
            subline.textContent = `TEMİZLENEN DALGA: ${blueScore} • REKOR: ${careerStats.bestSurvivalWave || survivalWave || 1}. DALGA`;
        } else if (arcadeWonTournament) {
            badge.textContent = 'ARCADE ŞAMPİYONU • 5/5';
            headline.textContent = 'OMEGA AEGIS DÜŞTÜ!';
            headline.style.color = '#34d399';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • ARENA EFSANESİ ÜNVANI KAZANILDI`;
        } else if (mode === 'ARCADE' && blueWon) {
            badge.textContent = `AŞAMA ${arcadeStageIndex + 1}/5 TEMİZLENDİ`;
            headline.textContent = 'AŞAMA ZAFERİ!';
            headline.style.color = '#38bdf8';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • SIRADAKİ RAKİP HAZIR`;
        } else if (blueWon) {
            badge.textContent = 'ZAFER';
            headline.textContent = mode === 'PVP' ? 'MAVİ NİŞANCI (P1) KAZANDI!' : 'ZAFER SENİN!';
            headline.style.color = '#38bdf8';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • ÜSTÜN GERİ TEPME HAKİMİYETİ`;
        } else {
            badge.textContent = mode === 'ARCADE' ? `AŞAMA ${arcadeStageIndex + 1}/5 MAĞLUBİYET` : 'MAĞLUBİYET';
            headline.textContent = mode === 'PVP' ? 'KIRMIZI NİŞANCI (P2) KAZANDI!' : 'YAPAY ZEKA KAZANDI!';
            headline.style.color = '#f43f5e';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • BALİSTİK HESAPLAMA ÜSTÜNLÜĞÜ`;
        }

        if (newlyUnlocked && newlyUnlocked.length > 0) {
            const names = newlyUnlocked.map(id => ACHIEVEMENTS.find(a => a.id === id)?.title || id);
            unlockBanner.style.display = 'block';
            unlockBanner.textContent = `YENİ BAŞARIM AÇILDI: ${names.join(' • ')}`;
        } else {
            unlockBanner.style.display = 'none';
        }

        careerEl.textContent = `KARİYER: ${careerStats.matches} MAÇ • AI ZAFER: ${careerStats.aiWins} • SERİ: ${careerStats.currentAiStreak} (REKOR ${careerStats.bestAiStreak}) • REKOR DALGA: ${careerStats.bestSurvivalWave || 0} • PARRY: ${careerStats.totalParries}`;

        this.setSplitStat('statShots', matchStats.shotsFired);
        document.getElementById('statParries').textContent = String(matchStats.bulletParries);
        this.setSplitStat('statNearMiss', matchStats.nearMisses);
        this.setSplitStat('statCrates', matchStats.cratesCollected);

        if (arcadeHasNextStage) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = `AŞAMA ${arcadeStageIndex + 2}/5 BAŞLAT`;
        } else {
            nextStageBtn.style.display = 'none';
        }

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
            } else if (ev.type === 'RESET_VISUALS') {
                this.closeCardDraftModal();
                document.getElementById('gameOverModal').classList.add('hidden');
                document.getElementById('menuModal').classList.add('hidden');
                this.updateScoreBoard();
                this.updateHudLabels();
            }
        }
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

        document.getElementById('tabBtnMatch').addEventListener('click', () => this.switchMenuTab('MATCH'));
        document.getElementById('tabBtnWorkshop').addEventListener('click', () => this.switchMenuTab('WORKSHOP'));

        document.getElementById('btnMenu').addEventListener('click', (e) => {
            if (this.sim.gameState === 'MENU') this.closePauseMenu();
            else this.openPauseMenu();
            if (e.detail > 0) e.currentTarget.blur();
        });

        document.getElementById('btnResumeMatch').addEventListener('click', () => {
            this.closePauseMenu();
        });

        document.getElementById('btnStartMatch').addEventListener('click', () => {
            this.audio.init();
            this.commitMenuDraft();
            this.sim.restartMatch(true, { arcadeStageIndex: 0 });
            this.processEvents(this.sim.consumeEvents());
        });

        document.getElementById('btnPlayAgain').addEventListener('click', () => {
            this.audio.init();
            const keepStage = this.sim.config.mode === 'ARCADE';
            this.sim.restartMatch(true, { keepArcadeStage: keepStage, arcadeStageIndex: this.sim.arcadeStageIndex });
            this.processEvents(this.sim.consumeEvents());
        });

        document.getElementById('btnNextStage').addEventListener('click', () => {
            this.audio.init();
            this.sim.advanceArcadeStage();
            this.processEvents(this.sim.consumeEvents());
        });

        document.getElementById('btnOpenConfigFromEnd').addEventListener('click', () => {
            this.openPauseMenu();
        });

        document.getElementById('btnSfx').addEventListener('click', (e) => {
            this.audio.sfxEnabled = !this.audio.sfxEnabled;
            this.persistentState.sfxEnabled = this.audio.sfxEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            if (e.detail > 0) e.currentTarget.blur();
        });

        document.getElementById('btnMusic').addEventListener('click', (e) => {
            this.audio.toggleMusic();
            this.persistentState.musicEnabled = this.audio.musicEnabled;
            this.syncAudioButtons();
            this.onSaveState();
            if (e.detail > 0) e.currentTarget.blur();
        });

        document.getElementById('btnReduceMotion').addEventListener('click', () => {
            this.persistentState.reduceMotion = !this.persistentState.reduceMotion;
            this.syncReduceMotionButton();
            this.onSaveState();
        });
    }
}
