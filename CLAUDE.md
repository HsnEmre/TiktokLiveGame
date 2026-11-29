# TikTok Canlı Oyunlar

TikTok canlı yayınları için tarayıcı oyunları ve onları üreten "oyun fabrikası".

- `server.js` — tek Node sunucusu (127.0.0.1). TikTok olaylarını `tiktok-live-connector` ile okur,
  tek biçime çevirir ve SSE (`/olaylar`) ile sayfaya yollar. Tüm oyunları `/oyunlar/<id>/` altında sunar.
- `ortak/canli.js` — tarayıcı çekirdeği: tuval, panel, demo, ad temizleme, ortak efektler. API dosyanın başında.
- `oyunlar/<id>/` — her oyun: `index.html`, `oyun.js`, `oyun.json`, `OYUN.md` (oyunun istek dosyası).
- `fabrika/` — yeni oyun üretme araçları (`SABLON.md`, `yeni-oyun.js`, `kontrol.js`, `ekran.js`).
- `istekler/` — kullanıcıların yazdığı oyun istekleri (md).

Yeni oyun isteği gelince `.claude/skills/oyun-yap/SKILL.md` talimatını izle.

Kurallar: tek bağımlılık `tiktok-live-connector`; oyunlarda kütüphane, dış adres, `innerHTML` yok;
izleyici adları sadece `fillText`/`textContent` ile yazılır; ekranın alt %20'sine önemli bilgi konmaz;
ekrandaki tüm metinler Türkçe. Değişiklikten sonra `node fabrika/kontrol.js` temiz olmalı.
