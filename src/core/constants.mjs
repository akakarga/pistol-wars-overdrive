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
        bulletSpeed: 25.4,
        bulletCount: 1,
        spread: 0.014,
        recoilVy: -7.5,
        recoilVxBoost: 1.8,
        torqueKick: -0.15,
        cruiseVx: 3.15,
        maxAmmo: 6,
        reloadTime: 780,
        fireDelay: 140,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 17,
        bulletHeight: 8,
        color: '#38bdf8',
        tip: 'Dengeli hız, çabuk dolum ve odak atışında kutu delen ağır mermi.'
    },
    SHOTGUN: {
        id: 'SHOTGUN',
        name: 'HELLFIRE ÇİFTE',
        bulletSpeed: 20.5,
        bulletCount: 4,
        spread: 0.165,
        recoilVy: -9.6,
        recoilVxBoost: 3.2,
        torqueKick: -0.26,
        cruiseVx: 2.7,
        maxAmmo: 3,
        reloadTime: 1190,
        fireDelay: 365,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 12,
        bulletHeight: 8,
        color: '#f97316',
        tip: 'Yakında 4 saçma birden atar; güçlü geri iter.'
    },
    RAILGUN: {
        id: 'RAILGUN',
        name: 'VOLT-X RAILGUN',
        bulletSpeed: 33,
        bulletCount: 1,
        spread: 0.005,
        recoilVy: -8.5,
        recoilVxBoost: 2.6,
        torqueKick: -0.18,
        cruiseVx: 3.2,
        maxAmmo: 4,
        reloadTime: 960,
        fireDelay: 250,
        bounces: 0,
        pierceCrates: true,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 29,
        bulletHeight: 7,
        color: '#a855f7',
        tip: 'Işın nişangahlı hızlı mermi; tahta kutuyu deler, küçük mermiyi ezer.'
    },
    SMG: {
        id: 'SMG',
        name: 'VECTOR SMG',
        bulletSpeed: 20.6,
        bulletCount: 1,
        spread: 0.112,
        recoilVy: -5.4,
        recoilVxBoost: 1.1,
        torqueKick: -0.09,
        cruiseVx: 3.55,
        maxAmmo: 10,
        reloadTime: 1040,
        fireDelay: 106,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 15,
        bulletHeight: 7,
        color: '#10b981',
        tip: '10 mermilik seri tarama; odak atışı ikiz mermi patlatır.'
    },
    MAGNUM: {
        id: 'MAGNUM',
        name: 'SEKMELİ MAGNUM',
        bulletSpeed: 16.5,
        bulletCount: 1,
        spread: 0.015,
        recoilVy: -8.8,
        recoilVxBoost: 2.4,
        torqueKick: -0.22,
        cruiseVx: 2.9,
        maxAmmo: 3,
        reloadTime: 1560,
        fireDelay: 490,
        bounces: 2,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 18,
        bulletHeight: 9,
        color: '#eab308',
        tip: 'Duvardan 2 kez seker; her sekmede güçlenir.'
    },
    ROCKET: {
        id: 'ROCKET',
        name: 'HYDRA ROKET',
        bulletSpeed: 21.2,
        bulletCount: 1,
        spread: 0.01,
        recoilVy: -8.6,
        recoilVxBoost: 2.6,
        torqueKick: -0.20,
        cruiseVx: 3.05,
        maxAmmo: 4,
        reloadTime: 980,
        fireDelay: 215,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 140,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 22,
        bulletHeight: 11,
        color: '#ef4444',
        tip: 'Geniş alanda patlar ve vurduğunu ağır savurur.'
    },
    BURST: {
        id: 'BURST',
        name: 'APEX ÜÇLÜ',
        bulletSpeed: 22.0,
        bulletCount: 1,
        spread: 0.045,
        recoilVy: -7.9,
        recoilVxBoost: 1.9,
        torqueKick: -0.14,
        cruiseVx: 3.2,
        maxAmmo: 3,
        reloadTime: 1240,
        fireDelay: 345,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 3,
        burstIntervalMs: 70,
        bulletWidth: 16,
        bulletHeight: 7,
        color: '#06b6d4',
        tip: 'Tek basışta art arda 3 mermi sıkar.'
    },
    SHOCK: {
        id: 'SHOCK',
        name: 'TESLA ŞOK',
        bulletSpeed: 14.9,
        bulletCount: 1,
        spread: 0.015,
        recoilVy: -8.0,
        recoilVxBoost: 2.0,
        torqueKick: -0.17,
        cruiseVx: 3.0,
        maxAmmo: 3,
        reloadTime: 1580,
        fireDelay: 495,
        bounces: 1,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 46,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 15,
        bulletHeight: 15,
        color: '#22d3ee',
        tip: 'Elektrik topu uçarken yanındaki düşman mermilerini söndürür + 1 sekme.'
    },
    SAW: {
        id: 'SAW',
        name: 'DİSK ATAR',
        bulletSpeed: 15.2,
        bulletCount: 1,
        spread: 0.01,
        recoilVy: -8.3,
        recoilVxBoost: 2.3,
        torqueKick: -0.20,
        cruiseVx: 3.0,
        maxAmmo: 2,
        reloadTime: 1680,
        fireDelay: 460,
        bounces: 3,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 18,
        bulletHeight: 18,
        isSaw: true,
        color: '#f472b6',
        tip: 'Dönen testere 3 kez seker ve küçük mermileri kesip yoluna devam eder.'
    },
    MORTAR: {
        id: 'MORTAR',
        name: 'BOMBA ATAR',
        bulletSpeed: 17.6,
        bulletCount: 1,
        spread: 0.02,
        recoilVy: -8.7,
        recoilVxBoost: 2.4,
        torqueKick: -0.21,
        cruiseVx: 2.95,
        maxAmmo: 4,
        reloadTime: 1320,
        fireDelay: 405,
        bounces: 2,
        pierceCrates: false,
        blastRadius: 122,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 17,
        bulletHeight: 14,
        bulletGravity: 0.19,
        color: '#fb923c',
        tip: 'Kavis çizerek engellerin üzerinden aşar, sektikten sonra yaklaşınca patlar.'
    },
    MINIGUN: {
        id: 'MINIGUN',
        name: 'VULKAN TARAMALI',
        bulletSpeed: 19.6,
        bulletCount: 1,
        spread: 0.132,
        recoilVy: -5.2,
        recoilVxBoost: 1.0,
        torqueKick: -0.08,
        cruiseVx: 3.3,
        maxAmmo: 15,
        reloadTime: 1860,
        fireDelay: 152,
        bounces: 0,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 15,
        bulletHeight: 7,
        spoolFire: true,
        color: '#facc15',
        tip: 'Ateşledikçe namlu ısınır ve gitgide daha hızlı mermi yağdırır.'
    },
    FLAK: {
        id: 'FLAK',
        name: 'KASET TOPU',
        bulletSpeed: 16.4,
        bulletCount: 1,
        spread: 0.02,
        recoilVy: -8.5,
        recoilVxBoost: 2.3,
        torqueKick: -0.21,
        cruiseVx: 3.05,
        maxAmmo: 3,
        reloadTime: 1820,
        fireDelay: 580,
        bounces: 1,
        pierceCrates: false,
        blastRadius: 0,
        empRadius: 0,
        burstCount: 1,
        burstIntervalMs: 0,
        bulletWidth: 16,
        bulletHeight: 11,
        isFlak: true,
        color: '#34d399',
        tip: 'İlk duvar veya kalkan sekmesinde 3 keskin şarapnel parçasına ayrılır.'
    }
};

