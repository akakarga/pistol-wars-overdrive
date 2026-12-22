<div align="center">

<a href="https://akakarga.github.io/pistol-wars-overdrive/">
  <img src="./docs/media/banner.svg" alt="PISTOL WARS: RECOIL OVERDRIVE" width="100%" />
</a>

<br />

### *Silahın geri tepmesi senin kanatların: tek tuşla havada süzül, mermiyi havada parçala, düelloyu çevir.*
<sub>One-button Newtonian physics 2D duel arena — zero dependencies, offline single-file HTML &amp; installable PWA.</sub>

<br />

<a href="https://akakarga.github.io/pistol-wars-overdrive/">
  <img src="https://img.shields.io/badge/%E2%96%B6%20HEMEN%20OYNA%20%E2%80%A2%20PLAY%20LIVE-38bdf8?style=for-the-badge&logo=googlechrome&logoColor=090d16" alt="Play Live on GitHub Pages" height="36" />
</a>

<br />
<br />

[![Deploy to GitHub Pages](https://github.com/akakarga/pistol-wars-overdrive/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/akakarga/pistol-wars-overdrive/actions/workflows/deploy-pages.yml)
![Single-File Bundle](https://img.shields.io/badge/Single--File_Bundle-899.0_KB-0ea5e9?style=flat-square)
![Dependencies](https://img.shields.io/badge/Runtime_Deps-0_(Zero)-10b981?style=flat-square)
![Verified Tests](https://img.shields.io/badge/Tests-143_Unit_%2B_26_E2E-6366f1?style=flat-square)
![Balance Sim](https://img.shields.io/badge/10k--Match_Sim-45.7%25--53.7%25_WR-f59e0b?style=flat-square)
![Languages](https://img.shields.io/badge/UI-TR_%7C_EN-f43f5e?style=flat-square)
[![License: All Rights Reserved](https://img.shields.io/badge/License-All_Rights_Reserved-f59e0b?style=flat-square)](./LICENSE)

</div>

---

## Canlı Oynanış Vitrini

<div align="center">
  <a href="https://akakarga.github.io/pistol-wars-overdrive/">
    <img src="./docs/media/hero-mirror-vault.png" alt="MIRROR_VAULT live 45-degree crystal ricochet duel" width="100%" />
  </a>
  <p><sub><b>AYNA (MIRROR_VAULT)</b> — 45° kristal periskop aynalarıyla 90° bilardo sekmeleri, kırılan merkez sandıkları ve 12. saniye Arena Dalgası (<code>DALGA</code>).</sub></p>
</div>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/media/arena-chrono.png" alt="CHRONO time dilation arena" width="100%" />
      <sub><b>KRONO (CHRONO)</b> — Merkez <code>0.42x</code> zaman bükme kubbesi &amp; hızlandırılmış şarjör dolumu</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/media/arena-prism.png" alt="PRISM crystal split arena" width="100%" />
      <sub><b>PRİZMA (PRISM)</b> — Mermiyi 2'ye bölen kristal, ikiz <code>+35%</code> hız kapıları &amp; Verlet parçalama</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/media/command-center-menu.png" alt="Split-Deck Command Center Menu" width="100%" />
      <sub><b>Komuta Merkezi Menüsü</b> — Canlı AI maçı üzerinde 10 Mod, 8 Parti Önayar (<code>4×2</code>), 10 Arena (<code>5×2</code>) &amp; Asimetrik Silah</sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/media/workshop-codex.png" alt="Workshop Codex and Live Synergy Preview" width="100%" />
      <sub><b>Atölye &amp; 39/39 Canlı Önizleme</b> — 18 Kart &amp; 21 Sinerji için canlı mini-arena animasyon penceresi</sub>
    </td>
  </tr>
</table>

---

## Neden Farklı? (Tek Tuş, Tam Fizik)

Yürüme veya zıplama tuşu yok. Her tetik çekişi Newton'un 3. yasasıyla hem namlu doğrultusunda mermi çıkarır hem de silahını geri teper, döndürür ve havada tutar:

- **Odak & Hava Freni (`Hold >= 90ms / 420ms`):** Ateş tuşunu basılı tutarak havada yavaşla, açını kilitle ve bırakırken 12 silahın tamamına özel imzalı **Focus Snap-Shot** ile nişanı noktala.
- **Aktif Dolum & Altın Kilit (`%62–%76` Altın Bölge):** Şarjör çubuğu yeşile döndüğünde anında dolu şarjöre geç; erken basmadan doğrudan altın banda denk getirirsen **`ALTIN KİLİT!` (Kritik)** kazan.
- **Refleks Saptırma Rallisi (`Point-Blank Deflect`):** Yakın mesafeden gelen rakip mermisine son anda karşılık verip mermiyi hızlanarak (`+24% / +14%`) geri yansıt ve yükselen 2x/3x+ **Ralli** zinciri kur.
- **Aşama Zafer Taslağı & Hayatta Kalma Hamlesi:** `ARCADE`, `GÜNLÜK` ve `BOSS RUSH` aşama geçişlerinde kart dizilimini koruyup sinerji ağırlıklı zafer kartı seç (kusursuz temizlemede Nadir+ garanti & `+1` yenileme); Hayatta Kalma'da her 3. dalgada kart yerine `+1 Can` veya `Kalkan + Yenileme` seçimi yap.
- **12. Saniye Arena Dalgası (`Arena Surge`):** Her arenanın 12. saniyede tetiklenen kendi imza mekanik yükseltmesi maç temposunu zirveye taşır.
- **Sıfır Kurulum, Sıfır Sunucu Zorunluluğu:** Tarayıcıda anında oyna, PWA olarak kur veya kök dizindeki tek [`index.html`](./index.html) dosyasını çift tıklayarak (`file://`) internet olmadan aç.

---

## İçerik Özeti (Faz 55)

| Kategori | Kapsam | Öne Çıkanlar |
| :--- | :---: | :--- |
| **Oyun Modları** | **10 Mod** | `VS AI`, `2P Ekran`, `Arcade Kupa (5)`, `Hayatta Kalma`, `Günlük (7 Gün Takvim + Madalya)`, `Boss Rush (5 Boss + 4 Isı)`, `Görevler (12)`, `Turnuva (Solo Kupa / 2P / Karma)`, `Poligon`, `Online 1v1 P2P` |
| **Etkileşimli Arenalar** | **10 Arena (`5×2`)** | `SİBER`, `DÖKÜM`, `UZAY`, `KANYON`, `ASANSÖR`, `GEÇİT`, `TÜRBİN`, `PRİZMA`, `KRONO`, `AYNA` |
| **İmza Silahlar** | **12 Silah** | Asimetrik P1/P2 seçimi, `LADDER` merdiveni, Bronz/Gümüş/Altın silah ustalığı prestiji |
| **Overdrive Kartları** | **18 Kart • 21 Sinerji** | Her kart en az 2 sinerjiye katılır; **39/39 canlı mini-arena önizlemesi** |
| **Boss Kadrosu** | **5 Özel Boss** | `IRON TURTLE`, `VOLT PHANTOM`, `OMEGA AEGIS`, `PRISM WEAVER`, `CHRONO WARDEN` (`TIME_STOP_PULSE`) |
| **Kurallar & Önayarlar** | **11 Mutatör • 8 Önayar** | Özel Kural Laboratuvarı (yerçekimi, hız, sekme, kalkan) + paylaşılabilir tohumlu meydan okuma URL'si |
| **Görsel & Ses Motoru** | **Canvas 2D + WebGL2 + WebAudio** | Zero-copy WebGL2 ışık/şok dalgası (`ULTRA / CRT / CLEAN`), 10 arena müzik motifi, stereo panlama |
| **Tekrar & Analitik** | **Dual-Clip Killcam + `2×2` SVG** | `SON` + `★ EN İYİ` Killcam (`.webm`/`.json`), `1200×630` PNG Zafer Kartı, QR Davet, 20 Başarım, 8 Pilot Ünvanı |

<details>
<summary><b>10 Etkileşimli Arena & 12. Saniye Arena Dalgası (Tıkla / Aç)</b></summary>

| Arena | Temel Mekanik | 12. Saniye Arena Dalgası (`Surge`) |
| :--- | :--- | :--- |
| **SİBER (`CYBER`)** | Çift EMP Kapasitör kulesi (`265px` şok + mermi temizleme) | Kapasitörler anında şarj olup aşırı yüklenir |
| **DÖKÜM (`FOUNDRY`)** | Termal yükseltici hava + alevli hızlandırma (`+25%`, `+1` sekme) | Alev bacası güçlenip ekstra termal dalga yayar |
| **UZAY (`ORBITAL`)** | Merkez yerçekimi kuyusu (mermi bükme + düşük yerçekimi süzülme) | Çekim alanı yoğunlaşıp mermileri daha sert saptırır |
| **KANYON (`CANYON`)** | Yenilenen ahşap siper sandıkları | Merkez siperler yenilenip ikmal bırakır |
| **ASANSÖR (`REACTOR`)** | Hareketli piston bariyer + zincirleme patlayan TNT varilleri | Piston hızlanır & TNT varilleri tazelenir |
| **GEÇİT (`PORTAL_LAB`)** | Çift yönlü ışınlanma geçitleri (hem silah hem mermi, `+20%` çıkış hızı) | Geçit çıkış ivmesi aşırı yüklenir |
| **TÜRBİN (`SLIPSTREAM`)** | Çift dikey hava akımı + kayar kinetik tampon | Rüzgâr akımı ve tampon hızı yükselir |
| **PRİZMA (`PRISM`)** | Mermiyi `±15.5°` 2 ışına bölen merkez kristal + ikiz `+35%` hız kapısı | Hız kapıları aşırı yüklenir |
| **KRONO (`CHRONO`)** | Merkez `0.42x` zaman bükme kubbesi + `1.5x` hızlı dolum alanı | **Zaman Aşımı (`Overclock`):** Kubbe `1.45x` mermi hızlandırıcıya döner |
| **AYNA (`MIRROR_VAULT`)** | 4 adet 45° kristal periskop aynası (`90°` sekme, `+15%` hız, `+1` sekme) | **Ayna Rezonansı:** Tüm aynalar aşırı yüklenir (`1.28x` çıkış hızı) |

</details>

<details>
<summary><b>12 Silah & 10.000 Maçlık Headless Denge Sonuçları (Tıkla / Aç)</b></summary>

`node scripts/balance-sim.mjs --matches=10000` (`SEED=20261115`, 144 sıralı çift × 10 arena + FT3 Kart Düelloları):
- **Taraf Simetrisi:** `Blue %49.19` / `Red %50.81` (`%0.00` berabere, ortalama `9.31s`)
- **Tüm 12 Silah (`N = 1078` / silah, tamamı `%45.73–%53.71` bandında):**
  `MINIGUN %53.71` • `MORTAR %53.43` • `FLAK %52.41` • `MAGNUM %51.86` • `BURST %51.21` • `RAILGUN %49.91` • `SAW %48.79` • `PISTOL %48.70` • `SHOTGUN %48.61` • `SHOCK %48.61` • `SMG %47.03` • `ROCKET %45.73`
- **Tüm 18 Overdrive Kartı (FT3 yakalama tabanı `%42.79`):**
  Tamamı `-3.9pp` ile `+5.6pp` arasında dengeli (`THRUST_RECOIL +5.6pp`, `RICOCHET_SPLIT +4.1pp`, `TURBO_CHAMBER -3.9pp`).

</details>

---

## Kontroller

| Eylem | Klavye / Fare | Dokunmatik (Mobil / Tablet) | Gamepad |
| :--- | :--- | :--- | :--- |
| **P1 Ateş / Odak (Basılı Tut)** | `Space`, `W`, `A`, `D` *(veya 4 anti-ghosting düzeni)*, Sol Tık | Tek kişide tüm ekran / 2P'de sol yarı | `A` / `X` / `RB` / `RT` |
| **P2 Ateş / Odak (2P Mod)** | `↑`, `Enter`, `L`, `O`, `P`, Sağ Tık | 2P'de sağ yarı | 2. Bağlı Gamepad |
| **Kart Seçimi / Yenile** | `1`, `2`, `3` / `R` | Kart / Yenile butonuna dokunma | D-Pad + `A` / `Y` |
| **Menü / Duraklat** | `Esc` | Üst HUD `AYARLAR` | `Start` (`Menu`) / `B` |

---

## Mimari & Derleme Hattı

Tüm fizik, çarpışma, AI, kart sinerjisi ve kalıcılık mantığı `src/core/*` altında **DOM/Canvas/Audio bağımlılığı olmadan** çalışır; bu sayede hem Node birim testleri hem de 10.000 maçlık headless denge simülasyonu doğrudan gerçek oyun motoru üzerinde koşar.

```mermaid
flowchart LR
    Core["src/core/*<br/>Pure 60Hz Simulation, Physics, AI, Modes"] -->|Events + Snapshots| Audio["src/audio/soundEngine.mjs<br/>10-Motif WebAudio Synth"]
    Core -->|Render State| Render["src/render/*<br/>Canvas 2D + WebGL2 + Verlet + Replay"]
    Core <-->|Local / WebRTC / WS| Net["src/network/*<br/>P2PSession + ISO-18004 QR SVG"]
    Core <--> UI["src/ui/domController.mjs<br/>HUD, Menu, 2x2 SVG Analytics"]
    Audio & Render & Net & UI --> Build["scripts/build.mjs<br/>Zero-Dep Bundler (21 Modules)"]
    Build --> Single["index.html (899.0 KB)<br/>Double-Click file:// Standalone"]
    Build --> Portal["scripts/package-portal.mjs<br/>dist/web/ Offline PWA"]
    Portal --> Pages["GitHub Actions → GitHub Pages<br/>akakarga.github.io/pistol-wars-overdrive"]
```

---

## Geliştirme, Test & Paketleme

Gereksinimler: **Node.js 20+** (derleme, birim testleri, denge simülasyonu, PWA paketleme) ve isteğe bağlı **Python 3 + Playwright** (tarayıcı E2E testleri).

```powershell
# 1. Tek dosya standalone derleme (21 modül -> index.html, < 960 KB)
node scripts/build.mjs

# 2. Çevrimdışı PWA / web portal paketi (dist/web/ -> 5 dosya)
node scripts/package-portal.mjs

# 3. Birim testleri (143 test — simülasyon, fizik, AI, kartlar, replay, P2P, kalıcılık)
node --test tests/unit/*.test.mjs

# 4. 10.000 maçlık headless silah & kart denge simülasyonu
node scripts/balance-sim.mjs --matches=10000

# 5. Tam tarayıcı E2E testi (26 Playwright testi — masaüstü, mobil dikey/yatay, P2P, PWA)
python -m pytest tests/e2e -v

# 6. Opsiyonel yerel/LAN P2P WebSocket relay sunucusu (varsayılan ws://0.0.0.0:8787)
node scripts/relay-server.mjs
```

### Önemli Dosyalar
- [`index.html`](./index.html) — Sıfır bağımlılıklı, çift tıkla açılan tam oyun derlemesi (`899.0 KB`)
- [`scripts/build.mjs`](./scripts/build.mjs) & [`scripts/package-portal.mjs`](./scripts/package-portal.mjs) — Tek dosya & PWA dağıtım araçları
- [`scripts/balance-sim.mjs`](./scripts/balance-sim.mjs) — Deterministik headless denge test aracı
- [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml) — Otomatik test kapılı GitHub Pages dağıtımı
- [`LICENSE`](./LICENSE) — Tüm Hakları Saklıdır (Yalnızca inceleme amaçlı; izinsiz kopyalama, dağıtım ve ticari kullanım yasaktır)
- [`PRODUCT.md`](./PRODUCT.md) • [`DESIGN.md`](./DESIGN.md) • [`AGENTS.md`](./AGENTS.md) — Ürün vizyonu, görsel tasarım ilkeleri ve mühendislik kuralları
