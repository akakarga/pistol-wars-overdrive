import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    CARD_SYNERGIES,
    COSMETIC_THEMES,
    OVERDRIVE_CARDS,
    TRIAL_STAGES,
    WEAPONS,
    WEAPON_KEYS
} from '../core/constants.mjs';
import { isThemeUnlocked } from '../core/persistence.mjs';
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
        onJoinP2pGuest = null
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

        this.menuDraft = { ...sim.config };
        this.selectedTrialIndex = sim.trialIndex || 0;
        this.bannerTimer = null;
        this.lastGameOverAtMs = 0;

        this.inputManager.onPadChange = () => this.updateGamepadStatusNote();

        this.bindAllEvents();
        this.syncMenuControls();
        this.syncAudioButtons();
        this.syncReduceMotionButton();
        this.renderTrainingToolbar();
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
        const ruleBlock = document.getElementById('ruleBlock');
        const aiBlock = document.getElementById('aiDiffBlock');
        const mutatorBlock = document.getElementById('mutatorBlock');
        const weaponBlock = document.getElementById('weaponBlock');
        const arenaScoreBlock = document.getElementById('arenaScoreBlock');
        const trialsBlock = document.getElementById('trialsPickerBlock');
        const p2pBlock = document.getElementById('p2pRoomBlock');

        const ruleLocked = mode === 'TRIALS' || mode === 'TRAINING';
        if (ruleBlock) {
            ruleBlock.style.opacity = ruleLocked ? '0.35' : '1';
            ruleBlock.style.pointerEvents = ruleLocked ? 'none' : 'auto';
        }

        const aiLocked = mode === 'PVP' || mode === 'P2P' || mode === 'ARCADE' || mode === 'SURVIVAL' || mode === 'TRIALS' || mode === 'TRAINING';
        aiBlock.style.opacity = aiLocked ? '0.35' : '1';
        aiBlock.style.pointerEvents = aiLocked ? 'none' : 'auto';

        if (mutatorBlock) {
            const mutLocked = mode === 'TRIALS';
            mutatorBlock.style.opacity = mutLocked ? '0.35' : '1';
            mutatorBlock.style.pointerEvents = mutLocked ? 'none' : 'auto';
        }

        const weaponLocked = mode === 'ARCADE' || mode === 'TRIALS';
        weaponBlock.style.opacity = weaponLocked ? '0.35' : '1';
        weaponBlock.style.pointerEvents = weaponLocked ? 'none' : 'auto';

        const arenaLocked = mode === 'ARCADE' || mode === 'SURVIVAL' || mode === 'TRIALS';
        arenaScoreBlock.style.opacity = arenaLocked ? '0.35' : '1';
        arenaScoreBlock.style.pointerEvents = arenaLocked ? 'none' : 'auto';

        if (trialsBlock) {
            trialsBlock.classList.toggle('hidden', mode !== 'TRIALS');
            if (mode === 'TRIALS') this.renderTrialsPicker();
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
            btn.textContent = isCleared ? `GÖREV ${stage.trial} ✓` : `GÖREV ${stage.trial}`;
            btn.addEventListener('click', () => {
                this.selectedTrialIndex = idx;
                this.renderTrialsPicker();
            });
            return btn;
        });
        grid.replaceChildren(...buttons);
        const cur = TRIAL_STAGES[this.selectedTrialIndex] || TRIAL_STAGES[0];
        if (descNote && cur) {
            descNote.textContent = `${cur.title}: ${cur.desc}`;
        }
    }

    updateP2pStatus(statusObj) {
        const el = document.getElementById('p2pStatusLine');
        if (!el || !statusObj) return;
        const pingText = statusObj.pingMs ? ` • ${statusObj.pingMs} ms` : '';
        el.textContent = `Durum (${statusObj.role || 'YOK'}): ${statusObj.detail || statusObj.state}${pingText}`;
        el.classList.toggle('connected', Boolean(statusObj.connected));
        this.updateHudLabels();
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
        this.selectedTrialIndex = this.sim.trialIndex || 0;
        this.syncMenuControls();
        this.renderTrainingToolbar();
        this.renderWorkshop();
        document.getElementById('menuModal').classList.remove('hidden');
    }

    closePauseMenu() {
        document.getElementById('menuModal').classList.add('hidden');
        if (this.isMatchInProgress()) {
            this.sim.gameState = this.sim.stateBeforeMenu;
            this.renderTrainingToolbar();
            if (this.sim.gameState === 'CARD_DRAFT' && this.sim.pendingCardDraft) {
                this.openCardDraftModal(this.sim.pendingCardDraft);
            }
            return;
        }
        if (this.sim.stateBeforeMenu === 'READY' && !this.isMenuDraftDirty()) {
            this.sim.gameState = 'READY';
            this.renderTrainingToolbar();
            return;
        }
        if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
            this.p2p.close();
        }
        this.commitMenuDraft();
        this.sim.restartMatch(false, {
            keepTrialStage: this.sim.config.mode === 'TRIALS',
            trialIndex: this.selectedTrialIndex
        });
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

        const sfxPct = Math.round((this.audio.sfxVolume ?? 0.85) * 100);
        const musPct = Math.round((this.audio.musicVolume ?? 0.70) * 100);
        const sfxSlider = document.getElementById('sfxVolumeSlider');
        const musSlider = document.getElementById('musicVolumeSlider');
        const sfxVal = document.getElementById('sfxVolumeVal');
        const musVal = document.getElementById('musicVolumeVal');
        if (sfxSlider) sfxSlider.value = String(sfxPct);
        if (musSlider) musSlider.value = String(musPct);
        if (sfxVal) sfxVal.textContent = `%${sfxPct}`;
        if (musVal) musVal.textContent = `%${musPct}`;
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
        const p2ThemeGrid = document.getElementById('p2ThemeGrid');
        const codexGrid = document.getElementById('codexGrid');
        const synergiesList = document.getElementById('synergiesList');
        const achGrid = document.getElementById('achievementsList');
        const unlocked = this.persistentState.achievements || [];

        const buildThemeButtons = (selectedId, itemClass, onPick) => Object.values(COSMETIC_THEMES).map(theme => {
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
                const nameEl = document.createElement('div');
                nameEl.className = 'codex-name';
                nameEl.textContent = w.name;
                const statsEl = document.createElement('div');
                statsEl.className = 'codex-stats';
                const sp = w.bulletSpeed;
                const bounceTag = (w.bounces || 0) > 0 ? `${w.bounces}x SEKME` : (w.blastRadius > 0 ? 'PATLAMA' : (w.empRadius > 0 ? 'EMP' : 'DELİCİ'));
                statsEl.textContent = `Hız ${sp} • Şarjör ${w.maxAmmo} • ${(w.reloadTime / 1000).toFixed(1)}s • ${bounceTag}`;
                titleWrap.append(nameEl, statsEl);

                const img = document.createElement('img');
                img.className = 'codex-svg';
                img.alt = w.name;
                img.src = 'data:image/svg+xml;utf8,' + encodeURIComponent(WEAPON_SVGS[key] || '');

                head.append(titleWrap, img);

                const tipEl = document.createElement('div');
                tipEl.className = 'codex-tip';
                tipEl.textContent = w.tip || '';

                card.append(head, tipEl);
                return card;
            });
            codexGrid.replaceChildren(...codexNodes);
        }

        if (synergiesList) {
            const synNodes = CARD_SYNERGIES.map(syn => {
                const box = document.createElement('div');
                box.className = 'synergy-card';
                const reqNames = syn.requires.map(id => OVERDRIVE_CARDS.find(c => c.id === id)?.name || id);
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

    renderSynergyChips(containerId, synergyIds) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const nodes = (synergyIds || []).map(sid => {
            const syn = CARD_SYNERGIES.find(s => s.id === sid);
            const chip = document.createElement('span');
            chip.className = 'synergy-chip';
            chip.textContent = syn ? syn.badge : sid;
            return chip;
        });
        el.replaceChildren(...nodes);
    }

    renderTrainingToolbar() {
        const bar = document.getElementById('trainingBar');
        const weaponsRow = document.getElementById('trainingWeaponsRow');
        const cardSel = document.getElementById('trainingCardSelect');
        const dummyBtn = document.getElementById('btnTrainingDummy');
        if (!bar) return;

        const visible = this.sim.config.mode === 'TRAINING' && this.sim.gameState !== 'MENU';
        bar.classList.toggle('hidden', !visible);
        if (!visible) return;

        if (weaponsRow) {
            const nodes = WEAPON_KEYS.map(key => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'training-wpn-btn' + (this.sim.blueGun.weapon.id === key ? ' active' : '');
                btn.dataset.weaponKey = key;
                btn.textContent = WEAPONS[key].name;
                btn.addEventListener('click', () => {
                    this.audio.init();
                    this.sim.setTrainingWeapon(key);
                    this.processEvents(this.sim.consumeEvents());
                    this.renderTrainingToolbar();
                });
                return btn;
            });
            weaponsRow.replaceChildren(...nodes);
        }

        if (cardSel && cardSel.options.length === 0) {
            OVERDRIVE_CARDS.forEach(c => {
                const opt = document.createElement('option');
                opt.value = c.id;
                opt.textContent = `${c.name} (${c.badge})`;
                cardSel.appendChild(opt);
            });
        }

        if (dummyBtn) {
            dummyBtn.textContent = this.sim.trainingDummyActive ? 'BOT ATIŞ: AÇIK' : 'BOT ATIŞ: KAPALI';
            dummyBtn.classList.toggle('active', this.sim.trainingDummyActive);
        }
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
        } else if (config.mode === 'TRIALS') {
            const trial = this.sim.getCurrentTrial() || TRIAL_STAGES[0];
            document.getElementById('roundLabel').textContent = `RAUND ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `HEDEF: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            stagePill.textContent = trial.title;
            document.getElementById('redNameLabel').textContent = aiTitleMap[this.sim.getEffectiveDifficulty()];
        } else if (config.mode === 'TRAINING') {
            document.getElementById('roundLabel').textContent = 'POLİGON';
            document.getElementById('winTargetLabel').textContent = 'SERBEST ATIŞ';
            stagePill.style.display = 'inline-block';
            stagePill.textContent = 'SERBEST POLİGON • SINIRSIZ DENEME';
            document.getElementById('redNameLabel').textContent = this.sim.trainingDummyActive ? 'AKTİF HEDEF' : 'SABİT HEDEF';
        } else if (config.mode === 'P2P') {
            document.getElementById('roundLabel').textContent = `RAUND ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `HEDEF: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'inline-block';
            const pingPart = this.p2p?.pingMs ? ` • ${this.p2p.pingMs} ms` : '';
            stagePill.textContent = this.p2p?.connected
                ? `ONLINE 1v1 (${this.p2p.role || 'P2P'})${pingPart}`
                : 'ONLINE 1v1 • BAĞLANTI BEKLENİYOR';
            document.getElementById('redNameLabel').textContent = this.p2p?.role === 'GUEST' ? 'EV SAHİBİ (P1) / SEN P2' : 'MİSAFİR (P2)';
        } else {
            document.getElementById('roundLabel').textContent = `RAUND ${this.sim.currentRound}`;
            document.getElementById('winTargetLabel').textContent = `HEDEF: ${this.sim.getEffectiveWinScore()}`;
            stagePill.style.display = 'none';
            document.getElementById('redNameLabel').textContent =
                config.mode === 'PVP' ? 'KIRMIZI NİŞANCI (P2)' : aiTitleMap[config.aiDifficulty];
        }

        document.getElementById('p2ControlHint').style.display = config.mode === 'PVP' ? 'inline' : 'none';
        document.getElementById('p1PointerHint').textContent = config.mode === 'PVP'
            ? 'SOL EKRAN'
            : (config.mode === 'P2P' && this.p2p?.role === 'GUEST' ? 'P2 ATEŞ' : 'TIK / DOKUN');

        const activeMut = this.sim.getEffectiveMutator();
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
                : `MERMİ: ${gun.ammo}/${gun.getEffectiveMaxAmmo(activeMut)}`;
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
                if (this.sim.config.mode === 'P2P' && this.p2p?.role === 'GUEST') {
                    this.p2p.send({ t: 'DRAFT_PICK', index: idx });
                    return;
                }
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
            newlyUnlocked
        } = summary;
        const { careerStats, matchStats } = this.sim;

        if (mode === 'SURVIVAL') {
            badge.textContent = (survivalWave || 1) >= 5 ? 'HAYATTA KALMA • EFSANE KOŞU' : 'HAYATTA KALMA SONU';
            headline.textContent = `${survivalWave || 1}. DALGAYA ULAŞTIN!`;
            headline.style.color = (survivalWave || 1) >= 5 ? '#34d399' : '#38bdf8';
            subline.textContent = `TEMİZLENEN DALGA: ${blueScore} • REKOR: ${careerStats.bestSurvivalWave || survivalWave || 1}. DALGA`;
        } else if (mode === 'TRIALS' && completedAllTrials) {
            badge.textContent = 'GÖREV USTASI • 8/8';
            headline.textContent = 'TÜM GÖREVLER TAMAMLANDI!';
            headline.style.color = '#34d399';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • PRİZMİK ÇEKİRDEK TEMASI AÇILDI`;
        } else if (mode === 'TRIALS' && blueWon) {
            badge.textContent = `GÖREV ${(trialIndex || 0) + 1}/8 TAMAMLANDI`;
            headline.textContent = 'GÖREV BAŞARILI!';
            headline.style.color = '#38bdf8';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • SIRADAKİ GÖREV AÇILDI`;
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
            headline.textContent = (mode === 'PVP' || mode === 'P2P') ? 'MAVİ NİŞANCI (P1) KAZANDI!' : 'ZAFER SENİN!';
            headline.style.color = '#38bdf8';
            subline.textContent = `SKOR: ${blueScore} - ${redScore} • ÜSTÜN GERİ TEPME HAKİMİYETİ`;
        } else {
            badge.textContent = mode === 'ARCADE'
                ? `AŞAMA ${arcadeStageIndex + 1}/5 MAĞLUBİYET`
                : (mode === 'TRIALS' ? `GÖREV ${(trialIndex || 0) + 1}/8 BAŞARISIZ` : 'MAĞLUBİYET');
            headline.textContent = (mode === 'PVP' || mode === 'P2P') ? 'KIRMIZI NİŞANCI (P2) KAZANDI!' : 'YAPAY ZEKA KAZANDI!';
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

        careerEl.textContent = `KARİYER: ${careerStats.matches} MAÇ • AI ZAFER: ${careerStats.aiWins} • GÖREV: ${(careerStats.completedTrials || []).length}/${TRIAL_STAGES.length} • REKOR DALGA: ${careerStats.bestSurvivalWave || 0} • PARRY: ${careerStats.totalParries}`;

        this.setSplitStat('statShots', matchStats.shotsFired);
        document.getElementById('statParries').textContent = String(matchStats.bulletParries);
        this.setSplitStat('statNearMiss', matchStats.nearMisses);
        this.setSplitStat('statCrates', matchStats.cratesCollected);

        if (trialHasNext) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = `GÖREV ${(trialIndex || 0) + 2}/8 BAŞLAT`;
        } else if (arcadeHasNextStage) {
            nextStageBtn.style.display = 'inline-flex';
            nextStageBtn.textContent = `AŞAMA ${arcadeStageIndex + 2}/5 BAŞLAT`;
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

        document.getElementById('btnStartMatch').addEventListener('click', async () => {
            this.audio.init();
            if (this.menuDraft.mode !== 'P2P' && this.p2p && this.p2p.transport !== 'NONE') {
                this.p2p.close();
            }
            if (this.onCommercialBreak) await this.onCommercialBreak();
            this.commitMenuDraft();
            if (this.sim.config.mode === 'P2P' && this.p2p && this.p2p.transport === 'NONE' && this.onStartP2pHost) {
                const code = document.getElementById('p2pRoomCodeInput')?.value || generateRoomCode();
                this.onStartP2pHost({ transport: 'BROADCAST', roomCode: code });
            } else {
                this.sim.restartMatch(true, {
                    arcadeStageIndex: 0,
                    keepTrialStage: this.sim.config.mode === 'TRIALS',
                    trialIndex: this.selectedTrialIndex
                });
                this.processEvents(this.sim.consumeEvents());
            }
            this.renderTrainingToolbar();
        });

        document.getElementById('btnPlayAgain').addEventListener('click', async () => {
            this.audio.init();
            if (this.onCommercialBreak) await this.onCommercialBreak();
            const keepStage = this.sim.config.mode === 'ARCADE';
            const keepTrial = this.sim.config.mode === 'TRIALS';
            this.sim.restartMatch(true, {
                keepArcadeStage: keepStage,
                arcadeStageIndex: this.sim.arcadeStageIndex,
                keepTrialStage: keepTrial,
                trialIndex: this.sim.trialIndex
            });
            this.processEvents(this.sim.consumeEvents());
        });

        document.getElementById('btnNextStage').addEventListener('click', () => {
            this.audio.init();
            if (this.sim.config.mode === 'TRIALS') {
                this.sim.advanceTrialStage();
            } else {
                this.sim.advanceArcadeStage();
            }
            this.processEvents(this.sim.consumeEvents());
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
        if (addCardBtn) {
            addCardBtn.addEventListener('click', () => {
                this.audio.init();
                const sel = document.getElementById('trainingCardSelect');
                if (sel && sel.value) {
                    this.sim.addTrainingCard(sel.value);
                    this.processEvents(this.sim.consumeEvents());
                }
            });
        }

        const clearCardsBtn = document.getElementById('btnTrainingClearCards');
        if (clearCardsBtn) {
            clearCardsBtn.addEventListener('click', () => {
                this.sim.clearTrainingCards();
                this.processEvents(this.sim.consumeEvents());
            });
        }

        const dummyBtn = document.getElementById('btnTrainingDummy');
        if (dummyBtn) {
            dummyBtn.addEventListener('click', () => {
                this.sim.toggleTrainingDummyAi();
                this.processEvents(this.sim.consumeEvents());
                this.renderTrainingToolbar();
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
