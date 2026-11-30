export const SUPPORTED_LANGS = ['tr', 'en'];

const UI_STRINGS = {
    tr: {
        appSubtitle: 'RECOIL OVERDRIVE • TAKTİK DÜELLO',
        tabMatch: 'MAÇ & SİLAHLAR',
        tabWorkshop: 'ATÖLYE & BAŞARIM',
        sectionMode: 'Oyun Modu',
        sectionRule: 'Raund Kuralı',
        sectionPresets: 'Hızlı Parti Önayarları',
        sectionTrials: 'Taktik Görev Seçimi (12 Aşama)',
        sectionDaily: 'Günlük Tohumlu Mücadele (3 Aşama)',
        sectionBossRush: 'Boss Rush Turnuvası (5 Özel Boss)',
        sectionP2p: 'Online 1v1 Oda (Sunucusuz P2P / Aynı Tarayıcı Sekmesi)',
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
        sectionWeapons: 'Silah Kuralları (12 Silah)',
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
        codexTitle: 'Silah Ansiklopedisi (12 Silah) & 21 Sinerji',
        achievementsTitle: 'Kariyer Başarımları (20 Başarım)',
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
        p1FireLabel: 'P1 Ateş / Basılı Tut: Odak',
        p2FireLabel: 'P2 Ateş / Basılı Tut: Odak',
        menuKeyLabel: 'Menü',
        onboardTapPrompt: 'ADIM 1/2: Zıplamak & Ateş etmek için DOKUN veya SPACE',
        onboardHoldPrompt: 'ADIM 2/2: Havada fren & Focus için BASILI TUT (0.42sn)',
        onboardDoneLabel: 'ANLADIM [×]',
        quickStartDuel: 'HIZLI DÜELLO',
        quickStart2P: '2P AYNI EKRAN',
        quickStartArcade: 'ARCADE KUPA',
        quickStartTraining: 'POLİGON',
        sectionQuickLaunch: 'Tek Tıkla Başlat',
        customRulesTitle: 'Maç Kuralları & Arena',
        summaryLockedTag: 'Aşamaya Göre Sabit',
        ptsWord: 'PUAN',
        wavesWord: 'SONSUZ DALGA',
        p2pCopyLinkBtn: 'LİNKİ KOPYALA',
        p2pLinkCopied: 'Oda linki kopyalandı!',
        trainingTelemetryIdle: 'SON ATIŞ: -- • İSABET: 0/0',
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
        ammoPrefix: 'MERMİ:',
        reloadingLabel: 'DOLDURULUYOR...',
        buffShield: 'KALKAN',
        buffLaser: 'LAZER NİŞAN',
        buffOvercharge: 'SERİ ATEŞ',
        buffGiant: 'DEV MERMİ',
        buffSpeed: '+HIZ',
        buffSlow: 'YAVAŞLADI',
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
        p2SplitTouchSub: 'Sağ ekrana dokun / Enter / ↑',
        replayBanner: '● SON VURUŞ TEKRARI • ATLAMAK İÇİN TIKLA',
        fastReloadHint: 'HIZLI DOLUM [ATEŞ]',
        sectionKeyPreset: '2P Klavye & Anti-Ghosting Düzeni',
        keyTestIdle: '2P Tuş Testi: İki oyuncu tuşuna aynı anda bas (Ör: A + L veya Space + ↑)',
        keyTestOne: 'Tek taraf algılandı — ikinci oyuncu da bassın',
        keyTestBothOk: 'Eşzamanlı 2P Algılandı • Çakışma Yok!',
        draftRerollBtn: 'YENİLE [R]',
        draftWaitingOpponent: 'RAKİP KART SEÇİYOR...',
        btnRandomRematch: 'RASTGELE ARENA',
        sessionSetPrefix: 'OTURUM SETİ',
        suddenDeathActive: 'DUVARLAR KAPANIYOR',
        p2pDisconnectedBanner: 'RAKİP BAĞLANTISI KOPTU',
        p2pRematchWaiting: 'RÖVANŞ ONAYI BEKLENİYOR (1/2)',
        p2pRematchReady: 'KARŞI OYUNCU RÖVANŞA HAZIR!',
        accoladesTitle: 'MAÇ ÜNVANLARI',
        gfxTitle: 'Görsel Motor • WebGL2 Shader & Işıklandırma',
        gfxDesc: 'Dinamik GPU nokta ışıklandırma, şok dalgası kırılması, neon bloom ve CRT modu.',
        gfxUltra: 'ULTRA GPU',
        gfxCrt: 'ARCADE CRT',
        gfxClean: 'TEMİZ 2D',
        sectionTournament: 'Yerel Koltuk Turnuvası (4 / 8 Oyuncu Eleme)',
        tournamentPlayersLabel: 'Oyuncu İsimleri (Virgülle Ayırın):',
        tournamentPlayersPlaceholder: 'Ali, Veli, Ayşe, Zeynep...',
        tournamentWord: 'TURNUVA',
        btnCopyRuleLink: 'MEYDAN OKUMA LİNKİ',
        ruleLinkCopied: 'Kural + Tohum (Seed) linki kopyalandı!',
        p2pCopyOfferLinkBtn: 'TEKLİF LİNKİ KOPYALA',
        p2pOfferLinkCopied: 'Teklif linki kopyalandı! Karşı tarafa gönder.',
        btnExportKillcam: 'KLİP İNDİR (.WEBM)',
        killcamExporting: 'KLİP KAYDEDİLİYOR...',
        killcamSavedWebm: 'Killcam videosu (.webm) indirildi!',
        killcamSavedJsonFallback: 'Video codec yok: Tekrar verisi (.json) indirildi.',
        killcamNoData: 'İndirilecek son vuruş karesi bulunamadı.',
        tournamentChampionBadge: 'TURNUVA ŞAMPİYONU',
        tournamentNextMatchBtn: 'SIRADAKİ TURNUVA MAÇI',
        codexPracticeBtn: 'Poligon',
        codexRateUnit: 'atış/sn',
        trainingSpawnCrate: '+ KUTU',
        trainingMutatorLabel: 'Mutatör',
        arcadePreviewTitle: 'Arcade Kupa Rotası (5 Aşama)',
        reloadingPctFmt: 'DOLDURULUYOR',
        tournamentNewBtn: 'YENİ TURNUVA',
        reticleSectionLabel: 'Nişangah Stili (Başarım Ödülü)',
        statFastReloadsLabel: 'Hızlı Dolum',
        statStyleKillsLabel: 'Sekme & Hava İmhası',
        trainingDummyDodge: 'BOT: KAÇIN',
        trainingDummyShieldOn: 'KALKAN: AÇIK',
        trainingDummyShieldOff: 'KALKAN: KAPALI',
        menuDirtyResumeNote: 'Değişiklikler sonraki maçta geçerli olacak',
        synFormulaOwn: 'Sende',
        synFormulaPick: 'Bu Kart',
        synPreviewLabel: 'Önizle',
        synPreviewHint: 'Canlı mini arena önizlemesi için herhangi bir kart veya sinerjinin üzerine gel / dokun',
        overflowCardsTitle: 'TÜM AKTİF KARTLAR',
        overflowCardsDesc: 'Bu düelloda aktif olan kart güçlendirmeleri:',
        trainingToggleOpen: 'POLİGON ARACI ▲',
        trainingToggleClosed: 'POLİGON ARACI ▼',
        hostPausedBanner: 'EV SAHİBİ MENÜDE (DURAKLATILDI)',
        trainingContinuousOn: 'KESİNTİSİZ: AÇIK',
        trainingContinuousOff: 'KESİNTİSİZ: KAPALI',
        workshopNavProgress: 'Kariyer & Ödüller',
        workshopNavCosmetics: 'Temalar & Nişangah',
        workshopNavCodex: 'Silahlar & Sinerjiler',
        careerKillsLabel: 'Toplam İmha',
        careerShotsLabel: 'Toplam Atış',
        careerStyleLabel: 'Sekme / Hava İmhası',
        careerReloadsLabel: 'Hızlı Dolum',
        trialsProgressLabel: 'Tamamlanan Görev',
        liveStageBadge: '● CANLI ARENA ÖNİZLEME',
        staticStageBadge: '◆ SABİT ARENA ÖNİZLEME',
        p2WeaponLabel: 'P2 / Rakip Silahı',
        p2WeaponSame: 'AYNI SİLAH (EŞİT)',
        customLabSummary: 'Özel Kural Laboratuvarı (Fizik & Kalkan)',
        customLabActiveWord: 'AKTİF',
        customLabReset: 'VARSAYILANA SIFIRLA',
        customGravLabel: 'Yerçekimi:',
        customSpeedLabel: 'Mermi Hızı:',
        customBounceLabel: 'Ekstra Sekme:',
        customShieldLabel: 'Başlangıç Kalkanı:',
        p2pQrBtn: 'QR DAVET',
        p2pQrTooLong: 'Bağlantı QR kapasitesini aşıyor; Link Kopyala kullanın.',
        p2pQrFileNote: 'Yerel dosya modu — QR yalnızca oda/kural kodunu içerir.',
        qrAriaLabel: 'QR Oda Daveti',
        btnDownloadShareCard: 'ZAFER KARTI (.PNG)',
        shareCardSaved: 'Zafer kartı (.png) indirildi!',
        shareCardFailed: 'Zafer kartı oluşturulamadı.',
        timelineTitle: 'RAUND ZAMAN ÇİZELGESİ',
        masteryTitle: 'SİLAH USTALIĞI İLERLEMESİ',
        counterCardBadge: '⚔ KARŞI KART',
        comebackCallout: 'GERİ DÖNÜŞ!',
        clutchCallout: 'KRİTİK KURTARIŞ!',
        arenaSurgeCallout: 'ARENA DALGASI!',
        careerRankLabel: 'PİLOT RÜTBESİ',
        matchHistoryTitle: 'Son Maç Geçmişi (12 Maç)',
        matchHistoryEmpty: 'Henüz kayıtlı maç yok. Bir düello tamamla; tohumunu tekrar oyna veya PNG kartını indir!',
        replaySeedBtn: 'TOHUMLA OYNA',
        exportCardMiniBtn: 'PNG KART',
        touchFocusLabel: 'ODAK',
        touchFocusReadyLabel: 'ODAK!',
        surgeHudCountdown: 'DALGA',
        surgeHudActive: '⚡ ARENA DALGASI',
        chronoSurgeCallout: 'KRONO AŞIRI HIZ!',
        rankUpHeadline: 'RÜTBE TERFİSİ!',
        pilotTitleSectionLabel: 'Pilot Çağrı Kodu / Ünvan (Başarım & Rütbe Ödülü)',
        analyticsTitleLabel: 'Savaş Analitiği & Silah Hakimiyeti',
        analyticsEmptyWeapons: 'Henüz silah imhası yok — ilk tek kişilik zaferinle grafik açılır!',
        analyticsFormLabel: 'Son 12 Maç Formu',
        analyticsDailyMedalLabel: 'Günlük Madalya',
        tournamentFormatSolo: 'SOLO KUPA (BOTLU)',
        tournamentFormatCouch: '2P KOLTUK',
        tournamentFormatMixed: 'KARMA (BOT DOLDUR)',
        tournamentCpuSimTag: 'BOT MAÇI SİMÜLE EDİLDİ',
        dailyMedalGold: 'ALTIN MADALYA',
        dailyMedalSilver: 'GÜMÜŞ MADALYA',
        dailyMedalBronze: 'BRONZ MADALYA',
        dailyCalendarTitle: 'Son 7 Günlük Seri Takvimi',
        bossHeatSectionLabel: 'Aşırı Yük Isısı (İsteğe Bağlı Zorluk)',
        playOfMatchBtn: 'MAÇIN HAREKETİ',
        lastKillBtn: 'SON VURUŞ',
        playOfMatchBanner: '★ MAÇIN HAREKETİ',
        analyticsArenaLabel: 'Arena Performansı (Son 12)',
        mirrorSurgeCallout: 'AYNA REZONANSI!',
        phaseDodgeCallout: 'FAZ KAYMASI!',
        chronoPulseCallout: 'ZAMAN DURAKLAMASI!'
    },
    en: {
        appSubtitle: 'RECOIL OVERDRIVE • TACTICAL DUEL',
        tabMatch: 'MATCH & WEAPONS',
        tabWorkshop: 'WORKSHOP & STATS',
        sectionMode: 'Game Mode',
        sectionRule: 'Round Rule',
        sectionPresets: 'Quick Party Presets',
        sectionTrials: 'Tactical Trials (12 Stages)',
        sectionDaily: 'Daily Seeded Run (3 Stages)',
        sectionBossRush: 'Boss Rush Gauntlet (5 Bosses)',
        sectionP2p: 'Online 1v1 Room (Serverless P2P / Browser Tabs)',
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
        sectionWeapons: 'Weapon Rules (12 Weapons)',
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
        codexTitle: 'Weapon Codex (12 Weapons) & 21 Synergies',
        achievementsTitle: 'Career Achievements (20 Total)',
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
        p1FireLabel: 'P1 Fire / Hold: Focus',
        p2FireLabel: 'P2 Fire / Hold: Focus',
        menuKeyLabel: 'Menu',
        onboardTapPrompt: 'STEP 1/2: TAP or press SPACE to Shoot & Recoil-Jump',
        onboardHoldPrompt: 'STEP 2/2: HOLD (0.42s) to Air-Brake & Focus Aim',
        onboardDoneLabel: 'GOT IT [×]',
        quickStartDuel: 'QUICK DUEL',
        quickStart2P: '2P COUCH',
        quickStartArcade: 'ARCADE CUP',
        quickStartTraining: 'RANGE',
        sectionQuickLaunch: 'One-Tap Launch',
        customRulesTitle: 'Match Rules & Arena',
        summaryLockedTag: 'Stage-Locked',
        ptsWord: 'PTS',
        wavesWord: 'ENDLESS WAVES',
        p2pCopyLinkBtn: 'COPY LINK',
        p2pLinkCopied: 'Room invite link copied!',
        trainingTelemetryIdle: 'LAST SHOT: -- • HITS: 0/0',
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
        ammoPrefix: 'AMMO:',
        reloadingLabel: 'RELOADING...',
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
        p2SplitTouchSub: 'Tap right half / Enter / ↑',
        replayBanner: '● KILLCAM REPLAY • CLICK OR PRESS KEY TO SKIP',
        fastReloadHint: 'FAST RELOAD [FIRE]',
        sectionKeyPreset: '2P Keyboard & Anti-Ghosting Preset',
        keyTestIdle: '2P Key Test: Press both fire keys simultaneously (e.g. A + L or Space + ↑)',
        keyTestOne: 'One side detected — press opponent key too',
        keyTestBothOk: 'Simultaneous 2P Confirmed • Zero Ghosting!',
        draftRerollBtn: 'REROLL [R]',
        draftWaitingOpponent: 'OPPONENT PICKING CARD...',
        btnRandomRematch: 'RANDOM ARENA',
        sessionSetPrefix: 'SESSION SET',
        suddenDeathActive: 'WALLS CLOSING',
        p2pDisconnectedBanner: 'OPPONENT DISCONNECTED',
        p2pRematchWaiting: 'WAITING REMATCH VOTE (1/2)',
        p2pRematchReady: 'OPPONENT READY FOR REMATCH!',
        accoladesTitle: 'MATCH ACCOLADES',
        gfxTitle: 'Visual Engine • WebGL2 Shader & Lighting',
        gfxDesc: 'Dynamic GPU point lights, shockwave refraction, neon bloom, and CRT scanlines.',
        gfxUltra: 'ULTRA GPU',
        gfxCrt: 'ARCADE CRT',
        gfxClean: 'CLEAN 2D',
        sectionTournament: 'Local Couch Tournament (4 / 8 Player Bracket)',
        tournamentPlayersLabel: 'Player Names (Comma-Separated):',
        tournamentPlayersPlaceholder: 'Alex, Maya, Sam, Kai...',
        tournamentWord: 'TOURNAMENT',
        btnCopyRuleLink: 'COPY CHALLENGE LINK',
        ruleLinkCopied: 'Challenge rule + seed URL copied!',
        p2pCopyOfferLinkBtn: 'COPY OFFER LINK',
        p2pOfferLinkCopied: 'Invite link copied! Send it to Guest.',
        btnExportKillcam: 'EXPORT CLIP (.WEBM)',
        killcamExporting: 'RECORDING CLIP...',
        killcamSavedWebm: 'Killcam video (.webm) downloaded!',
        killcamSavedJsonFallback: 'Video codec unavailable: Replay data (.json) saved.',
        killcamNoData: 'No killcam frames recorded yet.',
        tournamentChampionBadge: 'TOURNAMENT CHAMPION',
        tournamentNextMatchBtn: 'NEXT TOURNAMENT MATCH',
        codexPracticeBtn: 'Range',
        codexRateUnit: 'shots/s',
        trainingSpawnCrate: '+ CRATE',
        trainingMutatorLabel: 'Mutator',
        arcadePreviewTitle: 'Arcade Cup Route (5 Stages)',
        reloadingPctFmt: 'RELOADING',
        tournamentNewBtn: 'NEW TOURNAMENT',
        reticleSectionLabel: 'Crosshair Style (Unlock Reward)',
        statFastReloadsLabel: 'Fast Reloads',
        statStyleKillsLabel: 'Ricochet & Air KO',
        trainingDummyDodge: 'BOT: EVADE',
        trainingDummyShieldOn: 'SHIELD: ON',
        trainingDummyShieldOff: 'SHIELD: OFF',
        menuDirtyResumeNote: 'Changes will apply next match',
        synFormulaOwn: 'Owned',
        synFormulaPick: 'This Card',
        synPreviewLabel: 'Preview',
        synPreviewHint: 'Hover or tap any card or synergy for a live arena preview',
        overflowCardsTitle: 'ALL EQUIPPED CARDS',
        overflowCardsDesc: 'Card upgrades active in this duel:',
        trainingToggleOpen: 'RANGE TOOLS ▲',
        trainingToggleClosed: 'RANGE TOOLS ▼',
        hostPausedBanner: 'HOST IN MENU (PAUSED)',
        trainingContinuousOn: 'DRILL: NONSTOP',
        trainingContinuousOff: 'DRILL: RESET',
        workshopNavProgress: 'Career & Badges',
        workshopNavCosmetics: 'Themes & Reticles',
        workshopNavCodex: 'Weapons & Synergies',
        careerKillsLabel: 'Lifetime KOs',
        careerShotsLabel: 'Total Shots',
        careerStyleLabel: 'Ricochet / Air KOs',
        careerReloadsLabel: 'Fast Reloads',
        trialsProgressLabel: 'Trials Cleared',
        liveStageBadge: '● LIVE ARENA PREVIEW',
        staticStageBadge: '◆ STATIC ARENA PREVIEW',
        p2WeaponLabel: 'P2 / Rival Weapon',
        p2WeaponSame: 'SAME WEAPON (MIRROR)',
        customLabSummary: 'Custom Match Lab (Physics & Shield)',
        customLabActiveWord: 'ACTIVE',
        customLabReset: 'RESET DEFAULTS',
        customGravLabel: 'Gravity:',
        customSpeedLabel: 'Bullet Speed:',
        customBounceLabel: 'Extra Bounces:',
        customShieldLabel: 'Start Shield:',
        p2pQrBtn: 'SHOW QR',
        p2pQrTooLong: 'Invite link exceeds QR size; use Copy Link instead.',
        p2pQrFileNote: 'Local file mode — QR encodes room & rules hash.',
        qrAriaLabel: 'QR Room Invite',
        btnDownloadShareCard: 'SHARE CARD (.PNG)',
        shareCardSaved: 'Victory card (.png) downloaded!',
        shareCardFailed: 'Could not render victory card.',
        timelineTitle: 'ROUND TIMELINE',
        masteryTitle: 'WEAPON MASTERY PROGRESS',
        counterCardBadge: '⚔ COUNTER PICK',
        comebackCallout: 'COMEBACK!',
        clutchCallout: 'CLUTCH SAVE!',
        arenaSurgeCallout: 'ARENA SURGE!',
        careerRankLabel: 'PILOT RANK',
        matchHistoryTitle: 'Recent Match Dossier (Last 12)',
        matchHistoryEmpty: 'No recorded matches yet. Finish a duel to replay its seed or export a PNG Victory Card!',
        replaySeedBtn: 'REPLAY SEED',
        exportCardMiniBtn: 'PNG CARD',
        touchFocusLabel: 'FOCUS',
        touchFocusReadyLabel: 'FOCUS!',
        surgeHudCountdown: 'SURGE',
        surgeHudActive: '⚡ ARENA SURGE',
        chronoSurgeCallout: 'CHRONO OVERCLOCK!',
        rankUpHeadline: 'RANK PROMOTION!',
        pilotTitleSectionLabel: 'Pilot Callsign / Title (Achievement & Rank Reward)',
        analyticsTitleLabel: 'Combat Analytics & Weapon Mastery',
        analyticsEmptyWeapons: 'No solo weapon KOs yet — score kills to unlock charts!',
        analyticsFormLabel: 'Last 12 Match Form',
        analyticsDailyMedalLabel: 'Daily Medal',
        tournamentFormatSolo: 'SOLO CUP (BOTS)',
        tournamentFormatCouch: '2P COUCH',
        tournamentFormatMixed: 'MIXED (BOT FILL)',
        tournamentCpuSimTag: 'CPU MATCH SIMULATED',
        dailyMedalGold: 'GOLD MEDAL',
        dailyMedalSilver: 'SILVER MEDAL',
        dailyMedalBronze: 'BRONZE MEDAL',
        dailyCalendarTitle: '7-Day Daily Streak Calendar',
        bossHeatSectionLabel: 'Overclock Heat (Optional Challenge)',
        playOfMatchBtn: 'PLAY OF MATCH',
        lastKillBtn: 'LAST KILL',
        playOfMatchBanner: '★ PLAY OF THE MATCH',
        analyticsArenaLabel: 'Arena Performance (Last 12)',
        mirrorSurgeCallout: 'MIRROR RESONANCE!',
        phaseDodgeCallout: 'PHASE SHIFT!',
        chronoPulseCallout: 'CHRONO STASIS!'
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
    P2P: 'ONLINE 1v1',
    TOURNAMENT: 'TOURNAMENT'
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
    TURBO_RELOAD: { label: 'TURBO MAG', desc: 'Reload is 32% faster and fire delay drops by 15%.' },
    MIRROR_BLAST: { label: 'SHOCK IMPACT', desc: 'Every shot releases a 52px knockback shockwave on hit (10% slower).' },
    PARRY_OVERDRIVE: { label: 'PARRY FRENZY', desc: 'Every mid-air parry chambers a Gold Crit and drops a central Supply Crate.' },
    RICOCHET_ONLY: { label: 'RICOCHET ONLY', desc: 'Only bank-shots bounced off walls or cover score points (+2 bounces).' },
    DRAFT_START: { label: 'CARD START', desc: 'Both duelists open Round 1 with 1 seeded Overdrive card.' },
    CHAOS_ROULETTE: { label: 'ROULETTE', desc: 'Random arena mutator triggers every new round.' }
};

const ARENA_EN = {
    CYBER: { label: 'CYBER', desc: 'Dual EMP capacitors: overload in 2 hits to zap enemies, strip shields & erase shots.' },
    FOUNDRY: { label: 'FOUNDRY', desc: 'Steel ricochet block & fiery heat vent (lifts guns, ignites shots +25% speed & +1 bounce).' },
    ORBITAL: { label: 'ORBITAL', desc: 'Low gravity, central gravity well (bends & slingshots bullets +1 bounce) & twin bumpers.' },
    CANYON: { label: 'CANYON', desc: 'Full-height breakable wooden cover crates that rebuild every 5.5s.' },
    REACTOR: { label: 'REACTOR', desc: 'Kinetic vertical piston (+12% bounce speed) & wide-blast explosive TNT barrels.' },
    PORTAL_LAB: { label: 'PORTALS', desc: 'Bidirectional warpgates teleporting both guns & projectiles (+20% shot speed).' },
    SLIPSTREAM: { label: 'TURBINE', desc: 'Sweeping kinetic steel baffle & twin vertical wind columns lifting guns and shots.' },
    PRISM: { label: 'PRISM', desc: 'Central crystal splits shots into 2 beams (+1 bounce); top/bottom gates boost speed +35%.' },
    CHRONO: { label: 'CHRONO', desc: 'Central time field slows bullets to 42% & speeds reloads 1.5x; 12s Surge flips to hyper-speed!' },
    MIRROR_VAULT: { label: 'MIRROR', desc: '45° crystal deflectors angle shots 90° around center cover (+1 bounce, +15% speed)!' }
};

const WEAPON_TIPS_EN = {
    PISTOL: 'Balanced speed, fast reload, Focus Shot pierces crates with heavy impact.',
    SHOTGUN: 'Fires 4 pellets up close with heavy recoil punch.',
    RAILGUN: 'Aim laser, pierces wooden crates & crushes small rounds.',
    SMG: '10-round rapid suppression; Focus Shot bursts a tight twin round.',
    MAGNUM: 'Ricochets 2x off walls; grows bigger on every bounce.',
    ROCKET: 'Wide splash explosion with heavy knockback.',
    BURST: 'Fires 3 accurate rounds per pull.',
    SHOCK: 'Orb zaps nearby enemy bullets mid-air + 1 wall bounce.',
    SAW: 'Spinning disc bounces 3x and slices through light bullets.',
    MORTAR: 'Gravity-arced bomb lobs over cover and proximity-blasts after bouncing.',
    MINIGUN: 'Spools up faster as barrel heats, hailing bullets.',
    FLAK: 'Shatters into 3 fast shrapnel shards on its first wall or bumper bounce.'
};

const WEAPON_HUD_NAMES_EN = {
    PISTOL: 'VIPER .45',
    SHOTGUN: 'HELLFIRE SHOTGUN',
    RAILGUN: 'VOLT-X RAILGUN',
    SMG: 'VECTOR SMG',
    MAGNUM: 'RICOCHET MAGNUM',
    ROCKET: 'HYDRA ROCKET',
    BURST: 'APEX BURST',
    SHOCK: 'TESLA SHOCK',
    SAW: 'RIPSAW DISC',
    MORTAR: 'ARC MORTAR',
    MINIGUN: 'VULCAN MINIGUN',
    FLAK: 'AIRBURST FLAK'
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
    SHOCK: 'TESLA SHOCK',
    SAW: 'RIPSAW',
    MORTAR: 'MORTAR',
    MINIGUN: 'VULCAN',
    FLAK: 'FLAK'
};

const CARDS_EN = {
    RICOCHET_PLUS: { name: 'Ricochet Master', badge: 'BOUNCE +1', desc: 'Bullets bounce +1 extra time and accelerate +12% per wall hit.' },
    SPLIT_BARREL: { name: 'Twin Barrel', badge: 'BULLET +1', desc: 'Fires +1 extra projectile side-by-side per shot.' },
    TURBO_CHAMBER: { name: 'Quick Trigger', badge: 'RAPID & +1 AMMO', desc: '+1 ammo capacity, 38% faster reload, 28% faster fire, stabilized recoil.' },
    HEAVY_CALIBER: { name: 'Heavy Slug', badge: 'CRUSH & PIERCE CRATES', desc: 'Bullets +28% larger, knock back harder, pierce & break wood crates in 1 hit.' },
    AEGIS_CORE: { name: 'Round Shield', badge: 'START SHIELD', desc: 'Start every round blocking 1 hit (-16% air drift, slightly slower fire/reload).' },
    FEATHER_FRAME: { name: 'Agile Frame', badge: 'FAST BRAKE & DODGE', desc: '45ms instant air-brake; dodging a close shot boosts speed & refills ammo.' },
    OPTIC_LOCK: { name: 'Fixed Laser', badge: 'LASER & PIERCE FOCUS', desc: 'Constant aim laser, crate-piercing rounds (+1 ammo, +32% speed, 26% faster reload) & 0.28s Gold Crit Focus.' },
    DRUM_MAG: { name: 'Extended Mag', badge: 'AMMO +2', desc: '+2 ammo, +24% reload & fire rate, +22% speed; first & last 2 shots are Heavy Gold Crits.' },
    SHIELD_PIERCE: { name: 'Shield Piercer', badge: 'PIERCES SHIELDS', desc: 'Armor-piercing rounds bypass shields & crates directly (+18% speed, 12% faster fire).' },
    BLAST_CORE: { name: 'Explosive Round', badge: '105PX BLAST', desc: 'Hits detonate a 105px shockwave (+40px Rocket) and crush small bullets.' },
    THRUST_RECOIL: { name: 'Air Thrust', badge: 'AIR CRUSH & PIERCE', desc: 'Controlled air agility (+18% drift); airborne shots pierce crates & crush light rounds (+30% speed).' },
    FAST_HANDS: { name: 'Quick Reload', badge: '38% GREEN CRIT', desc: 'Reload bar turns green at 38%; tap fire there for instant ammo + gold Crit.' },
    HOMING_ARC: { name: 'Homing Round', badge: 'TARGET TRACKING', desc: 'Bullets smoothly curve mid-air toward the rival.' },
    VAMPIRIC_SHIELD: { name: 'Shield Refill', badge: 'PARRY / BREAK = SHIELD', desc: 'Gain a 1-hit shield whenever you clash bullets (Parry) or break enemy shield.' },
    REVERSAL_ROUND: { name: 'Boomerang Shot', badge: 'HEAVY RETURN', desc: 'Overshot or back-wall rounds loop back heavier to strike behind (+5% speed).' },
    GROWTH_SHOT: { name: 'Growing Shot', badge: 'POWER IN FLIGHT', desc: '+18% fire rate, +22% bullet speed, rapid +45% growth in flight to crush small shots.' },
    PHASE_DODGE: { name: 'Phase Shift', badge: 'PHASE EVADE & RELOAD', desc: 'Near Miss, empty-mag reload, or Fast Reload grants 0.48s phase invulnerability + evade hop (+16% speed, 18% faster reload).' },
    RICOCHET_SPLIT: { name: 'Prism Fork', badge: 'SPLIT ON BOUNCE', desc: '+1 extra bounce; first wall or bumper ricochet forks your round ±14° into twin shards.' }
};

const SYNERGY_EN = {
    SYN_PINBALL: { name: 'Growing Bounce', badge: 'SYNERGY: GROW BOUNCE', desc: 'Bullet bounces +1 extra time, powers up & emits shockwaves.' },
    SYN_CARPET_BOMB: { name: 'Double Blast Zone', badge: 'SYNERGY: WIDE BLAST', desc: 'All explosion blast areas expand +18px wider.' },
    SYN_IMMORTAL_DUELIST: { name: 'Endless Trigger', badge: 'SYNERGY: FREE FIRE', desc: 'Hitting green Quick Reload grants 1.5s rapid fire without spending ammo.' },
    SYN_SURGEON_BEAM: { name: 'Hyper Velocity Laser', badge: 'SYNERGY: HYPER LASER', desc: 'All bullets gain +15% extra travel speed.' },
    SYN_SKY_DANCER: { name: 'Air Acrobatics', badge: 'SYNERGY: AIR DANCE', desc: '+1 extra bullet bounce and 14% faster trigger fire.' },
    SYN_ZERO_WAIT: { name: 'Zero Wait', badge: 'SYNERGY: NONSTOP', desc: '+2 ammo capacity, 18% faster reload and 14% faster fire.' },
    SYN_RAIL_CRUSHER: { name: 'Mega Blast Crusher', badge: 'SYNERGY: MEGA BLAST', desc: 'Blast zone grows +24px wider and shots stay heavier.' },
    SYN_AEGIS_NOVA: { name: 'Shield Shock Nova', badge: 'SYNERGY: SHOCK NOVA', desc: 'When your shield breaks, a 115px EMP wave clears nearby bullets & slows rival.' },
    SYN_SWARM_ARC: { name: 'Homing Barrage', badge: 'SYNERGY: HOMING SWARM', desc: 'Multi-shots tighten spread and track sharply at the rival.' },
    SYN_TIMELOOP: { name: 'Speedy Bounce', badge: 'SYNERGY: FAST BOUNCE', desc: 'Bullets accelerate +12% after bouncing & fire delay drops 10%.' },
    SYN_VAMP_DRUM: { name: 'Parry Reload & Crit', badge: 'SYNERGY: PARRY REFILL', desc: 'Clashing bullets or breaking shield refills +2 ammo & charges next gold Crit.' },
    SYN_GIANT_BOOMERANG: { name: 'Crushing Boomerang', badge: 'SYNERGY: MEGA BOOMERANG', desc: 'Returning boomerangs swell huge, crush small shots & emit 55px shockwave.' },
    SYN_GRAV_NOVA: { name: 'Supernova', badge: 'SYNERGY: SUPERNOVA', desc: 'Blast radius expands +30% once projectiles reach 1.35x+ flight growth.' },
    SYN_PHANTOM_LASER: { name: 'Locked Pursuit', badge: 'SYNERGY: LOCK-ON', desc: 'Homing projectiles curve +35% sharper and fire delay drops 10%.' },
    SYN_SKY_BREAKER: { name: 'Sky Breaker', badge: 'SYNERGY: SKY PIERCE', desc: 'High-altitude shots gain +1 extra wall bounce and +14% travel speed.' },
    SYN_REFLEX_AEGIS: { name: 'Reflex Aegis', badge: 'SYNERGY: REFLEX SHIELD', desc: 'Removes shield flight slow and a Near Miss regenerates your broken shield.' },
    SYN_RAPID_OVERCLOCK: { name: 'Hyper Mechanism', badge: 'SYNERGY: OVERCLOCK', desc: 'Reload speeds up another 12%; green Quick Reload primes your next shot as Gold Crit.' },
    SYN_CHRONO_PHASE: { name: 'Chrono Phase', badge: 'SYNERGY: PHASE PULSE', desc: 'Triggering Phase Shift emits an 85px chrono wave clearing nearby enemy rounds.' },
    SYN_SHATTER_STORM: { name: 'Crystal Storm', badge: 'SYNERGY: SHATTER STORM', desc: 'Forked ricochet shards gain +1 extra wall bounce and +12% extra speed.' },
    SYN_MIRROR_BARRAGE: { name: 'Mirror Tracking', badge: 'SYNERGY: MIRROR LOCK', desc: 'Forked ricochet shards curve sharply toward the rival mid-air.' },
    SYN_TEMPORAL_ECHO: { name: 'Temporal Echo', badge: 'SYNERGY: TEMPORAL ECHO', desc: 'Triggering Phase Shift primes the next shot as a Critical Boomerang round.' }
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
        TRIGGER_HAPPY: { title: 'SERİ TETİK', badge: 'BASKI ATEŞİ' },
        TRICK_ACE: { title: 'STİL USTASI', badge: 'ÇOKLU SEKME' },
        SKY_DUELIST: { title: 'GÖKYÜZÜ HAKİMİ', badge: 'HAVA VURUŞU' }
    },
    en: {
        FLAWLESS: { title: 'FLAWLESS SET', badge: 'UNTOUCHABLE' },
        PARRY_MASTER: { title: 'PARRY MASTER', badge: 'CLASH KING' },
        RICOCHET_ACE: { title: 'ANGLE ENGINEER', badge: 'BANK-SHOT ACE' },
        SPEED_RELOADER: { title: 'IRON REFLEX', badge: 'FAST RELOAD PRO' },
        CHAIN_BLASTER: { title: 'DEMOLITIONIST', badge: 'CHAIN BLAST' },
        SUPPLY_HUNTER: { title: 'CRATE CHASER', badge: 'SUPPLY HUNTER' },
        TRIGGER_HAPPY: { title: 'HEAVY TRIGGER', badge: 'SUPPRESSOR' },
        TRICK_ACE: { title: 'TRICK-SHOT ACE', badge: 'STYLE MASTER' },
        SKY_DUELIST: { title: 'SKY DUELIST', badge: 'AERIAL ACE' }
    }
};

