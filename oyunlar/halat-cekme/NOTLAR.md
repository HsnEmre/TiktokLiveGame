# Halat Çekme – TikTok Canlı Yayın Bağış Oyunu

İzleyiciler **Mavi** ve **Kırmızı** takıma ayrılır. Hediyeler ve beğeniler halatı
kendi takımına çeker. Bayrağı kendi çizgisine çeken takım turu kazanır.
Yayın boyunca toplanan bağışlar ekrandaki **bağış hedefi** barını doldurur.

Hazır oyun motoru yok: sahne düz `canvas` ile çizilir, sunucu Node.js'in kendi `http`
modülüdür. Tek bağımlılık TikTok yayınını okumak için `tiktok-live-connector`.

---

## Kurulum

1. [Node.js](https://nodejs.org) 18 veya üstünü kurun.
2. Bu klasörde bir kez:

   ```powershell
   npm install
   ```

> Windows'ta en kolayı **`BASLAT.bat`** dosyasına çift tıklamak: Node kurulu mu diye bakar,
> gerekirse `npm install` yapar, kullanıcı adını sorar. Boş bırakırsanız demo açılır.

## Demo

```powershell
node server.js --demo --ac
```

Adres: `http://127.0.0.1:8788/` (Balık Tutma 8787'yi kullanır, ikisi aynı anda açılabilir.)

## Canlı yayın

```powershell
node server.js kullaniciadi --ac
```

Kullanıcı adını `@ad`, `ad` ya da `https://www.tiktok.com/@ad` biçiminde yazabilirsiniz.
Yayın kapalıysa "Yayın bekleniyor" görünür ve artan aralıklarla tekrar denenir.

## Kurallar

| İzleyici ne yapar | Ne olur |
|---|---|
| Yorumda `1` (ya da "mavi") yazar | Mavi takıma katılır |
| Yorumda `2` (ya da "kırmızı") yazar | Kırmızı takıma katılır |
| Takım seçmeden yorum, beğeni ya da hediye | Az kişili takıma otomatik yazılır |
| Beğenir | Halatı kendi takımına biraz çeker |
| Hediye atar | Halatı güçlü çeker: 1 jeton ≈ %3, 100 jeton ≈ %50, 1000 jeton ≈ %95 |

- Tur süresi varsayılan **3 dakika**. Bayrak bir takımın çizgisine ulaşırsa tur hemen biter;
  süre dolarsa bayrak hangi taraftaysa o takım kazanır.
- **Son 30 saniyede tüm çekişler x2** (ekranda "ÇİFTE GÜÇ").
- Halat kendiliğinden çok yavaş ortaya döner; önde kalmak için çekmeye devam etmek gerekir.
- Kazanan takım kutlanır, o turda en çok bağış yapan **Kahraman** ilan edilir,
  kaybeden takım çamura düşer. 9 saniye sonra 3-2-1 geri sayımla yeni tur başlar.
- Kutlama sırasında gelen hediyeler boşa gitmez: bir sonraki turun başında halatı çeker.
- 5 dakika hiçbir şey yapmayan izleyici halattan iner (bağışı listelerde kalır).

## Ekranda neler var

- Üstte iki takımın bu turdaki bağışları, galibiyet sayıları ve kalan süre
- **Bağış hedefi** barı (tüm yayın boyunca toplam jeton). Hedef dolunca konfeti ve
  "BAĞIŞ HEDEFİ TAMAM!" pankartı
- Her takımın bu turki kahramanları, son hediyeler ve yayının **en cömertleri**
- 100+ jetonluk hediyelerde bağışçının adıyla pankart, 1000+ jetonda ekran sarsılır

## Kontrol paneli

- Bağlantı durumu, takım sayıları, toplam bağış
- **Bağış hedefi** ve **tur süresi** ayarı (Kaydet), **Yeni tur**
- Deneme: seçilen takıma sahte yorum, beğeni x20, hediye 1/10/100/1000
- Otomatik demo aç/kapa, **Her şeyi sıfırla**

Bağışlar, galibiyetler, hedef ve en cömertler listesi tarayıcının `localStorage`'ında
saklanır; sayfayı yenileyince kaybolmaz. Yeni bir yayına sıfırdan başlamak için
panelden **Her şeyi sıfırla**.

## TikTok LIVE Studio'ya ekleme

1. Oyunu başlatın ve tarayıcıda `http://127.0.0.1:8788/#yayin` adresini açın.
   Panel gizlenir, sadece sahne kalır. Paneli geri getirmek için `Esc`.
2. Tarayıcı penceresini dikey bir boyuta getirin (ör. 540×960). Sahne 9:16 oranında sığar.
3. LIVE Studio'da **Kaynak ekle → Pencere yakalama** ile tarayıcı penceresini seçin,
   dikey tuvale yerleştirip boyutlandırın.
4. Oyunu iki sekmede birden açmayın: iki sekme aynı kaydı paylaşır ve birbirinin üzerine yazar.

> Ekranın alttaki yaklaşık %20'lik kısmı TikTok'ta yorumların altında kalır. Oyun
> oraya önemli bir şey koymaz, sadece çim dekoru vardır.

## Güvenlik notları

- Sunucu sadece `127.0.0.1`'i dinler, yalnızca `localhost` / `127.0.0.1` Host başlığına
  yanıt verir ve `public/` dışına dosya sunmaz.
- İzleyici adları HTML olarak yazılmaz (canvas `fillText`, panelde `textContent`).
- Adlardaki kontrol karakterleri silinir, ad 16 karaktere kısaltılır, küfürlü adlar
  "misafir" görünür.

## Sorun giderme

| Sorun | Çözüm |
|---|---|
| `Port 8788 kullanımda` | `--port 8789` ile başka port deneyin. |
| `tiktok-live-connector kurulu değil` | Klasörde `npm install` çalıştırın. |
| Sürekli "Yayın bekleniyor" | Kullanıcı adını ve yayının açık olduğunu kontrol edin. |
