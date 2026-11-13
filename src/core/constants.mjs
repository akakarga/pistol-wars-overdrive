export const WORLD_W = 1280;
export const WORLD_H = 720;
export const ARENA_LEFT = 16;
export const ARENA_RIGHT = WORLD_W - 16;
export const ARENA_TOP = 100;
export const ARENA_BOTTOM = WORLD_H - 42;

export const FIXED_DT_MS = 1000 / 60;
export const MAX_FRAME_MS = 150;

export const SUDDEN_DEATH_START_MS = 20000;
export const SUDDEN_DEATH_RAMP_MS = 14000;
export const SUDDEN_DEATH_MAX_INSET = 280;

export const WEAPONS = {
    PISTOL: {
        id: 'PISTOL',
        name: 'VIPER .45',
        bulletSpeed: 21,
        bulletCount: 1,
        spread: 0.02,
        recoilVy: -7.5,
        recoilVxBoost: 1.8,
        torqueKick: -0.15,
        cruiseVx: 3.1,
        maxAmmo: 6,
        reloadTime: 1050,
        fireDelay: 180,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 16,
        bulletHeight: 7,
        color: '#38bdf8',
        tip: 'Dengeli hız, hızlı dolum ve yüksek kontrol.'
    },
    SHOTGUN: {
        id: 'SHOTGUN',
        name: 'HELLFIRE ÇİFTE',
        bulletSpeed: 18,
        bulletCount: 4,
        spread: 0.24,
        recoilVy: -9.6,
        recoilVxBoost: 3.2,
        torqueKick: -0.26,
        cruiseVx: 2.7,
        maxAmmo: 2,
        reloadTime: 1450,
        fireDelay: 380,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 11,
        bulletHeight: 6,
        color: '#f97316',
        tip: 'Yakın mesafede 4 saçma ve güçlü geri tepme.'
    },
    RAILGUN: {
        id: 'RAILGUN',
        name: 'VOLT-X RAILGUN',
        bulletSpeed: 31,
        bulletCount: 1,
        spread: 0.005,
        recoilVy: -8.6,
        recoilVxBoost: 2.6,
        torqueKick: -0.20,
        cruiseVx: 2.9,
        maxAmmo: 2,
        reloadTime: 1550,
        fireDelay: 460,
        bounces: 0,
        pierceCrates: true,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 32,
        bulletHeight: 5,
        color: '#a855f7',
        tip: 'Kalıcı lazer, sandık delme ve parry ezme.'
    },
    SMG: {
        id: 'SMG',
        name: 'VECTOR SMG',
        bulletSpeed: 20,
        bulletCount: 1,
        spread: 0.12,
        recoilVy: -5.4,
        recoilVxBoost: 1.1,
        torqueKick: -0.09,
        cruiseVx: 3.5,
        maxAmmo: 10,
        reloadTime: 1180,
        fireDelay: 95,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 13,
        bulletHeight: 5,
        color: '#10b981',
        tip: '10 mermilik yüksek atış hızı ve seri baskı.'
    },
    MAGNUM: {
        id: 'MAGNUM',
        name: 'SEKMELİ MAGNUM',
        bulletSpeed: 22,
        bulletCount: 1,
        spread: 0.015,
        recoilVy: -8.8,
        recoilVxBoost: 2.4,
        torqueKick: -0.22,
        cruiseVx: 2.9,
        maxAmmo: 4,
        reloadTime: 1320,
        fireDelay: 290,
        bounces: 2,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 16,
        bulletHeight: 8,
        color: '#eab308',
        tip: 'Doğal +2 duvar sekmesi ile köşe avcısı.'
    },
    ROCKET: {
        id: 'ROCKET',
        name: 'HYDRA ROKET',
        bulletSpeed: 11.2,
        bulletCount: 1,
        spread: 0.01,
        recoilVy: -9.8,
        recoilVxBoost: 3.0,
        torqueKick: -0.24,
        cruiseVx: 2.6,
        maxAmmo: 2,
        reloadTime: 1680,
        fireDelay: 520,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 108,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 22,
        bulletHeight: 11,
        color: '#ef4444',
        tip: 'Geniş şok patlaması ve ağır geri savurma.'
    },
    BURST: {
        id: 'BURST',
        name: 'APEX ÜÇLÜ',
        bulletSpeed: 23,
        bulletCount: 1,
        spread: 0.035,
        recoilVy: -7.9,
        recoilVxBoost: 1.9,
        torqueKick: -0.14,
        cruiseVx: 3.2,
        maxAmmo: 4,
        reloadTime: 1220,
        fireDelay: 380,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 3,
        burstIntervalMs: 70,
        bulletWidth: 15,
        bulletHeight: 6,
        color: '#06b6d4',
        tip: 'Tek tetikte nişanı koruyarak 3 seri atış.'
    },
    SHOCK: {
        id: 'SHOCK',
        name: 'TESLA ŞOK',
        bulletSpeed: 15.2,
        bulletCount: 1,
        spread: 0.015,
        recoilVy: -8.0,
        recoilVxBoost: 2.0,
        torqueKick: -0.17,
        cruiseVx: 3.0,
        maxAmmo: 3,
        reloadTime: 1380,
        fireDelay: 410,
        bounces: 1,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 82,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 18,
        bulletHeight: 18,
        color: '#22d3ee',
        tip: 'Sekme + EMP darbesiyle mermileri söndürür.'
    }
};

