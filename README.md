# PISTOL WARS: RECOIL OVERDRIVE

**Tek tuşla ustalaşılan, fizik tabanlı 2D taktik arena düellosu.** Her atış seni geri teper, namlunu çevirir ve havada tutar; nişan almak, ikmal yakalamak, mermi çarpıştırmak ve doğru anda tetik çekmek tamamen geri tepme fiziğine bağlıdır.

Tek başına çevrimdışı (`file://`) çalışabilen tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) çıktısına derlenir ve hiçbir harici sunucu ya da font bağımlılığı içermez.

---

## Öne Çıkan Özellikler

### 4 Oyun Modu
- **VS AI:** `ÇAYLAK`, `USTA` ve `EFSANE` seviyelerinde taktik yapay zekaya karşı düello.
- **2P EKRAN:** Aynı klavye, fare veya çift gamepad ile iki kişilik yerel düello.
- **ARCADE KUPA:** 5 aşamalı turnuva merdiveni — finalde başlangıç kalkanlı **OMEGA AEGIS** Boss'u.
- **HAYATTA KALMA (SURVIVAL):** 3 canla başlanan sonsuz dalga maratonu; temizlenen her dalgada Overdrive Kart seçimi, dönen arenalar ve her 5. dalgada Boss karşılaşması.

### 8 İmza Silah & Kart Sinerjileri
- **VIPER .45** • **HELLFIRE ÇİFTE** • **VOLT-X RAILGUN** • **VECTOR SMG** • **SEKMELİ MAGNUM** • **HYDRA ROKET** (alan patlaması + bumper oklüzyonu) • **APEX ÜÇLÜ** (3 atışlık burst merdiveni) • **TESLA ŞOK** (rakipleri yavaşlatan ve karşı mermileri bozan EMP darbesi).
- **KART DÜELLOSU (`CARDS`):** Raund kaybedene 3 rastgele Overdrive Kartı sunulur (*Sekme Ustası*, *Çift Namlu*, *Turbo Mekanizma*, *Ağır Kalibre*, *Aegis Çekirdeği*, *Tüy Gövde*, *Taktik Lazer*, *Geniş Şarjör*, *Delici Çekirdek*, *Patlayıcı Çekirdek*, *İtki Tepmesi*, *Usta Refleks*).
- **5 Arena Mutatörü:** `NORMAL`, `DÜŞÜK G`, `TEK MERMİ`, `KAOS SEKME`, `HIZLI ALAN`.
- **4 Arena & Dinamik Mekanikler:** `SİBER`, `DÖKÜM` (çelik bumper sekmesi), `UZAY` (düşük yerçekimi), `KANYON` (kırılabilir sandıklar) + Sudden Death daralan duvarlar ve Hızlı Dolum.

### Ses, Erişilebilirlik & Atölye
- **Web Audio Synth Engine:** Master `DynamicsCompressorNode`, iOS Safari sessiz-tampon kilit açma, `visibilitychange` duraklatma ve maça duyarlı ritmik lookahead beat döngüsü.
- **Dual Gamepad API:** Hot-plug P1/P2 kontrolcü slotları, analog histerezis ve menü/kart kısayolları.
- **Atölye & Başarımlar:** Gerçek maç verisinden açılan **10 Başarım**, **5 Kozmetik Mermi/İz Teması** ve `prefers-reduced-motion` erişilebilirlik desteği (`localStorage` v2, v1 otomatik göç).
- **Portal Uyumlu:** PokiSDK ve CrazyGames SDK için sıfır bağımlılıklı `gameplayStart` / `gameplayStop` yaşam döngüsü bağdaştırıcısı.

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

Proje `src/` altında modüler ES modülleriyle geliştirilir ve `scripts/build.mjs` ile tek [index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html) (`< 500 KB`) dosyasına derlenir:

```powershell
# Tek dosya build (strict ES + boyut doğrulamasıyla)
node scripts/build.mjs

# Simülasyon, fizik, AI, kart, kalıcılık ve portal adaptör birim testleri
node --test tests/unit/*.test.mjs

# Tarayıcı E2E testleri (file:// açılış, masaüstü + mobil emülasyon)
python -m pytest tests/e2e -v
```
