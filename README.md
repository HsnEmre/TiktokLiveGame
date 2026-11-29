# TikTok Canlı Oyunlar

İzleyicilerin yorum, beğeni ve hediyeleriyle oynadığı dikey (9:16) TikTok canlı yayın oyunları
ve yenilerini bir istek dosyasından üreten **oyun fabrikası**.

Hazır oyun motoru yok: sahneler düz `canvas` ile çizilir, sunucu Node.js'in kendi `http`
modülüdür. Tek bağımlılık TikTok yayınını okumak için kullanılan `tiktok-live-connector`.

## Oyunlar

| Oyun | İzleyici ne yapar |
|---|---|
| 🎣 **Balık Tutma** | Yorum yazan iskelede balıkçı olur; beğeni bereketi artırır, hediye büyük av getirir. En çok kilo toplayan Reis olur. |
| 🪢 **Halat Çekme** | `1` / `2` yazan Mavi ya da Kırmızı takıma geçer; hediye ve beğeniler halatı çeker. Bağış hedefi ve tur kahramanı. |
| 💃 **Halay** | Yorum yazan halaya katılır; beğeniler davul-zurnanın temposunu artırır, en çok hediye atan mendili kapıp halaybaşı olur. |
| 🚗 **Düğün Konvoyu** | Yorum yazan arabasıyla konvoya katılır; beğeni korna çaldırır, hediyeler takı takar, arabayı otobüse ve limuzine yükseltir. |
| ⚰️ **Cenaze Töreni** | Mizahi veda ("bekarlığın cenazesi"): izleyiciler tabutu taşır, beğeniler ağıt yaktırır, hediyeler çelenk getirir. |

Her oyunun ayrıntılı kuralları kendi klasöründeki `OYUN.md` dosyasındadır.

---

## Kurulum

1. [Node.js](https://nodejs.org) 18 veya üstünü kurun (LTS sürümü yeterli).
2. Bu klasörde bir kez paketi kurun:

   ```powershell
   npm install
   ```

> Windows'ta en kolayı **`BASLAT.bat`** dosyasına çift tıklamak: Node kurulu mu diye bakar,
> gerekirse `npm install` yapar, oyunu ve kullanıcı adını sorar. Kullanıcı adını boş
> bırakırsanız demo açılır.

## Demo (yayın olmadan deneme)

```powershell
node server.js --demo --ac
```

`--ac` tarayıcıyı açar. Adres: `http://127.0.0.1:8787/` (oyun seçme sayfası).
Belirli bir oyunu doğrudan açmak için: `node server.js --demo --ac --oyun halay`

Demo modunda sahte izleyiciler yorum, beğeni ve hediye gönderir. Sağdaki panelden elle de
deneyebilirsiniz: sahte yorum, beğeni x20, hediye 1/10/100/1000, takip, paylaşım,
otomatik demo aç/kapa, sıfırla ve oyuna özel ayarlar.

> `npm install` yapılmamış olsa bile `--demo` çalışır.

## Canlı yayın

```powershell
node server.js kullaniciadi --ac --oyun halat-cekme
```

Kullanıcı adını `@ad`, `ad` ya da `https://www.tiktok.com/@ad` biçiminde yazabilirsiniz.
Sunucu açıkken tüm oyunlar aynı yayına bağlıdır; oyun seçme sayfasından istediğinize geçin.

- Yayın henüz başlamadıysa panelde **"Yayın bekleniyor"** görünür; artan aralıklarla
  (5 sn, 10 sn, 20 sn … en fazla 60 sn) tekrar dener. Oyunu yayından önce açabilirsiniz.
- Bağlantı koparsa kendiliğinden yeniden bağlanır.
- Hediyelerin değeri `jeton × adet` toplamıdır; seri (combo) hediyeler seri bitince bir kez sayılır.
- Puanlar tarayıcıda saklanır, sayfayı yenileyince kaybolmaz. Paneldeki **Sıfırla** siler.

## TikTok LIVE Studio'ya ekleme

1. Oyunu başlatın (canlı ya da demo).
2. Oyunun adresine `#yayin` ekleyin, ör. `http://127.0.0.1:8787/oyunlar/halay/#yayin`.
   Panel gizlenir, sadece sahne kalır. Paneli geri getirmek için `Esc`.
3. Tarayıcı penceresini dikey bir boyuta getirin (ör. 540×960). Sahne her zaman 9:16
   oranında pencereye sığar.
4. LIVE Studio'da **Kaynak ekle → Pencere yakalama** ile oyunun açık olduğu pencereyi seçin.
5. Aynı oyunu iki sekmede birden açmayın: iki sekme aynı puan kaydını paylaşır.

> Ekranın alttaki yaklaşık %20'lik kısmı TikTok'ta yorumların altında kalır.
> Oyunlar oraya önemli bir şey koymaz, sadece dekor vardır.

## Yeni oyun yapmak (fabrika)

1. `fabrika/SABLON.md` dosyasını `istekler/<oyun-id>.md` olarak kopyalayıp doldurun.
2. Claude Code'da: `/oyun-yap istekler/<oyun-id>.md`
3. Deneyin: `node server.js --demo --ac --oyun <oyun-id>`

Claude Code olmadan, claude.ai sohbetiyle nasıl yapılacağı ve tüm araçlar:
[`fabrika/FABRIKA.md`](fabrika/FABRIKA.md). Örnek istekler: [`istekler/`](istekler/).

## Dosyalar

```
server.js            HTTP sunucusu + TikTok bağlantısı + SSE (/olaylar)
ortak/canli.js       Tüm oyunların ortak tarayıcı çekirdeği (tuval, panel, demo, efektler)
ortak/panel.css      Panel stili
anasayfa/            Oyun seçme sayfası
oyunlar/<id>/        Her oyun: index.html, oyun.js, oyun.json, OYUN.md
fabrika/             Şablon, yeni-oyun, kontrol ve ekran görüntüsü araçları
istekler/            Oyun istek dosyaları
.claude/skills/      Claude Code için /oyun-yap talimatı
BASLAT.bat           Windows için tek tıkla başlatma
```

## Güvenlik notları

- Sunucu sadece `127.0.0.1` adresini dinler ve yalnızca `localhost` / `127.0.0.1`
  Host başlığına yanıt verir. Dosya sunarken kök klasörlerin dışına çıkılamaz;
  `.md` ve gizli dosyalar sunulmaz.
- İzleyici adları sayfaya HTML olarak yazılmaz (canvas `fillText`, panelde `textContent`).
  `fabrika/kontrol.js` her oyunda `innerHTML`, `eval`, dış adres gibi kalıpları yakalar.
- Adlardaki kontrol/görünmez karakterler silinir, ad 16 karaktere kısaltılır,
  küfürlü adlar "misafir" olarak görünür.

## Sorun giderme

| Sorun | Çözüm |
|---|---|
| `Port 8787 kullanımda` | `--port 8788` ile başka port deneyin. |
| `tiktok-live-connector kurulu değil` | Klasörde `npm install` çalıştırın. |
| Sürekli "Yayın bekleniyor" | Kullanıcı adını kontrol edin; yayın gerçekten açık mı? |
| Sahne bulanık | Tarayıcı yakınlaştırmasını %100 yapın (Ctrl+0). |