export const WEAPON_KEYS = Object.keys(WEAPONS);
export const WEAPON_LADDER_ORDER = ['PISTOL', 'SMG', 'BURST', 'MAGNUM', 'SHOTGUN', 'SHOCK', 'ROCKET', 'RAILGUN'];
export const CHAOS_ROULETTE_POOL = ['NONE', 'LOW_GRAV', 'ONE_CHAMBER', 'CHAOS_BOUNCE', 'FAST_SUDDEN'];

export const CONTROL_PRESETS = {
    DEFAULT: {
        id: 'DEFAULT',
        p1Hint: 'SPACE / W',
        p2Hint: '↑ / ENTER',
        p1Keys: ['Space', 'KeyW', 'KeyA', 'KeyD'],
        p2Keys: ['ArrowUp', 'ArrowRight', 'Enter', 'NumpadEnter', 'KeyL', 'KeyK', 'ShiftRight']
    },
    WIDE_AL: {
        id: 'WIDE_AL',
        p1Hint: 'A / SPACE',
        p2Hint: 'L / ↑',
        p1Keys: ['KeyA', 'Space', 'KeyW', 'KeyD'],
        p2Keys: ['KeyL', 'KeyK', 'ArrowUp', 'ArrowRight', 'Enter', 'NumpadEnter', 'ShiftRight']
    },
    LAPTOP_EO: {
        id: 'LAPTOP_EO',
        p1Hint: 'E / W',
        p2Hint: 'O / ↑',
        p1Keys: ['KeyE', 'KeyW', 'Space', 'KeyA', 'KeyD'],
        p2Keys: ['KeyO', 'KeyP', 'ArrowUp', 'ArrowRight', 'Enter', 'NumpadEnter', 'KeyL', 'ShiftRight']
    },
    WIDE_QP: {
        id: 'WIDE_QP',
        p1Hint: 'Q / SPACE',
        p2Hint: 'P / ↑',
        p1Keys: ['KeyQ', 'Space', 'KeyW', 'KeyA', 'KeyD'],
        p2Keys: ['KeyP', 'KeyO', 'ArrowUp', 'ArrowRight', 'Enter', 'NumpadEnter', 'KeyL', 'ShiftRight']
    }
};
export const CRATE_POWER_WEAPONS = ['SHOTGUN', 'RAILGUN', 'SMG', 'MAGNUM', 'ROCKET', 'BURST', 'SHOCK'];
export const CRATE_TYPES = ['WEAPON', 'SHIELD', 'LASER', 'OVERCHARGE', 'GIANT_AMMO', 'SPEED_BOOST'];

