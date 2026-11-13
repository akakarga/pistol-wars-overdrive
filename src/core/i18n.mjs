export const SUPPORTED_LANGS = ['tr', 'en'];

const UI_STRINGS = {
    tr: {
        appSubtitle: 'RECOIL OVERDRIVE • TAKTİK DÜELLO',
        tabMatch: 'MAÇ & SİLAHLAR',
        tabWorkshop: 'ATÖLYE & BAŞARIM',
        sectionMode: 'Oyun Modu',
        sectionRule: 'Raund Kuralı',
        sectionPresets: 'Hızlı Parti Önayarları',
        sectionTrials: 'Taktik Görev Seçimi (8 Aşama)',
        sectionDaily: 'Günlük Tohumlu Mücadele (3 Aşama)',
        sectionBossRush: 'Boss Rush Turnuvası (3 Özel Boss)',
        sectionP2p: 'Online 1v1 Oda (Sunucusuz P2P / Aynı Tarayıcı Sekmesi)',
        p2pWaiting: 'Durum: Çevrimdışı (Oda bekleniyor)',
        p2pHostBtn: 'ODA KUR (HOST)',
        p2pJoinBtn: 'KATIL (MİSAFİR)',
        p2pDiscBtn: 'AYRIL',
        p2pAdvanced: 'Farklı Cihaz / WebRTC Davet Kodu veya Özel WebSocket Relay',
        p2pOfferBtn: '1. TEKLİF OLUŞTUR (HOST)',
        p2pAnswerBtn: '2. YANIT ÜRET (MİSAFİR)',
        p2pCompleteBtn: '3. BAĞLANTIYI TAMAMLA',
        p2pWsHostBtn: 'WS HOST',
        p2pWsJoinBtn: 'WS KATIL',
        sectionAi: 'Yapay Zeka Seviyesi',
        sectionMutator: 'Arena Mutatörü',
        sectionWeapons: 'Silah Kuralları (8 Silah)',
        sectionArena: 'Arena Ortamı',
        sectionScore: 'Galibiyet Hedefi',
        menuDirtyNote: 'Değişikliklerin uygulanması için YENİ MAÇ BAŞLAT seçin (DEVAM ET mevcut maçı korur).',
        gamepadNote: 'Gamepad desteği aktif: Bağlı kontrolcü otomatik algılanır.',
        gamepadConnectedPrefix: 'Gamepad Bağlı: ',
        themeP1Label: 'P1 Mermi & Silah İz Teması',
        themeP2Label: 'P2 / Rakip İz Teması',
        sfxVolLabel: 'Efekt Sesi (SFX):',
        musicVolLabel: 'Müzik / Ritim:',
        reduceMotionTitle: 'Erişilebilirlik • Azaltılmış Hareket',
        reduceMotionDesc: 'Ekran sarsıntısı ve RGB flaş etkilerini minimuma indirir.',
        colorblindTitle: 'Renk Körlüğü • Yüksek Kontrast & Şekil Ayrımı',
        colorblindDesc: 'P1 elmas, P2 altıgen mermi şekli ve parlak kenar kontürü çizer.',
        codexTitle: 'Silah Ansiklopedisi (8 Silah) & Sinerjiler',
        achievementsTitle: 'Kariyer Başarımları (14 Başarım)',
        btnStartMatch: 'YENİ MAÇ BAŞLAT',
        btnResumeMatch: 'DEVAM ET',
        btnMenuLabel: 'AYARLAR',
        sfxOn: 'SES: AÇIK',
        sfxOff: 'SES: KAPALI',
        musicOn: 'RİTİM: AÇIK',
        musicOff: 'RİTİM: KAPALI',
        onLabel: 'AÇIK',
        offLabel: 'KAPALI',
        draftBadge: 'KART DÜELLOSU • YENİLEN GÜÇLENİR',
        draftHeadline: 'SENİN YÜKSELTME KARTIN',
        draftSubhint: '3 taktik karttan 1 tanesini seçerek sıradaki raunda avantajla gir (1 / 2 / 3).',
        btnPlayAgain: 'TEKRAR OYNA',
        btnOpenConfigFromEnd: 'AYARLAR',
        btnKillcamReplay: 'SON VURUŞU İZLE (0.45x)',
        btnPortalRevive: 'REKLAM İZLE (+1 CAN)',
        p1FireLabel: 'P1 Ateş',
        p2FireLabel: 'P2 Ateş',
        menuKeyLabel: 'Menü',
        tapTouch: 'TIK / DOKUN',
        p2Touch: 'P2 ATEŞ',
        p2TouchSide: 'SAĞ EKRAN',
        trainingAddCard: '+ KART',
        trainingClear: 'TEMİZLE',
        trainingDummyOff: 'BOT ATIŞ: KAPALI',
        trainingDummyOn: 'BOT ATIŞ: AÇIK',
        p2GuideLeftTitle: 'P1 ATEŞ (SOL YARI)',
        p2GuideRightTitle: 'P2 ATEŞ (SAĞ YARI)',
        unlockedBadge: 'AÇILDI',
        lockedBadge: 'KİLİTLİ',
        lockPrefix: 'Kilit: ',
        ammoPrefix: 'MERMİ:',
        reloadingLabel: 'DOLDURULUYOR...',
        ammoSingle: 'TEK MERMİ',
        buffShield: 'KALKAN',
        buffLaser: 'LAZER',
        buffOvercharge: 'SERİ',
        buffGiant: 'DEV',
        buffSpeed: 'HIZ',
        buffSlow: 'YAVAŞ',
        roundWord: 'RAUND',
        targetWord: 'HEDEF',
        waveWord: 'DALGA',
        livesWord: 'CAN',
        stageWord: 'AŞAMA',
        trialWord: 'GÖREV',
        dailyWord: 'GÜNLÜK',
        bossRushWord: 'BOSS RUSH',
        bluePlayerName: 'MAVİ NİŞANCI (P1)',
        redPlayerName: 'KIRMIZI NİŞANCI (P2)',
        p1SplitTouchSub: 'Sol ekrana dokun / Space / W',
        p2SplitTouchSub: 'Sağ ekrana dokun / Enter / ↑',
        replayBanner: '● SON VURUŞ TEKRARI • 0.45x • ATLAMAK İÇİN TIKLA',
        fastReloadHint: 'HIZLI DOLUM [ATEŞ]',
        sectionKeyPreset: '2P Klavye & Anti-Ghosting Düzeni',
        keyTestIdle: '2P Tuş Testi: İki oyuncu tuşuna aynı anda bas (Ör: A + L veya Space + ↑)',
        keyTestOne: 'Tek taraf algılandı — ikinci oyuncu da bassın',
        keyTestBothOk: 'Eşzamanlı 2P Algılandı • Çakışma Yok!',
        draftRerollBtn: 'YENİLE [R]',
        draftWaitingOpponent: 'RAKİP KART SEÇİYOR...',
        btnRandomRematch: 'RASTGELE ARENA',
        sessionSetPrefix: 'OTURUM SETİ',
        suddenDeathWarnPrefix: 'DARALMAYA:',
        suddenDeathActive: 'DUVARLAR KAPANIYOR',
        p2pDisconnectedBanner: 'RAKİP BAĞLANTISI KOPTU',
        p2pRematchWaiting: 'RÖVANŞ ONAYI BEKLENİYOR (1/2)',
        p2pRematchReady: 'KARŞI OYUNCU RÖVANŞA HAZIR!',
        accoladesTitle: 'MAÇ ÜNVANLARI'
    },
    en: {
        appSubtitle: 'RECOIL OVERDRIVE • TACTICAL DUEL',
        tabMatch: 'MATCH & WEAPONS',
        tabWorkshop: 'WORKSHOP & STATS',
        sectionMode: 'Game Mode',
        sectionRule: 'Round Rule',
        sectionPresets: 'Quick Party Presets',
        sectionTrials: 'Tactical Trials (8 Stages)',
        sectionDaily: 'Daily Seeded Run (3 Stages)',
        sectionBossRush: 'Boss Rush Gauntlet (3 Bosses)',
        sectionP2p: 'Online 1v1 Room (Serverless P2P / Browser Tabs)',
        p2pWaiting: 'Status: Offline (Waiting for room)',
        p2pHostBtn: 'HOST ROOM',
        p2pJoinBtn: 'JOIN (GUEST)',
        p2pDiscBtn: 'LEAVE',
        p2pAdvanced: 'Cross-Device WebRTC Invite Code or Custom WebSocket Relay',
        p2pOfferBtn: '1. CREATE OFFER (HOST)',
        p2pAnswerBtn: '2. BUILD ANSWER (GUEST)',
        p2pCompleteBtn: '3. COMPLETE LINK',
        p2pWsHostBtn: 'WS HOST',
        p2pWsJoinBtn: 'WS JOIN',
        sectionAi: 'AI Difficulty',
        sectionMutator: 'Arena Mutator',
        sectionWeapons: 'Weapon Rules (8 Weapons)',
        sectionArena: 'Arena Environment',
        sectionScore: 'Win Target',
        menuDirtyNote: 'Press START NEW MATCH to apply changes (RESUME keeps current match).',
        gamepadNote: 'Gamepad support active: Plugged controllers auto-bind.',
        gamepadConnectedPrefix: 'Gamepad Connected: ',
        themeP1Label: 'P1 Bullet & Trail Theme',
        themeP2Label: 'P2 / Rival Trail Theme',
        sfxVolLabel: 'SFX Volume:',
        musicVolLabel: 'Music / Beat:',
        reduceMotionTitle: 'Accessibility • Reduced Motion',
        reduceMotionDesc: 'Minimizes screen shake and RGB chromatic flashes.',
        colorblindTitle: 'Colorblind • High-Contrast Shapes',
        colorblindDesc: 'Draws diamond P1 / hexagon P2 rounds with crisp borders.',
        codexTitle: 'Weapon Codex (8 Weapons) & Synergies',
        achievementsTitle: 'Career Achievements (14 Total)',
        btnStartMatch: 'START NEW MATCH',
        btnResumeMatch: 'RESUME',
        btnMenuLabel: 'SETTINGS',
        sfxOn: 'SFX: ON',
        sfxOff: 'SFX: OFF',
        musicOn: 'BEAT: ON',
        musicOff: 'BEAT: OFF',
        onLabel: 'ON',
        offLabel: 'OFF',
        draftBadge: 'CARD DUEL • UNDERDOG POWERS UP',
        draftHeadline: 'YOUR OVERDRIVE UPGRADE',
        draftSubhint: 'Pick 1 of 3 tactical cards to gain an edge next round (1 / 2 / 3).',
        btnPlayAgain: 'PLAY AGAIN',
        btnOpenConfigFromEnd: 'SETTINGS',
        btnKillcamReplay: 'WATCH KILLCAM (0.45x)',
        btnPortalRevive: 'WATCH AD (+1 LIFE)',
        p1FireLabel: 'P1 Fire',
        p2FireLabel: 'P2 Fire',
        menuKeyLabel: 'Menu',
        tapTouch: 'CLICK / TAP',
        p2Touch: 'P2 FIRE',
        p2TouchSide: 'RIGHT HALF',
        trainingAddCard: '+ CARD',
        trainingClear: 'CLEAR',
        trainingDummyOff: 'BOT FIRE: OFF',
        trainingDummyOn: 'BOT FIRE: ON',
        p2GuideLeftTitle: 'P1 FIRE (LEFT HALF)',
        p2GuideRightTitle: 'P2 FIRE (RIGHT HALF)',
        unlockedBadge: 'UNLOCKED',
        lockedBadge: 'LOCKED',
        lockPrefix: 'Locked: ',
        ammoPrefix: 'AMMO:',
        reloadingLabel: 'RELOADING...',
        ammoSingle: 'ONE BULLET',
        buffShield: 'SHIELD',
        buffLaser: 'LASER',
        buffOvercharge: 'RAPID',
        buffGiant: 'GIANT',
        buffSpeed: 'SPEED',
        buffSlow: 'SLOW',
        roundWord: 'ROUND',
        targetWord: 'GOAL',
        waveWord: 'WAVE',
        livesWord: 'LIVES',
        stageWord: 'STAGE',
        trialWord: 'TRIAL',
        dailyWord: 'DAILY',
        bossRushWord: 'BOSS RUSH',
        bluePlayerName: 'BLUE DUELIST (P1)',
        redPlayerName: 'CRIMSON DUELIST (P2)',
        p1SplitTouchSub: 'Tap left half / Space / W',
        p2SplitTouchSub: 'Tap right half / Enter / ↑',
        replayBanner: '● KILLCAM REPLAY • 0.45x • CLICK OR PRESS KEY TO SKIP',
        fastReloadHint: 'FAST RELOAD [FIRE]',
        sectionKeyPreset: '2P Keyboard & Anti-Ghosting Preset',
        keyTestIdle: '2P Key Test: Press both fire keys simultaneously (e.g. A + L or Space + ↑)',
        keyTestOne: 'One side detected — press opponent key too',
        keyTestBothOk: 'Simultaneous 2P Confirmed • Zero Ghosting!',
        draftRerollBtn: 'REROLL [R]',
        draftWaitingOpponent: 'OPPONENT PICKING CARD...',
        btnRandomRematch: 'RANDOM ARENA',
        sessionSetPrefix: 'SESSION SET',
        suddenDeathWarnPrefix: 'WALLS IN:',
        suddenDeathActive: 'WALLS CLOSING',
        p2pDisconnectedBanner: 'OPPONENT DISCONNECTED',
        p2pRematchWaiting: 'WAITING REMATCH VOTE (1/2)',
        p2pRematchReady: 'OPPONENT READY FOR REMATCH!',
        accoladesTitle: 'MATCH ACCOLADES'
    }
};

