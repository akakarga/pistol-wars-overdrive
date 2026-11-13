# PISTOL WARS: RECOIL OVERDRIVE

**Tek tuşla ustalaşılan, fizik tabanlı 2D taktik arena düellosu.** Her atış seni geri teper, namlunu çevirir ve havada tutar; nişan almak, ikmal yakalamak, mermi çarpıştırmak ve doğru anda tetik çekmek tamamen geri tepme fiziğine bağlıdır.

Tek başına çevrimdışı (`file://`) çalışabilen tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) çıktısına derlenir ve hiçbir harici sunucu ya da font bağımlılığı içermez.

---

## Öne Çıkan Özellikler

### 9 Oyun Modu & 4 Hızlı Önayar
- **VS AI:** `ÇAYLAK`, `USTA` ve `EFSANE` seviyelerinde (dahil `PORTAL_LAB` geçit trick-shot nişanlama) taktik yapay zekaya karşı düello.
- **2P EKRAN:** Aynı klavye, fare veya çift gamepad ile iki kişilik yerel düello (mobilde otomatik bölünmüş dokunmatik rehber ile).
- **ARCADE KUPA:** 5 aşamalı turnuva merdiveni — finalde başlangıç kalkanlı **OMEGA AEGIS** Boss'u.
- **HAYATTA KALMA (`SURVIVAL`):** 3 canla başlanan sonsuz dalga maratonu; temizlenen her dalgada Overdrive Kart seçimi, dönen arenalar ve her 5. dalgada Boss karşılaşması (portal barınması altında reklamlı `+1 Can` desteği dahil).
- **GÜNLÜK MÜCADELE (`DAILY`):** Yerel tarih tohumlu 3 aşamalı sabit günlük seri; ardışık gün serisi (`dailyStreak`) ve en iyi bitiriş süresi takibi.
- **BOSS RUSH (`BOSS_RUSH`):** *IRON TURTLE*, *VOLT PHANTOM* ve *OMEGA AEGIS* boss'larına karşı 3 aşamalı arka arkaya elit düello.
- **GÖREVLER (`TRIALS`):** Hızlı dolum, yalnızca sektirerek öldürme, zincirleme varil patlaması ve boyut geçidi düellolarını öğreten 8 aşamalı beceri parkuru.
- **POLİGON (`TRAINING`):** Tüm 8 silahı ve 16 kartı anlık test etmeye izin veren, kariyer istatistiklerini etkilemeyen serbest deneme alanı.
- **ONLINE 1v1 (`P2P`):** Aynı tarayıcıda 2 sekme arası `BroadcastChannel`, sunucusuz WebRTC davet kodu (`PW1:...`) veya opsiyonel yerel WebSocket relay ([scripts/relay-server.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/relay-server.mjs)) üzerinden yumuşatılmış snapshot interpolasyonlu gerçek zamanlı eşleştirme.
- **4 Hızlı Parti Önayar (`CUSTOM_PRESETS`):** *KAOS PARTİ*, *TEK MERMİ*, *SIFIR YERÇEKİMİ* ve *PRO TAKTİK* tek tık kurulumları.

### 8 İmza Silah, 16 Kart & 4 Sinerji
- **8 Silah:** **VIPER .45** • **HELLFIRE ÇİFTE** • **VOLT-X RAILGUN** • **VECTOR SMG** • **SEKMELİ MAGNUM** • **HYDRA ROKET** • **APEX ÜÇLÜ** • **TESLA ŞOK**.
- **16 Overdrive Kartı:** İlk 12 çekirdek karta ek olarak **Güdümlü Ark** (`HOMING_ARC`), **Vampir Kalkan** (`VAMPIRIC_SHIELD`), **Bumerang Mermi** (`REVERSAL_ROUND`) ve **Büyüyen Atış** (`GROWTH_SHOT`).
- **4 Kart Sinerjisi (`CARD_SYNERGIES`):** İki uyumlu kart toplandığında tetiklenen ek bonuslar (*Kaotik Kasırga*, *Sekme Ağı*, *İstikrarlı Dev*, *Ölümsüz Düellocu*).
- **5 Arena Mutatörü:** `NORMAL`, `DÜŞÜK G`, `TEK MERMİ`, `KAOS SEKME`, `HIZLI ALAN`.
- **6 Arena & Dinamik Mekanikler:** `SİBER`, `DÖKÜM`, `UZAY`, `KANYON`, `ASANSÖR` (`REACTOR`: hareketli piston + zincirleme patlayan TNT varilleri) ve `GEÇİT` (`PORTAL_LAB`: çift yönlü ışınlanma geçitleri + kasa siperi).

