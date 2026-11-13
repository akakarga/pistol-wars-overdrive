# DESIGN.md — PISTOL WARS: RECOIL OVERDRIVE Visual & Interaction Spec

## 1. Visual Scene & Identity

**Physical Scene Sentence:**
*"Gece yarısı loş bir odada veya hızlı bir tarayıcı sekmesinde, iki arkadaş ya da rekabetçi bir oyuncu yüksek kontrastlı taktik bir düello arenasına bakıyor; mermiler, lazer izleri ve engel kenarları karanlık arka plandan milisaniyede ayırt ediliyor."*

Bu sahne koyu tema gerektirir — dekoratif olduğu için değil, **mermi okunabilirliği, parry zamanlaması ve lazer kontrastı** için.

---

## 2. Color Calibration (OKLCH Disciplined Palette)

Yüzeylerde saf `#000000` ve `#ffffff` yerine lacivert/slate tonlu nötrler kullanılır; vurgu renkleri yalnızca **oyuncu kimliği, tehlike ve telemetri** anlamı taşır:

| Token Role | Value / OKLCH Direction | Usage Rule |
|---|---|---|
| `--bg-void` | `oklch(0.14 0.025 260)` (`#090d16` baz) | Ana sayfa ve derin arena zemini |
| `--surface-panel` | `oklch(0.19 0.03 258 / 0.86)` | HUD, menü modalı ve alt şerit |
| `--border-subtle` | `oklch(0.95 0.01 255 / 0.12)` | Tam çevresel ince çizgi (`1px`, asla kalın yan şerit yok) |
| `--text-primary` | `oklch(0.96 0.01 250)` (`#f8fafc`) | Ana başlıklar, skor ve mermi sayısı |
| `--text-muted` | `oklch(0.71 0.03 255)` (`#94a3b8`) | Yardımcı etiketler ve tuş açıklamaları |
| `--p1-blue` | `oklch(0.76 0.14 225)` (`#38bdf8`) | P1 / Mavi Nişancı kimliği ve kalkanı |
| `--p2-red` | `oklch(0.65 0.22 15)` (`#f43f5e`) | P2 / AI / Tehlike ve Sudden Death uyarısı |
| `--signal-amber` | `oklch(0.77 0.17 75)` (`#f59e0b`) | Kritik son mermi, ikmal ve kırılabilir sandık |
| `--signal-emerald` | `oklch(0.72 0.16 160)` (`#10b981`) | Hızlı dolum ve lazer nişangah aktifliği |

**Yasaklar (`impeccable` + `taste-skill` uyumlu):**
- Kartların sol/sağında kalın süs `border-left`/`border-right` şeritleri kullanma; tam çevre ince sınır (`1px solid`) ve köşe göstergesi kullan.
- Büyük başlıklarda `background-clip: text` gradyan metin kullanma; tek düz yüksek kontrastlı renk + ağırlık kullan.
- Tüm sayısal değerlerde (skor, mermi, maç sayacı, zamanlayıcı) `font-variant-numeric: tabular-nums;` zorunludur.
- Emojileri UI butonlarında veya oyun içi rozetlerde kullanma; tüm ikonlar net tek çizgili SVG olmalıdır.

---

## 3. Typography & Hierarchy

- **Offline-Safe Stack:** `"Outfit", "Segoe UI", system-ui, -apple-system, sans-serif` (UI başlıkları) ve `"JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, monospace` (sayılar, rozetler, tuş ipuçları).
- Harici font erişimi engellenirse (örn. Portal sandbox veya çevrimdışı `file://`), sistem fontları mizanpajı taşırmadan aynı okunabilirliği korumalıdır.
- Menü alt başlıkları max 65ch satır genişliğinde, kısa ve doğrudan fiillerle yazılır (`BAŞLAT`, `DEVAM ET`, `KART SEÇ`, `KAZAN`).

---

## 4. Layout & Spatial Budgets

- **Mantıksal Oyun Alanı:** Sabit `1280 × 720`, arena oyun kutusu `ARENA_LEFT = 16`, `ARENA_RIGHT = 1264`, `ARENA_TOP = 100`, `ARENA_BOTTOM = 678`.
- **HUD Güvenli Bölgesi:** Üst HUD ilk `98px` içinde kalır ve asla aktif savaş alanına taşmaz.
- **Mobil (`<= 720px`) & Dar Pencereler:**
  - Yatay taşma (`scrollWidth > innerWidth`) kesinlikle sıfır olmalıdır.
  - `.fighter-meta` (mermi/kalkan/buff durumu) mobilde de gizlenmeden okunur kalır.
  - `.key-pill` etiketleri `white-space: nowrap` ile bölünmez.
  - Modal paneller `max-height: 92dvh` ve kaydırılabilir iç alana sahip olmalıdır (`h-screen` yerine `dvh`).

---

## 5. Motion, Game Feel & Audio Design

- **Arena İçi Fizik Geri Bildirimi:**
  - `60 Hz` sabit adım akümülatörü ile tutarlı sönümlü yay açısı (`this.angle`), squash & stretch (`scaleX/Y`), kısa vuruş duraksaması (`hitStop`), yavaşlatılmış ölüm (`slowMo`), odaklı kamera yakınlaşması ve RGB kenar darbesi.
  - İkmal kutusu düşmeden önce `▼ İKMAL` düşüş kılavuzu; Sudden Death (`20s+`) başlarken görsel duvar uyarısı.
- **UI Geçişleri & Erişilebilirlik:**
  - Menü/Kart açılış geçişleri `160–240ms`, `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out-quint karakterli); `:active` basışında `scale(0.97)` fiziksel tepkisi.
  - **`prefers-reduced-motion` zorunlu:** Kullanıcı sisteminde azaltılmış hareket açıksa CSS geçişleri kısaltılır/kaldırılır; oyun içinde de sarsıntı/flaş şiddetini düşüren erişilebilirlik seçeneği sunulur.
- **Ses Mimarisi (`SoundEngine`):**
  - iOS Safari silent-buffer kilidi + `AudioContext.currentTime` lookahead zamanlayıcı.
  - Her silah ve kritik olay için ayırt edilebilir tını: kalkan kırılma, hızlı dolum onayı, kutu çarpma, parry serisinde yükselen pentatonik nota, maç sonu akoru.