export const OVERDRIVE_CARDS = [
    {
        id: 'RICOCHET_PLUS',
        name: 'Sekme Ustası',
        tier: 'common',
        badge: 'SEKME +1',
        desc: 'Mermiler duvarlardan +1 kez daha seker ve sekmede hızlanır.',
        accent: '#eab308',
        apply: (mods) => {
            mods.bonusBounces += 1;
            mods.bounceSpeedMult *= 1.15;
        }
    },
    {
        id: 'SPLIT_BARREL',
        name: 'Çift Namlu',
        tier: 'rare',
        badge: 'MERMİ +1',
        desc: 'Her tetik çekişinde +1 ekstra mermi ateşler.',
        accent: '#f97316',
        apply: (mods) => {
            mods.bonusBullets += 1;
            mods.spreadAdd += 0.07;
        }
    },
    {
        id: 'TURBO_CHAMBER',
        name: 'Turbo Mekanizma',
        tier: 'common',
        badge: 'HIZLI DOLUM',
        desc: 'Şarjör süresi %30 azalır, atış gecikmesi %20 kısalır.',
        accent: '#10b981',
        apply: (mods) => {
            mods.reloadMult *= 0.7;
            mods.fireDelayMult *= 0.8;
        }
    },
    {
        id: 'HEAVY_CALIBER',
        name: 'Ağır Kalibre',
        tier: 'common',
        badge: 'DEV MERMİ',
        desc: 'Mermi boyutu %35 büyür ve mermi çarpışmasında üstünlük sağlar.',
        accent: '#f43f5e',
        apply: (mods) => {
            mods.bulletSizeMult *= 1.35;
            mods.bulletSpeedMult *= 1.08;
        }
    },
    {
        id: 'AEGIS_CORE',
        name: 'Aegis Çekirdeği',
        tier: 'rare',
        badge: 'BAŞLANGIÇ KALKANI',
        desc: 'Her yeni raunda enerji kalkanı aktif başlarsın.',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.startShield = true;
        }
    },
    {
        id: 'FEATHER_FRAME',
        name: 'Tüy Gövde',
        tier: 'common',
        badge: 'HAFİF YERÇEKİMİ',
        desc: 'Kendi yerçekimin %22 hafifler, yatay kontrol hızlanır.',
        accent: '#22d3ee',
        apply: (mods) => {
            mods.gravityMult *= 0.78;
            mods.cruiseMult *= 1.18;
        }
    },
    {
        id: 'OPTIC_LOCK',
        name: 'Taktik Lazer',
        tier: 'common',
        badge: 'KALICI LAZER',
        desc: 'Kalıcı lazer nişangah ve %18 daha hızlı mermiler kazanırsın.',
        accent: '#10b981',
        apply: (mods) => {
            mods.permanentLaser = true;
            mods.bulletSpeedMult *= 1.18;
        }
    },
    {
        id: 'DRUM_MAG',
        name: 'Geniş Şarjör',
        tier: 'common',
        badge: 'KAPASİTE +2',
        desc: 'Tüm silahların şarjör kapasitesi +2 artar.',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.bonusAmmo += 2;
        }
    },
    {
        id: 'SHIELD_PIERCE',
        name: 'Delici Çekirdek',
        tier: 'rare',
        badge: 'KUTU DELİCİ',
        desc: 'Mermilerin ahşap sandıkları deler ve tüm atışların %12 hızlanır.',
        accent: '#a855f7',
        apply: (mods) => {
            mods.pierceCrates = true;
            mods.bulletSpeedMult *= 1.12;
        }
    },
    {
        id: 'BLAST_CORE',
        name: 'Patlayıcı Çekirdek',
        tier: 'overdrive',
        badge: 'ŞOK ALANI',
        desc: 'Mermi çarptığında 68px (Rokette +32px) şok dalgası yaratır.',
        accent: '#ef4444',
        apply: (mods) => {
            mods.bonusBlastRadius = mods.bonusBlastRadius === 0 ? 68 : mods.bonusBlastRadius + 28;
        }
    },
    {
        id: 'THRUST_RECOIL',
        name: 'İtki Tepmesi',
        tier: 'common',
        badge: 'GÜÇLÜ ZIPLA',
        desc: 'Geri tepme dikey zıplamanı ve hava manevranı %18 artırır.',
        accent: '#f59e0b',
        apply: (mods) => {
            mods.recoilMult *= 1.18;
            mods.cruiseMult *= 1.1;
        }
    },
    {
        id: 'FAST_HANDS',
        name: 'Usta Refleks',
        tier: 'rare',
        badge: 'ERKEN DOLUM',
        desc: 'Şarjör %45 dolduğunda bile erken atış yapabilirsin.',
        accent: '#22d3ee',
        apply: (mods) => {
            mods.fastReloadThreshold = Math.min(mods.fastReloadThreshold, 0.45);
        }
    },
    {
        id: 'HOMING_ARC',
        name: 'Akıllı Güdüm',
        tier: 'rare',
        badge: 'GÜDÜMLÜ',
        desc: 'Mermiler uçuş sırasında rakibe doğru hafifçe kıvrılır.',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.homingStrength += 0.22;
        }
    },
    {
        id: 'VAMPIRIC_SHIELD',
        name: 'Vampirik Kalkan',
        tier: 'overdrive',
        badge: 'PARRY = KALKAN',
        desc: 'Mermi çarpışması (Parry) veya kalkan kırma anında kendi kalkanını şarj eder.',
        accent: '#34d399',
        apply: (mods) => {
            mods.vampiricShield = true;
        }
    },
    {
        id: 'REVERSAL_ROUND',
        name: 'Bumerang Kovan',
        tier: 'rare',
        badge: 'GERİ DÖNÜŞ',
        desc: 'İsabetsiz mermiler menzil sonunda havada ters dönüp ikinci saldırı yapar.',
        accent: '#c084fc',
        apply: (mods) => {
            mods.reversalRound = true;
        }
    },
    {
        id: 'GROWTH_SHOT',
        name: 'İvme Çekirdeği',
        tier: 'common',
        badge: 'BÜYÜYEN ATIŞ',
        desc: 'Mermi uçtukça hem büyür hem hızlanır; uzun menzil ölümcüldür.',
        accent: '#fb923c',
        apply: (mods) => {
            mods.growthPerFrame += 0.016;
            mods.bulletSpeedMult *= 1.06;
        }
    }
];

