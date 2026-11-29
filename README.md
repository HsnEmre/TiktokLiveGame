# 🎮 TikTok Canlı Oyunlar

**İzleyicilerin yorum, beğeni ve hediyeleriyle oynadığı TikTok canlı yayın oyunları**
ve yenilerini tek bir istek dosyasından üreten **oyun fabrikası**.

Yayıncı oyunu bilgisayarında açar, TikTok LIVE Studio ile yayına verir. İzleyici yorum yazınca
adıyla sahneye girer, beğeniler oyunu hızlandırır, hediyeler büyük anlar (pankart, konfeti,
ekran sarsıntısı) yaratır. Oyunların çoğu bağış hedefi barı ve "en cömertler" listesiyle
yayında hediye toplamayı eğlenceli hale getirir.

![Node.js 18+](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Bağımlılık: 1](https://img.shields.io/badge/ba%C4%9F%C4%B1ml%C4%B1l%C4%B1k-1-blue)
![Ekran: 9:16](https://img.shields.io/badge/ekran-9%3A16-ff0050)
![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-green)

<table>
  <tr>
    <td align="center"><img src="docs/ekranlar/balik-tutma.png" width="160" alt="Balık Tutma"><br><b>🎣 Balık Tutma</b></td>
    <td align="center"><img src="docs/ekranlar/halat-cekme.png" width="160" alt="Halat Çekme"><br><b>🪢 Halat Çekme</b></td>
    <td align="center"><img src="docs/ekranlar/halay.png" width="160" alt="Halay"><br><b>💃 Halay</b></td>
    <td align="center"><img src="docs/ekranlar/dugun-konvoyu.png" width="160" alt="Düğün Konvoyu"><br><b>🚗 Düğün Konvoyu</b></td>
    <td align="center"><img src="docs/ekranlar/cenaze-toreni.png" width="160" alt="Cenaze Töreni"><br><b>⚰️ Cenaze Töreni</b></td>
  </tr>
</table>

## ✨ Öne çıkanlar

- **5 hazır oyun**, hepsi dikey (720×1280) ve Türkçe.
- **Motor yok, kütüphane yok:** sahneler düz `canvas` ile kodla çizilir; resim ya da ses dosyası yok.
- **Tek bağımlılık:** TikTok yayınını okumak için `tiktok-live-connector`. Sunucu Node'un kendi `http` modülü.
- **Demo modu:** yayın açmadan sahte izleyicilerle oyunları deneyin.
- **Kontrol paneli:** sahte yorum/beğeni/hediye, bağış hedefi, tur süresi gibi oyuna özel ayarlar.
  Yayında `#yayin` ile gizlenir.
- **Güvenli:** izleyici adları asla HTML olarak yazılmaz, küfürlü adlar "misafir" olur,
  sunucu sadece bu bilgisayardan erişilebilir.
- **Oyun fabrikası:** bir md dosyasına oyun fikrinizi yazın, Claude Code `/oyun-yap` ile oyunu
  üretsin, denetlesin ve ekran görüntüleriyle çakışmaları düzeltsin.

## 🕹️ Oyunlar

| Oyun | Yorum | Beğeni | Hediye |
|---|---|---|---|
| 🎣 **Balık Tutma** | İskelede balıkçı olur, olta atar | Bereket barı: balık sık ve iri vurur | Büyük av, altın balık, köpekbalığı. En çok kilo = **Reis** |
| 🪢 **Halat Çekme** | `1` / `2` yazıp Mavi ya da Kırmızı takımı seçer | Halatı biraz çeker | Halatı güçlü çeker; tur kahramanı ve bağış hedefi |
| 💃 **Halay** | Halaya katılır, "hey" yazınca halay zıplar | Davul-zurna temposu artar (Ağır → ÇILGIN) | Para yağmuru; en cömert mendili kapıp **halaybaşı** olur |
| 🚗 **Düğün Konvoyu** | Arabasıyla konvoya katılır, "korna" çalar | Konvoy hızlanır | Takı (gram altın); araba süslenir → otobüs → limuzin |
| ⚰️ **Cenaze Töreni** | Törene katılır, "F" ile saygı | Ağıt barı dolar | Çelenk ve şatafatlı tören. Mizahi: "bekarlığın cenazesi" |

Her oyunun ayrıntılı kuralları kendi klasöründeki `OYUN.md` dosyasındadır
(ör. [`oyunlar/halay/OYUN.md`](oyunlar/halay/OYUN.md)).

<p align="center"><img src="docs/ekranlar/panel.png" width="720" alt="Kontrol paneli"><br>
<sub>Sağdaki kontrol paneli: bağlantı durumu, deneme butonları ve oyuna özel ayarlar</sub></p>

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

## Lisans

[MIT](LICENSE). TikTok, TikTok Inc.'in ticari markasıdır; bu proje TikTok ile bağlantılı değildir.
