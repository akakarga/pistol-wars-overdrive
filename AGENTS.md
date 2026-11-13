# AGENTS.md — Engineering Rules & Workspace Contract

Bu dosya, `c:\Users\gokha\OneDrive\Desktop\Oyun` projesi için bağlayıcı mühendislik kurallarını tanımlar.

---

## 1. Mimari Değişmezler (Invariants)

1. **Tek Dosya Çift Tık Garantisi:** Geliştirme `src/` altında modüler ES modülleriyle yapılır; `node scripts/build.mjs` komutu tüm JS/CSS/HTML yapısını **sıfır harici bağımlılıkla** kök dizindeki tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) çıktısına derler (`file://` CORS hatası sıfır olmalı).
2. **Simülasyon / Render Ayrımı:**
   - `src/core/*` modülleri **asla** `window`, `document`, `ctx`, `canvas` veya `AudioContext` globaline doğrudan erişemez. Böylece tüm fizik, çarpışma, kart/mutator sinerjileri ve AI kararları Node içinde saf birim testlerle koşabilir.
   - Ses ve FX tetiklemeleri simülasyonun döndürdüğü olay kuyruğu (`events[]`) ya da açık callback arayüzü üzerinden `renderer` ve `soundEngine` katmanlarına aktarılır.
3. **Sabit Dünya Uzayı & `60 Hz` Sabit Zaman Adımı:**
   - Dünya boyutları sabittir (`WORLD_W = 1280`, `WORLD_H = 720`, `ARENA_*`).
   - Simülasyon `FIXED_DT_MS = 1000 / 60` adımıyla ilerler; `requestAnimationFrame` biriktiricisi (`accumulator`) kare hızı farklarını (`60Hz` vs `144Hz`) eritir.
4. **Sürekli (Swept) Çarpışma & Yan Etkisiz Sorgular:**
   - Her mermi `prevX`/`prevY`/`justSpawned` taşır; çarpışma sırası `t` zamanına göre sıralanır (`segmentHitsRect`, `segmentDistSq`).
   - `Gun.canShoot()` asla durum değiştirmez veya ses çalmaz; hızlı dolum yalnızca `shoot()` içinde yürütülür.
5. **Doğruluk & Veri Güvenliği:**
   - `localStorage` okuma/yazma işlemleri her zaman `try/catch` ve şema doğrulaması içindedir.
   - Sahte skor/telemetri yasaktır; tüm kariyer/başarım değerleri gerçek oyun olaylarından üretilir.
6. **UTF-8 BOM Yasağı:** Tüm `.html`, `.js`, `.mjs`, `.css`, `.json`, `.md` dosyaları BOM'suz UTF-8 yazılır.

---

## 2. Doğrulama & Komutlar

- **Tek Dosya Derleme:**
  ```powershell
  node scripts/build.mjs
  ```
- **Birim Testleri (Simülasyon, Fizik, AI, Kart/Kalıcılık):**
  ```powershell
  node --test tests/unit/*.test.mjs
  ```
- **Uçtan Uca Tarayıcı Testleri (Playwright + Pytest):**
  ```powershell
  python -m pytest tests/e2e -v
  ```
- Her kod değişikliği sonrası derleme + birim testleri + E2E çalıştırılmadan iş tamamlanmış sayılmaz.

---

## 3. Özel Alt Ajan (Subagent) Rolleri

Gerektiğinde paralel çalışma ve bağımsız denetim için tanımlı alt ajan rolleri:
- `game-systems-architect`: Simülasyon determinizmi, fizik/çarpışma matematiği, silah/kart dengesi ve AI tasarımı.
- `game-feel-audio-artist`: Canvas 2D görsel cila, UI/HUD tipografi/OKLCH uyumu, Web Audio sentez ve `prefers-reduced-motion` kontrolü.
- `game-qa-playtester`: Playwright gerçek tarayıcı + mobil emülasyon testleri, regresyon avcılığı ve kenar durum stres testleri.