const MODE_LABELS_EN = {
    AI: 'VS AI',
    PVP: '2P COUCH',
    ARCADE: 'ARCADE CUP',
    SURVIVAL: 'SURVIVAL',
    TRIALS: 'TRIALS',
    TRAINING: 'RANGE',
    DAILY: 'DAILY RUN',
    BOSS_RUSH: 'BOSS RUSH',
    P2P: 'ONLINE 1v1'
};

const RULE_LABELS_EN = {
    CARDS: 'CARD DUEL',
    CLASSIC: 'CLASSIC'
};

const AI_LABELS_EN = {
    ROOKIE: 'ROOKIE',
    SMART: 'VETERAN',
    GOD: 'LEGEND'
};

const AI_TITLES = {
    tr: { ROOKIE: 'ÇAYLAK AI', SMART: 'USTA AI', GOD: 'EFSANE AI', BOSS: 'OMEGA AEGIS' },
    en: { ROOKIE: 'ROOKIE AI', SMART: 'VETERAN AI', GOD: 'LEGEND AI', BOSS: 'OMEGA AEGIS' }
};

const MUTATOR_EN = {
    NONE: { label: 'NORMAL', desc: 'Standard competitive rules.' },
    LOW_GRAV: { label: 'LOW-G', desc: 'All guns float slower, extending aerial duels.' },
    ONE_CHAMBER: { label: 'ONE CHAMBER', desc: 'Single bullet capacity with ultra-fast reload.' },
    CHAOS_BOUNCE: { label: 'CHAOS BOUNCE', desc: 'Every projectile gains +2 extra wall ricochets.' },
    FAST_SUDDEN: { label: 'FAST WALLS', desc: 'Arena walls begin closing at 10 seconds.' },
    CHAOS_ROULETTE: { label: 'ROULETTE', desc: 'Random arena mutator triggers every new round.' }
};