export const WEAPON_KEYS = Object.keys(WEAPONS);
export const WEAPON_LADDER_ORDER = ['PISTOL', 'SMG', 'BURST', 'MAGNUM', 'SHOTGUN', 'FLAK', 'SAW', 'MORTAR', 'MINIGUN', 'SHOCK', 'ROCKET', 'RAILGUN'];
export const CHAOS_ROULETTE_POOL = ['LOW_GRAV', 'ONE_CHAMBER', 'CHAOS_BOUNCE', 'FAST_SUDDEN', 'TURBO_RELOAD', 'MIRROR_BLAST', 'PARRY_OVERDRIVE', 'RICOCHET_ONLY'];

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
export const CRATE_POWER_WEAPONS = ['SHOTGUN', 'RAILGUN', 'SMG', 'MAGNUM', 'ROCKET', 'BURST', 'SHOCK', 'SAW', 'MORTAR', 'MINIGUN', 'FLAK'];
export const CRATE_TYPES = ['WEAPON', 'SHIELD', 'LASER', 'OVERCHARGE', 'GIANT_AMMO', 'SPEED_BOOST'];

export const OVERDRIVE_CARDS = [
    {
        id: 'RICOCHET_PLUS',
        name: 'Sekme Ustası',
        tier: 'common',
        badge: 'SEKME +1',
        desc: 'Mermin duvardan +1 kez daha seker ve her sekmede %12 hızlanır.',
        accent: '#eab308',
        apply: (mods) => {
            mods.bonusBounces += 1;
            mods.bounceSpeedMult *= 1.12;
        }
    },
    {
        id: 'SPLIT_BARREL',
        name: 'Çift Namlu',
        tier: 'rare',
        badge: 'MERMİ +1',
        desc: 'Her atışta yan yana +1 ekstra mermi daha çıkar (hafif saçılma ekler).',
        accent: '#f97316',
        apply: (mods) => {
            mods.bonusBullets += 1;
            mods.spreadAdd += 0.07;
        }
    },
    {
        id: 'TURBO_CHAMBER',
        name: 'Seri Tetik',
        tier: 'common',
        badge: '+1 MERMİ & SERİ DOLUM',
        desc: 'Şarjör +1 büyür; dolum %38 hızlanır, atış aralığı %28 kısalır, tepme dengelenir.',
        accent: '#10b981',
        apply: (mods) => {
            mods.bonusAmmo += 1;
            mods.reloadMult *= 0.62;
            mods.fireDelayMult *= 0.72;
            mods.recoilMult *= 0.88;
            mods.bulletSpeedMult *= 1.16;
        }
    },
    {
        id: 'HEAVY_CALIBER',
        name: 'Ağır Çekirdek',
        tier: 'common',
        badge: 'EZER & DELER',
        desc: 'Mermi %28 irileşir; hafif mermileri ezer, ahşap sandıkları tekte kırıp delip geçer (+%20 hız, +%45 itme).',
        accent: '#f43f5e',
        apply: (mods) => {
            mods.bulletSizeMult *= 1.28;
            mods.bulletSpeedMult *= 1.24;
            mods.fireDelayMult *= 0.82;
            mods.reloadMult *= 0.86;
            mods.crushCrates = true;
            mods.pierceCrates = true;
            mods.heavyKnockback = true;
        }
    },
    {
        id: 'AEGIS_CORE',
        name: 'Başlangıç Kalkanı',
        tier: 'rare',
        badge: '1 VURUŞ KORUMA',
        desc: 'Her raunda tek vuruştan koruyan kalkanla başlarsın (uçuş -%16, ateş/dolum hafif yavaşlar).',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.startShield = true;
            mods.cruiseMult *= 0.84;
            mods.reloadMult *= 1.32;
            mods.fireDelayMult *= 1.22;
        }
    },
    {
        id: 'FEATHER_FRAME',
        name: 'Çevik Gövde',
        tier: 'common',
        badge: 'ANINDA FREN & SIYIRMA',
        desc: 'Basılı tutunca 45ms içinde anında frenler; sıyıran mermi seni hızlandırıp şarjörü ful doldurur.',
        accent: '#22d3ee',
        apply: (mods) => {
            mods.gravityMult *= 0.92;
            mods.cruiseMult *= 1.15;
            mods.fireDelayMult *= 0.68;
            mods.reloadMult *= 0.78;
            mods.bulletSpeedMult *= 1.28;
            mods.fastAirBrake = true;
            mods.nearMissSurge = true;
        }
    },
    {
        id: 'OPTIC_LOCK',
        name: 'Sabit Lazer',
        tier: 'common',
        badge: 'LAZER & DELİCİ ODAK',
        desc: 'Sürekli lazer, kutu delen atışlar (+1 mermi, +%32 hız, %26 hızlı dolum) ve 0.28sn Altın Kritik Odak.',
        accent: '#10b981',
        apply: (mods) => {
            mods.permanentLaser = true;
            mods.fastFocusCharge = true;
            mods.pierceCrates = true;
            mods.bonusAmmo += 1;
            mods.bulletSpeedMult *= 1.32;
            mods.fireDelayMult *= 0.72;
            mods.reloadMult *= 0.74;
        }
    },
    {
        id: 'DRUM_MAG',
        name: 'Geniş Şarjör',
        tier: 'common',
        badge: 'ŞARJÖR +2',
        desc: 'Şarjör +2 büyür; ilk ve son 2 mermi Ağır Altın Kritik olur (%24 hızlı dolum ve atış, +%22 hız).',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.bonusAmmo += 2;
            mods.reloadMult *= 0.76;
            mods.fireDelayMult *= 0.76;
            mods.bulletSpeedMult *= 1.22;
            mods.drumEarlyCrit = true;
        }
    },
    {
        id: 'SHIELD_PIERCE',
        name: 'Kalkan Delici',
        tier: 'rare',
        badge: 'KALKAN & KUTU DELER',
        desc: 'Zırh delici mermi: rakibin kalkanını ve tahta kutuları doğrudan deler (+%18 hız, %12 seri ateş).',
        accent: '#a855f7',
        apply: (mods) => {
            mods.pierceCrates = true;
            mods.shieldBreaker = true;
            mods.bulletSpeedMult *= 1.18;
            mods.fireDelayMult *= 0.88;
            mods.reloadMult *= 0.90;
        }
    },
    {
        id: 'BLAST_CORE',
        name: 'Patlayıcı Mermi',
        tier: 'overdrive',
        badge: '105PX PATLAMA',
        desc: 'Mermin değdiği yerde 105px patlama açar (+40px Roket), küçük mermileri ezer ve +%26 hızlanır.',
        accent: '#ef4444',
        apply: (mods) => {
            mods.bonusBlastRadius = mods.bonusBlastRadius === 0 ? 105 : mods.bonusBlastRadius + 40;
            mods.bulletSpeedMult *= 1.26;
            mods.fireDelayMult *= 0.74;
            mods.reloadMult *= 0.80;
        }
    },
    {
        id: 'THRUST_RECOIL',
        name: 'Hava İtkisi',
        tier: 'common',
        badge: 'HAVADA EZER & DELER',
        desc: 'Kontrollü hava çevikliği (+%18 süzülme); havadaki atışların kutu deler ve hafif mermileri ezer (+%30 hız).',
        accent: '#f59e0b',
        apply: (mods) => {
            mods.recoilMult *= 1.03;
            mods.cruiseMult *= 1.18;
            mods.gravityMult *= 0.94;
            mods.bulletSpeedMult *= 1.30;
            mods.reloadMult *= 0.70;
            mods.fireDelayMult *= 0.72;
            mods.airborneHeavy = true;
        }
    },
    {
        id: 'FAST_HANDS',
        name: 'Erken Dolum',
        tier: 'rare',
        badge: '%38 YEŞİL KRİTİK',
        desc: 'Dolum %32 hızlanır; bar %38’de yeşile dönünce ateş edersen anında dolar, altın Kritik & hız verir.',
        accent: '#22d3ee',
        apply: (mods) => {
            mods.fastReloadThreshold = Math.min(mods.fastReloadThreshold, 0.38);
            mods.reloadMult *= 0.68;
            mods.fireDelayMult *= 0.74;
            mods.bulletSpeedMult *= 1.22;
            mods.fastReloadCrit = true;
        }
    },
    {
        id: 'HOMING_ARC',
        name: 'Güdümlü Mermi',
        tier: 'rare',
        badge: 'HEDEF TAKİBİ',
        desc: 'Mermiler uçarken havada otomatik olarak rakibe doğru kıvrılıp yönelir.',
        accent: '#38bdf8',
        apply: (mods) => {
            mods.homingStrength += 0.19;
        }
    },
    {
        id: 'VAMPIRIC_SHIELD',
        name: 'Kalkan Yenileyici',
        tier: 'overdrive',
        badge: 'PARRY / KIRMA = KALKAN',
        desc: 'Havada mermi çarpıştırırsan (Parry) veya rakibin kalkanını kırarsan sana 1 vuruşluk kalkan gelir.',
        accent: '#34d399',
        apply: (mods) => {
            mods.vampiricShield = true;
        }
    },
    {
        id: 'REVERSAL_ROUND',
        name: 'Bumerang Mermi',
        tier: 'rare',
        badge: 'AĞIR GERİ DÖNÜŞ',
        desc: 'Hedefi aşan veya arka duvara çarpan mermi ağırlaşarak geri dönüp arkadan vurur (+%5 hız).',
        accent: '#c084fc',
        apply: (mods) => {
            mods.reversalRound = true;
            mods.bulletSpeedMult *= 1.05;
        }
    },
    {
        id: 'GROWTH_SHOT',
        name: 'İvmeli Büyüme',
        tier: 'common',
        badge: 'UÇTUKÇA GÜÇLENİR',
        desc: 'Mermi uçtukça (ve sekmede) +%45’e kadar hızla irileşip küçük mermileri ezer (%18 seri ateş).',
        accent: '#fb923c',
        apply: (mods) => {
            mods.growthPerFrame += 0.045;
            mods.bulletSpeedMult *= 1.22;
            mods.fireDelayMult *= 0.82;
            mods.reloadMult *= 0.86;
        }
    },
    {
        id: 'PHASE_DODGE',
        name: 'Faz Kayması',
        tier: 'rare',
        badge: 'FAZ KAÇIŞ & MANEVRA',
        desc: 'Kıl payı kaçışta, şarjör bitişinde veya Hızlı Dolumda 0.48sn faz dokunulmazlığı ve kaçış sıçraması kazanır (+%16 hız, %18 hızlı dolum).',
        accent: '#818cf8',
        apply: (mods) => {
            mods.phaseDodge = true;
            mods.reloadMult *= 0.82;
            mods.fireDelayMult *= 0.88;
            mods.bulletSpeedMult *= 1.16;
        }
    },
    {
        id: 'RICOCHET_SPLIT',
        name: 'Prizma Çatalı',
        tier: 'overdrive',
        badge: 'SEKMELİ ÇATALLANMA',
        desc: '+1 ekstra sekme; ilk duvar veya tampon sekmesinde mermi ±14° açıyla 2 şarapnele ayrılır.',
        accent: '#06b6d4',
        apply: (mods) => {
            mods.ricochetSplit = true;
            mods.bonusBounces += 1;
            mods.fireDelayMult *= 1.07;
        }
    }
];

