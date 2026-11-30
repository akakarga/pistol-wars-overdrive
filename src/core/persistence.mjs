import {
    ACHIEVEMENTS,
    ARCADE_STAGES,
    ARENAS,
    CAREER_RANKS,
    CONTROL_PRESETS,
    COSMETIC_THEMES,
    CROSSHAIR_STYLES,
    DEFAULT_CONFIG,
    DEFAULT_CUSTOM_RULES,
    MUTATORS,
    OVERDRIVE_CARDS,
    PILOT_TITLES,
    TRIAL_STAGES,
    WEAPONS
} from './constants.mjs';

export const STORAGE_KEY_V1 = 'pistol_wars_overdrive_v1';
export const STORAGE_KEY_V2 = 'pistol_wars_overdrive_v2';

export function createDefaultState() {
    return {
        version: 2,
        config: {
            ...DEFAULT_CONFIG,
            customRules: { ...DEFAULT_CUSTOM_RULES }
        },
        sfxEnabled: true,
        musicEnabled: false,
        sfxVolume: 0.85,
        musicVolume: 0.70,
        reduceMotion: false,
        colorblindMode: false,
        gfxMode: 'ULTRA',
        lang: 'tr',
        controlPreset: 'DEFAULT',
        selectedTheme: 'CLASSIC',
        p2Theme: 'CLASSIC',
        selectedReticle: 'CLASSIC',
        selectedTitle: 'ROOKIE_PILOT',
        p2pRelayUrl: '',
        tutorialCompleted: false,
        careerStats: {
            matches: 0,
            aiWins: 0,
            currentAiStreak: 0,
            bestAiStreak: 0,
            totalParries: 0,
            totalKills: 0,
            totalShots: 0,
            totalRicochetKills: 0,
            totalAirKills: 0,
            totalFastReloads: 0,
            arcadeClears: 0,
            arcadeBestStage: 0,
            bestSurvivalWave: 0,
            completedTrials: [],
            dailyClears: 0,
            dailyStreak: 0,
            lastDailyDate: '',
            dailyBestMs: 0,
            dailyLog: {},
            bossRushClears: 0,
            bossRushBestMs: 0,
            bossRushBestHeat: 0,
            bossRushHeatBestMs: {},
            tournamentCupsWon: 0,
            weaponKills: {}
        },
        achievements: [],
        matchHistory: []
    };
}

export function sanitizeConfig(rawConfig, fallback = DEFAULT_CONFIG) {
    const out = {
        ...fallback,
        customRules: { ...(fallback.customRules || DEFAULT_CUSTOM_RULES) }
    };
    if (!rawConfig || typeof rawConfig !== 'object') return out;
    if (['AI', 'PVP', 'ARCADE', 'SURVIVAL', 'TRIALS', 'TRAINING', 'DAILY', 'BOSS_RUSH', 'TOURNAMENT'].includes(rawConfig.mode)) {
        out.mode = rawConfig.mode;
    }
    if (['ROOKIE', 'SMART', 'GOD'].includes(rawConfig.aiDifficulty)) out.aiDifficulty = rawConfig.aiDifficulty;
    if (['CARDS', 'CLASSIC'].includes(rawConfig.ruleMode)) out.ruleMode = rawConfig.ruleMode;
    if (MUTATORS[rawConfig.mutator]) out.mutator = rawConfig.mutator;
    if (rawConfig.weaponMode === 'DYNAMIC' || rawConfig.weaponMode === 'MIRROR' || rawConfig.weaponMode === 'LADDER' || WEAPONS[rawConfig.weaponMode]) {
        out.weaponMode = rawConfig.weaponMode;
    }
    if (rawConfig.p2WeaponMode === 'SAME' || WEAPONS[rawConfig.p2WeaponMode]) {
        out.p2WeaponMode = rawConfig.p2WeaponMode;
    }
    if (ARENAS[rawConfig.arena]) out.arena = rawConfig.arena;
    if (Number.isInteger(rawConfig.winScore) && rawConfig.winScore >= 2 && rawConfig.winScore <= 9) {
        out.winScore = rawConfig.winScore;
    }
    if (rawConfig.customRules && typeof rawConfig.customRules === 'object') {
        const cr = rawConfig.customRules;
        const g = Number(cr.gravityScale);
        if (Number.isFinite(g)) out.customRules.gravityScale = Math.round(Math.min(1.5, Math.max(0.5, g)) * 100) / 100;
        const s = Number(cr.bulletSpeedScale);
        if (Number.isFinite(s)) out.customRules.bulletSpeedScale = Math.round(Math.min(1.4, Math.max(0.7, s)) * 100) / 100;
        const b = Math.floor(Number(cr.extraBounces));
        if (Number.isFinite(b)) out.customRules.extraBounces = Math.min(3, Math.max(0, b));
        out.customRules.startShield = Boolean(cr.startShield);
    }
    return out;
}

