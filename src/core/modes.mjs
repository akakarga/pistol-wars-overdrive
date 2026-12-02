import {
    ARCADE_STAGES,
    ARENAS,
    MUTATORS,
    SURVIVAL_ARENAS,
    TRIAL_STAGES,
    WEAPONS,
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
        title: 'BOSS 1/5 • DEMİR VANGUARD',
        titleEn: 'BOSS 1/5 • IRON VANGUARD',
        enemyName: 'DEMİR VANGUARD',
        enemyNameEn: 'IRON VANGUARD',
        difficulty: 'BOSS',
        arena: 'FOUNDRY',
        weaponMode: 'ROCKET',
        mutator: 'NONE',
        winScore: 3,
        enemyCards: ['AEGIS_CORE', 'HEAVY_CALIBER'],
        isBoss: true,
        bossArchetype: 'IRON_TURTLE'
    },
    {
        stage: 2,
        title: 'BOSS 2/5 • PORTAL HAYALET',
        titleEn: 'BOSS 2/5 • PORTAL PHANTOM',
        enemyName: 'PORTAL HAYALET',
        enemyNameEn: 'PORTAL PHANTOM',
        difficulty: 'BOSS',
        arena: 'PORTAL_LAB',
        weaponMode: 'RAILGUN',
        mutator: 'CHAOS_BOUNCE',
        winScore: 4,
        enemyCards: ['OPTIC_LOCK', 'REVERSAL_ROUND'],
        isBoss: true,
        bossArchetype: 'VOLT_PHANTOM'
    },
    {
        stage: 3,
        title: 'BOSS 3/5 • OMEGA AEGIS MK.II',
        titleEn: 'BOSS 3/5 • OMEGA AEGIS MK.II',
        enemyName: 'OMEGA AEGIS MK.II',
        enemyNameEn: 'OMEGA AEGIS MK.II',
        difficulty: 'BOSS',
        arena: 'REACTOR',
        weaponMode: 'BOSS_ARSENAL',
        mutator: 'FAST_SUDDEN',
        winScore: 4,
        enemyCards: ['TURBO_CHAMBER', 'VAMPIRIC_SHIELD', 'SPLIT_BARREL'],
        isBoss: true,
        bossArchetype: 'OMEGA_AEGIS'
    },
    {
        stage: 4,
        title: 'BOSS 4/5 • PRİZMA MİMARI',
        titleEn: 'BOSS 4/5 • PRISM WEAVER',
        enemyName: 'PRİZMA MİMARI',
        enemyNameEn: 'PRISM WEAVER',
        difficulty: 'BOSS',
        arena: 'PRISM',
        weaponMode: 'BOSS_ARSENAL',
        mutator: 'TURBO_RELOAD',
        winScore: 4,
        enemyCards: ['OPTIC_LOCK', 'RICOCHET_PLUS', 'AEGIS_CORE'],
        isBoss: true,
        bossArchetype: 'PRISM_WEAVER'
    },
    {
        stage: 5,
        title: 'BOSS 5/5 • ZAMAN BEKÇİSİ',
        titleEn: 'BOSS 5/5 • CHRONO WARDEN',
        enemyName: 'ZAMAN BEKÇİSİ',
        enemyNameEn: 'CHRONO WARDEN',
        difficulty: 'BOSS',
        arena: 'CHRONO',
        weaponMode: 'BOSS_ARSENAL',
        mutator: 'TURBO_RELOAD',
        winScore: 5,
        enemyCards: ['PHASE_DODGE', 'OPTIC_LOCK', 'RICOCHET_SPLIT'],
        isBoss: true,
        bossArchetype: 'CHRONO_WARDEN'
    }
];