export const CARD_SYNERGIES = [
    {
        id: 'SYN_PINBALL',
        requires: ['RICOCHET_PLUS', 'GROWTH_SHOT'],
        name: 'Büyüyen Sekme',
        badge: 'SİNERJİ: BÜYÜYEN SEKME',
        desc: 'Mermi +1 ekstra seker ve her sekmede güçlenip şok dalgası yayar.'
    },
    {
        id: 'SYN_CARPET_BOMB',
        requires: ['SPLIT_BARREL', 'BLAST_CORE'],
        name: 'Çift Bomba Alanı',
        badge: 'SİNERJİ: GENİŞ PATLAMA',
        desc: 'Tüm patlamaların etki alanı +18px daha genişler.'
    },
    {
        id: 'SYN_IMMORTAL_DUELIST',
        requires: ['TURBO_CHAMBER', 'VAMPIRIC_SHIELD'],
        name: 'Seri Dolum Öfkesi',
        badge: 'SİNERJİ: KESİNTİSİZ ATIŞ',
        desc: 'Yeşilde hızlı dolum yakalarsan 1.5 sn mermi harcamadan sınırsız seri ateş açılır.'
    },
    {
        id: 'SYN_SURGEON_BEAM',
        requires: ['OPTIC_LOCK', 'SHIELD_PIERCE'],
        name: 'Yüksek Hız Işını',
        badge: 'SİNERJİ: HIZLI MERMİ',
        desc: 'Tüm mermilerin uçuş hızı ekstra +%15 artar.'
    },
    {
        id: 'SYN_SKY_DANCER',
        requires: ['FEATHER_FRAME', 'THRUST_RECOIL'],
        name: 'Hava Akrobasisi',
        badge: 'SİNERJİ: HAVA DANSI',
        desc: '+1 ekstra mermi sekmesi kazanır ve %14 daha seri ateş edersin.'
    },
    {
        id: 'SYN_ZERO_WAIT',
        requires: ['FAST_HANDS', 'DRUM_MAG'],
        name: 'Sıfır Bekleme',
        badge: 'SİNERJİ: KESİNTİSİZ',
        desc: 'Şarjör +2 daha büyür; dolum %18, ateş aralığı %14 daha hızlanır.'
    },
    {
        id: 'SYN_RAIL_CRUSHER',
        requires: ['HEAVY_CALIBER', 'BLAST_CORE'],
        name: 'Dev Patlama Çekici',
        badge: 'SİNERJİ: DEV PATLAMA',
        desc: 'Patlama alanı +24px genişler ve ağır mermiler üstünlüğünü korur.'
    },
    {
        id: 'SYN_AEGIS_NOVA',
        requires: ['AEGIS_CORE', 'VAMPIRIC_SHIELD'],
        name: 'Kalkan Şok Patlaması',
        badge: 'SİNERJİ: ŞOK KALKAN',
        desc: 'Kalkanın kırıldığı an 115px elektrik dalgası yayılıp yakın mermileri siler ve rakibi yavaşlatır.'
    },
    {
        id: 'SYN_SWARM_ARC',
        requires: ['SPLIT_BARREL', 'HOMING_ARC'],
        name: 'Güdümlü Yağmur',
        badge: 'SİNERJİ: GÜDÜMLÜ YAĞMUR',
        desc: 'Çoklu mermiler daha dar açıyla çıkıp rakibe keskin yönelir.'
    },
    {
        id: 'SYN_TIMELOOP',
        requires: ['RICOCHET_PLUS', 'REVERSAL_ROUND'],
        name: 'Hızlanan Sekme',
        badge: 'SİNERJİ: HIZLI SEKME',
        desc: 'Sekmeden sonra mermi +%12 hızlanır ve ateş aralığı %10 kısalır.'
    },
    {
        id: 'SYN_VAMP_DRUM',
        requires: ['DRUM_MAG', 'VAMPIRIC_SHIELD'],
        name: 'Savaş Beslemesi',
        badge: 'SİNERJİ: SAVAŞ BESLEMESİ',
        desc: 'Mermi çarpışması (Parry) veya kalkan kırmada +2 mermi dolar ve sıradaki atış Altın Kritik olur.'
    },
    {
        id: 'SYN_GIANT_BOOMERANG',
        requires: ['HEAVY_CALIBER', 'REVERSAL_ROUND'],
        name: 'Balyoz Bumerang',
        badge: 'SİNERJİ: BALYOZ DÖNÜŞÜ',
        desc: 'Bumerang dönüşte 1.28x kalibreyle rakip mermilerini ezer ve 55px itme dalgası vurur.'
    },
    {
        id: 'SYN_GRAV_NOVA',
        requires: ['GROWTH_SHOT', 'BLAST_CORE'],
        name: 'Süpernova',
        badge: 'SİNERJİ: SÜPERNOVA',
        desc: 'Tam büyümüş (1.35x+) mermilerin patlama alanı %30 genişler.'
    },
    {
        id: 'SYN_PHANTOM_LASER',
        requires: ['OPTIC_LOCK', 'HOMING_ARC'],
        name: 'Kilitli Takip',
        badge: 'SİNERJİ: KİLİTLİ TAKİP',
        desc: 'Güdümlü takip açısı keskinleşir (+%35 yönelim) ve atış aralığı %10 kısalır.'
    },
    {
        id: 'SYN_SKY_BREAKER',
        requires: ['THRUST_RECOIL', 'SHIELD_PIERCE'],
        name: 'Gök Delici',
        badge: 'SİNERJİ: GÖK DELİCİ',
        desc: 'Yüksekte ateşlenen mermiler +1 ekstra sekme ve +%14 uçuş hızı kazanır.'
    },
    {
        id: 'SYN_REFLEX_AEGIS',
        requires: ['AEGIS_CORE', 'FEATHER_FRAME'],
        name: 'Refleks Kalkanı',
        badge: 'SİNERJİ: REFLEKS ZIRH',
        desc: 'Kalkanın uçuş yavaşlamasını kaldırır; kıl payı sıyırmada kırık kalkanın yenilenir.'
    },
    {
        id: 'SYN_RAPID_OVERCLOCK',
        requires: ['TURBO_CHAMBER', 'FAST_HANDS'],
        name: 'Hiper Mekanizma',
        badge: 'SİNERJİ: HİPER DOLUM',
        desc: 'Dolum %12 daha hızlanır; yeşil Hızlı Dolum yakalayınca sıradaki mermi de Altın Kritik olur.'
    },
    {
        id: 'SYN_CHRONO_PHASE',
        requires: ['PHASE_DODGE', 'FEATHER_FRAME'],
        name: 'Zaman Fazı',
        badge: 'SİNERJİ: ZAMAN FAZI',
        desc: 'Faz Kayması tetiklendiğinde 85px zaman darbesi etrafındaki rakip mermileri temizler.'
    },
    {
        id: 'SYN_SHATTER_STORM',
        requires: ['RICOCHET_SPLIT', 'RICOCHET_PLUS'],
        name: 'Kristal Fırtına',
        badge: 'SİNERJİ: KRİSTAL FIRTINA',
        desc: 'Çatallanan mermiler +1 ekstra sekme ve +%12 ekstra uçuş hızı kazanır.'
    },
    {
        id: 'SYN_MIRROR_BARRAGE',
        requires: ['RICOCHET_SPLIT', 'HOMING_ARC'],
        name: 'Yansımalı Takip',
        badge: 'SİNERJİ: YANSIMALI TAKİP',
        desc: 'Sekmeden çatallanan şarapneller keskin açıyla rakibe yönelir.'
    },
    {
        id: 'SYN_TEMPORAL_ECHO',
        requires: ['PHASE_DODGE', 'REVERSAL_ROUND'],
        name: 'Zaman Yankısı',
        badge: 'SİNERJİ: ZAMAN YANKISI',
        desc: 'Faz Kayması tetiklendiğinde sıradaki ilk mermi Kritik Bumerang olarak hazırlanır.'
    }
];

