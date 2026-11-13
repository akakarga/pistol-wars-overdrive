import {
    ARCADE_STAGES,
    SURVIVAL_ARENAS,
    TRIAL_STAGES,
    WEAPON_KEYS
} from './constants.mjs';

export function getLocalDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function computeNextDailyStreak(prevDateKey, prevStreak, todayKey) {
    if (!todayKey) return Math.max(1, prevStreak || 0);
    if (prevDateKey === todayKey) return Math.max(1, prevStreak || 0);
    const parseUtcDay = (key) => {
        if (typeof key !== 'string') return NaN;
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
        if (!m) return NaN;
        return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    };
    const prevMs = parseUtcDay(prevDateKey);
    const todayMs = parseUtcDay(todayKey);
    if (Number.isFinite(prevMs) && Number.isFinite(todayMs) && (todayMs - prevMs) === 86400000) {
        return (prevStreak || 0) + 1;
    }
    return 1;
}

export function createSeededPrng(seedInput) {
    const str = String(seedInput || '2026-11-14');
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    let state = h >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export const BOSS_RUSH_STAGES = [
    {
        stage: 1,
        title: 'BOSS 1/3 • DEMİR VANGUARD',
        titleEn: 'BOSS 1/3 • IRON VANGUARD',
        enemyName: 'DEMİR VANGUARD',
        enemyNameEn: 'IRON VANGUARD',
        difficulty: 'BOSS',
        arena: 'FOUNDRY',
        weaponMode: 'ROCKET',
        mutator: 'NONE',
        winScore: 3,
        enemyCards: ['AEGIS_CORE', 'HEAVY_CALIBER'],
        isBoss: true
    },
    {
        stage: 2,
        title: 'BOSS 2/3 • PORTAL HAYALET',
        titleEn: 'BOSS 2/3 • PORTAL PHANTOM',
        enemyName: 'PORTAL HAYALET',
        enemyNameEn: 'PORTAL PHANTOM',
        difficulty: 'BOSS',
        arena: 'PORTAL_LAB',
        weaponMode: 'RAILGUN',
        mutator: 'CHAOS_BOUNCE',
        winScore: 4,
        enemyCards: ['OPTIC_LOCK', 'REVERSAL_ROUND'],
        isBoss: true
    },
    {
        stage: 3,
        title: 'BOSS 3/3 • OMEGA AEGIS MK.II',
        titleEn: 'BOSS 3/3 • OMEGA AEGIS MK.II',
        enemyName: 'OMEGA AEGIS MK.II',
        enemyNameEn: 'OMEGA AEGIS MK.II',
        difficulty: 'BOSS',
        arena: 'REACTOR',
        weaponMode: 'BOSS_ARSENAL',
        mutator: 'FAST_SUDDEN',
        winScore: 4,
        enemyCards: ['TURBO_CHAMBER', 'VAMPIRIC_SHIELD', 'SPLIT_BARREL'],
        isBoss: true
    }
];

export const CUSTOM_PRESETS = [
    {
        id: 'ROCKET_MAYHEM',
        label: 'Roket Kaosu',
        labelEn: 'Rocket Mayhem',
        desc: 'Hızlı kapanan Asansör arenasında Hydra Roket düellosu.',
        descEn: 'Hydra Rocket chaos inside the Reactor pit.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'ROCKET',
            arena: 'REACTOR',
            mutator: 'FAST_SUDDEN',
            winScore: 5
        }
    },
    {
        id: 'PINBALL_RICOCHET',
        label: 'Sekme Fırtınası',
        labelEn: 'Ricochet Storm',
        desc: 'Dökümhanede +2 ekstra sekme ile Magnum şov.',
        descEn: 'Magnum bank shots with +2 extra bounces in Foundry.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'MAGNUM',
            arena: 'FOUNDRY',
            mutator: 'CHAOS_BOUNCE',
            winScore: 5
        }
    },
    {
        id: 'LOW_G_SNIPER',
        label: 'Uzay Sniper',
        labelEn: 'Zero-G Sniper',
        desc: 'Düşük yerçekiminde havada süzülen Railgun keskinliği.',
        descEn: 'Floating Railgun precision under low orbital gravity.',
        patch: {
            mode: 'AI',
            ruleMode: 'CLASSIC',
            weaponMode: 'RAILGUN',
            arena: 'ORBITAL',
            mutator: 'LOW_GRAV',
            winScore: 3
        }
    },
    {
        id: 'ONE_BULLET_PRO',
        label: 'Tek Kurşun',
        labelEn: 'One Chamber',
        desc: 'Geçit üssünde tek mermili hızlı refleks imtihanı.',
        descEn: 'Single-bullet discipline across dimensional portals.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'PISTOL',
            arena: 'PORTAL_LAB',
            mutator: 'ONE_CHAMBER',
            winScore: 3
        }
    }
];