function sanitizeInt(value, fallbackVal, maxVal = Infinity) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallbackVal;
    return Math.min(maxVal, Math.max(0, Math.floor(num)));
}

function sanitizeVolume(value, fallbackVal) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallbackVal;
    return Math.min(1, Math.max(0, Math.round(num * 100) / 100));
}

function sanitizeCompletedTrials(rawList) {
    if (!Array.isArray(rawList)) return [];
    const maxTrial = TRIAL_STAGES.length;
    const set = new Set();
    for (let i = 0; i < rawList.length; i++) {
        const n = Math.floor(Number(rawList[i]));
        if (Number.isFinite(n) && n >= 1 && n <= maxTrial) set.add(n);
    }
    return Array.from(set).sort((a, b) => a - b);
}

function sanitizeCareerStats(rawStats, fallback) {
    const out = { ...fallback };
    if (!rawStats || typeof rawStats !== 'object') return out;
    out.matches = sanitizeInt(rawStats.matches, fallback.matches);
    out.aiWins = sanitizeInt(rawStats.aiWins, fallback.aiWins);
    out.currentAiStreak = sanitizeInt(rawStats.currentAiStreak, fallback.currentAiStreak);
    out.bestAiStreak = sanitizeInt(rawStats.bestAiStreak, fallback.bestAiStreak);
    out.totalParries = sanitizeInt(rawStats.totalParries, fallback.totalParries);
    out.totalKills = sanitizeInt(rawStats.totalKills, fallback.totalKills || 0);
    out.totalShots = sanitizeInt(rawStats.totalShots, fallback.totalShots || 0);
    out.totalRicochetKills = sanitizeInt(rawStats.totalRicochetKills, fallback.totalRicochetKills || 0);
    out.totalAirKills = sanitizeInt(rawStats.totalAirKills, fallback.totalAirKills || 0);
    out.totalFastReloads = sanitizeInt(rawStats.totalFastReloads, fallback.totalFastReloads || 0);
    out.arcadeClears = sanitizeInt(rawStats.arcadeClears, fallback.arcadeClears);
    out.arcadeBestStage = sanitizeInt(rawStats.arcadeBestStage, fallback.arcadeBestStage, ARCADE_STAGES.length);
    out.bestSurvivalWave = sanitizeInt(rawStats.bestSurvivalWave, fallback.bestSurvivalWave);
    out.completedTrials = sanitizeCompletedTrials(rawStats.completedTrials);
    out.dailyClears = sanitizeInt(rawStats.dailyClears, fallback.dailyClears || 0);
    out.dailyStreak = sanitizeInt(rawStats.dailyStreak, fallback.dailyStreak || 0);
    out.lastDailyDate = typeof rawStats.lastDailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStats.lastDailyDate)
        ? rawStats.lastDailyDate
        : '';
    out.dailyBestMs = sanitizeInt(rawStats.dailyBestMs, fallback.dailyBestMs || 0);
    const cleanDailyLog = {};
    if (rawStats.dailyLog && typeof rawStats.dailyLog === 'object') {
        const validDateKeys = Object.keys(rawStats.dailyLog)
            .filter(k => /^\d{4}-\d{2}-\d{2}$/.test(k))
            .sort()
            .slice(-14);
        for (let i = 0; i < validDateKeys.length; i++) {
            const dk = validDateKeys[i];
            const entry = rawStats.dailyLog[dk];
            if (!entry || typeof entry !== 'object') continue;
            const medal = ['GOLD', 'SILVER', 'BRONZE'].includes(entry.medal) ? entry.medal : 'BRONZE';
            cleanDailyLog[dk] = {
                bestMs: sanitizeInt(entry.bestMs, 0, 3600000),
                medal,
                clears: Math.max(1, sanitizeInt(entry.clears, 1, 999))
            };
        }
    }
    out.dailyLog = cleanDailyLog;
    out.bossRushClears = sanitizeInt(rawStats.bossRushClears, fallback.bossRushClears || 0);
    out.bossRushBestMs = sanitizeInt(rawStats.bossRushBestMs, fallback.bossRushBestMs || 0);
    out.bossRushBestHeat = sanitizeInt(rawStats.bossRushBestHeat, fallback.bossRushBestHeat || 0, 4);
    const cleanHeatMs = {};
    if (rawStats.bossRushHeatBestMs && typeof rawStats.bossRushHeatBestMs === 'object') {
        for (let h = 1; h <= 4; h++) {
            const ms = sanitizeInt(rawStats.bossRushHeatBestMs[String(h)], 0, 3600000);
            if (ms > 0) cleanHeatMs[String(h)] = ms;
        }
    }
    out.bossRushHeatBestMs = cleanHeatMs;
    out.tournamentCupsWon = sanitizeInt(rawStats.tournamentCupsWon, fallback.tournamentCupsWon || 0);
    const cleanWpnKills = {};
    if (rawStats.weaponKills && typeof rawStats.weaponKills === 'object') {
        for (const [k, v] of Object.entries(rawStats.weaponKills)) {
            if (WEAPONS[k]) {
                const n = sanitizeInt(v, 0);
                if (n > 0) cleanWpnKills[k] = n;
            }
        }
    }
    out.weaponKills = cleanWpnKills;
    return out;
}

