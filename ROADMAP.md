# ROADMAP.md — PISTOL WARS: RECOIL OVERDRIVE Master Program

Bu program, projeyi tek dosya prototipten doğrulanabilir testlere, yüksek oyun hissine ve yayın kalitesine sahip tam bir arena düellosu ürününe taşımak için 5 faz halinde planlanmış ve uygulanmıştır.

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
- [x] Tek dosya boyut doğrulaması (`< 500 KB` zorunluluğu — şu an ~235 KB)
- [x] PokiSDK / CrazyGames `gameplayStart` / `gameplayStop` / `happyTime` yaşam döngüsü bağdaştırıcısı ([src/platform/portalAdapter.mjs](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/src/platform/portalAdapter.mjs))
- [x] Son kullanıcı & geliştirici rehberi ([README.md](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/README.md)) ve tam birim + E2E regresyon paketi
