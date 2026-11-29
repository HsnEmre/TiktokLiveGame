# Oyun Fabrikası

Yeni bir TikTok canlı yayın oyununu bir **istek dosyası** (md) yazarak üretirsiniz.
Kodu yapay zekâ yazar; sunucu, panel, güvenlik ve TikTok bağlantısı zaten hazırdır.

## 1. İsteği yazın

1. `fabrika/SABLON.md` dosyasını kopyalayıp `istekler/<oyun-id>.md` olarak kaydedin
   (ör. `istekler/balon-patlat.md`).
2. Bölümleri doldurun: oyun adı, tema, sahne, yorum/beğeni/hediye ne yapar, kazanma kuralları.
   Emin olmadığınız bölümü boş bırakın; fabrika makul bir varsayılan seçer.
3. Örnek olarak `istekler/` klasöründeki halay, düğün konvoyu ve cenaze töreni isteklerine
   ya da `oyunlar/<id>/OYUN.md` dosyalarına bakabilirsiniz.

## 2. Oyunu ürettirin

**Claude Code ile (önerilen):** proje klasöründe Claude Code'u açıp yazın:

```
/oyun-yap istekler/balon-patlat.md
```

Claude `.claude/skills/oyun-yap/SKILL.md` talimatını izler: iskeleti kurar, oyunu yazar,
denetler, ekran görüntüsü alıp çakışmaları düzeltir.

**Claude Code olmadan (claude.ai sohbetinde):** şu dosyaları sohbete yükleyin ve
"Bu istek dosyasından SKILL.md'ye göre oyun.js yaz" deyin:

- `.claude/skills/oyun-yap/SKILL.md` (kurallar)
- `istekler/<oyun-id>.md` (isteğiniz)
- `ortak/canli.js` (çekirdek)
- `oyunlar/halat-cekme/oyun.js` (örnek oyun)

Sonra iskeleti kendiniz kurup gelen kodu yapıştırın:

```
node fabrika/yeni-oyun.js balon-patlat "Balon Patlat" istekler/balon-patlat.md
```

Gelen kodu `oyunlar/balon-patlat/oyun.js` dosyasına yapıştırın.

## 3. Deneyin

```
node fabrika/kontrol.js balon-patlat
node server.js --demo --ac --oyun balon-patlat
```

`kontrol.js` güvenlik ve yapı hatalarını yakalar. `--demo` sahte izleyicilerle oyunu oynatır.
Ekran görüntüsü almak için (Playwright gerekir: `npm install --no-save playwright-core`):

```
node fabrika/ekran.js balon-patlat
```

Görüntüler `ekranlar/balon-patlat/` klasörüne düşer: boş sahne, 1/5/12 izleyici,
100 ve 1000 jetonluk hediye, demo ve panel.

## Araçlar

| Dosya | Ne yapar |
|---|---|
| `SABLON.md` | Boş istek şablonu |
| `yeni-oyun.js` | `oyunlar/<id>/` iskeletini kurar, isteği `OYUN.md` olarak kopyalar |
| `kontrol.js` | Yasak kod (innerHTML, eval, dış adres…), eksik dosya, sözdizimi denetimi |
| `ekran.js` | Oyunu tarayıcıda senaryolarla oynatıp ekran görüntüsü alır, JS hatalarını raporlar |
| `sablon/` | İskeletin kopyalandığı çalışan örnek oyun |
