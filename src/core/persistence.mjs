import {
    ACHIEVEMENTS,
    ARENAS,
    CONTROL_PRESETS,
    COSMETIC_THEMES,
    DEFAULT_CONFIG,
    MUTATORS,
    TRIAL_STAGES,
    WEAPONS
} from './constants.mjs';

export const STORAGE_KEY_V1 = 'pistol_wars_overdrive_v1';
export const STORAGE_KEY_V2 = 'pistol_wars_overdrive_v2';

export function createDefaultState() {
    return {
        version: 2,
        config: { ...DEFAULT_CONFIG },
        sfxEnabled: true,
        musicEnabled: false,
        sfxVolume: 0.85,
        musicVolume: 0.70,
        reduceMotion: false,
        colorblindMode: false,
        lang: 'tr',
        controlPreset: 'DEFAULT',
        selectedTheme: 'CLASSIC',
        p2Theme: 'CLASSIC',
        careerStats: {
            matches: 0,
            aiWins: 0,
            currentAiStreak: 0,
            bestAiStreak: 0,
            totalParries: 0,
            arcadeClears: 0,
            arcadeBestStage: 0,
            bestSurvivalWave: 0,
            completedTrials: [],
            dailyClears: 0,
            dailyStreak: 0,
            lastDailyDate: '',
            dailyBestMs: 0,
            bossRushClears: 0
        },
        achievements: []
    };
}

function sanitizeConfig(rawConfig, fallback) {
    const out = { ...fallback };
    if (!rawConfig || typeof rawConfig !== 'object') return out;
    if (['AI', 'PVP', 'ARCADE', 'SURVIVAL', 'TRIALS', 'TRAINING', 'DAILY', 'BOSS_RUSH'].includes(rawConfig.mode)) {
        out.mode = rawConfig.mode;
    }
    if (['ROOKIE', 'SMART', 'GOD'].includes(rawConfig.aiDifficulty)) out.aiDifficulty = rawConfig.aiDifficulty;
    if (['CARDS', 'CLASSIC'].includes(rawConfig.ruleMode)) out.ruleMode = rawConfig.ruleMode;
    if (MUTATORS[rawConfig.mutator]) out.mutator = rawConfig.mutator;
    if (rawConfig.weaponMode === 'DYNAMIC' || rawConfig.weaponMode === 'MIRROR' || rawConfig.weaponMode === 'LADDER' || WEAPONS[rawConfig.weaponMode]) {
        out.weaponMode = rawConfig.weaponMode;
    }
    if (ARENAS[rawConfig.arena]) out.arena = rawConfig.arena;
    if ([3, 5, 7].includes(rawConfig.winScore)) out.winScore = rawConfig.winScore;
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
    out.arcadeClears = sanitizeInt(rawStats.arcadeClears, fallback.arcadeClears);
    out.arcadeBestStage = sanitizeInt(rawStats.arcadeBestStage, fallback.arcadeBestStage, 5);
    out.bestSurvivalWave = sanitizeInt(rawStats.bestSurvivalWave, fallback.bestSurvivalWave);
    out.completedTrials = sanitizeCompletedTrials(rawStats.completedTrials);
    out.dailyClears = sanitizeInt(rawStats.dailyClears, fallback.dailyClears || 0);
    out.dailyStreak = sanitizeInt(rawStats.dailyStreak, fallback.dailyStreak || 0);
    out.lastDailyDate = typeof rawStats.lastDailyDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStats.lastDailyDate)
        ? rawStats.lastDailyDate
        : '';
    out.dailyBestMs = sanitizeInt(rawStats.dailyBestMs, fallback.dailyBestMs || 0);
    out.bossRushClears = sanitizeInt(rawStats.bossRushClears, fallback.bossRushClears || 0);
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
            lang: state.lang === 'en' ? 'en' : 'tr',
            controlPreset: CONTROL_PRESETS[state.controlPreset] ? state.controlPreset : 'DEFAULT',
            selectedTheme: state.selectedTheme,
            p2Theme: state.p2Theme || 'CLASSIC',
            careerStats: state.careerStats,
            achievements: state.achievements
        }));
        return true;
    } catch (_) {
        return false;
    }
}

export function evaluateMatchAchievements(state, summary) {
    const unlockedSet = new Set(state.achievements || []);
    const newlyUnlocked = [];

    // Do not award progression achievements in 2P couch, P2P room, or open sandbox training
    if (summary.mode === 'PVP' || summary.mode === 'P2P' || summary.mode === 'TRAINING') {
        state.achievements = Array.from(unlockedSet);
        return newlyUnlocked;
    }

    const award = (id) => {
        if (!unlockedSet.has(id)) {
            unlockedSet.add(id);
            newlyUnlocked.push(id);
        }
    };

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

    state.achievements = Array.from(unlockedSet);
    return newlyUnlocked;
}
