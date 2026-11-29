/*
 * __AD__ - TikTok canli yayin oyunu
 * Istek dosyasi: OYUN.md (bu klasorde)
 *
 * Ortak cekirdek (ortak/canli.js) tuvali, paneli, sunucu baglantisini, demo modunu,
 * ad temizlemeyi ve ortak efektleri (pankart, konfeti, bildirim, sarsinti) saglar.
 * Bu dosya SADECE oyun mantigini ve cizimi icerir.
 *
 * Kurallar:
 *  - Sanal sahne 720x1280. y > Canli.ALT_SINIR (1024) bolgesine onemli bir sey koyma.
 *  - Izleyici adlarini yalnizca ctx.fillText ile yaz (innerHTML YOK).
 *  - Dis kutuphane, dis adres, resim/ses dosyasi indirme YOK; her sey kodla cizilir.
 */
(() => {
  'use strict';

  const {
    W, H, ALT_SINIR, ctx, rnd, rndInt, sec, sinirla, simdi, sayi, font, karma,
    yuvarlakDortgen, sigdir, sigacakFont, efekt, depo,
  } = Canli;

  const KAYIT = '__ID__.v1';
  const AKTIF_SURE = 4 * 60 * 1000; // bu kadar sessiz kalan sahneden iner

  // ============================================================ durum
  const oyun = {
    zaman: 0,
    oyuncular: new Map(),   // id -> { id, ad, puan, son, renk }
    kayitGerek: false,
    sonKayit: 0,
  };

  function oyuncu(e) {
    let o = oyun.oyuncular.get(e.id);
    if (!o) {
      o = { id: e.id, ad: e.ad, puan: 0, son: 0, renk: `hsl(${karma(e.id) % 360}, 70%, 55%)` };
      oyun.oyuncular.set(e.id, o);
    } else if (e.ad !== 'misafir') {
      o.ad = e.ad;
    }
    o.son = simdi();
    return o;
  }

  const aktifler = () => {
    const sinir = simdi() - AKTIF_SURE;
    return Array.from(oyun.oyuncular.values()).filter((o) => o.son > sinir);
  };
  const siralama = () => Array.from(oyun.oyuncular.values()).filter((o) => o.puan > 0).sort((a, b) => b.puan - a.puan);

  // ============================================================ kayit
  function kaydet() {
    const liste = siralama().slice(0, 300).map((o) => ({ id: o.id, ad: o.ad, puan: o.puan }));
    depo.yaz(KAYIT, { surum: 1, oyuncular: liste });
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    const v = depo.oku(KAYIT);
    if (!v || !Array.isArray(v.oyuncular)) return;
    for (const o of v.oyuncular) {
      if (!o || typeof o.id !== 'string' || !Number.isFinite(Number(o.puan))) continue;
      oyun.oyuncular.set(o.id, { id: o.id, ad: Canli.adTemizle(o.ad), puan: Number(o.puan), son: 0, renk: `hsl(${karma(o.id) % 360}, 70%, 55%)` });
    }
  }

  // ============================================================ olaylar
  function olay(e) {
    const o = oyuncu(e);
    switch (e.tip) {
      case 'yorum':
        o.puan += 1;
        break;
      case 'begeni':
        o.puan += e.adet * 0.1;
        break;
      case 'hediye':
        o.puan += e.toplam * 10;
        if (e.toplam >= 1000) { efekt.sarsinti(1); efekt.konfeti(); efekt.pankart(o.ad, `${sayi(e.toplam)} jeton!`, 'mor', 3.2); }
        else if (e.toplam >= 100) { efekt.konfeti(); efekt.pankart(o.ad, `${sayi(e.toplam)} jeton!`, 'altin'); }
        else efekt.yazi(W / 2, 600, `+${sayi(e.toplam)}`, '#ffd23f');
        break;
      case 'takip':
        efekt.bildir(o.ad, ' takip etti ♥');
        break;
      case 'paylasim':
        efekt.bildir(o.ad, ' paylaştı ↗');
        break;
      default:
        break;
    }
    oyun.kayitGerek = true;
  }

  // ============================================================ guncelle / ciz
  function guncelle(dt) {
    oyun.zaman += dt;
    if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
  }

  function ciz() {
    // arka plan
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b2d6e');
    g.addColorStop(1, '#0d0f2b');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, H + 60);

    // baslik
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(40, 900);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('__AD__', W / 2, 40);

    // ilk 5 (sag ust)
    ctx.fillStyle = 'rgba(8,22,40,.75)';
    yuvarlakDortgen(470, 80, 238, 200, 14); ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('İLK 5', 484, 100);
    siralama().slice(0, 5).forEach((o, i) => {
      const y = 132 + i * 30;
      ctx.font = font(14, 800);
      const p = sayi(o.puan);
      const pw = ctx.measureText(p).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#bfe6ff';
      ctx.fillText(p, 694, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = font(15, 700);
      ctx.fillText(sigdir(`${i + 1}. ${o.ad}`, 238 - 28 - pw - 10), 484, y);
    });

    // sahnedeki oyuncular (orta bolge, alt %20'nin ustunde)
    const liste = aktifler().slice(0, 12);
    liste.forEach((o, i) => {
      const x = 60 + (i % 6) * 120;
      const y = 520 + Math.floor(i / 6) * 220 + Math.sin(oyun.zaman * 3 + i) * 6;
      ctx.fillStyle = o.renk;
      ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = font(14, 800);
      const ad = sigdir(o.ad, 110);
      const w = ctx.measureText(ad).width + 14;
      ctx.fillStyle = 'rgba(8,22,40,.8)';
      yuvarlakDortgen(x - w / 2, y - 70, w, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ad, x, y - 58);
    });
  }

  function sifirla() {
    oyun.oyuncular.clear();
    depo.sil(KAYIT);
  }

  // ============================================================ basla
  yukle();
  Canli.baslat({
    id: '__ID__',
    ad: '__AD__',
    arkaRenk: '#0d0f2b',
    olay,
    guncelle,
    ciz,
    sifirla,
    kaydet: () => { if (oyun.kayitGerek) kaydet(); },
    bilgi: () => [['Sahnede', `${aktifler().length} kişi`], ['Toplam oyuncu', String(oyun.oyuncular.size)]],
    testYorumu: 'selam',
    testDurum: () => ({ aktif: aktifler().length }),
  });
})();