const ARENA_EN = {
    CYBER: { label: 'CYBER', desc: 'Open high-speed neon dueling floor.' },
    FOUNDRY: { label: 'FOUNDRY', desc: 'Central steel bumper block for bank shots.' },
    ORBITAL: { label: 'ORBITAL', desc: 'Low orbital gravity and twin steel bumpers.' },
    CANYON: { label: 'CANYON', desc: 'Breakable wooden cover crates down center.' },
    REACTOR: { label: 'REACTOR', desc: 'Moving center piston & explosive TNT barrels.' },
    PORTAL_LAB: { label: 'PORTALS', desc: 'Bidirectional warpgates teleporting projectiles.' },
    SLIPSTREAM: { label: 'TURBINE', desc: 'Horizontal sweeping alloy baffle & dual thermal updrafts.' }
};

const WEAPON_TIPS_EN = {
    PISTOL: 'Balanced velocity, crisp reload, steady control.',
    SHOTGUN: '4-pellet spread burst with heavy recoil punch.',
    RAILGUN: 'Fixed sight beam, crate-piercing & parry crusher.',
    SMG: 'Rapid-fire suppression and agile airborne drift.',
    MAGNUM: 'Lethal high-speed slug with 2 guaranteed ricochets.',
    ROCKET: 'Wide AoE shockwave blast and heavy knockback.',
    BURST: '3-round disciplined burst keeping barrel lock.',
    SHOCK: 'Bouncing EMP orb disrupting enemy rounds.'
};

