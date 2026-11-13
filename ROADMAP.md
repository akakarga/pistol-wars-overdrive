# ROADMAP.md — PISTOL WARS: RECOIL OVERDRIVE Master Program

Bu program, projeyi tek dosya prototipten doğrulanabilir testlere, yüksek oyun hissine, zengin oyun modlarına ve yayınlanabilir portal/P2P kalitesine taşımak için 10 faz halinde planlanmış ve uygulanmıştır.

---

## Faz 1 — Çekirdek Fizik, Dürüst Nişan ve Mobil Sağlamlaştırma *(TAMAMLANDI)*
- [x] Sabit `1280×720` mantıksal dünya uzayı (`WORLD_W/H`, `ARENA_*`) ve viewport ölçekleme
- [x] `Gun.getBarrelPose()` + açısal atış + engel/duvarda duran `raycastArena()` lazer nişangahı
- [x] Sürekli süpürmeli çarpışma (`segmentHitsRect` / `segmentDistSq`) + normal bazlı `BUMPER` sekmesi
- [x] Kalkan kırılma i-frame koruması (`22` kare) ve yan etkisiz (`pure`) `canShoot()`
- [x] Eşit Dinamik (`MIRROR`) modu, Sudden Death duvar daralması, Web Audio ve `localStorage` kalıcılığı

---

## Faz 2 — Mühendislik Altyapısı, Sabit Zaman Adımı & Modüler Motor *(TAMAMLANDI)*
- [x] Modüler `src/` mimarisi (`core/`, `audio/`, `input/`, `render/`, `ui/`, `platform/`, `styles/`) + sıfır harici bağımlılıklı Node bundler ([scripts/build.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/build.mjs))
- [x] `60 Hz` Fixed Timestep Accumulator (`FIXED_DT_MS = 1000 / 60`, `dt = 1.0`)
- [x] Çevrimdışı/sandbox güvenli sistem font yığını (`0` harici ağ isteği)
- [x] Otomatik `node --test` birim testi + Python `pytest` / Playwright E2E doğrulaması (masaüstü & `390×844` / `844×390` mobil)

---