const PRESET_DEFAULT_CUSTOM = Object.freeze({
    gravityScale: 1,
    bulletSpeedScale: 1,
    extraBounces: 0,
    startShield: false
});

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
            p2WeaponMode: 'SAME',
            arena: 'REACTOR',
            mutator: 'FAST_SUDDEN',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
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
            p2WeaponMode: 'SAME',
            arena: 'FOUNDRY',
            mutator: 'CHAOS_BOUNCE',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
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
            p2WeaponMode: 'SAME',
            arena: 'ORBITAL',
            mutator: 'LOW_GRAV',
            winScore: 3,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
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
            p2WeaponMode: 'SAME',
            arena: 'PORTAL_LAB',
            mutator: 'ONE_CHAMBER',
            winScore: 3,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
        }
    },
    {
        id: 'PRISM_HYPER',
        label: 'Prizma Işını',
        labelEn: 'Prism Split',
        desc: 'Prizma kristaliyle 2’ye bölünen hızlandırılmış lazer düellosu.',
        descEn: 'Refracting crystal beams & +35% speed gates in Prism.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'RAILGUN',
            p2WeaponMode: 'SAME',
            arena: 'PRISM',
            mutator: 'CHAOS_BOUNCE',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
        }
    },
    {
        id: 'FLAK_RICOCHET',
        label: 'Kaset Sekme',
        labelEn: 'Flak Bankshot',
        desc: 'Türbin rüzgarında sadece seken Kaset Topu şarapnel düellosu.',
        descEn: 'Ricochet-only Airburst Flak bank shots over Turbine updrafts.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'FLAK',
            p2WeaponMode: 'SAME',
            arena: 'SLIPSTREAM',
            mutator: 'RICOCHET_ONLY',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
        }
    },
    {
        id: 'CHRONO_OVERCLOCK',
        label: 'Krono Hız',
        labelEn: 'Chrono Surge',
        desc: 'Krono zaman kubbesinde Turbo Şarjör ile Testere Disk düellosu.',
        descEn: 'Ripsaw Disc duels inside the Chrono time field with Turbo Mag.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'SAW',
            p2WeaponMode: 'SAME',
            arena: 'CHRONO',
            mutator: 'TURBO_RELOAD',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
        }
    },
    {
        id: 'MIRROR_BILLIARDS',
        label: 'Ayna Bilardosu',
        labelEn: 'Mirror Billiards',
        desc: '45° kristal aynalarda sadece seken Magnum açılı düellosu.',
        descEn: 'Ricochet-only Magnum trick shots off 45° deflectors in Mirror Vault.',
        patch: {
            mode: 'AI',
            ruleMode: 'CARDS',
            weaponMode: 'MAGNUM',
            p2WeaponMode: 'SAME',
            arena: 'MIRROR_VAULT',
            mutator: 'RICOCHET_ONLY',
            winScore: 5,
            customRules: { ...PRESET_DEFAULT_CUSTOM }
        }
    }
];

export function buildDailyChallengeStages(dateKey = getLocalDateKey()) {
    const rng = createSeededPrng(`PISTOL_WARS_DAILY_${dateKey}`);
    const arenaPool = ['CYBER', 'FOUNDRY', 'ORBITAL', 'CANYON', 'REACTOR', 'PORTAL_LAB', 'SLIPSTREAM', 'PRISM', 'CHRONO', 'MIRROR_VAULT'];
    const mutatorPool = ['NONE', 'LOW_GRAV', 'ONE_CHAMBER', 'CHAOS_BOUNCE', 'FAST_SUDDEN', 'TURBO_RELOAD', 'MIRROR_BLAST', 'PARRY_OVERDRIVE', 'RICOCHET_ONLY', 'DRAFT_START', 'CHAOS_ROULETTE'];
    const bossPool = ['IRON_TURTLE', 'VOLT_PHANTOM', 'OMEGA_AEGIS', 'PRISM_WEAVER', 'CHRONO_WARDEN'];
    const cardPool = [
        'RICOCHET_PLUS', 'SPLIT_BARREL', 'TURBO_CHAMBER', 'HEAVY_CALIBER',
        'AEGIS_CORE', 'OPTIC_LOCK', 'HOMING_ARC', 'REVERSAL_ROUND', 'GROWTH_SHOT',
        'FEATHER_FRAME', 'DRUM_MAG', 'SHIELD_PIERCE', 'BLAST_CORE', 'THRUST_RECOIL',
        'FAST_HANDS', 'VAMPIRIC_SHIELD', 'PHASE_DODGE', 'RICOCHET_SPLIT'
    ];

    const pick = (arr) => arr[Math.floor(rng() * arr.length)];
    const stageTemplates = [
        { stage: 1, difficulty: 'SMART', winScore: 2, isBoss: false, nameTr: 'GÜNÜN ÖNCÜSÜ', nameEn: 'DAILY VANGUARD' },
        { stage: 2, difficulty: 'GOD', winScore: 3, isBoss: false, nameTr: 'GÜNÜN KESKİNİ', nameEn: 'DAILY MARKSMAN' },
        { stage: 3, difficulty: 'BOSS', winScore: 3, isBoss: true, nameTr: 'GÜNLÜK BOSS', nameEn: 'DAILY BOSS' }
    ];

    const remainingArenas = [...arenaPool];
    return stageTemplates.map((tpl, idx) => {
        const aIdx = Math.floor(rng() * remainingArenas.length);
        const arena = remainingArenas.splice(aIdx, 1)[0] || pick(arenaPool);
        const mutator = mutatorPool[(Math.floor(rng() * mutatorPool.length) + idx) % mutatorPool.length];
        const weaponMode = tpl.isBoss ? 'BOSS_ARSENAL' : pick(WEAPON_KEYS);
        const usableCards = cardPool.filter(c => !(mutator === 'ONE_CHAMBER' && c === 'DRUM_MAG') && !(tpl.isBoss && c === 'OPTIC_LOCK'));
        const c1 = pick(usableCards);
        const c2 = pick(usableCards.filter(c => c !== c1));
        const enemyCards = idx === 0 ? [c1] : (idx === 1 ? [c1, c2] : ['OPTIC_LOCK', c1, c2]);
        const bossArchetype = tpl.isBoss ? pick(bossPool) : '';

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
            isBoss: tpl.isBoss,
            bossArchetype
        };
    });
}

