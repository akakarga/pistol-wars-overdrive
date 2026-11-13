# COMPETITOR_BENCHMARK.md — Rakip & Pazar Kıyaslama Analizi

Bu analiz, canlı web araştırmaları ve mevcut kod incelemesi ([index.html](file:///c:/Users/gokha/OneDrive/Desktop/Oyun/index.html)) üzerinden çıkarılmıştır.

---

## 1. Doğrudan ve Yakın Rakiplerle Özellik Matrisi

| Oyun | Çekirdek Fiil & Kontrol | Beceri Tavanı | Raund / İlerleme Kancası | Çoklu Oyuncu / Sosyal | Teknik / Portal Gücü | Mevcut Pistol Wars Karşılaştırması |
|---|---|---|---|---|---|---|
| **GunSpin** | Tek tıkla ateş = geri tepme yönüyle mesafe kat etme | Açı + mühimmat tasarrufu zamanlaması | Coin kazan -> Güç / Mermi / İlk atış yükseltme; 18 silah & 9 aşama | Yok (Sadece 1P mesafe rekoru) | Çok hafif tarayıcı & mobil web | **Bizim Üstünlüğümüz:** 1v1 canlı düello, parry, 2P lokal PVP. **Eksiğimiz:** Silah çeşitliliği (5 vs 18) ve meta aşama/koleksiyon döngüsü. |
| **Rooftop Snipers / Getaway Shootout** *(New Eich Games)* | 2 tuş (Zıpla + Kaldır/Ateşle), salınımlı ragdoll nişanı | Salınım zamanlaması + çarpışma komedisi | Best-of-5 hızlı rauntlar, kayan haritalar, anlık eşya düşüşü | Güçlü 2P tek klavye "parti kaosu" | Tarayıcı efsanesi, sıfır öğrenme süresi | **Bizim Üstünlüğümüz:** Tek tuş ama nişan lazeri + hızlı dolum + parry katmanı daha derin. **Eksiğimiz:** Raund mutator kaosu ve Gamepad desteği. |
| **ROUNDS** *(Landfall)* | Hareket + zıplama + nişan + blok | Build sinerjisi + blok zamanlaması | **Kaybeden önce kart seçer:** 3 rastgele kart -> üssel build sinerjisi | 1v1 lokal & online kült favori | PC / Steam ağır | **Bizim Eksik Fırsatımız:** Kaybedene öncelikli **raund arası Overdrive Kart Seçimi**. Tek tuş basitliğini bozmadan *ROUNDS* derinliği getirir! |
| **SpiderHeck / Bopl Battle / Stick Fight** | Fizik tabanlı akrobatik hareket & silahlar | Momentum kontrolü + görsel telegraph | 1-HP hızlı rauntlar, çevre tuzakları, rastgele silah havuzu & skill draft | Güçlü 2-4P kapışma | Yüksek vuruş hissi ("juice") & net ses ikazları | **Bizim Eksiğimiz:** Patlayıcı/alan etkili silahlar, çevresel mutatorlar ve kombo/parry anonsları. |
| **Gun Mayhem 2 / Chaos Faction 2** | Platformer zıplama + çoklu silah düşüşü + knockback | Hava kontrolü + ikmal yarışı | Kampanya merdiveni + özel kurallar + silah açılımları | 1–4P bot ve insan karışık | Flash / arcade nostalji standardı | **Bizim Eksiğimiz:** Yapılandırılmış 1P **Arcade Merdiveni** (sıralı boss'lu aşama tırmanışı). |

---

## 2. Web Oyun Platformları Teknik Kıyaslaması (Poki & CrazyGames Referansları)

Araştırmada doğrulanan portal gereksinimleri:
1. **Paket Boyutu & İlk Kare Hızı:**
   - *Poki* ideal ilk indirme hedefi `<= 5 MB` (tavan `8 MB`); *CrazyGames* mobil ana sayfa için `<= 20 MB`, maksimum ilk oynanış süresi `<= 20 sn`.
   - **Pistol Wars Avantajı:** Tek dosya saf Canvas + SVG + Web Audio yaklaşımı toplam **`~156–260 KB`** boyutunda kalıyor (Unity/Godot WebGL rakiplerine göre 20x–50x daha hızlı açılış!).
2. **Harici İstek Yasağı (Poki Sandbox Kuralı):**
   - Poki canlı ortamda dış ağ isteklerini (`fonts.googleapis.com` dahil) engeller; `localStorage` gizli sekmede hata fırlatabileceğinden `try/catch` içinde sarmalanmalıdır.
   - **Karar:** `persistence` katmanımızda `try/catch` zaten var; CSS font yığınını harici isteğe bağımlı olmadan (`<link>` olmadan veya engellendiğinde milimetrik bozulmasız) tamamen kendi kendine yetecek hale getireceğiz.
3. **10 Saniye Kuralı & Tutma (Retention KPI):**
   - Tarayıcı oyuncuları ilk 10–20 saniyede kalıp kalmayacağına karar verir; başarılı oyunlar `10+ dk` ortalama oturum süresi hedefler.
   - Bu süreyi 2 dakikadan 10+ dakikaya çıkarmak için **3 sütun şart:**
     1. **Raund İçi Derinlik:** Sabit timestep (`60 Hz`), yeni taktik silahlar (Roket, Burst, Şok), yeni ikmaller.
     2. **Maç İçi Hikaye (ROUNDS Formülü):** Kart Düellosu modu (kaybeden kart seçer) + arena mutatorları.
     3. **Maçlar Arası Amaç (Meta):** 5 Aşamalı Arcade Turnuva Merdiveni + Becerili Başarım/Kozmetik Atölyesi.

---

## 3. Rakiplerden Alınacak En Kritik 6 Tasarım Dersimiz

1. **Tek Tuş Özünü Koru:** *ROUNDS* veya *Gun Mayhem* gibi ekstra zıplama/blok/eğilme tuşu EKLEME! Tüm kartlar ve yeni silahlar mevcut tek tuş (`SHOOT`) döngüsünü zenginleştirmeli.
2. **Kaybedene Yakalama Mekanizması Ver:** *ROUNDS* modelinde ezici mağlubiyetleri engellemek için raundu kaybeden oyuncu önce kart/perks seçer.
3. **Çarpışma Belirginliği & Determinizm:** `144 Hz` monitörde *GunSpin* fiziğinin hızlanmaması için **60 Hz fixed timestep accumulator** şart.
4. **Silahların Kendine Has Fiziği Olsun:** Roket atar geri savurmalı, Burst üçlü zıplamalı, Magnum sekmeli olmalı — sadece "mermi hızı farklı" klonlar üretilmemeli.
5. **1P Oyuncuya Net Hedef Ver:** Rastgele bot maçı yerine 5 aşamalı isimlendirilmiş Arcade Turnuvası (sonunda Kalkanlı/Özel Boss) "bitirme" dürtüsü yaratır.
6. **Lokal 2P Sürtünmesini Sıfırla:** Klavye + Split-Touch + **Dual Gamepad API** (2 kol takınca P1 & P2 otomatik atama) ile tam koltuk/tablet parti deneyimi.
