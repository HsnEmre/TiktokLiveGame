---
name: oyun-yap
description: Bir istek (.md) dosyasından TikTok canlı yayın oyunu üretir. Kullanıcı bir oyun isteği md dosyası verdiğinde, "/oyun-yap istekler/x.md" dediğinde ya da "bu md'den oyun yap", "fabrikaya yeni oyun ekle" gibi bir şey istediğinde kullan.
---

# Oyun Fabrikası: istek dosyasından oyun üretme

Bu depo TikTok canlı yayınları için oyunlar içerir. Tüm oyunlar aynı Node sunucusundan
(`server.js`) ve aynı tarayıcı çekirdeğinden (`ortak/canli.js`) çalışır. Bir oyun =
`oyunlar/<oyun-id>/` klasörü: `index.html`, `oyun.js`, `oyun.json`, `OYUN.md`.

Senin işin: istek dosyasını okuyup bu klasörü üretmek, test etmek, görsel olarak düzeltmek.

## Adımlar

1. **İsteği oku.** Verilen md dosyasını baştan sona oku (`fabrika/SABLON.md` biçiminde olur).
   Eksik bölüm varsa makul bir varsayılan seç ve sonunda kullanıcıya söyle. Kimlik bölümünde
   id yoksa addan üret (küçük harf, Türkçe harfleri sadeleştir, boşluk yerine tire).
2. **Örnekleri incele.** `ortak/canli.js` başındaki API açıklamasını ve en az bir hazır oyunu
   oku (`oyunlar/halat-cekme/oyun.js` takımlı/bağışlı, `oyunlar/balik-tutma/oyun.js` kişisel
   puanlı). Kod stili, çizim kalitesi ve yerleşim bu oyunlar seviyesinde olmalı.
3. **İskeleti oluştur:**
   `node fabrika/yeni-oyun.js <oyun-id> "Oyun Adı" <istek.md>`
   Bu, çalışan bir şablon oyun ve `OYUN.md` (isteğin kopyası) yazar.
4. **Oyunu yaz.** `oyunlar/<id>/oyun.js` içeriğini isteğe göre baştan yaz; `oyun.json`'daki
   ad, ikon, renk ve açıklamayı doldur. `index.html`'e dokunma.
5. **Denetle:** `node fabrika/kontrol.js <oyun-id>` HATA vermemeli.
6. **Ekran görüntüsü al:** `node fabrika/ekran.js <oyun-id>` (Playwright gerekir; yoksa
   `npm install --no-save playwright-core`). Çıkan `ekranlar/<oyun-id>/*.png` dosyalarının
   HEPSİNE bak. Üst üste binen yazı, kesilen başlık, ekrandan taşan etiket, alt %20'ye düşen
   önemli bilgi, okunmayan kontrast varsa düzelt ve tekrar çek. Temiz olana kadar tekrarla.
   Bu araç sayfada JS hatası görürse çıkış kodu 1 döner; hatayı düzelt.
7. **Bitir.** Kullanıcıya kısaca: ne yaptın, hangi varsayılanları seçtin, nasıl denenir
   (`node server.js --demo --ac --oyun <id>`), neyi doğrulayamadın.

## Değişmez kurallar

- **Kütüphane yok.** Tek dosya `oyun.js`, düz canvas 2D. Dış adres, CDN, resim/ses dosyası,
  `fetch`, `import`, `eval` yok. Her görsel kodla çizilir (şekiller, gradyanlar, emoji metni).
- **Güvenlik.** İzleyici adı ve yorum metni yalnızca `ctx.fillText` ile çizilir; DOM'a sadece
  `textContent` (çekirdeğin `ui` araçları bunu yapar). `innerHTML` YASAK. Adlar çekirdekte
  temizlenmiş gelir (16 harf, kontrol karakteri yok, küfürlüyse "misafir").
- **Sahne.** Sanal boyut 720x1280 (`Canli.W`, `Canli.H`). Çekirdek ölçekler ve keskin çizer.
  `y > Canli.ALT_SINIR` (1024) bölgesine sadece dekor koy: orası TikTok yorumlarının altında kalır.
- **Dil.** Ekrandaki tüm yazılar Türkçe ve kısa. Sayıları `Canli.sayi()` ile biçimle.
- **Kayıt.** Kalıcı veriyi `Canli.depo.oku/yaz/sil` ile tut, anahtar `<oyun-id>.v1`.
  Kaydı 3 sn'de bir topluca yaz (her olayda değil). `sifirla()` kaydı da silmeli.