export function computeDailyMedalTargets(stages = []) {
    const list = Array.isArray(stages) && stages.length > 0 ? stages : buildDailyChallengeStages();
    let goldSec = 0;
    for (let i = 0; i < list.length; i++) {
        const st = list[i];
        const pts = Math.max(1, Number(st.winScore) || 2);
        let perPt = st.isBoss ? 7.2 : (st.difficulty === 'GOD' ? 5.8 : 4.8);
        if (st.mutator === 'ONE_CHAMBER' || st.mutator === 'TURBO_RELOAD' || st.mutator === 'FAST_SUDDEN') perPt *= 0.90;
        else if (st.mutator === 'LOW_GRAV' || st.mutator === 'RICOCHET_ONLY') perPt *= 1.18;
        goldSec += pts * perPt;
    }
    const goldMs = Math.round(Math.max(28, Math.min(72, goldSec))) * 1000;
    const silverMs = Math.round((goldMs / 1000) * 1.48) * 1000;
    return { goldMs, silverMs };
}

export function evaluateDailyMedal(elapsedMs, targets = null) {
    const ms = Number(elapsedMs) || 0;
    if (ms <= 0) return 'BRONZE';
    const t = targets && targets.goldMs ? targets : { goldMs: 45000, silverMs: 72000 };
    if (ms <= t.goldMs) return 'GOLD';
    if (ms <= t.silverMs) return 'SILVER';
    return 'BRONZE';
}

export function getRecentDateKeys(count = 7, baseDate = new Date()) {
    const out = [];
    const base = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    for (let i = count - 1; i >= 0; i--) {
        const d = new Date(base.getTime() - i * 86400000);
        out.push(getLocalDateKey(d));
    }
    return out;
}

const SURVIVAL_ARCHETYPES = [
    { id: 'RICOCHET_SNIPER', tr: 'SEKME KESKİNİ', en: 'RICOCHET SNIPER', core: ['RICOCHET_PLUS', 'OPTIC_LOCK'] },
    { id: 'BLAST_JUGGERNAUT', tr: 'PATLAMA ZIRHLI', en: 'BLAST JUGGERNAUT', core: ['BLAST_CORE', 'HEAVY_CALIBER'] },
    { id: 'PHASE_SWARM', tr: 'FAZ SÜRÜSÜ', en: 'PHASE SWARM', core: ['SPLIT_BARREL', 'TURBO_CHAMBER'] },
    { id: 'VAMP_AEGIS', tr: 'KALKAN VAMPİRİ', en: 'VAMPIRIC AEGIS', core: ['VAMPIRIC_SHIELD', 'SHIELD_PIERCE'] },
    { id: 'HYPER_TRICKSHOT', tr: 'TERS DÖNÜŞ USTASI', en: 'REVERSAL ACE', core: ['REVERSAL_ROUND', 'GROWTH_SHOT'] },
    { id: 'HOMING_STRIKER', tr: 'GÜDÜMLÜ AVCI', en: 'HOMING STRIKER', core: ['HOMING_ARC', 'FEATHER_FRAME'] }
];

