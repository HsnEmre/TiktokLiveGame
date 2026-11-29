# Oyun İsteği: Balık Tutma

## 1. Kimlik

- **Oyun adı:** Balık Tutma
- **Oyun kimliği (id):** `balik-tutma`
- **İkon:** 🎣
- **Ana renk:** #2b93c9
- **Kısa açıklama:** Yorum yazan iskelede balıkçı olur. Beğeni bereketi artırır, hediyeler büyük av getirir. En çok kilo toplayan Reis olur.

## 2. Tema ve hava

Gün batımına yakın bir sahil. Üstte gökyüzü ve bulutlar, ortada ahşap iskele, altında
derin mavi deniz; yüzen balıklar, kabarcıklar, yosunlar. Sakin ama heyecanlı anları olan bir hava.

## 3. Sahne

- Üst: başlık; solda kısa kurallar, bereket barı ve son avlar; sağ üstte ilk 5 reis ve iskele doluluğu.
- Orta: iskele ve balıkçılar; oltalar suya iner.
- Alt %20: deniz dibi dekoru (kum, yosun, balıklar).

## 4. İzleyici etkileşimleri

### Yorum
Yorum yazan izleyici iskelede adıyla balıkçı olur ve oltasını atar. Yorum yazmak bekleme
süresini kısaltır. Olta suda beklerken 10-22 saniyede kendiliğinden balık vurur: balıkçının
üstünde "!" çıkar, balık çekilir, adının üstünde "+1.8 kg Levrek" yazısı belirir.
Doğal balıklar: Hamsi, İstavrit, Çipura, Levrek, nadiren Lüfer, çok nadiren Orkinos.

### Beğeni
"Bereket" barını doldurur: bar doldukça balık daha sık ve daha iri vurur. Bar zamanla söner.

### Hediye kademeleri

| Toplam jeton | Ne olur |
|---|---|
| 1+ | Yem: hemen Çipura ya da Levrek |
| 10+ | Büyük av: Lüfer ya da Kalkan |
| 100+ | Altın balık: parıltı ve konfeti |
| 1000+ | Köpekbalığı: dev köpekbalığı yandan gelir, ekran sarsılır, büyük pankart çıkar |

Hediye atan iskelede değilse ve iskele doluysa, en az puanlı ve uzun süredir sessiz olanın yerini alır.

### Takip ve paylaşım
Küçük bildirim ve bereket barına küçük katkı.

## 5. Puan, kazanma ve turlar

Puan toplam kg'dır. En çok kg'ı olan "Reis" olur: kaptan şapkası ve altın ad etiketi.
Reis değişince "Yeni reis: X" pankartı çıkar. Tur yok, yayın boyunca sürer.

## 6. Ekranda sürekli görünecekler

İlk 5 reis, kısa kurallar, bereket barı, son 4 av, iskele doluluğu ve sıra.

## 7. Büyük anlar

Yeni reis pankartı, altın balıkta konfeti, köpekbalığında sarsıntı + pankart.

## 8. Kalabalık kuralları

- En fazla 12 balıkçı. Lider ortada, diğerleri puana göre ortadan kenarlara.
- İskele doluyken yorum yazan sıraya girer.
- 4 dakika etkileşim yapmayan iskeleden ayrılır, puanı saklanır (localStorage).

## 9. Panelde oyuna özel ayarlar

Yok; panelde balıkçı sayısı, sıra, bereket ve reis bilgisi görünür.

## 10. Demo modu

Çoğunlukla iskeledekiler yorum ve beğeni yapar, arada yeni izleyici gelir, küçük hediyeler,
nadiren 100+ ve çok nadiren 1000'lik hediye.

## 11. Kabul kriterleri

- [x] 1, 5 ve 12 balıkçıda av yazıları ve ad etiketleri çakışmıyor
- [x] Küfürlü adlar "misafir" görünüyor