- **Performans.** Her karede gereksiz nesne üretme; parçacık sayılarını sınırla (en fazla birkaç yüz).

## Çekirdek API (ortak/canli.js)

```js
const { W, H, ALT_SINIR, ctx, rnd, rndInt, sec, sinirla, simdi, sayi, font, karma,
        agirlikliSec, yuvarlakDortgen, sigdir, sigacakFont, harfler,
        metinTemizle, adTemizle, efekt, depo, ayar } = Canli;

Canli.baslat({
  id: '<oyun-id>',            // klasör adıyla aynı olmalı
  ad: 'Oyun Adı',
  arkaRenk: '#123456',        // sarsıntıda kenarlarda görünen renk
  olay(e) {},                 // ZORUNLU
  guncelle(dt) {},            // ZORUNLU, dt saniye (en fazla 0.05)
  ciz(ctx) {},                // ZORUNLU, transform hazır; setTransform ÇAĞIRMA
  sifirla() {},               // ZORUNLU, paneldeki Sıfırla (onaydan sonra)
  sifirlaSorusu: '...',       // isteğe bağlı onay metni
  bilgi() { return [['Etiket', 'değer'], ...]; },   // panel istatistikleri (en fazla 8)
  panel(ui) {},               // oyuna özel panel kontrolleri
  demoAdim(kisi, { varsayilan }) { return olay | null; }, // otomatik demo için tek olay
  demoAdlari: [...],          // isteğe bağlı demo ad havuzu
  demoAralik: [450, 1500],    // demo olayları arası ms
  testYorumu: '1' | (i) => (i % 2 ? '2' : '1'),          // test/ekran aracı yorum metni
  kaydet() {},                // sayfa kapanırken çağrılır
  testDurum() { return {...}; },   // ekran aracı/hata ayıklama için durum özeti
  testAyar(a) {},             // ekran aracı/hata ayıklama için durum değiştirme
});
```

**Olay `e`:** `{ tip, id, ad, metin, adet, jeton, toplam, hediye }`
- `tip`: `'yorum' | 'begeni' | 'hediye' | 'takip' | 'paylasim'`
- `metin`: yorum metni (sadece yorumda). `adet`: beğeni sayısı / hediye adedi.
- `jeton`: hediyenin tanesi, `toplam = jeton * adet` (kademeleri buna göre seç), `hediye`: hediye adı.
- Seri hediyeler sunucuda zaten tek olaya indirilir.

**Yardımcılar**
- `font(boy, kalinlik)` → ctx.font metni. `sigdir(metin, maxW)` mevcut ctx.font ile sığdırır (…).
  `sigacakFont(metin, maxW, boy, minBoy, kalinlik)` yazıyı kesmek yerine küçültür, ctx.font'u ayarlar.
- `yuvarlakDortgen(x, y, w, h, r)` path oluşturur; ardından `ctx.fill()` / `ctx.stroke()`.
- `karma(id)` sabit sayı üretir (oyuncuya sabit renk/ten için).
- `rnd, rndInt, sec, agirlikliSec([[deger, agirlik], ...]), sinirla, simdi, sayi`.

**Ortak efektler** (çekirdek bunları oyunun çiziminin ÜSTÜNE çizer)
- `efekt.pankart(baslik, alt, stil, omur=2.8, oncelikli=false)` — ortada büyük duyuru,
  `ayar.pankartY` (varsayılan 860) yüksekliğinde. `stil`: `'altin' | 'mavi' | 'kirmizi' |
  'yesil' | 'mor' | 'pembe' | 'siyah'` ya da `{ust, alt, yazi, kenar}`. Sıraya girer;
  `oncelikli` olanı hemen gösterilir (tur sonu gibi).
- `efekt.konfeti(renkler?, adet?)`, `efekt.sarsinti(0..1)`,
  `efekt.bildir(ad, ' takip etti ♥', renk?)` — `ayar.bildirimY` (420) yüksekliğinde,
  `efekt.yazi(x, y, '+5', renk, boyut)` yukarı süzülen yazı.
- `ayar.pankartY` / `ayar.bildirimY` değerlerini oyun başında kendi yerleşimine göre değiştirebilirsin
  (ör. `Canli.ayar.pankartY = 820`).