export const CARD_SYNERGIES = [
    {
        id: 'SYN_PINBALL',
        requires: ['RICOCHET_PLUS', 'GROWTH_SHOT'],
        name: 'Kaos Pingball',
        badge: 'SİNERJİ: PİNGBALL',
        desc: '+1 ekstra sekme ve büyüyen sekme dalgası.'
    },
    {
        id: 'SYN_CARPET_BOMB',
        requires: ['SPLIT_BARREL', 'BLAST_CORE'],
        name: 'Halı Bombardumanı',
        badge: 'SİNERJİ: BOMBARDIMAN',
        desc: 'Patlama yarıçapı +18px büyür.'
    },
    {
        id: 'SYN_IMMORTAL_DUELIST',
        requires: ['TURBO_CHAMBER', 'VAMPIRIC_SHIELD'],
        name: 'Ölümsüz Düellocu',
        badge: 'SİNERJİ: HIZLI KALKAN',
        desc: 'Hızlı dolum tetiklendiğinde 1.5 sn Seri Atış açar.'
    },
    {
        id: 'SYN_SURGEON_BEAM',
        requires: ['OPTIC_LOCK', 'SHIELD_PIERCE'],
        name: 'Cerrah Lazeri',
        badge: 'SİNERJİ: CERRAH',
        desc: 'Tüm mermiler +%15 ekstra namlu hızı kazanır.'
    }
];

export const ARENAS = {
    CYBER: { id: 'CYBER', label: 'SİBER', desc: 'Açık yüksek hızlı neon düello pisti.' },
    FOUNDRY: { id: 'FOUNDRY', label: 'DÖKÜM', desc: 'Ortada sabit çelik sekme kalkanı.' },
    ORBITAL: { id: 'ORBITAL', label: 'UZAY', desc: 'Düşük yerçekimi ve çift yüksek tampon.' },
    CANYON: { id: 'CANYON', label: 'KANYON', desc: 'Parçalanabilir ahşap siper sandıkları.' },
    REACTOR: { id: 'REACTOR', label: 'ASANSÖR', desc: 'Hareketli piston kalkanı ve patlayıcı variller.' },
    PORTAL_LAB: { id: 'PORTAL_LAB', label: 'GEÇİT', desc: 'Mermileri ışınlayan çift boyut portalı.' },
    SLIPSTREAM: { id: 'SLIPSTREAM', label: 'TÜRBİN', desc: 'Yatay kayan siper ve çift dikey hava akımı sütunu.' }
};

