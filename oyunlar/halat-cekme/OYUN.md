# Oyun İsteği: Halat Çekme

## 1. Kimlik

- **Oyun adı:** Halat Çekme
- **Oyun kimliği (id):** `halat-cekme`
- **İkon:** 🪢
- **Ana renk:** #ee3a3a
- **Kısa açıklama:** Mavi ve Kırmızı takımlar. Yorumda 1 ya da 2 yazan takım seçer; hediyeler ve beğeniler halatı çeker. Bağış hedefi barı ve tur kahramanı.

## 2. Tema ve hava

Çim bir saha, arkada tribün ve seyirciler, ortada çamur çukuru. Rekabetçi ve gürültülü;
amaç yayında bağış toplamak, takım rekabeti hediye atmayı kışkırtır.

## 3. Sahne

- Üst: başlık, iki takımın skor kutuları (bu tur jeton, galibiyet, kişi sayısı), ortada süre.
  Altında tam genişlik bağış hedefi barı; altında mavi kahramanlar, kurallar, kırmızı kahramanlar.
- Orta: halat, iki tarafta çekenler (takım başına en fazla 6 görünür, fazlası "+N"),
  ortada sarı kurdele, çamur çukuru ve iki takımın kazanma çizgileri.
- Alt-orta: son hediyeler ve yayının en cömertleri.
- Alt %20: çim dekoru.

## 4. İzleyici etkileşimleri

### Yorum
`1` / "mavi" yazan Mavi, `2` / "kırmızı" yazan Kırmızı takıma geçer. Takım seçmeden
yorum, beğeni ya da hediye yapan az kişili takıma yazılır.

### Beğeni
Halatı kendi takımına biraz çeker (beğeni başına çok küçük güç).

### Hediye kademeleri

| Toplam jeton | Ne olur |
|---|---|
| 1+ | Halatı çeker (1 jeton ≈ %3 güç) |
| 10+ | Daha güçlü çekiş (≈ %13) |
| 100+ | ≈ %50 çekiş, bağışçının adıyla takım renginde pankart, hafif sarsıntı |
| 1000+ | ≈ %95 çekiş, ekran sarsılır, konfeti, büyük pankart |

### Takip ve paylaşım
Küçük bildirim.

## 5. Puan, kazanma ve turlar

- Tur varsayılan 180 sn. Bayrak bir takımın çizgisine ulaşırsa tur hemen biter; süre biterse
  bayrak hangi taraftaysa o takım kazanır (tam ortadaysa jetonu çok olan, o da eşitse berabere).
- Son 30 saniyede tüm çekişler x2 ("ÇİFTE GÜÇ").
- Halat kendiliğinden çok yavaş ortaya döner.
- Kazanan kutlanır, turda en çok bağış yapan "Kahraman" ilan edilir, kaybedenler çamura düşer.
  9 sn sonra 3-2-1 geri sayımla yeni tur. Kutlama sırasında gelen hediyeler sonraki tura devreder.

## 6. Ekranda sürekli görünecekler

Skorlar, süre, bağış hedefi barı (tüm yayın), takım kahramanları (bu tur), son 5 hediye,
en cömert 5 kişi (tüm yayın).

## 7. Büyük anlar

Bağış hedefi dolunca konfeti ve "BAĞIŞ HEDEFİ TAMAM!"; tur sonu kazanan pankartı (öncelikli).

## 8. Kalabalık kuralları

- Takım başına 6 çeken görünür, fazlası "+N" rozetinde. En önde turun en çok bağış yapanı (taçlı).
- 5 dakika sessiz kalan halattan iner, bağışı listelerde kalır.

## 9. Panelde oyuna özel ayarlar

Bağış hedefi (jeton), tur süresi (sn), Kaydet, Yeni tur; deneme için Mavi(1)/Kırmızı(2) butonları.

## 10. Demo modu

Yorumlar çoğunlukla "1", "2", "mavi", "kırmızı"; bol beğeni ve küçük hediye, nadiren 99 ve 1000.

## 11. Kabul kriterleri

- [x] "+N" bağış yazıları takım başına tek ve toplanmış görünüyor
- [x] Kazanan pankartı sırada beklemeden çıkıyor