**Panel araçları** (`panel(ui)` içinde)
- `const k = ui.kutu('Başlık')` → yeni panel bölümü. `k.append(...)`.
- `ui.buton(metin, fn, sinif?)` (`sinif`: `'mavi' | 'kirmizi' | 'hediye' | 'tehlike'`),
  `ui.satir(...butonlar)`, `ui.girdi(etiket, {type, min, max})` → `{kap, girdi}`,
  `ui.secim(etiket, [[deger, yazi]])` → `{kap, secim}`, `ui.etiket(metin)`.
- `ui.sahteKisi()` panelde yazılı izleyiciyi (boşsa rastgele) döndürür; `ui.olay({...})` sahte olay yollar.

## Yerleşim ve okunabilirlik reçeteleri

Bunlar önceki oyunlarda ekran görüntüleriyle bulunmuş çözümler; baştan uygula:

- **Üst bilgi alanı** (y 0–400): başlık (y≈36, 38-40px, koyu kontur), altında skor/hedef kutuları.
  Kutular `rgba(8,22,40,.75)` zemin + ince açık kenar, 14px köşe. Kutu içi yazılar 13-15px kalın.
- **Kişi etiketleri:** ad + koyu yarı saydam hap (pill), 14-15px kalın. Kalabalıkta etiketleri
  2-3 farklı yükseklik şeridine dağıt (kişi i → şerit i % N) ve her etiketi
  `sigdir(ad, aralik * seritSayisi - 10)` ile sığdır. Lider/kahraman etiketini altın renkle ayır
  ve en son çiz (en üstte kalsın).
- **Karşılıklı iki grup** (takımlar): etiketleri dışa doğru uzat (soldaki grup sola, sağdaki sağa),
  ortada boşluk kalsın.
- **"+N" yazıları:** aynı kişiye/takıma kısa sürede gelenleri tek yazıda TOPLA (0.9 sn içinde gelen
  yeni miktarı eskisine ekle, kısa bir büyüme animasyonu ver). Ayrı ayrı yazı yağdırma.
- **Uçan yazılar ve sahibini takip:** kişi yer değiştiriyorsa yazı onun x'ini izlesin, çakışmayı
  her karede çöz (önce gelen yerini korur, yeni gelen çakışırsa üste kayar).
- **Yer değiştirme:** sıralama her olayda değil, en fazla 4-5 sn'de bir toplu güncellensin;
  yoksa herkes sürekli yürür ve etiketler çakışır. Yürüme yumuşak (`x += (hedef - x) * dt * 5`).
- **Pankart ve geri sayım** aynı anda aynı yerde olmasın; tur sonu pankartı `oncelikli`.
- **Uzun başlıklar** `sigacakFont` ile küçülsün, kesilmesin.
- **Kalabalık:** sahnede görünen kişi sayısını sınırla (genelde 12) ve fazlasını "+N" rozetiyle
  ya da sırayla göster. 4-5 dk sessiz kalan sahneden insin, puanı kalsın.
- **Bağış odaklı oyunlarda** (çoğu böyledir): bağış hedefi barı, "son hediyeler" listesi
  (ad · hediye · jeton) ve "en cömertler" listesi bağışçıları görünür kılar; 100+ jeton
  bağışçının adıyla pankart, 1000+ ekran sarsıntısı + konfeti.
- **Demo:** `demoAdim` gerçekçi dağılım üretsin: çoğu yorum/beğeni, %15-25 küçük hediye,
  %1 civarı 100+, %0.1-0.2 1000+. Oyunun özel yorum kelimeleri varsa demo da kullansın.
- **Test kancaları:** `testYorumu` (oyuna katılmayı sağlayan yorum), `testDurum`, gerekiyorsa
  `testAyar` tanımla. Ekran aracı `Canli.test.kisiler(n)` ile `test_0..` kimlikli kişiler
  sokar ve `Canli.test.hediye(i, jeton)` ile hediye yollar.

## Sık hatalar

- `ciz()` içinde `ctx.setTransform` çağırmak (çekirdeğin ölçeğini bozar).
- `ctx.save()`/`ctx.restore()` dengesizliği (sonraki kareler kayar).
- `textAlign`/`textBaseline`/`globalAlpha` değiştirip geri almamak.
- Hediye kademesini `e.jeton` ile seçmek: doğrusu `e.toplam`.
- Tur bitişini `guncelle` dışında bir yerde zamanlamak (setTimeout yerine oyun saatiyle say).