export function migrateV1ToV2(v1Saved) {
    const state = createDefaultState();
    if (!v1Saved || typeof v1Saved !== 'object') return state;
    state.config = sanitizeConfig(v1Saved.config, state.config);
    if (typeof v1Saved.sfxEnabled === 'boolean') state.sfxEnabled = v1Saved.sfxEnabled;
    if (typeof v1Saved.musicEnabled === 'boolean') state.musicEnabled = v1Saved.musicEnabled;
    state.careerStats = sanitizeCareerStats(v1Saved.careerStats, state.careerStats);
    return state;
}

export function isThemeUnlocked(themeId, unlockedAchievements) {
    const theme = COSMETIC_THEMES[themeId];
    if (!theme) return false;
    if (!theme.unlockReq) return true;
    return unlockedAchievements.includes(theme.unlockReq);
}

export function isReticleUnlocked(reticleId, unlockedAchievements) {
    const style = CROSSHAIR_STYLES[reticleId];
    if (!style) return false;
    if (!style.unlockReq) return true;
    return unlockedAchievements.includes(style.unlockReq);
}

export function isTitleUnlocked(titleId, unlockedAchievements = [], careerStats = {}) {
    const t = PILOT_TITLES[titleId];
    if (!t) return false;
    if (typeof t.minRankIndex === 'number') {
        const rk = computeCareerRank(careerStats, unlockedAchievements);
        return rk.tierIndex >= t.minRankIndex;
    }
    if (!t.unlockReq) return true;
    return Array.isArray(unlockedAchievements) && unlockedAchievements.includes(t.unlockReq);
}

const VALID_CARD_IDS = new Set(OVERDRIVE_CARDS.map(c => c.id));

