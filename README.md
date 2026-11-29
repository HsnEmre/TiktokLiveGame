# Balık Tutma – TikTok Canlı Yayın Oyunu

İzleyicilerin yorum, beğeni ve hediyeleriyle oynadığı dikey (9:16) bir balık tutma oyunu.
Yorum yazan izleyici iskelede adıyla balıkçı olur, oltasını atar ve balık tutar.
En çok kilo toplayan **Reis** olur.

Hazır oyun motoru yok: sahne düz `canvas` ile çizilir, sunucu Node.js'in kendi `http`
modülüdür. Tek bağımlılık TikTok yayınını okumak için kullanılan `tiktok-live-connector`.

---

## Kurulum

1. [Node.js](https://nodejs.org) 18 veya üstünü kurun (LTS sürümü yeterli).
2. Bu klasörde bir kez paketi kurun:

   ```powershell
   npm install
   ```

> Windows'ta en kolayı **`BASLAT.bat`** dosyasına çift tıklamak: Node kurulu mu diye bakar,
> gerekirse `npm install` yapar, kullanıcı adını sorar. Boş bırakırsanız demo açılır.

## Demo (yayın olmadan deneme)

```powershell
node server.js --demo --ac
```

`--ac` tarayıcıyı kendisi açar. Adres: `http://127.0.0.1:8787/`

Demo modunda sahte izleyiciler yorum, beğeni ve hediye gönderir. Sağdaki panelden de
elle deneyebilirsiniz: sahte yorum, beğeni x20, hediye 1/10/100/1000, otomatik demo
aç/kapa ve sıfırla.

> `npm install` yapılmamış olsa bile `--demo` çalışır.

## Canlı yayın

```powershell
node server.js kullaniciadi --ac
```

Kullanıcı adını `@ad`, `ad` ya da `https://www.tiktok.com/@ad` biçiminde yazabilirsiniz.

- Yayın henüz başlamadıysa panelde **"Yayın bekleniyor"** görünür; oyun artan
  aralıklarla (5 sn, 10 sn, 20 sn … en fazla 60 sn) tekrar dener. Yani oyunu yayından
  önce açabilirsiniz.
- Bağlantı koparsa da aynı şekilde kendiliğinden yeniden bağlanır.
- Farklı port: `--port 8788`

## Nasıl oynanır

| İzleyici ne yapar | Ne olur |
|---|---|
| Yorum yazar | İskeleye balıkçı olarak gelir (en fazla 12). Her yorum bekleme süresini kısaltır. |
| Beğenir | **Bereket** barı dolar: balıklar daha sık ve daha iri vurur. Bar zamanla söner. |
| Hediye (1+ jeton) | Hemen Çipura ya da Levrek |
| Hediye (10+ jeton) | Büyük av: Lüfer ya da Kalkan |
| Hediye (100+ jeton) | Altın balık: parıltı ve konfeti |
| Hediye (1000+ jeton) | Dev köpekbalığı: ekran sarsılır, büyük pankart |

- Olta suda beklerken 10–22 saniyede bir kendiliğinden balık vurur (Hamsi, İstavrit,
  Çipura, Levrek, nadiren Lüfer, çok nadiren Orkinos).
- Hediye değeri `jeton × adet` toplamına göre hesaplanır. Seri (combo) hediyeler seri
  bitince bir kez sayılır.
- Hediye atan kişi iskelede değilse ve iskele doluysa, en az puanlı ve uzun süredir
  sessiz olan balıkçının yerini alır. Yorum yazanlar iskele doluysa sıraya girer.
- 4 dakika hiçbir şey yapmayan balıkçı iskeleden ayrılır; puanı silinmez.
- Puanlar tarayıcının `localStorage`'ında saklanır, sayfayı yenileyince kaybolmaz.
  Paneldeki **Sıfırla** hepsini siler.

## TikTok LIVE Studio'ya ekleme

1. Oyunu başlatın (canlı ya da demo).
2. Tarayıcıda yayın görünümünü açın: `http://127.0.0.1:8787/#yayin`
   Bu adreste panel gizlenir, sadece oyun sahnesi kalır. Paneli geri getirmek için `Esc`.
3. Tarayıcı penceresini dikey bir boyuta getirin (ör. 540×960). Sahne her zaman 9:16
   oranında pencereye sığar; kenarda kalan alan siyahtır.
4. LIVE Studio'da **Kaynak ekle → Pencere yakalama** seçin ve oyunun açık olduğu
   tarayıcı penceresini seçin.
5. Kaynağı dikey yayın tuvaline yerleştirip boyutlandırın; gerekirse kenarlardan kırpın.
6. Yayın sırasında panele ihtiyacınız olursa aynı pencerede `Esc`'ye basın; işiniz bitince
   adrese tekrar `#yayin` ekleyin. (Oyunu iki sekmede birden açmayın: iki sekme aynı
   puan kaydını paylaşır ve birbirinin üzerine yazar.)

> İpucu: Ekranın alttaki yaklaşık %20'lik kısmı TikTok'ta yorumların altında kalır.
> Oyun oraya önemli bir şey koymaz, sadece deniz dibi dekoru vardır.

## Dosyalar

```
server.js          HTTP sunucusu + TikTok bağlantısı + SSE (/olaylar)
public/index.html  Sahne ve kontrol paneli
public/game.js     Oyun (canvas)
public/style.css   Panel stili
BASLAT.bat         Windows için tek tıkla başlatma
```

## Güvenlik notları

- Sunucu sadece `127.0.0.1` adresini dinler ve yalnızca `localhost` / `127.0.0.1`
  Host başlığına yanıt verir. Dosya sunarken `public/` dışına çıkılamaz.
- İzleyici adları sayfaya HTML olarak yazılmaz (canvas `fillText`, panelde `textContent`).
- Adlardaki kontrol/görünmez karakterler silinir, ad 16 karaktere kısaltılır,
  küfürlü adlar "misafir" olarak görünür.

## Sorun giderme

| Sorun | Çözüm |
|---|---|
| `Port 8787 kullanımda` | `--port 8788` ile başka port deneyin. |
| `tiktok-live-connector kurulu değil` | Klasörde `npm install` çalıştırın. |
| Sürekli "Yayın bekleniyor" | Kullanıcı adını kontrol edin; yayın gerçekten açık mı? |
| Sahne bulanık | Tarayıcı yakınlaştırmasını %100 yapın (Ctrl+0). |