const WEAPON_HUD_NAMES_EN = {
    PISTOL: 'VIPER .45',
    SHOTGUN: 'HELLFIRE SHOTGUN',
    RAILGUN: 'VOLT-X RAILGUN',
    SMG: 'VECTOR SMG',
    MAGNUM: 'RICOCHET MAGNUM',
    ROCKET: 'HYDRA ROCKET',
    BURST: 'APEX BURST',
    SHOCK: 'TESLA SHOCK'
};

const WEAPON_MODE_LABELS_EN = {
    DYNAMIC: 'DYNAMIC',
    MIRROR: 'MIRROR',
    LADDER: 'GUN LADDER',
    PISTOL: 'VIPER .45',
    SHOTGUN: 'HELLFIRE',
    RAILGUN: 'RAILGUN',
    SMG: 'VECTOR SMG',
    MAGNUM: 'MAGNUM',
    ROCKET: 'HYDRA ROCKET',
    BURST: 'APEX BURST',
    SHOCK: 'TESLA SHOCK'
};

const CARDS_EN = {
    RICOCHET_PLUS: { name: 'Ricochet Master', badge: 'BOUNCE +1', desc: 'Bullets ricochet +1 extra time and accelerate on bounce.' },
    SPLIT_BARREL: { name: 'Twin Barrel', badge: 'BULLET +1', desc: 'Fires +1 additional projectile per trigger pull.' },
    TURBO_CHAMBER: { name: 'Turbo Chamber', badge: 'RELOAD -25%', desc: '25% faster reload speed and quicker trigger cycling.' },
    HEAVY_CALIBER: { name: 'Heavy Caliber', badge: 'CRUSH PARRY', desc: 'Enlarged shells crush light enemy bullets cleanly.' },
    AEGIS_CORE: { name: 'Aegis Core', badge: 'START SHIELD', desc: 'Begin every round shielded from one lethal hit.' },
    FEATHER_FRAME: { name: 'Feather Frame', badge: 'LOW GRAVITY', desc: '24% lighter chassis for extended aerial maneuvering.' },
    OPTIC_LOCK: { name: 'Tactical Laser', badge: 'PERMA LASER', desc: 'Permanent full-length ricochet laser sightline.' },
    DRUM_MAG: { name: 'Drum Magazine', badge: 'AMMO +3', desc: '+3 extra magazine capacity before needing reload.' },
    SHIELD_PIERCE: { name: 'Kinetic Core', badge: 'SHIELD PIERCE', desc: 'Shatter shields AND pass through crates faster.' },
    BLAST_CORE: { name: 'Blast Core', badge: 'MINI BLAST', desc: 'Adds 48px explosive splash wave to every impact.' },
    THRUST_RECOIL: { name: 'Vector Thrusters', badge: 'CRISP RECOIL', desc: '+18% stronger recoil thrust and faster spin.' },
    FAST_HANDS: { name: 'Master Reflex', badge: '45% RELOAD', desc: 'Fast Reload window triggers earlier at 45% progress.' },
    HOMING_ARC: { name: 'Smart Homing', badge: 'HOMING', desc: 'Projectiles gently curve toward enemy position mid-flight.' },
    VAMPIRIC_SHIELD: { name: 'Vampiric Shield', badge: 'PARRY=SHIELD', desc: 'Recharges your energy shield on bullet parry or shatter.' },
    REVERSAL_ROUND: { name: 'Boomerang Case', badge: 'REVERSAL', desc: 'Missed rounds reverse mid-air for a second ambush pass.' },
    GROWTH_SHOT: { name: 'Momentum Core', badge: 'GROWTH', desc: 'Bullets expand in size and speed as distance travels.' }
};