export function buildSurvivalEnemyCards(wave) {
    const isBoss = wave % 5 === 0;
    const arch = SURVIVAL_ARCHETYPES[(Math.max(1, wave) - 1) % SURVIVAL_ARCHETYPES.length];
    const cardPool = [
        'TURBO_CHAMBER', 'RICOCHET_PLUS', 'HEAVY_CALIBER', 'OPTIC_LOCK',
        'FEATHER_FRAME', 'GROWTH_SHOT', 'SPLIT_BARREL', 'HOMING_ARC',
        'REVERSAL_ROUND', 'SHIELD_PIERCE', 'BLAST_CORE', 'VAMPIRIC_SHIELD'
    ];
    const cardCount = Math.min(6, Math.floor((wave - 1) / 2));
    const enemyCards = [];
    for (let i = 0; i < arch.core.length && enemyCards.length < cardCount; i++) {
        enemyCards.push(arch.core[i]);
    }
    for (let i = 0; enemyCards.length < cardCount && i < cardPool.length; i++) {
        const candidate = cardPool[(wave * 3 + i) % cardPool.length];
        if (!enemyCards.includes(candidate)) enemyCards.push(candidate);
    }
    if (isBoss && !enemyCards.includes('OPTIC_LOCK')) enemyCards.push('OPTIC_LOCK');
    return {
        isBoss,
        enemyCards,
        archetypeId: arch.id,
        archetypeLabelTr: arch.tr,
        archetypeLabelEn: arch.en
    };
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
            arena: SURVIVAL_ARENAS[(survivalWave - 1) % SURVIVAL_ARENAS.length],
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

export const VALID_SHARE_MODES = [
    'AI',
    'PVP',
    'ARCADE',
    'SURVIVAL',
    'TRIALS',
    'DAILY',
    'BOSS_RUSH',
    'TRAINING',
    'P2P',
    'TOURNAMENT'
];

export function normalizeSeedValue(seedInput) {
    if (seedInput === null || seedInput === undefined || seedInput === '') return null;
    const num = Number(seedInput);
    if (Number.isFinite(num) && Math.floor(num) >= 1) {
        const clamped = Math.floor(num) % 2147483647;
        return clamped > 0 ? clamped : 1;
    }
    const text = String(seedInput).trim().slice(0, 48);
    if (!text) return null;
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return ((hash >>> 0) % 2147483646) + 1;
}

export function parseMatchShareParams(rawQuery = '') {
    const empty = {
        configPatch: {},
        hasConfigParams: false,
        roomCode: '',
        offerCode: '',
        matchSeed: null,
        tournamentSize: null,
        tournamentPlayersRaw: ''
    };
    const cleaned = String(rawQuery || '').trim().replace(/^[#?]+/, '');
    if (!cleaned) return empty;

    let params;
    try {
        params = new URLSearchParams(cleaned);
    } catch {
        return empty;
    }

    const configPatch = {};
    let hasConfigParams = false;

    const rawMode = (params.get('mode') || '').trim().toUpperCase();
    if (rawMode && VALID_SHARE_MODES.includes(rawMode)) {
        configPatch.mode = rawMode;
        hasConfigParams = true;
    }

    const rawRule = (params.get('rule') || '').trim().toUpperCase();
    if (rawRule === 'CARDS' || rawRule === 'CLASSIC') {
        configPatch.ruleMode = rawRule;
        hasConfigParams = true;
    }

    const rawAi = (params.get('ai') || '').trim().toUpperCase();
    if (rawAi === 'ROOKIE' || rawAi === 'SMART' || rawAi === 'GOD') {
        configPatch.aiDifficulty = rawAi;
        hasConfigParams = true;
    }

    const rawMut = (params.get('mut') || '').trim().toUpperCase();
    if (rawMut && MUTATORS[rawMut]) {
        configPatch.mutator = rawMut;
        hasConfigParams = true;
    }

    const rawWeapon = (params.get('weapon') || '').trim().toUpperCase();
    if (rawWeapon && (rawWeapon === 'DYNAMIC' || rawWeapon === 'MIRROR' || rawWeapon === 'LADDER' || WEAPONS[rawWeapon])) {
        configPatch.weaponMode = rawWeapon;
        hasConfigParams = true;
    }

    const rawP2W = (params.get('p2w') || '').trim().toUpperCase();
    if (rawP2W && (rawP2W === 'SAME' || WEAPONS[rawP2W])) {
        configPatch.p2WeaponMode = rawP2W;
        hasConfigParams = true;
    }

    const customRules = {};
    const rawCg = params.get('cg');
    if (rawCg !== null && rawCg !== '') {
        const gNum = Math.round(Number(rawCg) * 100) / 100;
        if (Number.isFinite(gNum) && gNum >= 0.5 && gNum <= 1.5) {
            customRules.gravityScale = gNum;
        }
    }
    const rawCs = params.get('cs');
    if (rawCs !== null && rawCs !== '') {
        const sNum = Math.round(Number(rawCs) * 100) / 100;
        if (Number.isFinite(sNum) && sNum >= 0.7 && sNum <= 1.4) {
            customRules.bulletSpeedScale = sNum;
        }
    }
    const rawCb = params.get('cb');
    if (rawCb !== null && rawCb !== '') {
        const bNum = Math.floor(Number(rawCb));
        if (Number.isFinite(bNum) && bNum >= 0 && bNum <= 3) {
            customRules.extraBounces = bNum;
        }
    }
    const rawCsh = params.get('csh');
    if (rawCsh === '1' || rawCsh === 'true') {
        customRules.startShield = true;
    }
    if (Object.keys(customRules).length > 0) {
        configPatch.customRules = {
            gravityScale: 1,
            bulletSpeedScale: 1,
            extraBounces: 0,
            startShield: false,
            ...customRules
        };
        hasConfigParams = true;
    }

    const rawArena = (params.get('arena') || '').trim().toUpperCase();
    if (rawArena && ARENAS[rawArena]) {
        configPatch.arena = rawArena;
        hasConfigParams = true;
    }

    const rawWin = params.get('win');
    if (rawWin !== null && rawWin !== '') {
        const winNum = Math.floor(Number(rawWin));
        if (Number.isFinite(winNum) && winNum >= 2 && winNum <= 9) {
            configPatch.winScore = winNum;
            hasConfigParams = true;
        }
    }

    const matchSeed = normalizeSeedValue(params.get('seed'));
    if (matchSeed) hasConfigParams = true;

    const roomCode = String(params.get('room') || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '')
        .slice(0, 8);

    const rawOffer = String(params.get('offer') || '').trim();
    const offerCode = /^PW1:[A-Za-z0-9+/=_-]{8,}$/.test(rawOffer) ? rawOffer : '';

    if ((roomCode || offerCode) && !configPatch.mode) {
        configPatch.mode = 'P2P';
    }

    if (hasConfigParams && Object.keys(configPatch).length > 0) {
        if (!('p2WeaponMode' in configPatch)) {
            configPatch.p2WeaponMode = 'SAME';
        }
        if (!('customRules' in configPatch)) {
            configPatch.customRules = {
                gravityScale: 1,
                bulletSpeedScale: 1,
                extraBounces: 0,
                startShield: false
            };
        }
    }

    const rawTSize = Number(params.get('tsize'));
    const tournamentSize = rawTSize === 8 ? 8 : (rawTSize === 4 ? 4 : null);
    const tournamentPlayersRaw = String(params.get('players') || '').trim().slice(0, 160);
    const rawTCup = (params.get('tcup') || '').trim().toLowerCase();
    const tournamentCupFormat = rawTCup === 'solo'
        ? 'SOLO_CUP'
        : (rawTCup === 'mixed' ? 'MIXED' : (rawTCup === 'couch' ? 'COUCH_2P' : null));

    return {
        configPatch,
        hasConfigParams,
        roomCode,
        offerCode,
        matchSeed,
        tournamentSize,
        tournamentPlayersRaw,
        tournamentCupFormat
    };
}

export function encodeMatchShareHash(config = {}, seed = null, extras = {}) {
    const params = new URLSearchParams();
    if (config.mode && VALID_SHARE_MODES.includes(config.mode)) params.set('mode', config.mode);
    if (config.ruleMode) params.set('rule', config.ruleMode);
    if (config.aiDifficulty) params.set('ai', config.aiDifficulty);
    if (config.mutator) params.set('mut', config.mutator);
    if (config.weaponMode) params.set('weapon', config.weaponMode);
    if (WEAPONS[config.weaponMode] && config.p2WeaponMode && config.p2WeaponMode !== 'SAME' && config.p2WeaponMode !== config.weaponMode && WEAPONS[config.p2WeaponMode]) {
        params.set('p2w', config.p2WeaponMode);
    }
    if (config.arena) params.set('arena', config.arena);
    if (config.winScore) params.set('win', String(config.winScore));
    if (config.customRules && typeof config.customRules === 'object') {
        const cr = config.customRules;
        if (Number.isFinite(cr.gravityScale) && Math.abs(cr.gravityScale - 1) > 0.01) params.set('cg', String(cr.gravityScale));
        if (Number.isFinite(cr.bulletSpeedScale) && Math.abs(cr.bulletSpeedScale - 1) > 0.01) params.set('cs', String(cr.bulletSpeedScale));
        if (Number.isInteger(cr.extraBounces) && cr.extraBounces > 0) params.set('cb', String(cr.extraBounces));
        if (cr.startShield) params.set('csh', '1');
    }
    const normSeed = normalizeSeedValue(seed);
    if (normSeed) params.set('seed', String(normSeed));
    if (extras.roomCode) params.set('room', String(extras.roomCode).toUpperCase().slice(0, 8));
    if (extras.offerCode && /^PW1:[A-Za-z0-9+/=_-]{8,}$/.test(String(extras.offerCode).trim())) {
        params.set('offer', String(extras.offerCode).trim());
    }
    if (extras.tournamentSize === 4 || extras.tournamentSize === 8) {
        params.set('tsize', String(extras.tournamentSize));
    }
    if (extras.tournamentPlayersRaw) {
        params.set('players', String(extras.tournamentPlayersRaw).trim().slice(0, 160));
    }
    if (extras.tournamentCupFormat === 'SOLO_CUP') params.set('tcup', 'solo');
    else if (extras.tournamentCupFormat === 'MIXED') params.set('tcup', 'mixed');
    return '#' + params.toString();
}

export const TOURNAMENT_BOT_ROSTER = [
    { nameTr: 'BOT VIPER', nameEn: 'BOT VIPER', diff: 'ROOKIE' },
    { nameTr: 'BOT KRONOS', nameEn: 'BOT KRONOS', diff: 'SMART' },
    { nameTr: 'BOT VALKYR', nameEn: 'BOT VALKYR', diff: 'GOD' },
    { nameTr: 'BOT HYDRA', nameEn: 'BOT HYDRA', diff: 'SMART' },
    { nameTr: 'BOT NOVA', nameEn: 'BOT NOVA', diff: 'ROOKIE' },
    { nameTr: 'BOT AEGIS', nameEn: 'BOT AEGIS', diff: 'GOD' },
    { nameTr: 'BOT PRİZMA', nameEn: 'BOT PRISM', diff: 'GOD' }
];

export function parseTournamentRoster(rawNamesInput = '', targetSize = 4, lang = 'tr', options = {}) {
    const size = targetSize === 8 ? 8 : 4;
    const cupFormat = options.cupFormat === 'SOLO_CUP' || options.cupFormat === 'MIXED' ? options.cupFormat : 'COUCH_2P';
    const prefix = lang === 'en' ? 'Player' : 'Oyuncu';
    const rawList = Array.isArray(rawNamesInput)
        ? rawNamesInput
        : String(rawNamesInput || '').split(/[,;\n]+/);

    const cleaned = [];
    for (let i = 0; i < rawList.length && cleaned.length < size; i++) {
        const entry = String(rawList[i] || '').trim().replace(/\s+/g, ' ').slice(0, 16);
        if (entry) cleaned.push(entry);
    }

    if (cupFormat === 'SOLO_CUP') {
        const humanName = cleaned[0] && !/^\[?BOT\]?\b/i.test(cleaned[0])
            ? cleaned[0]
            : (lang === 'en' ? 'YOU' : 'SEN');
        const out = [humanName];
        for (let i = 0; out.length < size; i++) {
            const b = TOURNAMENT_BOT_ROSTER[i % TOURNAMENT_BOT_ROSTER.length];
            out.push(lang === 'en' ? b.nameEn : b.nameTr);
        }
        return out;
    }

    if (cupFormat === 'MIXED') {
        const out = [];
        for (let i = 0; i < cleaned.length && out.length < size; i++) {
            out.push(cleaned[i]);
        }
        let botIdx = 0;
        while (out.length < size) {
            const b = TOURNAMENT_BOT_ROSTER[botIdx % TOURNAMENT_BOT_ROSTER.length];
            botIdx++;
            out.push(lang === 'en' ? b.nameEn : b.nameTr);
        }
        return out;
    }

    while (cleaned.length < size) {
        cleaned.push(`${prefix} ${cleaned.length + 1}`);
    }
    return cleaned;
}

function buildTournamentParticipants(rawNamesInput = '', targetSize = 4, lang = 'tr', cupFormat = 'COUCH_2P') {
    const size = targetSize === 8 ? 8 : 4;
    const names = parseTournamentRoster(rawNamesInput, size, lang, { cupFormat });
    const rawList = Array.isArray(rawNamesInput)
        ? rawNamesInput
        : String(rawNamesInput || '').split(/[,;\n]+/);
    const providedCount = rawList.map(s => String(s || '').trim()).filter(Boolean).length;

    return names.map((rawName, idx) => {
        if (cupFormat === 'SOLO_CUP') {
            if (idx === 0) return { name: rawName, isBot: false, botDiff: null, seed: idx + 1 };
            const b = TOURNAMENT_BOT_ROSTER[(idx - 1) % TOURNAMENT_BOT_ROSTER.length];
            return { name: rawName, isBot: true, botDiff: b.diff, seed: idx + 1 };
        }
        if (cupFormat === 'MIXED') {
            const explicitBot = /^\[?BOT\]?\b/i.test(rawName);
            const autoBot = idx >= providedCount;
            if (explicitBot || autoBot) {
                const b = TOURNAMENT_BOT_ROSTER[idx % TOURNAMENT_BOT_ROSTER.length];
                return {
                    name: rawName.replace(/^\[BOT\]\s*/i, 'BOT ').trim().slice(0, 16) || (lang === 'en' ? b.nameEn : b.nameTr),
                    isBot: true,
                    botDiff: b.diff,
                    seed: idx + 1
                };
            }
            return { name: rawName, isBot: false, botDiff: null, seed: idx + 1 };
        }
        return { name: rawName, isBot: false, botDiff: null, seed: idx + 1 };
    });
}

export function getTournamentRoundLabel(roundIndex, totalRounds, lang = 'tr') {
    const isEn = lang === 'en';
    const remainingFromEnd = totalRounds - 1 - roundIndex;
    if (remainingFromEnd === 0) return isEn ? 'GRAND FINAL' : 'BÜYÜK FİNAL';
    if (remainingFromEnd === 1) return isEn ? 'SEMIFINAL' : 'YARI FİNAL';
    if (remainingFromEnd === 2) return isEn ? 'QUARTERFINAL' : 'ÇEYREK FİNAL';
    return isEn ? `ROUND ${roundIndex + 1}` : `TUR ${roundIndex + 1}`;
}

export function createTournamentBracket(rawNamesInput = '', targetSize = 4, lang = 'tr', options = {}) {
    const size = targetSize === 8 ? 8 : 4;
    const cupFormat = options.cupFormat === 'SOLO_CUP' || options.cupFormat === 'MIXED' ? options.cupFormat : 'COUCH_2P';
    const participants = buildTournamentParticipants(rawNamesInput, size, lang, cupFormat);
    const players = participants.map(p => p.name);
    const totalRounds = size === 8 ? 3 : 2;
    const rounds = [];

    for (let r = 0; r < totalRounds; r++) {
        const matchCount = size >> (r + 1);
        const matches = [];
        for (let m = 0; m < matchCount; m++) {
            const pBlue = r === 0 ? participants[m * 2] : null;
            const pRed = r === 0 ? participants[m * 2 + 1] : null;
            matches.push({
                id: `R${r}M${m}`,
                roundIndex: r,
                matchIndex: m,
                blueName: pBlue ? pBlue.name : null,
                redName: pRed ? pRed.name : null,
                blueIsBot: Boolean(pBlue?.isBot),
                redIsBot: Boolean(pRed?.isBot),
                blueBotDiff: pBlue?.botDiff || null,
                redBotDiff: pRed?.botDiff || null,
                blueScore: null,
                redScore: null,
                winnerSide: null,
                winnerName: null,
                winnerIsBot: false,
                simulated: false,
                mvpWeapon: null
            });
        }
        rounds.push(matches);
    }

    return {
        size,
        cupFormat,
        players,
        participants,
        rounds,
        currentRoundIndex: 0,
        currentMatchIndex: 0,
        champion: null,
        championIsBot: false
    };
}

function cloneTournamentBracket(bracket) {
    return {
        size: bracket.size,
        cupFormat: bracket.cupFormat || 'COUCH_2P',
        players: [...bracket.players],
        participants: Array.isArray(bracket.participants) ? bracket.participants.map(p => ({ ...p })) : [],
        rounds: bracket.rounds.map(round => round.map(m => ({ ...m }))),
        currentRoundIndex: bracket.currentRoundIndex,
        currentMatchIndex: bracket.currentMatchIndex,
        champion: bracket.champion || null,
        championIsBot: Boolean(bracket.championIsBot)
    };
}

export function getCurrentTournamentMatch(bracket) {
    if (!bracket || bracket.champion || !Array.isArray(bracket.rounds)) return null;
    const round = bracket.rounds[bracket.currentRoundIndex];
    const match = round && round[bracket.currentMatchIndex];
    if (!match) return null;

    let matchNumberOverall = 1;
    let totalMatches = 0;
    for (let r = 0; r < bracket.rounds.length; r++) {
        const len = bracket.rounds[r].length;
        if (r < bracket.currentRoundIndex) matchNumberOverall += len;
        totalMatches += len;
    }
    matchNumberOverall += bracket.currentMatchIndex;

    return {
        roundIndex: bracket.currentRoundIndex,
        matchIndex: bracket.currentMatchIndex,
        roundTotal: bracket.rounds.length,
        matchNumberOverall,
        totalMatches,
        match
    };
}

export function recordTournamentMatchResult(bracket, winnerIsBlue, scoreSummary = {}) {
    if (!bracket || bracket.champion) {
        return {
            bracket,
            hasNextMatch: false,
            champion: bracket?.champion || null,
            completedMatch: null,
            nextMatch: null
        };
    }

    const next = cloneTournamentBracket(bracket);
    const r = next.currentRoundIndex;
    const m = next.currentMatchIndex;
    const curMatch = next.rounds[r]?.[m];
    if (!curMatch) {
        return {
            bracket: next,
            hasNextMatch: false,
            champion: next.champion,
            completedMatch: null,
            nextMatch: null
        };
    }

    const blueScore = Number.isFinite(Number(scoreSummary.blueScore)) ? Number(scoreSummary.blueScore) : 0;
    const redScore = Number.isFinite(Number(scoreSummary.redScore)) ? Number(scoreSummary.redScore) : 0;
    const winnerSide = winnerIsBlue ? 'blue' : 'red';
    const winnerName = winnerIsBlue ? curMatch.blueName : curMatch.redName;
    const winnerIsBot = Boolean(winnerIsBlue ? curMatch.blueIsBot : curMatch.redIsBot);
    const winnerBotDiff = winnerIsBlue ? (curMatch.blueBotDiff || null) : (curMatch.redBotDiff || null);

    curMatch.blueScore = blueScore;
    curMatch.redScore = redScore;
    curMatch.winnerSide = winnerSide;
    curMatch.winnerName = winnerName;
    curMatch.winnerIsBot = winnerIsBot;
    if (scoreSummary.simulated) curMatch.simulated = true;
    if (scoreSummary.mvpWeapon) curMatch.mvpWeapon = scoreSummary.mvpWeapon;

    if (r + 1 < next.rounds.length) {
        const targetMatch = next.rounds[r + 1][Math.floor(m / 2)];
        if (targetMatch) {
            if (m % 2 === 0) {
                targetMatch.blueName = winnerName;
                targetMatch.blueIsBot = winnerIsBot;
                targetMatch.blueBotDiff = winnerBotDiff;
            } else {
                targetMatch.redName = winnerName;
                targetMatch.redIsBot = winnerIsBot;
                targetMatch.redBotDiff = winnerBotDiff;
            }
        }
        if (m + 1 < next.rounds[r].length) {
            next.currentMatchIndex = m + 1;
        } else {
            next.currentRoundIndex = r + 1;
            next.currentMatchIndex = 0;
        }
    } else {
        next.champion = winnerName;
        next.championIsBot = winnerIsBot;
    }

    const upcoming = getCurrentTournamentMatch(next);
    return {
        bracket: next,
        hasNextMatch: !next.champion && Boolean(upcoming),
        champion: next.champion,
        championIsBot: next.championIsBot,
        completedMatch: { ...curMatch },
        nextMatch: upcoming
    };
}
