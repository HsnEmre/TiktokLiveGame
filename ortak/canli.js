/*
 * Canli - TikTok canli yayin oyunlari icin ortak cekirdek (kutuphanesiz)
 *
 * Her oyun bu dosyayi yukler ve sadece kendi oyun mantigini yazar:
 *
 *   <script src="/ortak/canli.js"></script>
 *   <script src="oyun.js"></script>
 *
 *   // oyun.js
 *   Canli.baslat({
 *     id: 'ornek', ad: 'Örnek Oyun',
 *     olay(e) {},            // temizlenmis izleyici olayi (asagiya bakin)
 *     guncelle(dt) {},       // saniye cinsinden gecen sure
 *     ciz(ctx) {},           // 720x1280 sanal sahneye ciz
 *     sifirla() {},          // paneldeki "Sifirla"
 *     bilgi() { return [['Oyuncu', '3']]; },   // panel istatistikleri (istege bagli)
 *     panel(kutu, ui) {},    // panele oyuna ozel kontroller (istege bagli)
 *     demoAdim(kisi) {},     // otomatik demo icin tek olay uret (istege bagli)
 *   });
 *
 * Olay bicimi (oyuna gelen):
 *   { tip: 'yorum'|'begeni'|'hediye'|'takip'|'paylasim',
 *     id, ad,        // ad: kontrol karakterleri temiz, en fazla 16 harf, kufurluyse 'misafir'
 *     metin,         // yorum metni (en fazla 200 harf)
 *     adet,          // begeni sayisi ya da hediye adedi (1..100000)
 *     jeton,         // hediyenin tanesi kac jeton (yalnizca hediye)
 *     toplam,        // jeton * adet (yalnizca hediye)
 *     hediye }       // hediye adi (yalnizca hediye)
 *
 * Guvenlik: izleyici adlarini YALNIZCA ctx.fillText / textContent ile yazin.
 */