### Ses, Erişilebilirlik, Killcam, Atölye & Portal Paketleme
- **Web Audio Synth Engine:** Master `DynamicsCompressorNode`, bağımsız **SFX** ve **Müzik/Ritim** ses düzeyi kaydırıcıları, yeni arena/sinerji efektleri (`PORTAL_WARP`, `BARREL_BLAST`, `SYNERGY_UNLOCK`, `TRIAL_CLEAR`), iOS Safari sessiz-tampon kilit açma ve reklam/platform sessize alma desteği.
- **Son Vuruş Tekrarı (`0.45x` Killcam):** [ReplayRecorder](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/render/replayRecorder.mjs) ile maç sonu son 110 karelik anın yavaş çekim tekrarı.
- **Atölye, Çift Dil (`TR | EN`), Erişilebilirlik & Başarımlar:** Canlı `TR | EN` dil değişimi, P1 Elmas / P2 Altıgen **Renk Körlüğü Yüksek Kontrast Modu**, vektör önizlemeli 8 silahlık **Codex**, bağımsız **P1 / P2 iz temaları (6 Tema)**, **14 Başarım** ve `prefers-reduced-motion` desteği (`localStorage` v2 şeması).
- **Portal & PWA Hazırlığı:** PokiSDK v2 (`commercialBreak`, `rewardedBreak`) + CrazyGames SDK v3 (`init`, `ad.requestAd`, `game.settings.muteAudio`) uyumu ve [scripts/package-portal.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/package-portal.mjs) ile `dist/web/` çevrimdışı PWA çıktısı.

---

## Kontroller

| Eylem | Klavye / Fare | Dokunmatik | Gamepad |
| :--- | :--- | :--- | :--- |
| **P1 Ateş / Başlat** | `Space`, `W`, `A`, `D`, Sol Tık | Tek kişide tüm arena / 2P'de sol ekran | `A` / `X` / `RB` / `RT` |
| **P2 Ateş (2P Mod)** | `↑`, `Enter`, `NumpadEnter`, Sağ Tık | 2P'de sağ ekran | 2. Bağlı Gamepad |
| **Kart Seçimi** | `1`, `2`, `3` | Kart butonuna dokunma | D-Pad Sol / Yukarı / Sağ |
| **Menü / Duraklat** | `Esc` | Üst HUD `AYARLAR` | `Start` (`Menu`) / `B` |

---

## Geliştirme, Derleme & Doğrulama Komutları

Proje `src/` altında modüler ES modülleriyle geliştirilir ve [scripts/build.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/scripts/build.mjs) ile tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) (`< 500 KB`) dosyasına derlenir:

```powershell
# Tek dosya build (strict ES + boyut doğrulamasıyla)
node scripts/build.mjs

# Portal / PWA dağıtım paketi (dist/web/)
node scripts/package-portal.mjs

# Opsiyonel yerel/LAN P2P WebSocket relay sunucusu (varsayılan ws://0.0.0.0:8787)
node scripts/relay-server.mjs

# Simülasyon, fizik, AI, kart, replay, P2P, kalıcılık ve portal adaptör birim testleri
node --test tests/unit/*.test.mjs

# Tarayıcı E2E testleri (file:// açılış, masaüstü + mobil emülasyon, Görevler, Poligon, Killcam, 2-Sekme P2P)
python -m pytest tests/e2e -v
```