export const TRIAL_STAGES = [
    {
        trial: 1,
        title: 'GÖREV 1 • HIZLI REFLEKS',
        desc: 'Hızlı Dolum (%62+) ve temiz isabetle Çaylak Botu mağlup et.',
        arena: 'CYBER',
        weaponMode: 'PISTOL',
        difficulty: 'ROOKIE',
        mutator: 'NONE',
        winScore: 2,
        requireRicochetKill: false,
        enemyCards: []
    },
    {
        trial: 2,
        title: 'GÖREV 2 • AÇI MÜHENDİSİ',
        desc: 'Sadece duvar veya çelikten SEKEN mermiler puan sayılır!',
        arena: 'FOUNDRY',
        weaponMode: 'MAGNUM',
        difficulty: 'ROOKIE',
        mutator: 'CHAOS_BOUNCE',
        winScore: 2,
        requireRicochetKill: true,
        enemyCards: []
    },
    {
        trial: 3,
        title: 'GÖREV 3 • PATLAMA ZİNCİRİ',
        desc: 'Asansör arenasındaki patlayıcı varilleri ve roketi kullan.',
        arena: 'REACTOR',
        weaponMode: 'ROCKET',
        difficulty: 'SMART',
        mutator: 'NONE',
        winScore: 2,
        requireRicochetKill: false,
        enemyCards: ['FEATHER_FRAME']
    },
    {
        trial: 4,
        title: 'GÖREV 4 • PORTAL SUİKASTÇISI',
        desc: 'Boyut geçitlerinden ateş ederek rakibin siperini aş.',
        arena: 'PORTAL_LAB',
        weaponMode: 'RAILGUN',
        difficulty: 'SMART',
        mutator: 'NONE',
        winScore: 3,
        requireRicochetKill: false,
        enemyCards: ['RICOCHET_PLUS']
    },
    {
        trial: 5,
        title: 'GÖREV 5 • TEK KURŞUN DİSİPLİNİ',
        desc: 'Tek mermi kuralında hatasız dolumla Kanyon keskinini yen.',
        arena: 'CANYON',
        weaponMode: 'PISTOL',
        difficulty: 'SMART',
        mutator: 'ONE_CHAMBER',
        winScore: 3,
        requireRicochetKill: false,
        enemyCards: ['TURBO_CHAMBER']
    },
    {
        trial: 6,
        title: 'GÖREV 6 • YÖRÜNGE ŞOK DALGASI',
        desc: 'Düşük yerçekiminde Tesla Şok küreleriyle mermi fırtınasını kır.',
        arena: 'ORBITAL',
        weaponMode: 'SHOCK',
        difficulty: 'GOD',
        mutator: 'LOW_GRAV',
        winScore: 3,
        requireRicochetKill: false,
        enemyCards: ['OPTIC_LOCK', 'AEGIS_CORE']
    },
    {
        trial: 7,
        title: 'GÖREV 7 • KAOS PİSTONU',
        desc: 'Üçlü Burst ile hareketli Asansör arenasında Efsane botu alt et.',
        arena: 'REACTOR',
        weaponMode: 'BURST',
        difficulty: 'GOD',
        mutator: 'CHAOS_BOUNCE',
        winScore: 3,
        requireRicochetKill: false,
        enemyCards: ['HEAVY_CALIBER', 'DRUM_MAG']
    },
    {
        trial: 8,
        title: 'GÖREV 8 • OMEGA İMTİHANI',
        desc: 'Geçit Üssünde hızlı kapanan duvarlar altında Omega Aegis ile yüzleş.',
        arena: 'PORTAL_LAB',
        weaponMode: 'BOSS_ARSENAL',
        difficulty: 'BOSS',
        mutator: 'FAST_SUDDEN',
        winScore: 4,
        requireRicochetKill: false,
        enemyCards: ['TURBO_CHAMBER', 'OPTIC_LOCK', 'VAMPIRIC_SHIELD'],
        isBoss: true
    }
];

export const MUTATORS = {
    NONE: { id: 'NONE', label: 'NORMAL', desc: 'Standart rekabetçi kurallar.' },
    LOW_GRAV: { id: 'LOW_GRAV', label: 'DÜŞÜK YERÇEKİMİ', desc: 'Tüm silahlar yavaş süzülür, hava düellosu uzar.' },
    ONE_CHAMBER: { id: 'ONE_CHAMBER', label: 'TEK MERMİ', desc: 'Her silah 1 mermili ve süper hızlı şarjörlü olur.' },
    CHAOS_BOUNCE: { id: 'CHAOS_BOUNCE', label: 'KAOS SEKMESİ', desc: 'Tüm mermiler fazladan +2 duvar sekmesi kazanır.' },
    FAST_SUDDEN: { id: 'FAST_SUDDEN', label: 'HIZLI KAPANMA', desc: 'Duvarlar 10. saniyede kapanmaya başlar.' },
    CHAOS_ROULETTE: { id: 'CHAOS_ROULETTE', label: 'KURAL RULETİ', desc: 'Her raund rastgele yeni bir arena mutasyonu açılır.' }
};

