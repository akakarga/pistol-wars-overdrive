# PISTOL WARS: RECOIL OVERDRIVE

**Tek tuşla ustalaşılan, fizik tabanlı 2D taktik arena düellosu.** Her atış seni geri teper, namlunu çevirir ve havada tutar; nişan almak, ikmal yakalamak, havada mermi çarpıştırmak (Parry), odaklanıp hava freni çekmek ve doğru anda tetik çekmek tamamen geri tepme fiziğine bağlıdır.

Sıfır harici bağımlılıkla `src/` altındaki 21 modülden tek dosya [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) (`874.6 KB / 960 KB`, `file://` CORS-free) ve `dist/web/` çevrimdışı PWA/portal paketine derlenir.

---

## Öne Çıkan Özellikler (Faz 52)

### 10 Oyun Modu & 8 Hızlı Parti Önayar (`4×2`)
- **VS AI:** `ÇAYLAK`, `USTA` ve `EFSANE` seviyelerinde (geçit, ayna, prizma ve yerçekimi bölgesi farkındalıklı) taktik yapay zekaya karşı düello.
- **2P EKRAN:** Aynı klavye (4 anti-ghosting tuş düzeni), fare, çift gamepad veya mobilde otomatik bölünmüş dokunmatik rehber ile 2 kişilik yerel düello.
- **ARCADE KUPA:** 5 aşamalı turnuva merdiveni — finalde **OMEGA AEGIS** Boss'u.
- **HAYATTA KALMA (`SURVIVAL`):** 3 canla başlanan sonsuz dalga maratonu; her dalgada Overdrive Kart seçimi, dönen arenalar/mutatorlar ve her 5. dalgada 5-Boss rotasyonu (`+1 Can` ödülü ve portal reklamlı canlandırma desteği).
- **GÜNLÜK MÜCADELE (`DAILY`):** Yerel tarih tohumlu 3 aşamalı (3 farklı arena) sabit günlük seri, 7 günlük takvim şeridi, **Altın / Gümüş / Bronz** hız madalyaları ve günlük seri (`dailyStreak`) takibi.
- **BOSS RUSH (`BOSS_RUSH`):** 5 özel Boss (*IRON TURTLE*, *VOLT PHANTOM*, *OMEGA AEGIS*, *PRISM WEAVER*, *CHRONO WARDEN*) + 4 seçilebilir **Aşırı Yük Isısı (`Overclock Heat`)** zorluk değiştiricisi (`HYPER_BOSS`, `NO_SHIELD`, `FAST_SURGE`, `IRON_DRAFT`).
- **GÖREVLER (`TRIALS`):** Hızlı dolum, yalnızca sektirme, zincirleme varil, prizma, zaman bükme ve ayna bilardosu öğreten 12 aşamalı beceri parkuru.
- **TURNUVA (`TOURNAMENT`):** 4 veya 8 oyunculu eleme ağacı; **Solo Kupa (1P + Botlar)**, **Yerel 2P** ve **Karma (İnsan + Bot)** formatlarıyla tam otomatik bot maçı simülasyonu.
- **POLİGON (`TRAINING`):** 12 silah, 10 arena, 11 mutatör, 18 kart, kesintisiz antrenman, hızlı dolum/soğuma ve `KAPALI / ATEŞ / KAÇIN` hedef botuyla serbest test alanı.
- **ONLINE 1v1 (`P2P`):** Aynı tarayıcıda 2 sekme arası `BroadcastChannel`, sunucusuz WebRTC davet kodu (`PW1:...`), sıfır bağımlılıklı **QR Davet** (`qrSvg.mjs`) veya opsiyonel yerel WebSocket relay ([scripts/relay-server.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/relay-server.mjs)).

