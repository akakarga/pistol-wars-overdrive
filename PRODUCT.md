# PRODUCT.md — PISTOL WARS: RECOIL OVERDRIVE

- **register:** product (tactical web arcade game + HUD/overlay UI)
- **runtime-invariant:** Zero-install browser arcade duel; standalone single-file output (`index.html`, `<960 KB` cap, `874.6 KB` current build) that runs immediately via double-click `file://`, static HTTP, and web portals without external APIs or build friction for end players.
- **primary-language:** Bilingual Turkish & English UI (`tr` / `en`), pure deterministic Canvas 2D + optional zero-copy WebGL2 shader overlay + Web Audio API simulation.

---

## 1. Product Vision & Core Player Fantasy

*"Silahın geri tepmesi senin kanatların: tek tuşla havada süzül, mermiyi havada parçala, düelloyu çevir."*

**PISTOL WARS: RECOIL OVERDRIVE**, yürüme veya zıplama tuşu olmadan hareketi, yön değişimini ve nişanı tamamen silahın **fiziksel geri tepmesine (Newton's 3rd Law locomotion)** bağlayan, yüksek beceri tavanlı ve yüksek tempolu 1v1 fizik düello oyunudur.

### Target Audience
1. **Lokal Parti / Çift Kişilik Oyuncular (2P Couch / Split-Touch / Dual Gamepad):** Aynı klavyeyi, tableti veya iki kontrolcüyü paylaşarak 60–90 saniyelik gürültülü, komik ama adil düellolar atmak isteyen oyuncular (*Rooftop Snipers* + *ROUNDS* kitlesi).
2. **Solo Arcade / Beceri Avcıları (1P):** Tek başına yapay zeka merdivenini tırmanmak, seri rekoru kırmak, parry/sekme trick-shot başarımlarını avlamak ve kozmetik stiller açmak isteyen oyuncular (*GunSpin* + *Johnny Trigger* kitlesi).
3. **Web Oyun Portalı Ziyaretçileri (Poki / CrazyGames / itch.io / Mobil Tarayıcı):** İlk 3 saniyede yüklenen, eğitim metni okumadan tek tıkla savaşa sokan tarayıcı oyuncuları.

---

## 2. Core Verbs & Core Gameplay Loop

1. **Primary Verb — ATEŞ ET / TEK EYLEM (`SHOOT = IMPULSE + ROTATION FLIP`):**
   - Tek tık/tuş hem namlu doğrultusunda mermi çıkarır hem silahı geriye/yukarı iter, yönünü (`facing`) tersine çevirir ve tork uygular.
2. **Micro Skill Stack:**
   - **Aktif Hızlı Dolum:** Şarjör %62+ iken basılan ateş, dolumu anında tamamlar ve ekstra tiz ses + yeşil parıltıyla ödüllendirir.
   - **Son Mermi Kritiği:** 2+ kapasiteli silahlarda son mermi daha hızlı uçar ve tahta engelleri deler.
   - **Havada Mermi Çarpışması (Swept Parry):** Karşıdan gelen mermiyi mermiyle vurup kıvılcım + hit-stop üretir; seri parry kombosu tutar.
   - **İkmal Kontrolü & Çevre Sekmeleri:** Arena ortasındaki ikmal kutularına ateş ederek ya da dokunarak kalkan, lazer, seri atış veya dev mermi kazanma; duvar ve bumper sekmesiyle köşe vuruşları yapma.
3. **Macro Retention Loop:**
   - **Raund İçi:** Gerilimli düello -> `20s` sonrası Sudden Death duvar daralması.
   - **Raund Arası (Kart Modu / Turnuva):** Kaybedene öncelik veren **Overdrive Kart Seçimi** (*ROUNDS* tarzı yakalama ve build çeşitliliği) + opsiyonel **Arena Mutatorları**.
   - **Maç Sonrası:** Kalıcı kariyer istatistikleri, Arcade Merdiveni aşama ilerlemesi, beceri başarımları ve kozmetik silah/iz açılımları.

---

## 3. Product Pillars & Anti-References

### Non-Negotiable Pillars
1. **Cihazdan Bağımsız Adalet:** Tüm fizik sabit `1280×720` dünya uzayında ve `60 Hz` sabit zaman adımıyla (`accumulator`) hesaplanır; 390px mobil, 60Hz laptop veya 144Hz masaüstünde mermi hızı, zıplama yüksekliği ve tepki süresi birebir aynıdır.
2. **Dürüst Nişan, Dürüst Çarpışma:** Lazer çizgisi merminin gerçek çıkış açısını gösterir ve engellerde kesilir; hızlı mermiler sürekli (swept) segman çarpışmasıyla tünelleme yapmaz.
3. **Sıfır Sahte İlerleme (No Pay-to-Win, No Fake Telemetry):** Tüm skorlar, parry sayıları, seri rekorları ve açılımlar gerçek oyun olaylarından doğar; kalıcı ilerleme tek yönlü beceri/kozmetik açılımı sunar, PvP adaletini bozan harici stat satışı içermez.
4. **İlk 3 Saniye Kuralı:** Sayfa açıldığında gereksiz hikâye veya ağır yükleme yok; oyuncu anında arenayı ve kendi silahını görür, tek tıkla düelloyu başlatır.

### Explicit Anti-References
- **Ücretsiz P2W Yükseltme Döngüsü:** Tek oyunculuda para kasıp silah hasarını sonsuza çıkararak PvP'yi bozan sistemler yok.
- **Yavaş / Metin Boğucu Eğitim:** Oynanışın ortasında zorunlu okuma duvarları yok.
- **AI Slop / Aşırı Neon Karmaşası:** Mermilerin, lazerin ve silah siluetinin okunmasını bozan gereksiz neon sis, çok renkli gradyan metin veya sahte gösterge panelleri yok.