const SYNERGY_EN = {
    SYN_PINBALL: { name: 'Chaos Pinball', badge: 'SYNERGY: PINBALL', desc: '+1 extra ricochet and bounce shockwaves.' },
    SYN_CARPET_BOMB: { name: 'Carpet Bomb', badge: 'SYNERGY: CARPET BOMB', desc: 'Explosion splash radius grows by +18px.' },
    SYN_IMMORTAL_DUELIST: { name: 'Immortal Duelist', badge: 'SYNERGY: IMMORTAL', desc: 'Fast Reload grants 1.5s Overcharge rapid fire.' },
    SYN_SURGEON_BEAM: { name: 'Surgeon Laser', badge: 'SYNERGY: SURGEON', desc: 'All projectiles gain +15% muzzle velocity.' }
};

const ARCADE_STAGES_EN = {
    1: { title: 'STAGE 1 • STREET ROOKIE', enemyName: 'ROOKIE BOT' },
    2: { title: 'STAGE 2 • CANYON MARKSMAN', enemyName: 'CANYON HUNTER' },
    3: { title: 'STAGE 3 • FOUNDRY TANK', enemyName: 'IRON HYDRA' },
    4: { title: 'STAGE 4 • ORBITAL ASSASSIN', enemyName: 'VOLT PHANTOM' },
    5: { title: 'FINAL BOSS • OMEGA AEGIS', enemyName: 'OMEGA AEGIS' }
};