export function buildDailyChallengeStages(dateKey = getLocalDateKey()) {
    const rng = createSeededPrng(`PISTOL_WARS_DAILY_${dateKey}`);
    const arenaPool = ['CYBER', 'FOUNDRY', 'ORBITAL', 'CANYON', 'REACTOR', 'PORTAL_LAB', 'SLIPSTREAM'];
    const mutatorPool = ['NONE', 'LOW_GRAV', 'ONE_CHAMBER', 'CHAOS_BOUNCE', 'FAST_SUDDEN', 'CHAOS_ROULETTE'];
    const cardPool = [
        'RICOCHET_PLUS', 'SPLIT_BARREL', 'TURBO_CHAMBER', 'HEAVY_CALIBER',
        'AEGIS_CORE', 'OPTIC_LOCK', 'HOMING_ARC', 'REVERSAL_ROUND', 'GROWTH_SHOT'
    ];

    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const stageTemplates = [
        { stage: 1, difficulty: 'SMART', winScore: 2, isBoss: false, nameTr: 'GÜNÜN ÖNCÜSÜ', nameEn: 'DAILY VANGUARD' },
        { stage: 2, difficulty: 'GOD', winScore: 3, isBoss: false, nameTr: 'GÜNÜN KESKİNİ', nameEn: 'DAILY MARKSMAN' },
        { stage: 3, difficulty: 'BOSS', winScore: 3, isBoss: true, nameTr: 'GÜNLÜK AEGIS', nameEn: 'DAILY AEGIS' }
    ];

    return stageTemplates.map((tpl, idx) => {
        const arena = pick(arenaPool);
        const mutator = mutatorPool[(Math.floor(rng() * mutatorPool.length) + idx) % mutatorPool.length];
        const weaponMode = tpl.isBoss ? 'BOSS_ARSENAL' : pick(WEAPON_KEYS);
        const c1 = pick(cardPool);
        const c2 = pick(cardPool.filter(c => c !== c1 && !(mutator === 'ONE_CHAMBER' && c === 'DRUM_MAG')));
        const enemyCards = idx === 0 ? [c1] : (idx === 1 ? [c1, c2] : ['OPTIC_LOCK', c1, c2]);

        return {
            stage: tpl.stage,
            dateKey,
            title: `GÜNLÜK ${tpl.stage}/3 • ${tpl.nameTr}`,
            titleEn: `DAILY ${tpl.stage}/3 • ${tpl.nameEn}`,
            enemyName: tpl.nameTr,
            enemyNameEn: tpl.nameEn,
            difficulty: tpl.difficulty,
            arena,
            weaponMode,
            mutator,
            winScore: tpl.winScore,
            enemyCards,
            isBoss: tpl.isBoss
        };
    });
}