export function sanitizeMatchHistory(rawList) {
    if (!Array.isArray(rawList)) return [];
    const validModes = new Set(['AI', 'PVP', 'ARCADE', 'SURVIVAL', 'TRIALS', 'DAILY', 'BOSS_RUSH', 'TOURNAMENT', 'P2P']);
    const out = [];
    for (let i = 0; i < rawList.length && out.length < 12; i++) {
        const item = rawList[i];
        if (!item || typeof item !== 'object') continue;
        const mode = validModes.has(item.mode) ? item.mode : 'AI';
        const arena = ARENAS[item.arena] ? item.arena : 'CYBER';
        const mutator = MUTATORS[item.mutator] ? item.mutator : 'NONE';
        const blueWeapon = WEAPONS[item.blueWeapon] ? item.blueWeapon : 'PISTOL';
        const redWeapon = WEAPONS[item.redWeapon] ? item.redWeapon : 'PISTOL';
        const weaponMode = (item.weaponMode === 'DYNAMIC' || item.weaponMode === 'MIRROR' || item.weaponMode === 'LADDER' || WEAPONS[item.weaponMode])
            ? item.weaponMode
            : blueWeapon;
        const p2WeaponMode = (item.p2WeaponMode === 'SAME' || WEAPONS[item.p2WeaponMode]) ? item.p2WeaponMode : 'SAME';
        const ruleMode = item.ruleMode === 'CLASSIC' ? 'CLASSIC' : 'CARDS';
        const aiDifficulty = ['ROOKIE', 'SMART', 'GOD'].includes(item.aiDifficulty) ? item.aiDifficulty : 'SMART';
        const cr = sanitizeConfig({ customRules: item.customRules }).customRules;
        const roundHistory = Array.isArray(item.roundHistory)
            ? item.roundHistory.slice(-12).map(r => ({
                round: sanitizeInt(r?.round, 1, 99),
                winner: r?.winner === 'red' ? 'red' : 'blue',
                killerWeapon: WEAPONS[r?.killerWeapon] ? r.killerWeapon : blueWeapon,
                tags: Array.isArray(r?.tags) ? r.tags.slice(0, 4).map(t => String(t).slice(0, 12)) : [],
                durationSec: Number.isFinite(Number(r?.durationSec)) ? Math.max(0, Math.min(999, Math.round(Number(r.durationSec) * 10) / 10)) : 0
            }))
            : [];
        const accolades = Array.isArray(item.accolades)
            ? item.accolades.slice(0, 6).map(a => String(a).slice(0, 24))
            : [];
        const seedStr = typeof item.seed === 'string' || typeof item.seed === 'number'
            ? String(item.seed).trim().slice(0, 32)
            : '';
        const blueCards = Array.isArray(item.blueCards)
            ? item.blueCards.filter(id => VALID_CARD_IDS.has(id)).slice(0, 6)
            : [];
        const redCards = Array.isArray(item.redCards)
            ? item.redCards.filter(id => VALID_CARD_IDS.has(id)).slice(0, 6)
            : [];
        const dailyMedal = ['GOLD', 'SILVER', 'BRONZE'].includes(item.dailyMedal) ? item.dailyMedal : '';
        const cupFormat = ['SOLO_CUP', 'COUCH_2P', 'MIXED'].includes(item.cupFormat) ? item.cupFormat : '';
        out.push({
            ts: sanitizeInt(item.ts, 0),
            mode,
            ruleMode,
            aiDifficulty,
            arena,
            mutator,
            weaponMode,
            p2WeaponMode,
            winScore: Math.max(2, Math.min(9, sanitizeInt(item.winScore, 5, 9))),
            customRules: cr,
            blueScore: sanitizeInt(item.blueScore, 0, 99),
            redScore: sanitizeInt(item.redScore, 0, 99),
            blueWon: Boolean(item.blueWon),
            survivalWave: sanitizeInt(item.survivalWave, 0, 999),
            blueWeapon,
            redWeapon,
            seed: seedStr,
            durationSec: sanitizeInt(item.durationSec, 0, 9999),
            shotsBlue: sanitizeInt(item.shotsBlue, 0, 9999),
            shotsRed: sanitizeInt(item.shotsRed, 0, 9999),
            bulletParries: sanitizeInt(item.bulletParries, 0, 999),
            styleKillsBlue: sanitizeInt(item.styleKillsBlue, 0, 999),
            stageIndex: sanitizeInt(item.stageIndex, 0, 15),
            heatLevel: sanitizeInt(item.heatLevel, 0, 4),
            dailyMedal,
            cupFormat,
            blueCards,
            redCards,
            accolades,
            roundHistory
        });
    }
    return out;
}

export function computeCareerRank(careerStats = {}, achievements = []) {
    const st = careerStats || {};
    const achCount = Array.isArray(achievements) ? achievements.length : 0;
    const trialsCount = Array.isArray(st.completedTrials) ? st.completedTrials.length : 0;
    let masteryPts = 0;
    if (st.weaponKills && typeof st.weaponKills === 'object') {
        for (const v of Object.values(st.weaponKills)) {
            const k = Number(v) || 0;
            if (k >= 25) masteryPts += 18;
            else if (k >= 10) masteryPts += 9;
            else if (k >= 3) masteryPts += 4;
        }
    }
    const points = Math.max(0, Math.floor(
        (st.aiWins || 0) * 4 +
        (st.arcadeClears || 0) * 25 +
        (st.dailyClears || 0) * 18 +
        (st.bossRushClears || 0) * 30 +
        (st.bossRushBestHeat || 0) * 12 +
        (st.tournamentCupsWon || 0) * 22 +
        trialsCount * 10 +
        Math.min(20, st.bestSurvivalWave || 0) * 3 +
        achCount * 8 +
        masteryPts
    ));

    let rankIdx = 0;
    for (let i = 0; i < CAREER_RANKS.length; i++) {
        if (points >= CAREER_RANKS[i].minScore) rankIdx = i;
    }
    const rank = CAREER_RANKS[rankIdx];
    const nextRank = CAREER_RANKS[rankIdx + 1] || null;
    const progressPct = nextRank
        ? Math.min(100, Math.max(0, Math.round(((points - rank.minScore) / Math.max(1, nextRank.minScore - rank.minScore)) * 100)))
        : 100;
    return { rank, nextRank, points, progressPct, tierIndex: rankIdx };
}