const ACCOLADE_LABELS = {
    tr: {
        FLAWLESS: { title: 'KUSURSUZ SET', badge: 'KUSURSUZ' },
        PARRY_MASTER: { title: 'PARRY USTASI', badge: 'ÇARPIŞMA LİDERİ' },
        RICOCHET_ACE: { title: 'AÇI MÜHENDİSİ', badge: 'SEKMELİ AVCI' },
        SPEED_RELOADER: { title: 'ÇELİK REFLEKS', badge: 'HIZLI DOLUM' },
        CHAIN_BLASTER: { title: 'BOMBA UZMANI', badge: 'VARİL ZİNCİRİ' },
        SUPPLY_HUNTER: { title: 'İKMAL AVCISI', badge: 'LOJİSTİK LİDER' },
        TRIGGER_HAPPY: { title: 'SERİ TETİK', badge: 'BASKI ATEŞİ' }
    },
    en: {
        FLAWLESS: { title: 'FLAWLESS SET', badge: 'UNTOUCHABLE' },
        PARRY_MASTER: { title: 'PARRY MASTER', badge: 'CLASH KING' },
        RICOCHET_ACE: { title: 'ANGLE ENGINEER', badge: 'BANK-SHOT ACE' },
        SPEED_RELOADER: { title: 'IRON REFLEX', badge: 'FAST RELOAD PRO' },
        CHAIN_BLASTER: { title: 'DEMOLITIONIST', badge: 'CHAIN BLAST' },
        SUPPLY_HUNTER: { title: 'CRATE CHASER', badge: 'SUPPLY HUNTER' },
        TRIGGER_HAPPY: { title: 'HEAVY TRIGGER', badge: 'SUPPRESSOR' }
    }
};