export const ARCADE_STAGES = [
    {
        stage: 1,
        title: 'AŞAMA 1 • SOKAK ÇAYLAĞI',
        enemyName: 'ÇAYLAK BOT',
        difficulty: 'ROOKIE',
        arena: 'CYBER',
        weaponMode: 'PISTOL',
        winScore: 3,
        enemyCards: []
    },
    {
        stage: 2,
        title: 'AŞAMA 2 • KANYON KESKİNİ',
        enemyName: 'KANYON AVCI',
        difficulty: 'SMART',
        arena: 'CANYON',
        weaponMode: 'MIRROR',
        winScore: 3,
        enemyCards: ['RICOCHET_PLUS']
    },
    {
        stage: 3,
        title: 'AŞAMA 3 • DÖKÜMHANE TANKI',
        enemyName: 'DEMİR HYDRA',
        difficulty: 'SMART',
        arena: 'FOUNDRY',
        weaponMode: 'DYNAMIC',
        winScore: 4,
        enemyCards: ['DRUM_MAG', 'HEAVY_CALIBER']
    },
    {
        stage: 4,
        title: 'AŞAMA 4 • YÖRÜNGE SUİKASTÇİSİ',
        enemyName: 'VOLT HAYALET',
        difficulty: 'GOD',
        arena: 'ORBITAL',
        weaponMode: 'DYNAMIC',
        winScore: 4,
        enemyCards: ['OPTIC_LOCK', 'AEGIS_CORE']
    },
    {
        stage: 5,
        title: 'FİNAL BOSS • OMEGA AEGIS',
        enemyName: 'OMEGA AEGIS',
        difficulty: 'BOSS',
        arena: 'CYBER',
        weaponMode: 'BOSS_ARSENAL',
        winScore: 5,
        enemyCards: ['TURBO_CHAMBER', 'OPTIC_LOCK', 'RICOCHET_PLUS'],
        isBoss: true
    }
];

export const SURVIVAL_ARENAS = ['CYBER', 'CANYON', 'FOUNDRY', 'ORBITAL', 'REACTOR', 'PORTAL_LAB', 'SLIPSTREAM'];

export const ACHIEVEMENTS = [
    { id: 'FIRST_WIN', title: 'İlk Zafer', desc: 'Herhangi bir tek kişilik düello maçı kazan.' },
    { id: 'PARRY_DUELIST', title: 'Çelik Sinir', desc: 'Tek maçta 3 veya daha fazla Mermi Çarpışması yap.' },
    { id: 'RICOCHET_KILL', title: 'Açı Ustası', desc: 'Duvar veya engel sekmeli atışla sayı al.' },
    { id: 'CARD_TACTICIAN', title: 'Kart Taktisyeni', desc: 'Kart Düellosu kuralıyla bir maç kazan.' },
    { id: 'HEAVY_ARSENAL', title: 'Yeni Nesil Topçu', desc: 'Roket, Üçlü veya Tesla Şok ile raund kazan.' },
    { id: 'FLAWLESS_WIN', title: 'Dokunulmaz', desc: 'Rakibe hiç sayı vermeden (en az 3-0) maç kazan.' },
    { id: 'STREAK_FIVE', title: 'Durdurulamaz', desc: 'Yapay zekaya karşı 5 galibiyet serisi yakala.' },
    { id: 'ARCADE_CHAMP', title: 'Arena Efsanesi', desc: '5 Aşamalı Arcade Kupasında Omega Aegis Bossunu yen.' },
    { id: 'SURVIVAL_5', title: 'Dalga Kıran', desc: 'Hayatta Kalma modunda en az 5. dalgaya ulaş.' },
    { id: 'CARD_SYNERGY', title: 'Sinerji Ustası', desc: 'Tek bir maçta en az 3 Overdrive Kartı biriktir.' },
    { id: 'BARREL_CHAIN', title: 'Varil Kıvılcımı', desc: 'Asansör arenasındaki patlayıcı varille rakibi alt et.' },
    { id: 'TRIALS_MASTER', title: 'Görev Şampiyonu', desc: '8 Görev (Trial) meydan okumasının tamamını bitir.' },
    { id: 'DAILY_CHAMP', title: 'Günlük Fatihi', desc: '3 aşamalı Günlük Mücadeleyi (Daily Run) tamamla.' },
    { id: 'BOSS_RUSHER', title: 'Boss Avcısı', desc: '3 aşamalı Boss Rush serisini kazan.' }
];