export function computeDailyMedalTier(dailyBestMs = 0, dailyClears = 0, dailyLog = null) {
    if (dailyLog && typeof dailyLog === 'object') {
        const medals = Object.values(dailyLog).map(e => e?.medal).filter(Boolean);
        if (medals.includes('GOLD')) return 'GOLD';
        if (medals.includes('SILVER')) return 'SILVER';
        if (medals.includes('BRONZE')) return 'BRONZE';
    }
    if ((dailyClears || 0) <= 0) return 'NONE';
    if (dailyBestMs > 0 && dailyBestMs <= 45000) return 'GOLD';
    if (dailyBestMs > 0 && dailyBestMs <= 75000) return 'SILVER';
    return 'BRONZE';
}

export function computeCombatAnalytics(careerStats = {}, matchHistory = []) {
    const st = careerStats || {};
    const hist = Array.isArray(matchHistory) ? matchHistory : [];
    const wkEntries = Object.entries(st.weaponKills || {})
        .filter(([id, n]) => Boolean(WEAPONS[id]) && Number(n) > 0)
        .map(([id, n]) => {
            const kills = Number(n);
            const tier = kills >= 25 ? 'gold' : (kills >= 10 ? 'silver' : (kills >= 3 ? 'bronze' : 'none'));
            return { id, kills, tier };
        })
        .sort((a, b) => b.kills - a.kills)
        .slice(0, 6);

    const recentForm = hist.slice(0, 12).map(m => ({
        mode: m.mode,
        won: m.mode === 'SURVIVAL' ? (m.survivalWave || 1) >= 3 : Boolean(m.blueWon),
        isSurvival: m.mode === 'SURVIVAL',
        diff: m.mode === 'SURVIVAL' ? (m.survivalWave || 1) : ((m.blueScore || 0) - (m.redScore || 0)),
        arena: m.arena || 'CYBER'
    }));
    const decidedMatches = recentForm.filter(f => !f.isSurvival);
    const recentWins = decidedMatches.filter(f => f.won).length;
    const recentWinRatePct = decidedMatches.length > 0
        ? Math.round((recentWins / decidedMatches.length) * 100)
        : 0;

    const arenaCounts = {};
    const arenaWins = {};
    for (let i = 0; i < hist.length; i++) {
        const a = hist[i]?.arena;
        if (a && ARENAS[a]) {
            arenaCounts[a] = (arenaCounts[a] || 0) + 1;
            const won = hist[i].mode === 'SURVIVAL' ? (hist[i].survivalWave || 1) >= 3 : Boolean(hist[i].blueWon);
            if (won) arenaWins[a] = (arenaWins[a] || 0) + 1;
        }
    }
    const arenaBreakdown = Object.entries(arenaCounts)
        .map(([id, matches]) => ({
            id,
            matches,
            wins: arenaWins[id] || 0,
            winRatePct: Math.round(((arenaWins[id] || 0) / Math.max(1, matches)) * 100)
        }))
        .sort((a, b) => b.matches - a.matches || b.winRatePct - a.winRatePct)
        .slice(0, 5);
    const topArenaEntry = arenaBreakdown[0];
    const totalKills = Number(st.totalKills) || 0;
    const totalShots = Number(st.totalShots) || 0;
    const totalStyle = (Number(st.totalRicochetKills) || 0) + (Number(st.totalAirKills) || 0);
    const shotsPerKill = totalKills > 0 && totalShots > 0 ? Math.round((totalShots / totalKills) * 10) / 10 : 0;
    const styleKillPct = totalKills > 0 ? Math.min(100, Math.round((totalStyle / totalKills) * 100)) : 0;

    return {
        topWeapons: wkEntries,
        recentForm,
        recentWinRatePct,
        recentSampleCount: decidedMatches.length,
        topArena: topArenaEntry ? topArenaEntry.id : null,
        arenaBreakdown,
        shotsPerKill,
        styleKillPct,
        totalFastReloads: Number(st.totalFastReloads) || 0,
        dailyMedal: computeDailyMedalTier(st.dailyBestMs || 0, st.dailyClears || 0, st.dailyLog),
        dailyBestMs: Number(st.dailyBestMs) || 0,
        dailyStreak: Number(st.dailyStreak) || 0,
        dailyLog: st.dailyLog || {}
    };
}