const ACHIEVEMENTS_EN = {
    FIRST_WIN: { title: 'First Victory', desc: 'Win any solo duel match.' },
    PARRY_DUELIST: { title: 'Iron Nerves', desc: 'Trigger 3 or more mid-air bullet parries in one match.' },
    RICOCHET_KILL: { title: 'Angle Master', desc: 'Score a point with a wall/bumper ricochet shot.' },
    CARD_TACTICIAN: { title: 'Card Tactician', desc: 'Win a full match under Card Duel rules.' },
    HEAVY_ARSENAL: { title: 'Heavy Artillery', desc: 'Win a round with Rocket, Burst, or Tesla Shock.' },
    FLAWLESS_WIN: { title: 'Untouchable', desc: 'Win a match (3+ score) without conceding a point.' },
    STREAK_FIVE: { title: 'Unstoppable', desc: 'Achieve a 5-win streak against AI.' },
    ARCADE_CHAMP: { title: 'Arena Legend', desc: 'Defeat Omega Aegis in the 5-stage Arcade Cup.' },
    SURVIVAL_5: { title: 'Wave Breaker', desc: 'Reach at least Wave 5 in Survival mode.' },
    CARD_SYNERGY: { title: 'Synergy Savant', desc: 'Collect at least 3 Overdrive cards in a single match.' },
    BARREL_CHAIN: { title: 'Barrel Spark', desc: 'Eliminate an opponent with an explosive Reactor barrel.' },
    TRIALS_MASTER: { title: 'Trial Champion', desc: 'Complete all 8 tactical Trial stages.' },
    DAILY_CHAMP: { title: 'Daily Conqueror', desc: 'Finish the 3-stage seeded Daily Run.' },
    BOSS_RUSHER: { title: 'Boss Hunter', desc: 'Clear the 3-stage Boss Rush gauntlet.' }
};

const THEMES_EN = {
    CLASSIC: { name: 'Tactical Neon', desc: 'High-contrast classic cyan & crimson tracers.', unlockHint: 'Unlocked by default' },
    CRYSTAL: { name: 'Subzero Crystal', desc: 'Ice aqua and bright coral plasma trails.', unlockHint: 'Unlocked by default' },
    GOLD_OVERDRIVE: { name: 'Champion Gold', desc: 'Golden champion shells and solar plasma.', unlockHint: 'Lock: Unlock First Victory' },
    PLASMA_VOID: { name: 'Void Plasma', desc: 'Violet-electric storm energy tracers.', unlockHint: 'Lock: Unlock Card Tactician' },
    APEX_CROWN: { name: 'Omega Crown', desc: 'Emerald-gold aura reserved for Arcade champions.', unlockHint: 'Lock: Win Arcade Cup' },
    PRISM_NEXUS: { name: 'Prism Dawn', desc: 'Sapphire-rose prism spectrum for Trial Masters.', unlockHint: 'Lock: Unlock Trial Champion' }
};

const TRIALS_EN = {
    1: { title: 'TRIAL 1 • QUICK REFLEX', desc: 'Use Fast Reload (62%+) and clean shots to beat Rookie AI.' },
    2: { title: 'TRIAL 2 • ANGLE ENGINEER', desc: 'Only RICOCHET shots off walls or steel count for points!' },
    3: { title: 'TRIAL 3 • BLAST CHAIN', desc: 'Use explosive Reactor TNT barrels and rockets.' },
    4: { title: 'TRIAL 4 • PORTAL ASSASSIN', desc: 'Fire across dimension portals to bypass enemy cover.' },
    5: { title: 'TRIAL 5 • ONE BULLET DISCIPLINE', desc: 'Master single-shot reloading in the Canyon duel.' },
    6: { title: 'TRIAL 6 • ORBITAL SHOCKWAVE', desc: 'Break bullet storms with Tesla orbs under low gravity.' },
    7: { title: 'TRIAL 7 • CHAOS PISTON', desc: 'Outmaneuver Legend AI with 3-round Burst on Reactor.' },
    8: { title: 'TRIAL 8 • OMEGA GAUNTLET', desc: 'Face Omega Aegis under closing walls in Portal Lab.' }
};

export function uiStr(key, lang = 'tr') {
    const table = UI_STRINGS[lang] || UI_STRINGS.tr;
    return table[key] !== undefined ? table[key] : (UI_STRINGS.tr[key] ?? key);
}

