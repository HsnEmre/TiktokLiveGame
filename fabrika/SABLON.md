# Oyun İsteği: <Oyunun adı>

> Bu dosyayı kopyalayıp `istekler/<oyun-id>.md` olarak kaydedin ve doldurun.
> Köşeli parantezli açıklamaları silip kendi cümlelerinizi yazın. Emin olmadığınız
> bölümü boş bırakabilirsiniz; fabrika makul bir varsayılan seçer ve README'de söyler.
> Teknik kurallar (sunucu, güvenlik, ekran boyutu) fabrikada sabittir, burada yazmanıza gerek yok.

## 1. Kimlik

- **Oyun adı:** [Ekranda ve listede görünen ad, ör. "Balon Patlat"]
- **Oyun kimliği (id):** [küçük harf, rakam ve tire, ör. `balon-patlat`]
- **İkon:** [tek emoji, ör. 🎈]
- **Ana renk:** [#rrggbb, ör. #ff4f8b]
- **Kısa açıklama:** [Oyun listesinde görünür. 1-2 cümle: izleyici ne yapar, ne olur?]

## 2. Tema ve hava

[Oyun neyi anlatıyor? Neşeli mi, rekabetçi mi, sakin mi? Renkler, mekân, karakterler.
Ör. "Lunapark akşamı, renkli balonlar gökyüzünde uçuşuyor, neşeli ve hızlı."]

## 3. Sahne

[Ekranda neler var, nerede duruyor? Üstte bilgi alanı, ortada asıl aksiyon.
Alttaki ~%20 TikTok yorumlarının altında kalır; oraya sadece dekor konur.]

- Üst (başlık, skor, süre):
- Orta (asıl oyun alanı):
- Yanlar / alt-orta (listeler, son hediyeler):

## 4. İzleyici etkileşimleri

### Yorum
[Yorum yazan izleyiciye ne olur? Sahneye mi girer, takım mı seçer, cevap mı verir?
Yorumdaki özel kelimeler var mı (ör. "1" / "2")?]

### Beğeni
[Beğeniler ne yapar? Bir barı mı doldurur, hız mı verir?]

### Hediye kademeleri
Hediyenin değeri = jeton × adet toplamıdır. Seri (combo) hediyeler seri bitince bir kez sayılır.

| Toplam jeton | Ne olur |
|---|---|
| 1+ | [ör. küçük balon patlar, +10 puan] |
| 10+ | [ör. büyük balon, +150 puan] |
| 100+ | [ör. altın balon, konfeti ve pankart] |
| 1000+ | [ör. dev balon, ekran sarsılır, büyük pankart] |

### Takip ve paylaşım
[ör. küçük bir bildirim + küçük bonus]

## 5. Puan, kazanma ve turlar

[Puan nasıl toplanır? Bir kazanan var mı? Turlar var mı, kaç saniye? Tur bitince ne olur?
Rekabet var mı (kişi/takım), yoksa herkes birlikte bir hedefe mi çalışıyor?]

## 6. Ekranda sürekli görünecekler

[ör. İlk 5 listesi, bağış hedefi barı, son hediyeler, kurallar kutusu, kalan süre]

## 7. Büyük anlar

[Pankart, konfeti, ekran sarsıntısı, özel animasyon hangi durumlarda çıksın?
ör. "Lider değişince 'Yeni lider: X' pankartı"]

## 8. Kalabalık kuralları

- Sahnede aynı anda en fazla kaç kişi görünsün? [ör. 12]
- Sahne doluyken yeni gelen ne olur? [sıraya mı girer, en sessizin yerini mi alır]
- Kaç dakika sessiz kalan sahneden iner? [ör. 4 dakika, puanı saklanır]
- Lider/kahraman nerede durur? [ör. ortada]

## 9. Panelde oyuna özel ayarlar

[Ortak panelde zaten var: bağlantı durumu, sahte yorum, beğeni x20, hediye 1/10/100/1000,
takip, paylaşım, otomatik demo, sıfırla. Bunlara ek ne lazım?
ör. "Tur süresi ve bağış hedefi ayarı, Yeni tur butonu"]

## 10. Demo modu

[Otomatik demoda sahte izleyiciler ne yapsın? Hangi yorumları yazsın?
ör. "Çoğunlukla yorum ve beğeni, arada küçük hediyeler, nadiren 1000'lik hediye"]

## 11. Kabul kriterleri

Fabrika bunları her oyunda zaten denetler:

- [ ] 0, 1, 5, 12 izleyiciyle ve büyük hediyelerde yazılar üst üste binmiyor
- [ ] Alttaki %20'ye önemli bir şey konmamış
- [ ] Uzun adlar (16 harf) ve emojili adlar düzgün görünüyor
- [ ] Sayfada JS hatası yok, `npm run kontrol` temiz

Bu oyuna özel ek kriterler:

- [ ] [ör. "Bayrak çizgiye değince tur 1 saniye içinde bitiyor"]

## 12. Notlar ve yapılmayacaklar

[Özellikle istemediğiniz şeyler, ilham aldığınız ama kopyalanmaması gereken şeyler vb.]