const ACHIEVEMENTS_EN = {
    FIRST_WIN: { title: 'First Victory', desc: 'Win any solo duel match.' },
    PARRY_DUELIST: { title: 'Iron Nerves', desc: 'Trigger 3 or more mid-air bullet parries in one match.' },
    RICOCHET_KILL: { title: 'Angle Master', desc: 'Score a point with a wall/bumper ricochet shot.' },
    CARD_TACTICIAN: { title: 'Card Tactician', desc: 'Win a full match under Card Duel rules.' },
    HEAVY_ARSENAL: { title: 'Heavy Artillery', desc: 'Win a round with Rocket, Burst, Tesla Shock, Flak, Ripsaw, Mortar, or Vulcan.' },
    FLAWLESS_WIN: { title: 'Untouchable', desc: 'Win a match (3+ score) without conceding a point.' },
    STREAK_FIVE: { title: 'Unstoppable', desc: 'Achieve a 5-win streak against AI.' },
    ARCADE_CHAMP: { title: 'Arena Legend', desc: 'Defeat Omega Aegis in the 5-stage Arcade Cup.' },
    SURVIVAL_5: { title: 'Wave Breaker', desc: 'Reach at least Wave 5 in Survival mode.' },
    CARD_SYNERGY: { title: 'Synergy Savant', desc: 'Collect at least 3 Overdrive cards in a single match.' },
    BARREL_CHAIN: { title: 'Barrel Spark', desc: 'Eliminate an opponent with an explosive Reactor barrel.' },
    TRIALS_MASTER: { title: 'Trial Champion', desc: 'Complete all 12 tactical Trial stages.' },
    DAILY_CHAMP: { title: 'Daily Conqueror', desc: 'Finish the 3-stage seeded Daily Run.' },
    BOSS_RUSHER: { title: 'Boss Hunter', desc: 'Clear the 5-stage Boss Rush gauntlet.' },
    AIR_ACE: { title: 'Sky Ace', desc: 'Eliminate an opponent with a high-altitude aerial shot.' },
    CENTURY_MARK: { title: 'Veteran Marksman (25)', desc: 'Reach 25 lifetime eliminations across solo modes.' },
    ARSENAL_ACE: { title: 'Arsenal Collector', desc: 'Score solo eliminations with at least 6 different weapons.' },
    CHRONO_MASTER: { title: 'Chrono & Mirror Master', desc: 'Win a solo duel in either the Chrono or Mirror Vault arena.' },
    HEAT_SURVIVOR: { title: 'Overclock Conqueror', desc: 'Clear Boss Rush at Overclock Heat 2/4 or higher.' },
    SOLO_CUP_CHAMP: { title: 'Solo Cup Champion', desc: 'Win a Solo Cup tournament bracket against AI bots.' }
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
    8: { title: 'TRIAL 8 • OMEGA GAUNTLET', desc: 'Face Omega Aegis under closing walls in Portal Lab.' },
    9: { title: 'TRIAL 9 • TURBINE SHRAPNEL', desc: 'Bank Airburst Flak off walls and baffles across Turbine updrafts.' },
    10: { title: 'TRIAL 10 • PRISM ARCHITECT', desc: 'Master split crystal beams & speed gates against Boss Prism Weaver.' },
    11: { title: 'TRIAL 11 • CHRONO ARCHITECT', desc: 'Exploit the central time field reload boost to outduel Boss Chrono Warden.' },
    12: { title: 'TRIAL 12 • MIRROR BILLIARDS', desc: 'Score strictly with bank-shots off the 45° crystal deflectors in Mirror Vault!' }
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

const RETICLES_EN = {
    CLASSIC: { name: 'Classic Crosshair', desc: '4-corner precision caliper arcs and center tick.' },
    DIAMOND: { name: 'Diamond Reflex', desc: 'Dual hollow diamond frame and sharp cardinal ticks.', unlockHint: 'Locked: Unlock Angle Master' },
    TRIANGLE: { name: 'Tri-Vector', desc: '3-prong tactical delta reticle with laser dot.', unlockHint: 'Locked: Unlock Iron Nerves' },
    RING: { name: 'Holo Ring', desc: 'Dashed dual orbital rings for steady lead tracking.', unlockHint: 'Locked: Unlock Untouchable' }
};

export function localizeReticle(reticle, lang = 'tr') {
    if (!reticle || lang !== 'en') return reticle;
    const tr = RETICLES_EN[reticle.id];
    return tr ? { ...reticle, ...tr } : reticle;
}

export function localizePilotTitle(titleObj, lang = 'tr') {
    if (!titleObj) return { id: 'ROOKIE_PILOT', name: '', desc: '', unlockHint: '' };
    const en = lang === 'en';
    return {
        ...titleObj,
        name: en ? titleObj.nameEn : titleObj.nameTr,
        desc: en ? titleObj.descEn : titleObj.descTr,
        unlockHint: en ? titleObj.unlockHintEn : titleObj.unlockHintTr
    };
}

export function localizeHeatMod(modObj, lang = 'tr') {
    if (!modObj) return { id: '', label: '', desc: '' };
    const en = lang === 'en';
    return {
        ...modObj,
        label: en ? modObj.labelEn : modObj.labelTr,
        desc: en ? modObj.descEn : modObj.descTr
    };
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

const MODE_DESCRIPTIONS = {
    tr: {
        AI: 'Akıllı bota karşı taktik düello. Kurallar, silah ve arena senin seçimindir.',
        PVP: 'Aynı ekranda ve aynı klavyede (veya dokunmatik iki yarıda) 2 kişilik yerel düello.',
        ARCADE: '5 aşamalı tek kişilik kupa serisi. Her tur farklı bot, silah ve arena ile başlar; finalde Boss bekler.',
        SURVIVAL: '3 canla sonsuz bot dalgalarına karşı hayatta kal. Her 5. dalgada Boss sahneye çıkar.',
        TRIALS: 'Sabit kurallı 10 özel taktik görev. Görevin şartlarını yerine getirip yıldız topla.',
        DAILY: 'Günün tohumuna (seed) göre herkes için aynı üretilen 3 aşamalı günlük mücadele.',
        BOSS_RUSH: 'Ardı ardına 4 özel Boss karşılaşması. Sadece usta nişancılar için yüksek tempo.',
        TOURNAMENT: '4 veya 8 oyunculu aynı koltuk eleme turnuvası. Kazanan bir üst tura yükselir.',
        TRAINING: 'Sınırsız atış, canlı telemetri, silah değiştirme ve kart sinerjisi test poligonu.',
        P2P: 'Aynı tarayıcı sekmesinde veya WebRTC davet kodu ile sunucusuz online 1v1 düello.'
    },
    en: {
        AI: 'Tactical duel against an adaptive bot with full control over rules, weapons, and arena.',
        PVP: 'Local 2-player couch showdown on one keyboard or split touch halves.',
        ARCADE: '5-stage solo championship ladder with escalating bots, curated loadouts, and a Boss finale.',
        SURVIVAL: 'Endure endless bot waves on a tight life pool. A Boss arrives every 5th wave.',
        TRIALS: '10 handcrafted tactical challenges with fixed loadouts and specific victory conditions.',
        DAILY: 'Seeded 3-stage daily challenge identical worldwide for today’s calendar seed.',
        BOSS_RUSH: 'Four consecutive bespoke Boss encounters at peak intensity.',
        TOURNAMENT: 'Local 4- or 8-player knockout bracket. Winners advance automatically to the final.',
        TRAINING: 'Live telemetry firing range to test any weapon, card combo, and recoil arc.',
        P2P: 'Serverless online 1v1 duel across browser tabs or cross-device WebRTC invite link.'
    }
};

export function getModeDescription(mode, lang = 'tr') {
    const map = MODE_DESCRIPTIONS[lang === 'en' ? 'en' : 'tr'];
    return map[mode] || map.AI;
}

const WEAPON_RULE_DESCRIPTIONS = {
    tr: {
        DYNAMIC: 'Her raundda tüm oyunculara farklı veya sürpriz silahlar dağıtılır.',
        MIRROR: 'Her raund iki tarafa da aynı rastgele silahı verir; tam eşitlik.',
        LADDER: 'Silah merdiveni: puan aldıkça sıradaki güçlü silaha geçersin.'
    },
    en: {
        DYNAMIC: 'Assigns varied surprise weapons across players each round.',
        MIRROR: 'Gives both duelists the exact same randomized weapon each round.',
        LADDER: 'Gun Ladder: each round win advances you to the next weapon tier.'
    }
};

export function getWeaponRuleDescription(mode, lang = 'tr') {
    const map = WEAPON_RULE_DESCRIPTIONS[lang === 'en' ? 'en' : 'tr'];
    return map[mode] || map.DYNAMIC;
}