(() => {
  'use strict';

  // ============================================================ sabitler
  const W = 720;
  const H = 1280;
  const ALT_SINIR = H * 0.8;   // 1024: alttaki %20 TikTok yorumlarinin altinda kalir
  const YAZI = '"Segoe UI", system-ui, -apple-system, sans-serif';

  // ============================================================ DOM
  document.body.textContent = '';
  const sahneAlan = document.createElement('main');
  sahneAlan.id = 'sahneAlan';
  const canvas = document.createElement('canvas');
  canvas.id = 'sahne';
  sahneAlan.appendChild(canvas);
  const panel = document.createElement('aside');
  panel.id = 'panel';
  panel.setAttribute('aria-label', 'Kontrol paneli');
  document.body.append(sahneAlan, panel);
  const ctx = canvas.getContext('2d');
  let olcek = 1;

  // ============================================================ yardimcilar
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
  const sec = (dizi) => dizi[Math.floor(Math.random() * dizi.length)];
  const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
  const simdi = () => Date.now();
  const sayi = (n) => Math.round(n).toLocaleString('tr-TR');
  const font = (boy, kalinlik = 700) => `${kalinlik} ${boy}px ${YAZI}`;

  function agirlikliSec(liste) {
    let top = 0;
    for (const [, w] of liste) top += w;
    let r = Math.random() * top;
    for (const [k, w] of liste) { r -= w; if (r <= 0) return k; }
    return liste[liste.length - 1][0];
  }

  function karma(s) {
    s = String(s);
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function yuvarlakDortgen(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  const bolucu = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter('tr', { granularity: 'grapheme' }) : null;
  function harfler(s) {
    if (bolucu) return Array.from(bolucu.segment(s), (p) => p.segment);
    return Array.from(s);
  }

  // Metni ctx.font ile verilen genislige sigdirir (sonuna … koyar)
  const sigdirOnbellek = new Map();
  function sigdir(metin, maxW) {
    metin = String(metin);
    if (maxW <= 12) return '';
    const anahtar = ctx.font + '|' + Math.round(maxW) + '|' + metin;
    const varOlan = sigdirOnbellek.get(anahtar);
    if (varOlan !== undefined) return varOlan;
    let sonuc = metin;
    if (ctx.measureText(metin).width > maxW) {
      const parca = harfler(metin);
      let n = parca.length;
      while (n > 1 && ctx.measureText(parca.slice(0, n).join('') + '…').width > maxW) n--;
      sonuc = parca.slice(0, n).join('') + '…';
    }
    if (sigdirOnbellek.size > 4000) sigdirOnbellek.clear();
    sigdirOnbellek.set(anahtar, sonuc);
    return sonuc;
  }

  // Yaziyi kesmek yerine kucultur; ctx.font'u ayarlar, secilen boyu dondurur
  function sigacakFont(metin, maxW, boy, minBoy = 12, kalinlik = 800) {
    ctx.font = font(boy, kalinlik);
    while (boy > minBoy && ctx.measureText(metin).width > maxW) { boy -= 2; ctx.font = font(boy, kalinlik); }
    return boy;
  }

  // ============================================================ metin ve ad temizleme
  const KUFURLER = [
    'orospu', 'orspu', 'oruspu', 'amcik', 'amck', 'aminakoy', 'aminako', 'amina', 'amk', 'sikerim',
    'sikeyim', 'siktir', 'sikik', 'sikis', 'sikim', 'yarrak', 'yarak', 'yarram', 'pezevenk',
    'kahpe', 'ibne', 'kaltak', 'gotveren', 'gotunu', 'serefsiz', 'pust', 'kancik', 'dalyarak',
    'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'whore', 'slut', 'pussy',
    'dick', 'cock', 'faggot', 'porn', 'porno', 'sex', 'seks',
  ];
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
  function sadelestir(s) {
    return String(s).toLocaleLowerCase('tr')
      .replace(/ı/g, 'i')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[0134578@$!]/g, (c) => LEET[c])
      .replace(/[^a-z]/g, '')
      .replace(/(.)\1+/g, '$1');
  }
  const KUFUR_SADE = KUFURLER.map(sadelestir);
  const kufurlu = (s) => { const sade = sadelestir(s); return KUFUR_SADE.some((k) => sade.includes(k)); };

  // Kontrol/gorunmez karakterleri siler, bosluklari sadelestirir, harf sinirina keser
  function metinTemizle(ham, max = 200) {
    let s = String(ham == null ? '' : ham)
      .replace(/\p{C}/gu, '')
      .replace(/(\p{M}{2})\p{M}+/gu, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    const p = harfler(s);
    if (p.length > max) s = p.slice(0, max).join('').trim();
    return s;
  }

  function adTemizle(ham) {
    const s = metinTemizle(ham, 16);
    if (!s || kufurlu(String(ham == null ? '' : ham))) return 'misafir';
    return s;
  }

  function idTemizle(ham, ad) {
    const s = String(ham == null ? '' : ham).replace(/\p{C}/gu, '').slice(0, 64);
    return s || 'ad:' + ad;
  }

  // ============================================================ depolama
  const depo = {
    oku(anahtar) {
      try { return JSON.parse(localStorage.getItem(anahtar) || 'null'); } catch (_) { return null; }
    },
    yaz(anahtar, veri) {
      try { localStorage.setItem(anahtar, JSON.stringify(veri)); return true; } catch (_) { return false; }
    },
    sil(anahtar) {
      try { localStorage.removeItem(anahtar); } catch (_) { /* yok say */ }
    },
  };

  // ============================================================ ortak efektler
  // Oyunlar isterse kullanir; cekirdek bunlari oyunun cizdiklerinin ustune cizer.
  const ayar = {
    pankartY: 860,      // buyuk duyurularin dikey merkezi
    bildirimY: 420,     // kucuk bildirimlerin ilk satiri
    arkaRenk: '#1a5c8a',
  };

  const PANKART_STIL = {
    altin:   { ust: '#fff1a6', alt: '#ffb700', yazi: '#4a2c00', kenar: '#ffffff' },
    mavi:    { ust: '#5a9bff', alt: '#163f9a', yazi: '#ffffff', kenar: '#cfe2ff' },
    kirmizi: { ust: '#ff6a6a', alt: '#981818', yazi: '#ffffff', kenar: '#ffd0d0' },
    yesil:   { ust: '#6be28a', alt: '#167a3a', yazi: '#ffffff', kenar: '#d4ffe0' },
    mor:     { ust: '#c38bff', alt: '#5a1fa3', yazi: '#ffffff', kenar: '#ecd9ff' },
    pembe:   { ust: '#ff9fcf', alt: '#c2185b', yazi: '#ffffff', kenar: '#ffe0f0' },
    siyah:   { ust: '#4a4a52', alt: '#111114', yazi: '#ffffff', kenar: '#9a9aa5' },
  };
  const KONFETI = ['#ff5a5f', '#ffd23f', '#3bceac', '#4f9dff', '#c65bff', '#ffffff', '#ff9f1c'];

  const ef = { pankartlar: [], konfeti: [], bildirimler: [], yazilar: [], sarsinti: 0 };

  const efekt = {
    // Buyuk ortada duyuru. stil: PANKART_STIL anahtari ya da {ust, alt, yazi, kenar}
    pankart(baslik, alt = '', stil = 'altin', omur = 2.8, oncelikli = false) {
      const p = { baslik: String(baslik), alt: String(alt), stil, t: 0, omur };
      if (oncelikli) {
        if (ef.pankartlar[0]) ef.pankartlar[0].t = Math.max(ef.pankartlar[0].t, ef.pankartlar[0].omur - 0.3);
        ef.pankartlar.splice(1, 0, p);
        return;
      }
      if (ef.pankartlar.length > 4) ef.pankartlar.splice(1, 1);
      ef.pankartlar.push(p);
    },
    konfeti(renkler = KONFETI, adet = 140) {
      for (let i = 0; i < adet; i++) {
        ef.konfeti.push({
          x: rnd(0, W), y: rnd(-220, -10), vx: rnd(-60, 60), vy: rnd(120, 320),
          a: rnd(0, 6), va: rnd(-8, 8), w: rnd(6, 12), h: rnd(4, 8),
          renk: sec(renkler), t: 0, omur: rnd(3, 4.5),
        });
      }
    },
    sarsinti(miktar = 1) { ef.sarsinti = Math.max(ef.sarsinti, miktar); },
    // Kucuk bildirim: ad kisaltilir, ek (" takip etti") korunur
    bildir(ad, ek = '', renk = 'rgba(8,22,40,.82)') {
      ef.bildirimler.unshift({ ad: String(ad), ek: String(ek), renk, t: 0, omur: 3.5 });
      if (ef.bildirimler.length > 3) ef.bildirimler.length = 3;
    },
    // Yukari suzulen kisa yazi (+5, +1.8 kg ...)
    yazi(x, y, metin, renk = '#ffffff', boyut = 24, kenar = 'rgba(0,0,0,.6)') {
      ef.yazilar.push({ x, y, metin: String(metin), renk, boyut, kenar, t: 0, omur: 1.6 });
    },
    temizle() {
      ef.pankartlar = []; ef.konfeti = []; ef.bildirimler = []; ef.yazilar = []; ef.sarsinti = 0;
    },
    get pankartVar() { return ef.pankartlar.length > 0; },
  };

  function efektGuncelle(dt) {
    ef.sarsinti = Math.max(0, ef.sarsinti - dt * 0.9);
    if (ef.pankartlar.length) {
      ef.pankartlar[0].t += dt;
      if (ef.pankartlar[0].t >= ef.pankartlar[0].omur) ef.pankartlar.shift();
    }
    for (const k of ef.konfeti) {
      k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 60 * dt; k.a += k.va * dt;
      k.vx += Math.sin(k.t * 3 + k.a) * 20 * dt;
    }
    ef.konfeti = ef.konfeti.filter((k) => k.t < k.omur && k.y < H + 20);
    for (const b of ef.bildirimler) b.t += dt;
    ef.bildirimler = ef.bildirimler.filter((b) => b.t < b.omur);
    for (const y of ef.yazilar) y.t += dt;
    ef.yazilar = ef.yazilar.filter((y) => y.t < y.omur);
  }

  function efektCiz() {
    // suzulen yazilar
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const y of ef.yazilar) {
      ctx.globalAlpha = Math.max(0, Math.min(1, y.t * 8, (y.omur - y.t) * 2.5));
      ctx.font = font(y.boyut, 900);
      ctx.lineWidth = Math.max(3, y.boyut / 5);
      ctx.strokeStyle = y.kenar;
      const yy = y.y - y.t * 40;
      ctx.strokeText(y.metin, y.x, yy);
      ctx.fillStyle = y.renk;
      ctx.fillText(y.metin, y.x, yy);
    }
    ctx.restore();

    // bildirimler
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 700);
    ef.bildirimler.forEach((b, i) => {
      const a = Math.min(1, b.t * 4, (b.omur - b.t) * 2);
      if (a <= 0) return;
      const y = ayar.bildirimY + i * 28;
      const metin = sigdir(b.ad, 320 - ctx.measureText(b.ek).width) + b.ek;
      const w = ctx.measureText(metin).width + 20;
      ctx.globalAlpha = a;
      ctx.fillStyle = b.renk;
      yuvarlakDortgen(W / 2 - w / 2, y - 12, w, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(metin, W / 2, y + 1);
    });
    ctx.restore();

    // pankart
    const p = ef.pankartlar[0];
    if (p) {
      const st = typeof p.stil === 'object' && p.stil ? p.stil : (PANKART_STIL[p.stil] || PANKART_STIL.altin);
      const giris = Math.min(1, p.t / 0.35);
      const cikis = Math.min(1, (p.omur - p.t) / 0.3);
      const olc = giris < 1 ? 0.5 + 0.5 * (1 - Math.pow(1 - giris, 3)) * 1.08 : 1;
      const w = 640, h = p.alt ? 140 : 110;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(giris * 1.5, cikis));
      ctx.translate(W / 2, ayar.pankartY);
      ctx.scale(olc, olc);
      ctx.rotate(Math.sin(p.t * 3) * 0.012);
      ctx.shadowColor = 'rgba(0,0,0,.35)';
      ctx.shadowBlur = 20;
      const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      g.addColorStop(0, st.ust); g.addColorStop(1, st.alt);
      ctx.fillStyle = g;
      yuvarlakDortgen(-w / 2, -h / 2, w, h, 24); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = st.kenar; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = st.yazi;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      sigacakFont(p.baslik, w - 40, 48, 24, 900);
      ctx.fillText(sigdir(p.baslik, w - 40), 0, p.alt ? -h * 0.15 : 0);
      if (p.alt) {
        sigacakFont(p.alt, w - 40, 26, 16, 700);
        ctx.fillText(sigdir(p.alt, w - 40), 0, h * 0.27);
      }
      ctx.restore();
    }

    // konfeti
    ctx.save();
    for (const k of ef.konfeti) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, k.omur - k.t));
      ctx.translate(k.x, k.y);
      ctx.rotate(k.a);
      ctx.fillStyle = k.renk;
      ctx.fillRect(-k.w / 2, -k.h / 2, k.w, k.h * Math.abs(Math.cos(k.a * 1.7)) + 1);
      ctx.restore();
    }
    ctx.restore();
  }

  // ============================================================ panel arayuzu
  function el(etiket, ozellik = {}, ...cocuklar) {
    const e = document.createElement(etiket);
    for (const [k, v] of Object.entries(ozellik)) {
      if (k === 'metin') e.textContent = v;
      else if (k === 'sinif') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (const c of cocuklar) if (c) e.append(c);
    return e;
  }

  // Oyunun panel() fonksiyonuna verilen kucuk arayuz araclari
  const ui = {
    el,
    kutu(baslik) {
      const k = el('section', { sinif: 'kutu' }, el('h2', { metin: baslik }));
      panel.insertBefore(k, oyunKutusuYeri);
      return k;
    },
    buton(metin, fn, sinif = '') { return el('button', { type: 'button', metin, sinif, onclick: fn }); },
    satir(...butonlar) { return el('div', { sinif: butonlar.length === 4 ? 'satir dort' : 'satir' }, ...butonlar); },
    girdi(etiket, ozellik = {}) {
      const g = el('input', { type: 'text', autocomplete: 'off', ...ozellik });
      return { kap: el('label', { metin: etiket }, g), girdi: g };
    },
    secim(etiket, secenekler) {
      const s = el('select');
      for (const [deger, yazi] of secenekler) s.append(el('option', { value: deger, metin: yazi }));
      return { kap: el('label', { metin: etiket }, s), secim: s };
    },
    etiket(metin) { return el('span', { sinif: 'etiket', metin }); },
    // Paneldeki "Izleyici adi" alanindan (bossa rastgele) sahte kisi: { id, ad }
    sahteKisi: () => sahteKisi(),
    // Sahte olay gonder (gercek olaylarla ayni temizlikten gecer)
    olay: (o) => olayIsle(o),
  };

  let oyun = null;
  let oyunKutusuYeri = null;
  const pnl = {};

  function paneliKur() {
    const baslik = el('header', {},
      el('h1', { metin: oyun.ad }),
      el('p', { sinif: 'alt' }, el('a', { href: '/', metin: '← Tüm oyunlar' }), document.createTextNode(' · Kontrol paneli')));

    pnl.nokta = el('span', { sinif: 'nokta' });
    pnl.durum = el('span', { metin: 'Sunucuya bağlanılıyor…' });
    pnl.sayilar = el('dl', { sinif: 'sayilar' });
    const baglanti = el('section', { sinif: 'kutu' },
      el('h2', { metin: 'Bağlantı' }),
      el('div', { sinif: 'durum' }, pnl.nokta, pnl.durum),
      pnl.sayilar);

    const ad = ui.girdi('İzleyici adı', { maxlength: '40', placeholder: 'boş = rastgele' });
    const ornekYorum = typeof oyun.testYorumu === 'string' ? oyun.testYorumu
      : typeof oyun.testYorumu === 'function' ? String(oyun.testYorumu(0)) : 'selam';
    const yorum = ui.girdi('Yorum metni', { maxlength: '100', placeholder: ornekYorum });
    pnl.ad = ad.girdi;
    pnl.yorum = yorum.girdi;
    const kisi = () => sahteKisi();
    const deneme = el('section', { sinif: 'kutu' },
      el('h2', { metin: 'Deneme' }),
      ad.kap, yorum.kap,
      ui.satir(
        ui.buton('Sahte yorum', () => { const k = kisi(); olayIsle({ tip: 'yorum', ...k, metin: pnl.yorum.value || ornekYorum }); }),
        ui.buton('Beğeni x20', () => olayIsle({ tip: 'begeni', ...kisi(), adet: 20 }))),
      ui.etiket('Hediye (jeton)'),
      ui.satir(...[1, 10, 100, 1000].map((j) =>
        ui.buton(String(j), () => olayIsle({ tip: 'hediye', ...kisi(), jeton: j, adet: 1, metin: 'Test' }), 'hediye'))),
      ui.satir(
        ui.buton('Takip', () => olayIsle({ tip: 'takip', ...kisi() })),
        ui.buton('Paylaşım', () => olayIsle({ tip: 'paylasim', ...kisi() }))));

    pnl.demo = ui.buton('Otomatik demo: Kapalı', () => { demo.elleKapatildi = demo.acik; demoAc(!demo.acik); });
    pnl.demo.setAttribute('aria-pressed', 'false');
    const sifirlaBtn = ui.buton('Sıfırla', () => {
      if (window.confirm(oyun.sifirlaSorusu || 'Oyundaki tüm puanlar ve oyuncular sıfırlansın mı?')) sifirla();
    }, 'tehlike');
    const oyunKutu = el('section', { sinif: 'kutu' }, el('h2', { metin: 'Oyun' }), ui.satir(pnl.demo, sifirlaBtn));

    const not = el('section', { sinif: 'kutu not' },
      el('h2', { metin: 'Yayın görünümü' }),
      el('p', {},
        document.createTextNode('Adresin sonuna '),
        el('a', { href: '#yayin', metin: '#yayin' }),
        document.createTextNode(' ekleyince panel gizlenir, sadece sahne kalır. Paneli geri getirmek için '),
        el('kbd', { metin: 'Esc' }),
        document.createTextNode('.')));

    panel.append(baslik, baglanti, deneme);
    oyunKutusuYeri = oyunKutu;
    panel.append(oyunKutu, not);
    if (typeof oyun.panel === 'function') oyun.panel(ui);
  }

  function panelGuncelle() {
    const satirlar = typeof oyun.bilgi === 'function' ? oyun.bilgi() || [] : [];
    pnl.sayilar.textContent = '';
    for (const [etiket, deger] of satirlar.slice(0, 8)) {
      pnl.sayilar.append(el('div', {}, el('dt', { metin: String(etiket) }), el('dd', { metin: String(deger) })));
    }
  }

  const DURUM_METIN = {
    baglaniyor: 'Bağlanıyor', bagli: 'Bağlı', yayin_bekleniyor: 'Yayın bekleniyor',
    hata: 'Hata', demo: 'Demo', sunucu_yok: 'Sunucu yok',
  };
  let durumBilgi = { durum: 'baglaniyor', metin: '', demo: false };

  function durumGuncelle(d) {
    durumBilgi = d;
    pnl.nokta.className = 'nokta ' + String(d.durum || '').replace(/[^a-z_]/g, '');
    pnl.durum.textContent = `${DURUM_METIN[d.durum] || 'Durum'}: ${String(d.metin || '').slice(0, 200)}`;
    if (d.demo && !demo.elleKapatildi && !demo.acik) demoAc(true);
  }

  // ============================================================ olaylar
  const TIPLER = new Set(['yorum', 'begeni', 'hediye', 'takip', 'paylasim']);

  function olayIsle(ham) {
    if (!ham || typeof ham !== 'object') return;
    if (ham.tip === 'durum') { durumGuncelle(ham); return; }
    if (!TIPLER.has(ham.tip) || !oyun) return;
    const ad = adTemizle(ham.ad || ham.id);
    const e = {
      tip: ham.tip,
      id: idTemizle(ham.id, ad),
      ad,
      metin: ham.tip === 'yorum' ? metinTemizle(ham.metin, 200) : '',
      adet: sinirla(Math.floor(Number(ham.adet) || 1), 1, 100000),
      jeton: 0,
      toplam: 0,
      hediye: '',
    };
    if (e.tip === 'hediye') {
      e.jeton = sinirla(Math.floor(Number(ham.jeton) || 1), 1, 10000000);
      e.toplam = e.jeton * e.adet;
      e.hediye = metinTemizle(ham.metin, 18) || 'Hediye';
    }
    try { oyun.olay(e); } catch (err) { console.error('[oyun.olay]', err); }
  }

  // ============================================================ demo
  const DEMO_ADLAR = [
    'denizkizi', 'Kaptan Murat', 'pehlivan34', 'Ayşe🌊', 'kuvvetli_ali', 'Zeynep', 'reis34',
    'MehmetBey', 'yakamoz', 'Elif_k', 'Kerem', 'güreşçi_06', 'Selin✨', 'Burak', 'martı_kuşu',
    'Ece', 'karadeniz61', 'Cem', 'Defne', 'aslan_yürekli', 'Oğuz', 'sampiyon35', 'mavi_yolcu',
    'Ahmet Kaptan Usta Reis', 'gece_kuşu', 'Hakan', 'İrem', 'tosun', 'Pınar', 'efe_57',
  ];
  const DEMO_HEDIYELER = [['Gül', 1], ['TikTok', 1], ['Kalp', 5], ['Parfüm', 20], ['Donut', 30], ['Şapka', 99], ['Aslan', 1000]];
  const demo = { acik: false, elleKapatildi: false, zamanlayici: null };

  function demoKisi() {
    const adlar = oyun.demoAdlari || DEMO_ADLAR;
    const i = Math.floor(Math.random() * adlar.length);
    return { id: 'demo_' + i, ad: adlar[i] };
  }

  function varsayilanDemoAdim(kisi) {
    const r = Math.random();
    if (r < 0.45) return { tip: 'yorum', ...kisi, metin: sec(oyun.demoYorumlari || ['selam', 'merhaba', 'hadi!', 'süper', '🔥🔥']) };
    if (r < 0.72) return { tip: 'begeni', ...kisi, adet: rndInt(1, 15) };
    if (r < 0.88) return { tip: 'hediye', ...kisi, jeton: 1, adet: rndInt(1, 5), metin: sec(['Gül', 'TikTok']) };
    if (r < 0.95) { const h = sec(DEMO_HEDIYELER.slice(2, 5)); return { tip: 'hediye', ...kisi, jeton: h[1], adet: 1, metin: h[0] }; }
    if (r < 0.962) return { tip: 'hediye', ...kisi, jeton: 99, adet: rndInt(1, 2), metin: 'Şapka' };
    if (r < 0.9632) return { tip: 'hediye', ...kisi, jeton: 1000, adet: 1, metin: 'Aslan' };
    return { tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...kisi };
  }

  function demoDongu() {
    if (!demo.acik) return;
    const kisi = demoKisi();
    let olay = null;
    try {
      olay = typeof oyun.demoAdim === 'function' ? oyun.demoAdim(kisi, { varsayilan: varsayilanDemoAdim }) : null;
    } catch (err) { console.error('[oyun.demoAdim]', err); }
    if (olay === undefined || olay === null) olay = typeof oyun.demoAdim === 'function' ? null : varsayilanDemoAdim(kisi);
    if (olay) olayIsle(olay);
    const [a, b] = oyun.demoAralik || [450, 1500];
    demo.zamanlayici = setTimeout(demoDongu, rnd(a, b));
  }

  function demoAc(ac) {
    demo.acik = ac;
    clearTimeout(demo.zamanlayici);
    if (pnl.demo) {
      pnl.demo.textContent = `Otomatik demo: ${ac ? 'Açık' : 'Kapalı'}`;
      pnl.demo.setAttribute('aria-pressed', String(ac));
    }
    if (ac) demo.zamanlayici = setTimeout(demoDongu, 300);
  }

  function sahteKisi() {
    const girilen = pnl.ad ? pnl.ad.value.trim() : '';
    if (girilen) return { id: 'panel:' + girilen.slice(0, 40), ad: girilen };
    return demoKisi();
  }

  function sifirla() {
    efekt.temizle();
    try { oyun.sifirla(); } catch (err) { console.error('[oyun.sifirla]', err); }
    panelGuncelle();
  }

  // ============================================================ ekran
  function boyutla() {
    const r = sahneAlan.getBoundingClientRect();
    let w = r.width, h = r.height;
    if (w <= 0 || h <= 0) return;
    if (w / h > 9 / 16) w = h * 9 / 16; else h = w * 16 / 9;
    w = Math.floor(w); h = Math.floor(h);
    const dpr = window.devicePixelRatio || 1;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    olcek = canvas.width / W;
    sigdirOnbellek.clear();
  }

  function yayinModu() {
    document.body.classList.toggle('yayin', location.hash === '#yayin');
    boyutla();
  }

  // ============================================================ dongu
  let oncekiZaman = 0;
  let saniyeSayac = 0;

  function dongu(t) {
    const dt = oncekiZaman ? Math.min(0.05, Math.max(0, (t - oncekiZaman) / 1000)) : 0;
    oncekiZaman = t;
    try { oyun.guncelle(dt); } catch (err) { console.error('[oyun.guncelle]', err); }
    efektGuncelle(dt);
    saniyeSayac += dt;
    if (saniyeSayac >= 1) { saniyeSayac = 0; panelGuncelle(); }

    ctx.setTransform(olcek, 0, 0, olcek, 0, 0);
    ctx.fillStyle = oyun.arkaRenk || ayar.arkaRenk;
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (ef.sarsinti > 0) {
      const s = ef.sarsinti * ef.sarsinti * 14;
      ctx.translate(rnd(-s, s), rnd(-s, s));
    }
    try { oyun.ciz(ctx); } catch (err) { console.error('[oyun.ciz]', err); }
    ctx.restore();
    ctx.save();
    efektCiz();
    ctx.restore();
    requestAnimationFrame(dongu);
  }

  // ============================================================ sunucu
  function sunucuyaBaglan() {
    if (!window.EventSource || location.protocol === 'file:') {
      durumGuncelle({ durum: 'sunucu_yok', metin: 'Sunucu olmadan açıldı. Panelden deneyebilirsiniz.' });
      return;
    }
    const kaynak = new EventSource('/olaylar');
    kaynak.onmessage = (e) => {
      let veri;
      try { veri = JSON.parse(e.data); } catch (_) { return; }
      olayIsle(veri);
    };
    kaynak.onerror = () => {
      if (kaynak.readyState !== EventSource.OPEN) {
        durumGuncelle({ durum: 'sunucu_yok', metin: 'Sunucuya ulaşılamıyor, tekrar deneniyor…', demo: durumBilgi.demo });
      }
    };
  }

  // ============================================================ baslat
  function baslat(tanim) {
    if (oyun) throw new Error('Canli.baslat bir kez cagrilabilir');
    for (const gerekli of ['olay', 'guncelle', 'ciz', 'sifirla']) {
      if (typeof tanim[gerekli] !== 'function') throw new Error(`Canli.baslat: "${gerekli}" fonksiyonu eksik`);
    }
    oyun = tanim;
    document.title = tanim.ad || 'Canlı Oyun';
    paneliKur();
    window.addEventListener('resize', boyutla);
    window.addEventListener('hashchange', yayinModu);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && location.hash === '#yayin') {
        history.replaceState(null, '', location.pathname + location.search);
        yayinModu();
      }
    });
    if (typeof tanim.kaydet === 'function') window.addEventListener('beforeunload', () => tanim.kaydet());
    yayinModu();
    panelGuncelle();
    sunucuyaBaglan();
    requestAnimationFrame(dongu);
  }

  // Test ve ekran goruntusu araclari icin (yalnizca yerel sayfa)
  const test = {
    olay: (o) => olayIsle(o),
    demo: (ac) => demoAc(!!ac),
    sifirla: () => sifirla(),
    // n kisiyi oyuna sokar; yorum metni oyunun testYorumu(i) fonksiyonundan gelir
    kisiler(n, adlar = DEMO_ADLAR) {
      for (let i = 0; i < n; i++) {
        const metin = typeof oyun.testYorumu === 'function' ? oyun.testYorumu(i) : (oyun.testYorumu || 'selam');
        olayIsle({ tip: 'yorum', id: 'test_' + i, ad: adlar[i % adlar.length], metin });
      }
    },
    hediye(i, jeton, adlar = DEMO_ADLAR) {
      olayIsle({ tip: 'hediye', id: 'test_' + i, ad: adlar[i % adlar.length], jeton, adet: 1, metin: 'Gül' });
    },
    begeni(i, adet = 20, adlar = DEMO_ADLAR) {
      olayIsle({ tip: 'begeni', id: 'test_' + i, ad: adlar[i % adlar.length], adet });
    },
    durum: () => (oyun && typeof oyun.testDurum === 'function' ? oyun.testDurum() : null),
    ayar: (a) => (oyun && typeof oyun.testAyar === 'function' ? oyun.testAyar(a) : null),
  };

  window.Canli = Object.freeze({
    W, H, ALT_SINIR, ctx, canvas,
    rnd, rndInt, sec, sinirla, simdi, sayi, font, agirlikliSec, karma,
    yuvarlakDortgen, harfler, sigdir, sigacakFont,
    metinTemizle, adTemizle, idTemizle, kufurlu,
    depo, efekt, ayar, ui,
    PANKART_STIL, KONFETI,
    baslat, test,
  });
})();