export function buildSurvivalEnemyCards(wave) {
    const isBoss = wave % 5 === 0;
    const cardPool = ['TURBO_CHAMBER', 'RICOCHET_PLUS', 'HEAVY_CALIBER', 'OPTIC_LOCK', 'FEATHER_FRAME', 'GROWTH_SHOT'];
    const cardCount = Math.min(4, Math.floor((wave - 1) / 2));
    const enemyCards = [];
    for (let i = 0; i < cardCount; i++) {
        const candidate = cardPool[(wave + i) % cardPool.length];
        if (!enemyCards.includes(candidate)) enemyCards.push(candidate);
    }
    if (isBoss && !enemyCards.includes('OPTIC_LOCK')) enemyCards.push('OPTIC_LOCK');
    return { isBoss, enemyCards };
}

export function resolveModeSnapshot(ctx) {
    const {
        config,
        arcadeStageIndex,
        trialIndex,
        dailyStageIndex,
        dailyStages,
        bossRushIndex,
        survivalWave,
        trainingManualWeapon
    } = ctx;

    const mode = config.mode;

    if (mode === 'ARCADE') {
        const st = ARCADE_STAGES[arcadeStageIndex] || ARCADE_STAGES[0];
        return {
            arena: st.arena,
            mutator: config.mutator,
            winScore: st.winScore,
            difficulty: st.difficulty,
            weaponMode: st.weaponMode,
            isBoss: Boolean(st.isBoss),
            stageObj: st,
            requireRicochetKill: false
        };
    }

    if (mode === 'TRIALS') {
        const tr = TRIAL_STAGES[trialIndex] || TRIAL_STAGES[0];
        return {
            arena: tr.arena,
            mutator: tr.mutator,
            winScore: tr.winScore,
            difficulty: tr.difficulty,
            weaponMode: tr.weaponMode,
            isBoss: Boolean(tr.isBoss),
            stageObj: tr,
            requireRicochetKill: Boolean(tr.requireRicochetKill)
        };
    }

    if (mode === 'DAILY') {
        const list = Array.isArray(dailyStages) && dailyStages.length > 0 ? dailyStages : buildDailyChallengeStages();
        const dl = list[dailyStageIndex] || list[0];
        return {
            arena: dl.arena,
            mutator: dl.mutator,
            winScore: dl.winScore,
            difficulty: dl.difficulty,
            weaponMode: dl.weaponMode,
            isBoss: Boolean(dl.isBoss),
            stageObj: dl,
            requireRicochetKill: false
        };
    }

    if (mode === 'BOSS_RUSH') {
        const br = BOSS_RUSH_STAGES[bossRushIndex] || BOSS_RUSH_STAGES[0];
        return {
            arena: br.arena,
            mutator: br.mutator,
            winScore: br.winScore,
            difficulty: br.difficulty,
            weaponMode: br.weaponMode,
            isBoss: true,
            stageObj: br,
            requireRicochetKill: false
        };
    }

    if (mode === 'SURVIVAL') {
        return {
            arena: SURVIVAL_ARENAS[Math.floor((survivalWave - 1) / 2) % SURVIVAL_ARENAS.length],
            mutator: config.mutator,
            winScore: 999,
            difficulty: survivalWave % 5 === 0 ? 'BOSS' : (survivalWave <= 2 ? 'ROOKIE' : (survivalWave <= 4 ? 'SMART' : 'GOD')),
            weaponMode: survivalWave % 5 === 0 ? 'BOSS_ARSENAL' : config.weaponMode,
            isBoss: survivalWave % 5 === 0,
            stageObj: null,
            requireRicochetKill: false
        };
    }

    if (mode === 'TRAINING') {
        return {
            arena: config.arena,
            mutator: config.mutator,
            winScore: 999,
            difficulty: config.aiDifficulty,
            weaponMode: trainingManualWeapon || config.weaponMode,
            isBoss: false,
            stageObj: null,
            requireRicochetKill: false
        };
    }

    return {
        arena: config.arena,
        mutator: config.mutator,
        winScore: config.winScore,
        difficulty: config.aiDifficulty,
        weaponMode: config.weaponMode,
        isBoss: false,
        stageObj: null,
        requireRicochetKill: false
    };
}
