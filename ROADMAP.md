# ROADMAP.md — PISTOL WARS: RECOIL OVERDRIVE Master Program

Bu program, mevcut tek dosya arcade çekirdeğini ticari web portalı ve lokal parti kalitesinde bitmiş bir ürüne taşımak için 5 fazdan oluşur. Her faz doğrulanabilir test ve çalışan yapı (*single-file build*) üreterek kapanır.

---

## Faz 1 — Çekirdek Fizik, Dürüst Nişan ve Mobil Sağlamlaştırma *(TAMAMLANDI)*
- [x] Sabit `1280×720` mantıksal dünya uzayı (`WORLD_W/H`, `ARENA_LEFT/RIGHT/TOP/BOTTOM`) ve viewport ölçekleme
- [x] `Gun.getBarrelPose()` + açısal atış + engel/duvarda duran `raycastArena()` lazer nişangahı
- [x] Sürekli süpürmeli çarpışma (`segmentHitsRect` / `segmentDistSq`) + normal bazlı `BUMPER` sekmesi
- [x] Kalkan kırılma i-frame koruması (`22` kare) ve yan etkisiz (`pure`) `canShoot()`
- [x] Eşit Dinamik (`MIRROR`) modu, `20s+` Sudden Death duvar daralması, Web Audio iyileştirmeleri, `localStorage` kalıcılığı

---

## Faz 2 — Mühendislik Altyapısı, Sabit Zaman Adımı & Modüler Motor *(SIRADAKİ)*
**Hedef:** Tek `3.646` satırlık dosyayı temiz simülasyon/render/audio/input modüllerine ayırmak, `60 Hz` deterministik fizik döngüsü kurmak ve otomatik test altyapısını çalıştırmak.
1. Modüler `src/` yapısı (`core/`, `audio/`, `input/`, `render/`, `ui/`, `styles/`) + sıfır dış bağımlılıklı Node bundler (`scripts/build.mjs`) -> standalone tek `index.html` (`file://` ve web uyumlu).
2. **`60 Hz` Fixed Timestep Accumulator:** `FIXED_DT_MS = 1000 / 60` (`dt = 1.0`) ile 60Hz/120Hz/144Hz monitörlerde birebir aynı fizik.
3. Harici Google Fonts bağımlılığından kurtulmuş çevrimdışı/sandbox güvenli tipografi yığını.
4. **Otomatik Test Paketi:**
   - Node `node:test` simülasyon & fizik birim testleri (`tests/unit/*.test.mjs`)
   - Python `pytest` + Playwright tarayıcı E2E testleri (`tests/e2e/test_game.py` — masaüstü + `390×844` gerçek mobil emülasyon + `0` konsol hatası).

**Çıkış Kriteri (DoD):** Eski ve yeni tüm mekanikler Node + Playwright testlerinden hatasız geçer; `index.html` doğrudan `file://` ile açılıp oynanabilir.

---

## Faz 3 — Oynanış Derinliği: Yeni Silahlar, Overdrive Kart Seçimi & Mutatorlar
**Hedef:** *ROUNDS* benzeri raund arası strateji + yeni silah mekanikleriyle her maçı özgün kılmak.
1. **3 Yeni İmza Silah:**
   - `ROCKET` (*Kıvılcım Bazuka*): Ağır geri tepme, alan patlaması (`AOE` splash hasarı/itme + kalkan/kutu kırma + duvar daraltıcı etki).
   - `BURST` (*Taktik Üçlü*): Tek tetikte 3 hızlı art arda atış (`pendingBursts` kuyruğu), havada merdiven tırmanışı hissi.
   - `SHOCK` (*Ark Şok Tabancası*): Yüksek hız + hedefi/kalkanı savuran elektrik darbesi ve yüksek parry gücü.
2. **Yeni İkmal Kutuları:** `GIANT` (*Dev Mermi* — geniş mermi & parry üstünlüğü) ve `MAGNET` / `FAST_COOLDOWN` veya `MULTI_BOUNCE`.
3. **Overdrive Kart Seçimi (`KART DÜELLOSU` Kuralı):**
   - Raund sonunda kaybeden oyuncuya öncelik veren 3 kartlık seçim modalı (`+1 Sekme`, `Dev Mermi`, `Başlangıç Kalkanı`, `Hızlı Dolum +%25`, `Ağır Geri Tepme`, `Patlayıcı Kritik`, `Zırh Delici`, `Ekstra Yayılma`).
   - Yapay zeka da kendi durumuna göre akıllı kart seçer.
4. **Opsiyonel Raund Mutatorları:** *Düşük Yerçekimi*, *Rüzgar Tüneli*, *Büyük Mermiler*, *Tek Mermi*.

**Çıkış Kriteri (DoD):** Kart seçimi hem PvP hem AI'da simetrik/adil çalışır; tüm yeni silah/kart/mutator mekanikleri birim + E2E testleriyle doğrulanır.

---

## Faz 4 — Arcade Merdiveni, Gamepad, Ses/Görsel Cila & Başarımlar
**Hedef:** Tek oyunculu kariyer amacı + lokal 2P kontrolcü + yüksek üretim kalitesi.
1. **5 Aşamalı Arcade Turnuvası (`ARCADE` Modu):** Sırayla Cyber Çaylak -> Foundry Muhafızı -> Canyon Yıkıcı -> Orbital Sniper -> **OVERDRIVE MİMAR (Boss)** (başlangıç kalkanlı & agresif AI).
2. **Dual Gamepad API:** `navigator.getGamepads()` her kare taraması, P1/P2 hot-plug slot atama, radial deadzone ve kenar tetiklemeli ateş.
3. **Web Audio & Görsel Juice Yükseltmesi:**
   - iOS Safari silent-buffer kilidi + `AudioContext.currentTime` lookahead beat zamanlayıcısı.
   - Parry kombo sayacı (`2x PARRY!`, yükselen pentatonik nota), namlu dumanı/iz temaları.
   - Erişilebilirlik: `prefers-reduced-motion` desteği ve menüden *Sarsıntı/Flaş Azaltma* anahtarı.
4. **Başarımlar & Kozmetik Atölye:** Gerçek oyun içi veriye bağlı ~10 başarım ve açılabilir silah izi/nişangah renkleri (`localStorage` v2 şeması + v1 otomatik göç).

**Çıkış Kriteri (DoD):** Arcade tamamlama akışı, başarım açılımı, kozmetik seçimi, gamepad polling mock/unit testi ve reduced-motion doğrulanır.

---

## Faz 5 — Portal & Mobil Dağıtım Paketlemesi
1. Tek dosya çıktı boyut denetimi (`< 500 KB`), Poki/CrazyGames `gameplayStart`/`gameplayStop` arayüz kancası (`adapter` soyutlaması).
2. Offline PWA / Service Worker opsiyonel paketi (`dist/portal/`), ikon seti ve tam E2E regresyon paketi.
3. Son kullanıcı kılavuzu (`README.md`) ve sürüm etiketi (`v2.0`).