export function getAiDifficultyTitle(difficultyKey, lang = 'tr') {
    const map = AI_TITLES[lang] || AI_TITLES.tr;
    return map[difficultyKey] || map.SMART;
}

export function localizeCard(card, lang = 'tr') {
    if (!card || lang !== 'en') return card;
    const tr = CARDS_EN[card.id];
    return tr ? { ...card, ...tr } : card;
}

export function localizeSynergy(syn, lang = 'tr') {
    if (!syn || lang !== 'en') return syn;
    const tr = SYNERGY_EN[syn.id];
    return tr ? { ...syn, ...tr } : syn;
}

export function localizeAchievement(ach, lang = 'tr') {
    if (!ach || lang !== 'en') return ach;
    const tr = ACHIEVEMENTS_EN[ach.id];
    return tr ? { ...ach, ...tr } : ach;
}

export function localizeTheme(theme, lang = 'tr') {
    if (!theme || lang !== 'en') return theme;
    const tr = THEMES_EN[theme.id];
    return tr ? { ...theme, ...tr } : theme;
}

export function localizeTrial(stage, lang = 'tr') {
    if (!stage || lang !== 'en') return stage;
    const tr = TRIALS_EN[stage.trial];
    return tr ? { ...stage, ...tr } : stage;
}

export function localizeWeaponTip(weaponKey, defaultTip, lang = 'tr') {
    if (lang === 'en' && WEAPON_TIPS_EN[weaponKey]) return WEAPON_TIPS_EN[weaponKey];
    return defaultTip;
}

export function localizeArena(arenaObj, lang = 'tr') {
    if (!arenaObj || lang !== 'en') return arenaObj;
    const tr = ARENA_EN[arenaObj.id];
    return tr ? { ...arenaObj, ...tr } : arenaObj;
}

export function localizeMutator(mutObj, lang = 'tr') {
    if (!mutObj || lang !== 'en') return mutObj;
    const tr = MUTATOR_EN[mutObj.id];
    return tr ? { ...mutObj, ...tr } : mutObj;
}

export function localizeModeButton(val, trText, lang = 'tr') {
    return (lang === 'en' && MODE_LABELS_EN[val]) ? MODE_LABELS_EN[val] : trText;
}

export function localizeRuleButton(val, trText, lang = 'tr') {
    return (lang === 'en' && RULE_LABELS_EN[val]) ? RULE_LABELS_EN[val] : trText;
}

export function localizeAiButton(val, trText, lang = 'tr') {
    return (lang === 'en' && AI_LABELS_EN[val]) ? AI_LABELS_EN[val] : trText;
}

export function localizeWeaponButton(val, trText, lang = 'tr') {
    return (lang === 'en' && WEAPON_MODE_LABELS_EN[val]) ? WEAPON_MODE_LABELS_EN[val] : trText;
}

export function localizeWeaponName(weaponObj, lang = 'tr') {
    if (!weaponObj || lang !== 'en') return weaponObj?.name || '';
    return WEAPON_HUD_NAMES_EN[weaponObj.id] || weaponObj.name;
}

export function localizeArcadeStage(stage, lang = 'tr') {
    if (!stage || lang !== 'en') return stage;
    const tr = ARCADE_STAGES_EN[stage.stage];
    return tr ? { ...stage, ...tr } : stage;
}

export function localizeAccolade(id, lang = 'tr') {
    const map = ACCOLADE_LABELS[lang === 'en' ? 'en' : 'tr'];
    return map[id] || { title: id, badge: id };
}

export function localizePresetName(id, lang = 'tr') {
    const names = {
        DEFAULT: lang === 'en' ? 'CLASSIC (SPACE / ↑)' : 'KLASİK (SPACE / ↑)',
        WIDE_AL: lang === 'en' ? 'ANTI-GHOST (A / L)' : 'ÇAKIŞMASIZ (A / L)',
        LAPTOP_EO: lang === 'en' ? 'LAPTOP (E / O)' : 'DİZÜSTÜ (E / O)',
        WIDE_QP: lang === 'en' ? 'WIDE (Q / P)' : 'GENİŞ (Q / P)'
    };
    return names[id] || id;
}