## Faz 3 — Oynanış Derinliği: Yeni Silahlar, Overdrive Kart Seçimi & Mutatörler *(TAMAMLANDI)*
- [x] 3 yeni imza silah: `ROCKET` (alan patlaması + bumper oklüzyonu + öz şok itmesi), `BURST` (3'lü atış kuyruğu + burst bitene dek nişan kilidi), `SHOCK` (EMP darbesiyle rakibi yavaşlatma & mermileri bozma)
- [x] 12 Overdrive Kartı + kaybeden-öncelikli `CARD_DRAFT` seçimi + tek kopya/yığın sınırı + `ONE_CHAMBER` vs `DRUM_MAG` uyum filtresi + `HEAVY_CALIBER` parry üstünlüğü
- [x] 5 Arena Mutatörü (`NONE`, `LOW_GRAV`, `ONE_CHAMBER`, `CHAOS_BOUNCE`, `FAST_SUDDEN`)
- [x] Aynı kare çift-skor kilidi (`gameState !== 'PLAYING'` guard), bumper `bouncedCount` sekme sayacı ve `BURST` kilit koruması

---

## Faz 4 — Arcade, Hayatta Kalma, Gamepad, Ses/Görsel Cila & Başarımlar *(TAMAMLANDI)*
- [x] 5 Aşamalı **ARCADE KUPA** + Final Boss **OMEGA AEGIS**
- [x] **HAYATTA KALMA (`SURVIVAL`)** modu (3 can, dalga başına kart seçimi, dönen arena, her 5. dalgada Boss)
- [x] Dual Gamepad API (sabit `padSlots` haritası, analog histerezis, `Menu` / `Back` / kart kısayolları)
- [x] Web Audio `DynamicsCompressorNode` + ascending pentatonik `PARRY` akorları + iOS Safari silent-unlock + `visibilitychange` yönetimi
- [x] 10 Başarım + 5 Kozmetik İz Teması (`localStorage` v2 şeması + v1 göçü + PvP başarım koruması) + canlı `prefers-reduced-motion`

---

## Faz 5 — Portal & Yayın Paketlemesi *(TAMAMLANDI)*
- [x] Tek dosya boyut doğrulaması (`< 500 KB` zorunluluğu)
- [x] PokiSDK / CrazyGames `gameplayStart` / `gameplayStop` / `happyTime` yaşam döngüsü bağdaştırıcısı ([src/platform/portalAdapter.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/platform/portalAdapter.mjs))
- [x] Son kullanıcı & geliştirici rehberi ([README.md](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/README.md)) ve tam birim + E2E regresyon paketi

---

## Faz 6 — Dinamik Arenalar, Görevler, Poligon & Kart Sinerjileri *(TAMAMLANDI)*
- [x] **2 Dinamik Arena:** `REACTOR` / `ASANSÖR` (dikey hareketli çelik piston + zincirleme patlayan `BARREL` TNT varilleri) ve `PORTAL_LAB` / `GEÇİT` (çift yönlü mermi ışınlama portalları + lazer geçit uzantısı + `CRATE` siperleri)
- [x] **2 Yeni Mod:** **GÖREVLER (`TRIALS`)** (8 aşamalı beceri parkuru, `Stage 2` sektirme şartı dahil) ve **POLİGON (`TRAINING`)** (anlık silah/kart test alanı, sıfır kariyer kirliliği)
- [x] **4 Yeni Overdrive Kartı (Toplam 16):** `HOMING_ARC`, `VAMPIRIC_SHIELD`, `REVERSAL_ROUND`, `GROWTH_SHOT` + **4 Kart Sinerjisi (`CARD_SYNERGIES`)**
- [x] **2 Yeni Başarım (Toplam 12)** (`BARREL_CHAIN`, `TRIALS_MASTER`) ve **PRISM_NEXUS** teması (**Toplam 6 Tema**)

---

## Faz 7 — Ses Mühendisliği, Hızlı Dolum İpucu, Killcam & Atölye Codex *(TAMAMLANDI)*
- [x] Arena içi yeşil bölge Hızlı Dolum mikro ipucu (`fastReloadHintsRemaining`)
- [x] Bağımsız `sfxVolume` / `musicVolume` kaydırıcıları, reklam/platform sessizleştirme (`setAdMuted` / `setPlatformMuted`) ve 4 yeni sentetik SFX (`PORTAL_WARP`, `BARREL_BLAST`, `SYNERGY_UNLOCK`, `TRIAL_CLEAR`)
- [x] **0.45x Son Vuruş Tekrarı (`ReplayRecorder`):** Maç sonu son 110 karelik öldürücü sekansın yavaş çekim playback desteği
- [x] Atölye **Silah Ansiklopedisi (`Codex`)**, sinerji rehberi ve P1/P2 bağımsız iz teması seçimi

---

## Faz 8 — Portal SDK v2/v3 Sertifikasyon Uyumu, PWA Paketi & Sunucusuz P2P *(TAMAMLANDI)*
- [x] PokiSDK v2 (`commercialBreak`, `rewardedBreak`) & CrazyGames SDK v3 (`init`, `ad.requestAd`, `game.settings.muteAudio` dinleyicisi) tam uyumu + `#btnPortalRevive` desteği
- [x] Çevrimdışı PWA dağıtım paketleyicisi ([scripts/package-portal.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/package-portal.mjs) -> `dist/web/` `index.html`, `manifest.webmanifest`, `sw.js`, `icon-192.svg`, `icon-512.svg`)
- [x] Sunucusuz Online 1v1 ([src/network/p2pSession.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/network/p2pSession.mjs)): `BroadcastChannel` 2-sekme senkronizasyonu, LAN WebRTC `PW1:` teklif/yanıt kodları ve sıfır bağımlılıklı RFC 6455 WebSocket relay ([scripts/relay-server.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/relay-server.mjs))

---

## Faz 9 — Günlük Mücadele, Boss Rush, Çift Dil (TR/EN), Akıllı AI & Online İnterpolasyon *(TAMAMLANDI)*
- [x] **2 Yeni Mod & 4 Hızlı Önayar ([src/core/modes.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/core/modes.mjs)):** Yerel tarih tohumlu 3 aşamalı **GÜNLÜK MÜCADELE (`DAILY`)** (`dailyStreak` / `dailyBestMs` takibi), 3 aşamalı **BOSS RUSH (`BOSS_RUSH`)** ve `CUSTOM_PRESETS` (*Kaotik Parti*, *Tek Mermi*, *Düşük G Sekme*, *Taktik Pro*) + **2 Yeni Başarım (Toplam 14)** (`DAILY_CHAMP`, `BOSS_RUSHER`)
- [x] **Çift Dil (`TR` Varsayılan + `EN`) & Erişilebilirlik ([src/core/i18n.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/core/i18n.mjs)):** Canlı `TR | EN` dil değiştiricisi, tam HUD/Atölye/Codex/Draft/Maç içi bildirim yerelleştirmesi, **Renk Körlüğü Yüksek Kontrast Modu** (P1 Elmas / P2 Altıgen mermi & namlu işaretçileri) ve mobilde otomatik **2P Bölünmüş Dokunmatik Rehber** (`#p2SplitGuide`)
- [x] **Akıllı `PORTAL_LAB` Trick-Shot AI ([src/core/ai.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/core/ai.mjs)):** Geçit çıkış projeksiyonu üzerinden duvar arkası isabet hesaplama ve düşük cephanede yön/hiza disiplini (`rayHit.obs` düzeltmesiyle)
- [x] **P2P Snapshot İnterpolasyonu & Canlı Relay Doğrulaması:** `queueNetworkSnapshot` + `interpolateNetworkState` (`> 160 px`, tur geçişi veya dirilmede anlık snap) ve gerçek `127.0.0.1` TCP WebSocket handshake + mesaj iletim testleri (`tests/unit/faz9_modes_i18n_relay.test.mjs`)

## Faz 10 — Eşzamanlı 2P Giriş Onarımı, Türbin Arenası & Taktik Derinlik *(TAMAMLANDI)*

- [x] **Eşzamanlı 2P `Space` + `↑` Giriş Hattı Onarımı:** Global capture-phase klavye yönlendirmesi, HUD/select odak tuzağını çözen otomatik `#gameCanvas` odak dönüşü, `85 ms` girdi tamponu (`queueShotInput` / `drainShotBuffers`), adil tie-break dönüşümlü tetikleme, `4` anti-ghosting tuş düzeni (`CONTROL_PRESETS`) ve canlı eşzamanlı tuş test göstergesi (`#keyTestBadge`)
- [x] **7. Arena (`SLIPSTREAM` / `TÜRBİN`) & Silah/Mutatör Genişlemesi:** Çift yükseltici termal hava akımı bölgesi (`UPDRAFT`), merkez kayar alaşım bariyeri, `KURAL RULETİ` (`CHAOS_ROULETTE`) ve raund başına değişen `SİLAH MERDİVENİ` (`LADDER`)
- [x] **Akıllı AI Kişilikleri, Kart Yenileme & Maç Sonu Derinliği:** Arena/silah/skora duyarlı `AGGRESSOR`/`DEFENDER`/`TRICKSHOT` AI kişilik seçimi, raund başına `KART YENİLE` (`#btnDraftReroll`), `7` maç sonu ödül rozeti (`Accolades`), `PVP`/`P2P` `sessionSetScore` ve senkron P2P rövanş / rastgele arena oylaması + bağlantı kopma uyarısı
- [x] **Görsel/UI Dayanıklılık & Tam Doğrulama:** `GameRenderer` eksik `pushCallout`/`pushShockwave` metotları, `CHAOS_ROULETTE` `localizeMutator().label` düzeltmesi ve `#p2pDisconnectBanner.hidden` görünürlük sızıntısı giderildi (`44/44` birim test + `10/10` Chromium Playwright E2E)