export const COSMETIC_THEMES = {
    CLASSIC: {
        id: 'CLASSIC',
        name: 'Taktik Neon',
        desc: 'Varsayılan yüksek kontrast mavi/kırmızı hatlar.',
        unlockHint: 'Başlangıçtan açık',
        p1Body: '#38bdf8',
        p1Trail: 'rgba(56, 189, 248, 0.52)',
        p2Body: '#f43f5e',
        p2Trail: 'rgba(244, 63, 94, 0.52)'
    },
    CRYSTAL: {
        id: 'CRYSTAL',
        name: 'Buz Kristali',
        desc: 'Sıfır altı parlak camgöbeği ve mercan izi.',
        unlockHint: 'Başlangıçtan açık',
        p1Body: '#22d3ee',
        p1Trail: 'rgba(34, 211, 238, 0.56)',
        p2Body: '#fb7185',
        p2Trail: 'rgba(251, 113, 133, 0.52)'
    },
    GOLD_OVERDRIVE: {
        id: 'GOLD_OVERDRIVE',
        name: 'Altın Zafer',
        desc: 'Şampiyonlara özel altın kovan ve plazma izi.',
        unlockHint: 'Kilit: İlk Zafer başarımını aç',
        unlockReq: 'FIRST_WIN',
        p1Body: '#fbbf24',
        p1Trail: 'rgba(251, 191, 36, 0.6)',
        p2Body: '#f43f5e',
        p2Trail: 'rgba(244, 63, 94, 0.52)'
    },
    PLASMA_VOID: {
        id: 'PLASMA_VOID',
        name: 'Plazma Kaos',
        desc: 'Elektrikli mor-turkuaz enerji izi.',
        unlockHint: 'Kilit: Kart Taktisyeni başarımını aç',
        unlockReq: 'CARD_TACTICIAN',
        p1Body: '#60a5fa',
        p1Trail: 'rgba(168, 85, 247, 0.62)',
        p2Body: '#f43f5e',
        p2Trail: 'rgba(244, 63, 94, 0.52)'
    },
    APEX_CROWN: {
        id: 'APEX_CROWN',
        name: 'Omega Aegis Tacı',
        desc: 'Arcade Bossu mağlup edenlere özel zümrüt-altın aura.',
        unlockHint: 'Kilit: Arcade Kupasını kazan',
        unlockReq: 'ARCADE_CHAMP',
        p1Body: '#34d399',
        p1Trail: 'rgba(52, 211, 153, 0.64)',
        p2Body: '#f43f5e',
        p2Trail: 'rgba(244, 63, 94, 0.52)'
    },
    PRISM_NEXUS: {
        id: 'PRISM_NEXUS',
        name: 'Prizma Şafağı',
        desc: 'Tüm görevleri tamamlayan ustalara özel safir-güneş izi.',
        unlockHint: 'Kilit: Görev Şampiyonu başarımını aç',
        unlockReq: 'TRIALS_MASTER',
        p1Body: '#38bdf8',
        p1Trail: 'rgba(244, 114, 182, 0.66)',
        p2Body: '#fb923c',
        p2Trail: 'rgba(251, 146, 60, 0.55)'
    }
};

export const DEFAULT_CONFIG = {
    mode: 'AI',             // 'AI' | 'PVP' | 'ARCADE' | 'SURVIVAL' | 'TRIALS' | 'TRAINING'
    aiDifficulty: 'SMART',  // 'ROOKIE' | 'SMART' | 'GOD'
    ruleMode: 'CARDS',      // 'CARDS' | 'CLASSIC'
    mutator: 'NONE',        // 'NONE' | 'LOW_GRAV' | 'ONE_CHAMBER' | 'CHAOS_BOUNCE' | 'FAST_SUDDEN' | 'CHAOS_ROULETTE'
    weaponMode: 'DYNAMIC',  // 'DYNAMIC' | 'MIRROR' | 'LADDER' | weapon key
    arena: 'CYBER',         // 'CYBER' | 'FOUNDRY' | 'ORBITAL' | 'CANYON' | 'REACTOR' | 'PORTAL_LAB' | 'SLIPSTREAM'
    winScore: 5
};