export const ARENAS = {
    CYBER: { id: 'CYBER', label: 'SİBER', desc: '2 EMP kapasitörü: 2 vuruşta patlar, rakibi şoklar ve mermileri siler.' },
    FOUNDRY: { id: 'FOUNDRY', label: 'DÖKÜM', desc: 'Çelik sekme kalkanı ve alevli ısı bacası (silahı kaldırır, mermiyi alevlendirip +1 sekme verir).' },
    ORBITAL: { id: 'ORBITAL', label: 'UZAY', desc: 'Düşük yerçekimi, mermileri büküp +1 sekme veren merkez çekim kuyusu ve çift tampon.' },
    CANYON: { id: 'CANYON', label: 'KANYON', desc: 'Boydan boya parçalanabilir ahşap siper sandıkları (5.5sn sonra yenilenir).' },
    REACTOR: { id: 'REACTOR', label: 'ASANSÖR', desc: 'Kinetik hareketli piston kalkanı (+%12 sekme hızı) ve geniş patlayıcı TNT varilleri.' },
    PORTAL_LAB: { id: 'PORTAL_LAB', label: 'GEÇİT', desc: 'Hem silahları hem mermileri ışınlayan çift boyut portalı (+%20 mermi hızı).' },
    SLIPSTREAM: { id: 'SLIPSTREAM', label: 'TÜRBİN', desc: 'Yatay kayan kinetik siper ve silahı/mermiyi yukarı kaldıran çift rüzgâr sütunu.' },
    PRISM: { id: 'PRISM', label: 'PRİZMA', desc: 'Merkez kristal mermiyi 2 ışına böler (+1 sekme); üst/alt hız kapıları +%35 ivme verir.' },
    CHRONO: { id: 'CHRONO', label: 'KRONO', desc: 'Merkez zaman alanı mermileri %42 hıza yavaşlatır, şarjörü 1.5x hızlandırır; 12. sn dalgada hız fırtınasına döner!' },
    MIRROR_VAULT: { id: 'MIRROR_VAULT', label: 'AYNA', desc: '45° kristal aynalar mermileri 90° bilardo açısıyla saptırıp (+1 sekme, +%15 hız) orta siperleri aşar!' }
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
    },
    {
        trial: 9,
        title: 'GÖREV 9 • TÜRBİN ŞARAPNELİ',
        desc: 'Türbin rüzgâr sütunlarında Kaset Topu’nu duvardan sektirip 3’lü şarapnelle vur.',
        arena: 'SLIPSTREAM',
        weaponMode: 'FLAK',
        difficulty: 'GOD',
        mutator: 'CHAOS_BOUNCE',
        winScore: 3,
        requireRicochetKill: false,
        enemyCards: ['FEATHER_FRAME', 'RICOCHET_PLUS']
    },
    {
        trial: 10,
        title: 'GÖREV 10 • PRİZMA MİMARI',
        desc: 'Prizma arenasındaki kırıcı kristal ve hız kapılarıyla Boss Prizma Mimarı’nı yen.',
        arena: 'PRISM',
        weaponMode: 'BOSS_ARSENAL',
        difficulty: 'BOSS',
        mutator: 'TURBO_RELOAD',
        winScore: 4,
        requireRicochetKill: false,
        enemyCards: ['OPTIC_LOCK', 'RICOCHET_PLUS', 'AEGIS_CORE'],
        isBoss: true,
        bossArchetype: 'PRISM_WEAVER'
    },
    {
        trial: 11,
        title: 'GÖREV 11 • ZAMAN BÜKÜCÜ',
        desc: 'Krono zaman kubbesinde hızlı şarjör avantajını kullanıp Zaman Bekçisi’ni alt et.',
        arena: 'CHRONO',
        weaponMode: 'SAW',
        difficulty: 'BOSS',
        mutator: 'NONE',
        winScore: 4,
        requireRicochetKill: false,
        enemyCards: ['PHASE_DODGE', 'OPTIC_LOCK'],
        isBoss: true,
        bossArchetype: 'CHRONO_WARDEN'
    },
    {
        trial: 12,
        title: 'GÖREV 12 • AYNA BİLARDOSU',
        desc: 'Ayna Mahzeninde 45° kristal aynaları kullanarak yalnızca sekmeli atışlarla zafer kazan!',
        arena: 'MIRROR_VAULT',
        weaponMode: 'MAGNUM',
        difficulty: 'GOD',
        mutator: 'RICOCHET_ONLY',
        winScore: 3,
        requireRicochetKill: true,
        enemyCards: ['RICOCHET_SPLIT', 'FEATHER_FRAME']
    }
];