export function loadPersistedState(storage) {
    const state = createDefaultState();
    if (!storage) return state;

    try {
        const rawV2 = storage.getItem(STORAGE_KEY_V2);
        if (rawV2) {
            const parsed = JSON.parse(rawV2);
            if (parsed && typeof parsed === 'object') {
                state.config = sanitizeConfig(parsed.config, state.config);
                if (typeof parsed.sfxEnabled === 'boolean') state.sfxEnabled = parsed.sfxEnabled;
                if (typeof parsed.musicEnabled === 'boolean') state.musicEnabled = parsed.musicEnabled;
                state.sfxVolume = sanitizeVolume(parsed.sfxVolume, state.sfxVolume);
                state.musicVolume = sanitizeVolume(parsed.musicVolume, state.musicVolume);
                if (typeof parsed.reduceMotion === 'boolean') state.reduceMotion = parsed.reduceMotion;
                if (typeof parsed.colorblindMode === 'boolean') state.colorblindMode = parsed.colorblindMode;
                if (['ULTRA', 'CRT', 'CLEAN'].includes(parsed.gfxMode)) state.gfxMode = parsed.gfxMode;
                if (parsed.lang === 'tr' || parsed.lang === 'en') state.lang = parsed.lang;
                if (typeof parsed.controlPreset === 'string' && CONTROL_PRESETS[parsed.controlPreset]) {
                    state.controlPreset = parsed.controlPreset;
                }
                state.careerStats = sanitizeCareerStats(parsed.careerStats, state.careerStats);
                if (Array.isArray(parsed.achievements)) {
                    const validIds = new Set(ACHIEVEMENTS.map(a => a.id));
                    state.achievements = Array.from(new Set(parsed.achievements.filter(id => validIds.has(id))));
                }
                if (parsed.selectedTheme && isThemeUnlocked(parsed.selectedTheme, state.achievements)) {
                    state.selectedTheme = parsed.selectedTheme;
                }
                if (parsed.p2Theme && isThemeUnlocked(parsed.p2Theme, state.achievements)) {
                    state.p2Theme = parsed.p2Theme;
                }
                if (parsed.selectedReticle && isReticleUnlocked(parsed.selectedReticle, state.achievements)) {
                    state.selectedReticle = parsed.selectedReticle;
                }
                if (parsed.selectedTitle && isTitleUnlocked(parsed.selectedTitle, state.achievements, state.careerStats)) {
                    state.selectedTitle = parsed.selectedTitle;
                }
                if (typeof parsed.p2pRelayUrl === 'string' && parsed.p2pRelayUrl.length <= 200) {
                    state.p2pRelayUrl = parsed.p2pRelayUrl.trim();
                }
                if (typeof parsed.tutorialCompleted === 'boolean') {
                    state.tutorialCompleted = parsed.tutorialCompleted;
                }
                state.matchHistory = sanitizeMatchHistory(parsed.matchHistory);
                return state;
            }
        }

        const rawV1 = storage.getItem(STORAGE_KEY_V1);
        if (rawV1) {
            const migrated = migrateV1ToV2(JSON.parse(rawV1));
            savePersistedState(storage, migrated);
            return migrated;
        }
    } catch (_) {
        // Storage can be blocked or corrupted in restricted contexts; fall back to defaults cleanly.
    }

    return state;
}