### 12 İmza Silah, 18 Kart, 21 Sinerji (`39/39` Canlı Önizleme) & 10 Arena (`5×2`)
- **12 Silah + Asimetrik P1/P2 Seçimi + Silah Merdiveni (`LADDER`):** **VIPER .45** • **ÇİFTE** • **VOLT-X RAILGUN** • **SMG** • **SEKMELİ MAGNUM** • **HYDRA ROKET** • **APEX ÜÇLÜ** • **TESLA ŞOK** • **DİSK ATAR (`SAW`)** • **BOMBA ATAR (`MORTAR`)** • **VULKAN (`MINIGUN`)** • **KASET TOPU (`FLAK`)**. Silah başına Bronz (`3+`), Gümüş (`10+`) ve Altın (`25+`, altın kovanlı) silah ustalığı prestiji.
- **18 Overdrive Kartı & 21 Sinerji:** `PHASE_DODGE` (*Faz Kayması*) ve `RICOCHET_SPLIT` (*Prizma Çatalı*) dahil her kart en az 2 sinerjiye katılır; tüm 39 özellik Atölye, Kart Taslağı ve HUD'da canlı mini-arena animasyonuyla önizlenir ([synergyPreview.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/render/synergyPreview.mjs)).
- **10 Etkileşimli Arena & 12. Saniye Arena Dalgası (`Arena Surge`):** `SİBER` (EMP Kapasitör), `DÖKÜM` (Termal Hava + Tampon), `UZAY` (Yerçekimi Kuyusu), `KANYON` (Yenilenen Sandıklar), `ASANSÖR` (Hareketli Piston + TNT Varilleri), `GEÇİT` (Çift Yönlü Işınlanma), `TÜRBİN` (Yükselten Hava Akımı), `PRİZMA` (2'ye Bölen Kristal + Hız Kapıları), `KRONO` (`0.42x` Zaman Kubbesi) ve `AYNA` (45° Kristal Periskop Aynaları).
- **11 Arena Mutatörü & Özel Kural Laboratuvarı:** `NORMAL`, `DÜŞÜK G`, `TEK MERMİ`, `KAOS SEKME`, `HIZLI ALAN`, `TURBO ŞARJÖR`, `ŞOK ÇARPMA`, `PARRY ÇILGINLIĞI`, `SADECE SEKME`, `KARTLI BAŞLANGIÇ`, `KURAL RULETİ` + yerçekimi/mermi hızı/ekstra sekme/başlangıç kalkanı kaydırıcıları ve paylaşılabilir tohumlu meydan okuma linki (`#mode=...&seed=...`).

### Görsel, Ses, Tekrar, Analitik & Portal Dağıtımı
- **Canvas 2D + Zero-Copy WebGL2 Shader Katmanı:** Dinamik GPU nokta ışıklandırma, şok dalgaları, `ULTRA / CRT / CLEAN` görsel modları ve Verlet kırma fiziği.
- **10 Arena Motifli Web Audio Synth Engine:** Master `DynamicsCompressorNode`, stereo panlama, bağımsız SFX/Müzik ses kaydırıcıları ve iOS/portal sessize alma uyumu.
- **Çift Klipli Killcam (`SON` + `★ EN İYİ`):** `0.25x / 0.45x / 1x` hız, zaman çubuğu, sesli `.webm` video (veya JSON) indirme ve `1200×630` **PNG Zafer Kartı** (`shareCard.mjs`).
- **Atölye, Kariyer, 2×2 SVG Analitik & Erişilebilirlik:** `TR | EN` dil geçişi, 7 kademeli Kariyer Rütbesi, 8 Pilot Ünvanı, 6 bağımsız P1/P2 teması, 4 nişangah stili, 20 Başarım, 4 kartlı saf SVG Savaş Analitiği, Renk Körlüğü Yüksek Kontrast Modu ve `prefers-reduced-motion` desteği.
- **Portal & PWA Hazırlığı:** PokiSDK v2 + CrazyGames SDK v3 adaptörü ve [scripts/package-portal.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/package-portal.mjs) ile `dist/web/` çevrimdışı PWA çıktısı (`pistol-wars-overdrive-v52`).

---

## Kontroller

| Eylem | Klavye / Fare | Dokunmatik | Gamepad |
| :--- | :--- | :--- | :--- |
| **P1 Ateş / Odak (Basılı Tut)** | `Space`, `W`, `A`, `D` *(veya önayar)*, Sol Tık | Tek kişide tüm arena / 2P'de sol ekran | `A` / `X` / `RB` / `RT` |
| **P2 Ateş / Odak (2P Mod)** | `↑`, `Enter`, `L`, `O`, `P` *(anti-ghosting önayarı)*, Sağ Tık | 2P'de sağ ekran | 2. Bağlı Gamepad |
| **Kart Seçimi / Yenile** | `1`, `2`, `3` / `R` | Kart / Yenile butonuna dokunma | D-Pad + `A` / `Y` |
| **Menü / Duraklat** | `Esc` | Üst HUD `AYARLAR` | `Start` (`Menu`) / `B` |

---

## Geliştirme, Derleme & Doğrulama Komutları

Proje `src/` altında modüler ES modülleriyle geliştirilir ve [scripts/build.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/build.mjs) ile tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) (`< 960 KB`) dosyasına derlenir:

```powershell
# 1. Tek dosya standalone build (21 modül, sıfır harici bağımlılık)
node scripts/build.mjs

# 2. Portal / PWA dağıtım paketi (dist/web/ -> 5 dosya)
node scripts/package-portal.mjs

# 3. Birim testleri (135 test: simülasyon, fizik, AI, kart, replay, P2P, kalıcılık)
node --test tests/unit/*.test.mjs

# 4. 10.000 maçlık headless silah & kart denge simülasyonu
node scripts/balance-sim.mjs --matches=10000

# 5. Tarayıcı E2E testleri (25 Playwright testi: file://, masaüstü + mobil, P2P, Killcam, Analitik)
python -m pytest tests/e2e -v

# 6. Opsiyonel yerel/LAN P2P WebSocket relay sunucusu (varsayılan ws://0.0.0.0:8787)
node scripts/relay-server.mjs
```