export const MUTATORS = {
    NONE: { id: 'NONE', label: 'NORMAL', desc: 'Standart rekabetçi kurallar.' },
    LOW_GRAV: { id: 'LOW_GRAV', label: 'DÜŞÜK YERÇEKİMİ', desc: 'Tüm silahlar yavaş süzülür, hava düellosu uzar.' },
    ONE_CHAMBER: { id: 'ONE_CHAMBER', label: 'TEK MERMİ', desc: 'Her silah 1 mermili ve süper hızlı şarjörlü olur.' },
    CHAOS_BOUNCE: { id: 'CHAOS_BOUNCE', label: 'KAOS SEKMESİ', desc: 'Tüm mermiler fazladan +2 duvar sekmesi kazanır.' },
    FAST_SUDDEN: { id: 'FAST_SUDDEN', label: 'HIZLI KAPANMA', desc: 'Duvarlar 10. saniyede kapanmaya başlar.' },
    TURBO_RELOAD: { id: 'TURBO_RELOAD', label: 'TURBO ŞARJÖR', desc: 'Dolum %32 hızlanır, tetik bekleme süresi %15 kısalır.' },
    MIRROR_BLAST: { id: 'MIRROR_BLAST', label: 'ŞOK ÇARPMA', desc: 'Tüm mermiler isabette küçük (52px) geri tepme şoku bırakır (%10 yavaş uçar).' },
    PARRY_OVERDRIVE: { id: 'PARRY_OVERDRIVE', label: 'PARRY ÇILGINLIĞI', desc: 'Havada mermi çarpışması Altın Kritik doldurur ve ortaya İkmal düşürür.' },
    RICOCHET_ONLY: { id: 'RICOCHET_ONLY', label: 'SADECE SEKME', desc: 'Yalnızca duvardan/engelden seken atışlar sayı yazar (+2 sekme).' },
    DRAFT_START: { id: 'DRAFT_START', label: 'KARTLI BAŞLANGIÇ', desc: 'İki oyuncu da 1. raunda rastgele 1 Overdrive kartıyla başlar.' },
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

export const SURVIVAL_ARENAS = ['CYBER', 'CANYON', 'FOUNDRY', 'ORBITAL', 'REACTOR', 'PORTAL_LAB', 'SLIPSTREAM', 'PRISM', 'CHRONO', 'MIRROR_VAULT'];

export const ACHIEVEMENTS = [
    { id: 'FIRST_WIN', title: 'İlk Zafer', desc: 'Herhangi bir tek kişilik düello maçı kazan.' },
    { id: 'PARRY_DUELIST', title: 'Çelik Sinir', desc: 'Tek maçta 3 veya daha fazla Mermi Çarpışması yap.' },
    { id: 'RICOCHET_KILL', title: 'Açı Ustası', desc: 'Duvar veya engel sekmeli atışla sayı al.' },
    { id: 'CARD_TACTICIAN', title: 'Kart Taktisyeni', desc: 'Kart Düellosu kuralıyla bir maç kazan.' },
    { id: 'HEAVY_ARSENAL', title: 'Yeni Nesil Topçu', desc: 'Roket, Üçlü, Tesla Şok, Kaset Topu, Testere Disk, Bomba Atar veya Vulkan ile raund kazan.' },
    { id: 'FLAWLESS_WIN', title: 'Dokunulmaz', desc: 'Rakibe hiç sayı vermeden (en az 3-0) maç kazan.' },
    { id: 'STREAK_FIVE', title: 'Durdurulamaz', desc: 'Yapay zekaya karşı 5 galibiyet serisi yakala.' },
    { id: 'ARCADE_CHAMP', title: 'Arena Efsanesi', desc: '5 Aşamalı Arcade Kupasında Omega Aegis Bossunu yen.' },
    { id: 'SURVIVAL_5', title: 'Dalga Kıran', desc: 'Hayatta Kalma modunda en az 5. dalgaya ulaş.' },
    { id: 'CARD_SYNERGY', title: 'Sinerji Ustası', desc: 'Tek bir maçta en az 3 Overdrive Kartı biriktir.' },
    { id: 'BARREL_CHAIN', title: 'Varil Kıvılcımı', desc: 'Asansör arenasındaki patlayıcı varille rakibi alt et.' },
    { id: 'TRIALS_MASTER', title: 'Görev Şampiyonu', desc: '12 Görev (Trial) meydan okumasının tamamını bitir.' },
    { id: 'DAILY_CHAMP', title: 'Günlük Fatihi', desc: '3 aşamalı Günlük Mücadeleyi (Daily Run) tamamla.' },
    { id: 'BOSS_RUSHER', title: 'Boss Avcısı', desc: '5 aşamalı Boss Rush serisini kazan.' },
    { id: 'AIR_ACE', title: 'Göklerin Hakimi', desc: 'Yüksek irtifadan havada vurarak sayı al.' },
    { id: 'CENTURY_MARK', title: 'Usta Nişancı (25)', desc: 'Tek kişilik modlarda toplam 25 rakip imhasına ulaş.' },
    { id: 'ARSENAL_ACE', title: 'Silah Koleksiyoneri', desc: 'Tek kişilik modlarda en az 6 farklı silahla sayı al.' },
    { id: 'CHRONO_MASTER', title: 'Zaman & Ayna Ustası', desc: 'Krono veya Ayna Mahzeni arenasında tek kişilik maç kazan.' },
    { id: 'HEAT_SURVIVOR', title: 'Aşırı Yük Fatihi', desc: 'Boss Rush serisini en az HEAT 2/4 zorluğunda tamamla.' },
    { id: 'SOLO_CUP_CHAMP', title: 'Solo Kupa Şampiyonu', desc: 'Botlara karşı Solo Kupa turnuvasında şampiyon ol.' }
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

export const DEFAULT_CUSTOM_RULES = {
    gravityScale: 1,
    bulletSpeedScale: 1,
    extraBounces: 0,
    startShield: false
};

export const DEFAULT_CONFIG = {
    mode: 'AI',             // 'AI' | 'PVP' | 'ARCADE' | 'SURVIVAL' | 'TRIALS' | 'TRAINING'
    aiDifficulty: 'SMART',  // 'ROOKIE' | 'SMART' | 'GOD'
    ruleMode: 'CARDS',      // 'CARDS' | 'CLASSIC'
    mutator: 'NONE',        // 'NONE' | 'LOW_GRAV' | 'ONE_CHAMBER' | 'CHAOS_BOUNCE' | 'FAST_SUDDEN' | 'TURBO_RELOAD' | 'MIRROR_BLAST' | 'PARRY_OVERDRIVE' | 'RICOCHET_ONLY' | 'DRAFT_START' | 'CHAOS_ROULETTE'
    weaponMode: 'DYNAMIC',  // 'DYNAMIC' | 'MIRROR' | 'LADDER' | weapon key
    p2WeaponMode: 'SAME',   // 'SAME' | weapon key (asymmetric P1 vs P2 duel)
    arena: 'CYBER',         // 'CYBER' | 'FOUNDRY' | 'ORBITAL' | 'CANYON' | 'REACTOR' | 'PORTAL_LAB' | 'SLIPSTREAM' | 'PRISM'
    winScore: 5,
    customRules: { ...DEFAULT_CUSTOM_RULES }
};

export const CROSSHAIR_STYLES = {
    CLASSIC: { id: 'CLASSIC', name: 'Klasik Nişangah', desc: '4 köşe kumpas halkası ve merkez nişan.', unlockHint: 'Başlangıçtan açık' },
    DIAMOND: { id: 'DIAMOND', name: 'Elmas Refleks', desc: 'Çift elmas nişan çerçevesi ve keskin çentikler.', unlockHint: 'Kilit: Açı Ustası başarımını aç', unlockReq: 'RICOCHET_KILL' },
    TRIANGLE: { id: 'TRIANGLE', name: 'Tri-Vektör', desc: '3 yönlü delta nişangah ve merkez lazer nokta.', unlockHint: 'Kilit: Çelik Sinir başarımını aç', unlockReq: 'PARRY_DUELIST' },
    RING: { id: 'RING', name: 'Hologram Halka', desc: 'Kesikli çift yörüngeli taktik halka nişangah.', unlockHint: 'Kilit: Dokunulmaz başarımını aç', unlockReq: 'FLAWLESS_WIN' }
};

export const CAREER_RANKS = [
    { id: 'RECRUIT', minScore: 0, labelTr: 'ÇAYLAK NİŞANCI', labelEn: 'RECRUIT', accent: '#94a3b8' },
    { id: 'DUELIST', minScore: 20, labelTr: 'ARENA DÜELLOCUSU', labelEn: 'DUELIST', accent: '#38bdf8' },
    { id: 'SHARPSHOOTER', minScore: 55, labelTr: 'KESKİN NİŞANCI', labelEn: 'SHARPSHOOTER', accent: '#34d399' },
    { id: 'TACTICIAN', minScore: 110, labelTr: 'TAKTİK USTA', labelEn: 'TACTICIAN', accent: '#a78bfa' },
    { id: 'OVERLORD', minScore: 185, labelTr: 'SİBER KAPTAN', labelEn: 'OVERLORD', accent: '#fb923c' },
    { id: 'GRANDMASTER', minScore: 290, labelTr: 'BÜYÜK USTA', labelEn: 'GRANDMASTER', accent: '#fbbf24' },
    { id: 'APEX_LEGEND', minScore: 420, labelTr: 'APEX EFSANESİ', labelEn: 'APEX LEGEND', accent: '#f472b6' }
];

export const BOSS_RUSH_HEAT_MODS = [
    {
        id: 'HYPER_BOSS',
        labelTr: 'HİPER BOSS',
        labelEn: 'HYPER BOSS',
        descTr: 'Tüm bosslar 1. raunddan Faz 2 öfkesi ve -%20 bekleme süresiyle başlar.',
        descEn: 'All bosses start in Phase 2 from Round 1 with -20% ability cooldown.'
    },
    {
        id: 'NO_SHIELD',
        labelTr: 'KALKAN YASAK',
        labelEn: 'NO SHIELDS',
        descTr: 'Oyuncu kalkan taşıyamaz; kalkan kartı ve sandığı koruma vermez.',
        descEn: 'Player cannot hold or gain shields from cards or crates.'
    },
    {
        id: 'FAST_SURGE',
        labelTr: 'HIZLI DALGA',
        labelEn: 'FAST SURGE',
        descTr: '6. sn Arena Dalgası ve 10. sn duvar kapanması tüm bosslarda aktif.',
        descEn: '6s Arena Surge and 10s closing walls active across all 4 bosses.'
    },
    {
        id: 'IRON_DRAFT',
        labelTr: 'DEMİR TASLAK',
        labelEn: 'IRON DRAFT',
        descTr: 'Kart taslağında yalnızca 2 seçenek çıkar ve yenileme (Reroll) kapalıdır.',
        descEn: 'Card draft offers only 2 choices with 0 rerolls.'
    }
];

export const PILOT_TITLES = {
    ROOKIE_PILOT: { id: 'ROOKIE_PILOT', nameTr: 'Taktik Pilot', nameEn: 'Tactical Pilot', descTr: 'Standart nişancı çağrı kodu.', descEn: 'Standard duelist callsign.', unlockHintTr: 'Başlangıçtan açık', unlockHintEn: 'Unlocked by default' },
    ANGLE_ENGINEER: { id: 'ANGLE_ENGINEER', nameTr: 'Açı Mühendisi', nameEn: 'Angle Engineer', descTr: 'Sekme ustalarına özel ünvan.', descEn: 'Reserved for ricochet specialists.', unlockReq: 'RICOCHET_KILL', unlockHintTr: 'Kilit: Açı Ustası başarımı', unlockHintEn: 'Lock: Angle Master achievement' },
    IRON_NERVES: { id: 'IRON_NERVES', nameTr: 'Çelik Sinir', nameEn: 'Iron Nerves', descTr: 'Havada mermi kıran refleks ustası.', descEn: 'Mid-air bullet parry specialist.', unlockReq: 'PARRY_DUELIST', unlockHintTr: 'Kilit: Çelik Sinir başarımı', unlockHintEn: 'Lock: Iron Nerves achievement' },
    SKY_ACE: { id: 'SKY_ACE', nameTr: 'Göklerin Ası', nameEn: 'Sky Ace', descTr: 'Yüksek irtifa geri tepme pilotu.', descEn: 'High-altitude recoil acrobat.', unlockReq: 'AIR_ACE', unlockHintTr: 'Kilit: Göklerin Hakimi başarımı', unlockHintEn: 'Lock: Sky Ace achievement' },
    SYNERGY_SAVANT: { id: 'SYNERGY_SAVANT', nameTr: 'Sinerji Mimarı', nameEn: 'Synergy Savant', descTr: 'Overdrive kart kombo stratejisti.', descEn: 'Overdrive combo architect.', unlockReq: 'CARD_SYNERGY', unlockHintTr: 'Kilit: Sinerji Ustası başarımı', unlockHintEn: 'Lock: Synergy Savant achievement' },
    ARENA_LEGEND: { id: 'ARENA_LEGEND', nameTr: 'Arena Efsanesi', nameEn: 'Arena Legend', descTr: 'Arcade Kupası şampiyonluk ünvanı.', descEn: 'Arcade Cup champion crest.', unlockReq: 'ARCADE_CHAMP', unlockHintTr: 'Kilit: Arena Efsanesi başarımı', unlockHintEn: 'Lock: Arena Legend achievement' },
    BOSS_SLAYER: { id: 'BOSS_SLAYER', nameTr: 'Boss Avcısı', nameEn: 'Boss Hunter', descTr: '4 Boss serisini deviren avcı.', descEn: 'Slayer of the 4-Boss gauntlet.', unlockReq: 'BOSS_RUSHER', unlockHintTr: 'Kilit: Boss Avcısı başarımı', unlockHintEn: 'Lock: Boss Hunter achievement' },
    APEX_PRIME: { id: 'APEX_PRIME', nameTr: 'Apex Prime', nameEn: 'Apex Prime', descTr: 'Büyük Usta (290+ XP) üst kademe ünvanı.', descEn: 'Grandmaster (290+ XP) prestige callsign.', minRankIndex: 5, unlockHintTr: 'Kilit: Büyük Usta rütbesi (290+ XP)', unlockHintEn: 'Lock: Grandmaster rank (290+ XP)' }
};