export function savePersistedState(storage, state) {
    if (!storage) return false;
    try {
        storage.setItem(STORAGE_KEY_V2, JSON.stringify({
            version: 2,
            config: state.config,
            sfxEnabled: state.sfxEnabled,
            musicEnabled: state.musicEnabled,
            sfxVolume: sanitizeVolume(state.sfxVolume, 0.85),
            musicVolume: sanitizeVolume(state.musicVolume, 0.70),
            reduceMotion: state.reduceMotion,
            colorblindMode: Boolean(state.colorblindMode),
            gfxMode: ['ULTRA', 'CRT', 'CLEAN'].includes(state.gfxMode) ? state.gfxMode : 'ULTRA',
            lang: state.lang === 'en' ? 'en' : 'tr',
            controlPreset: CONTROL_PRESETS[state.controlPreset] ? state.controlPreset : 'DEFAULT',
            selectedTheme: state.selectedTheme,
            p2Theme: state.p2Theme || 'CLASSIC',
            selectedReticle: CROSSHAIR_STYLES[state.selectedReticle] ? state.selectedReticle : 'CLASSIC',
            selectedTitle: PILOT_TITLES[state.selectedTitle] ? state.selectedTitle : 'ROOKIE_PILOT',
            p2pRelayUrl: typeof state.p2pRelayUrl === 'string' ? state.p2pRelayUrl.slice(0, 200) : '',
            tutorialCompleted: Boolean(state.tutorialCompleted),
            careerStats: state.careerStats,
            achievements: state.achievements,
            matchHistory: sanitizeMatchHistory(state.matchHistory)
        }));
        return true;
    } catch (_) {
        return false;
    }
}

export function evaluateMatchAchievements(state, summary) {
    const unlockedSet = new Set(state.achievements || []);
    const newlyUnlocked = [];

    const award = (id) => {
        if (!unlockedSet.has(id)) {
            unlockedSet.add(id);
            newlyUnlocked.push(id);
        }
    };

    // Solo Cup human championship against AI bots earns SOLO_CUP_CHAMP, while blocking 2P couch / P2P / Training farming
    if (summary.mode === 'TOURNAMENT') {
        if (summary.tournamentSummary?.cupFormat === 'SOLO_CUP' && summary.tournamentSummary?.champion && !summary.tournamentSummary?.bracket?.championIsBot) {
            award('SOLO_CUP_CHAMP');
        }
        state.achievements = Array.from(unlockedSet);
        return newlyUnlocked;
    }
    if (summary.mode === 'PVP' || summary.mode === 'P2P' || summary.mode === 'TRAINING') {
        state.achievements = Array.from(unlockedSet);
        return newlyUnlocked;
    }

    if (summary.blueWon) award('FIRST_WIN');
    if (summary.bulletParries >= 3) award('PARRY_DUELIST');
    if (summary.ricochetKillByBlue) award('RICOCHET_KILL');
    if (summary.blueWon && summary.ruleMode === 'CARDS') award('CARD_TACTICIAN');
    if (summary.heavyArsenalRoundWinByBlue) award('HEAVY_ARSENAL');
    if (summary.blueWon && summary.redScore === 0 && summary.winScore >= 3) award('FLAWLESS_WIN');
    if (state.careerStats.bestAiStreak >= 5) award('STREAK_FIVE');
    if (summary.arcadeWonTournament) award('ARCADE_CHAMP');
    if ((summary.survivalWave || 0) >= 5) award('SURVIVAL_5');
    if ((summary.blueCardsCount || 0) >= 3) award('CARD_SYNERGY');
    if (summary.barrelKillByBlue) award('BARREL_CHAIN');
    if ((state.careerStats.completedTrials || []).length >= TRIAL_STAGES.length) award('TRIALS_MASTER');
    if (summary.completedDaily) award('DAILY_CHAMP');
    if (summary.bossRushWonTournament) award('BOSS_RUSHER');
    if (summary.bossRushWonTournament && (summary.bossRushHeatLevel || 0) >= 2) award('HEAT_SURVIVOR');
    if (summary.blueWon && (summary.arena === 'CHRONO' || summary.arena === 'MIRROR_VAULT')) award('CHRONO_MASTER');
    if ((summary.airKillsByBlue || 0) > 0) award('AIR_ACE');
    if ((state.careerStats.totalKills || 0) >= 25) award('CENTURY_MARK');
    const wkMap = state.careerStats.weaponKills || {};
    if (Object.values(wkMap).filter(n => n > 0).length >= 6) award('ARSENAL_ACE');

    state.achievements = Array.from(unlockedSet);
    return newlyUnlocked;
}
