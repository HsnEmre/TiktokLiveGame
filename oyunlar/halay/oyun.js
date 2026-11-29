/*
 * Halay - TikTok canli yayin oyunu (canvas, kutuphanesiz)
 * Istek dosyasi: OYUN.md (bu klasorde)
 *
 * Yorum yazan halaya katilir, begeniler davul-zurnanin temposunu artirir,
 * en cok jeton gonderen mendili kapip halaybasi olur.
 * Sanal sahne 720x1280. y > 1024 bolgesine sadece dekor cizilir.
 *
 * Guvenlik: izleyici adlari yalnizca ctx.fillText ile yazilir.
 */
(() => {
  'use strict';

  const {
    W, H, ALT_SINIR, ctx, rnd, rndInt, sec, sinirla, simdi, sayi, font, karma,
    yuvarlakDortgen, sigdir, sigacakFont, efekt, depo, adTemizle,
  } = Canli;

  // ============================================================ sabitler
  const KAYIT = 'halay.v1';
  const AKTIF_SURE = 4 * 60 * 1000;    // bu kadar sessiz kalan halaydan cikar
  const GORUNEN = 14;                  // zincirde en fazla bu kadar kisi
  const DEGISIM_SESSIZ = 15000;        // zincir doluyken en az bu kadar sessiz olanin yeri alinir
  const UFUK = 448;                    // toprak meydanin basladigi y
  const ZEMIN_ARKA = 700;              // zincir uclarinin ayak hizasi
  const ZEMIN_ON = 762;                // zincir ortasinin ayak hizasi
  const SERIT_Y = [506, 532, 558];     // ad etiketi seritleri
  const LIDER_Y = 474;                 // halaybasi etiketi
  const MERKEZ = W / 2;

  Canli.ayar.pankartY = 386;
  Canli.ayar.bildirimY = 238;

  const KADEMELER = [
    { ad: 'Ağır', buyuk: 'AĞIR', renk: '#4fc3f7' },
    { ad: 'Orta', buyuk: 'ORTA', renk: '#66d17a' },
    { ad: 'Hareketli', buyuk: 'HAREKETLİ', renk: '#ffd54f' },
    { ad: 'Coşkulu', buyuk: 'COŞKULU', renk: '#ff9a1f' },
    { ad: 'ÇILGIN', buyuk: 'ÇILGIN', renk: '#ff2d55' },
  ];
  const KIYAFET = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#8338ec', '#ff006e', '#3a86ff',
    '#06d6a0', '#fb5607', '#ffbe0b', '#c1121f', '#7209b7', '#00b4d8', '#43aa8b'];
  const TEN = ['#f3c9a0', '#e8b48a', '#d29a6c', '#b67a52', '#f7d7b5'];
  const SAC = ['#2a1b10', '#4a2c17', '#111111', '#6b3e1f', '#3b2a20'];
  const AMPUL = ['#ff3b3b', '#ffd23f', '#3bdc6a', '#4f9dff', '#ff6ad5', '#ff9f1c'];
  const KIVILCIM = ['#ffd23f', '#ff5a5f', '#3bceac', '#4f9dff', '#ff6ad5', '#ffffff', '#ff9f1c'];

  // ============================================================ durum
  const oyun = {
    zaman: 0,
    tempo: 15,            // 0..100 ortak tempo
    tempoG: 15,           // yumusatilmis tempo (cizim)
    kilit: 0,             // 1000+ sonrasi CILGIN tempoda kalma suresi
    adim: 0,              // vurus sayaci (ondalikli)
    zipla: 0,             // tum halay ziplamasi
    sonZipla: -9,
    cilginHazir: true,
    oyuncular: new Map(), // id -> oyuncu
    sahne: [],            // zincirdeki kisilerin id'leri (katilma sirasi)
    liderId: null,
    bagisLider: null,     // son pankarti cikan halaybasi
    duyuruT: 0,           // halaybasi pankarti bekleme suresi
    aktifSayi: 0,
    bekleyenSayi: 0,
    toplam: 0,            // yayindaki toplam jeton
    kasa: 0,              // mevcut hedefe sayilan jeton
    hedefBaz: 1000,
    hedef: 1000,
    seviye: 1,
    akis: [],             // son hediyeler
    aralik: 60,
    kayitGerek: false,
    sonKayit: 0,
    bakimT: 0,
  };
  const par = { kivilcim: [], para: [], nota: [], toz: [] };

  // ------------------------------------------------------------ oyuncular
  function oyuncuAl(e) {
    let o = oyun.oyuncular.get(e.id);
    if (!o) {
      const h = karma(e.id);
      o = {
        id: e.id, ad: e.ad, jeton: 0, son: 0, h,
        elbise: (h & 1) === 0,
        renk1: KIYAFET[(h >>> 1) % KIYAFET.length],
        renk2: KIYAFET[(h >>> 6) % KIYAFET.length],
        ten: TEN[(h >>> 11) % TEN.length],
        sac: SAC[(h >>> 14) % SAC.length],
        yazma: ((h >>> 17) & 3) === 0,
        biyik: ((h >>> 19) & 1) === 1,
        gx: null, gy: 0, gs: 1, giris: 1,
        hey: 0, zip: 0, kalp: 0, yazi: null,
      };
      if (o.renk2 === o.renk1) o.renk2 = '#ffffff';
      oyun.oyuncular.set(e.id, o);
    } else if (e.ad && e.ad !== 'misafir') {
      o.ad = e.ad;
    }
    return o;
  }

  const aktifMi = (o, an = simdi()) => o.son > an - AKTIF_SURE;
  const sahnede = (id) => oyun.sahne.indexOf(id) >= 0;

  // Kisiyi halaya sokar. 'vardi' | 'yeni' | 'bekliyor'
  function katil(o, oncelikli = false) {
    const an = simdi();
    o.son = an;
    if (sahnede(o.id)) return 'vardi';
    if (oyun.sahne.length < GORUNEN) {
      oyun.sahne.push(o.id);
      girisAyarla(o);
      return 'yeni';
    }
    // zincir dolu: en uzun suredir sessiz olanin yerini al (halaybasi haric)
    let enEski = -1, enEskiSon = Infinity;
    oyun.sahne.forEach((id, i) => {
      if (id === oyun.liderId) return;
      const d = oyun.oyuncular.get(id);
      const son = d ? d.son : 0;
      if (son < enEskiSon) { enEskiSon = son; enEski = i; }
    });
    if (enEski >= 0 && (oncelikli || an - enEskiSon > DEGISIM_SESSIZ)) {
      const eski = oyun.oyuncular.get(oyun.sahne[enEski]);
      oyun.sahne[enEski] = o.id;
      girisAyarla(o, eski);
      return 'yeni';
    }
    return 'bekliyor';
  }

  function girisAyarla(o, eski) {
    o.giris = 0;
    if (eski && eski.gx != null) { o.gx = eski.gx; o.gy = eski.gy; o.gs = eski.gs; } else o.gx = null;
  }

  // Halaybasi: halaydakiler arasinda en cok jeton gonderen; bagis yoksa ilk gelen
  function liderGuncelle() {
    const an = simdi();
    let enIyi = null;
    for (const o of oyun.oyuncular.values()) {
      if (o.jeton > 0 && aktifMi(o, an) && (!enIyi || o.jeton > enIyi.jeton)) enIyi = o;
    }
    if (enIyi) {
      if (!sahnede(enIyi.id)) katil(enIyi, true);
      oyun.liderId = enIyi.id;
      // pankart hemen degil: art arda degisimlerde sadece son halaybasi duyurulur
      if (oyun.bagisLider !== enIyi.id && oyun.duyuruT <= 0) oyun.duyuruT = 1.2;
    } else {
      oyun.liderId = oyun.sahne[0] || null;
    }
  }

  // Zincir sirasi: halaybasi en basta, digerleri katilma sirasinda
  const gorunenListe = [];
  function listeyiKur() {
    gorunenListe.length = 0;
    const lider = oyun.liderId && sahnede(oyun.liderId) ? oyun.oyuncular.get(oyun.liderId) : null;
    if (lider) gorunenListe.push(lider);
    for (const id of oyun.sahne) {
      if (lider && id === lider.id) continue;
      const o = oyun.oyuncular.get(id);
      if (o) gorunenListe.push(o);
    }
    return gorunenListe;
  }

  // Saniyede bir: sessizleri cikar, bos yerleri bekleyenlerle doldur, sayilari guncelle
  function bakim() {
    const an = simdi();
    oyun.sahne = oyun.sahne.filter((id) => { const o = oyun.oyuncular.get(id); return o && aktifMi(o, an); });
    const bekleyen = [];
    let aktif = 0;
    for (const o of oyun.oyuncular.values()) {
      if (!aktifMi(o, an)) continue;
      aktif++;
      if (!sahnede(o.id)) bekleyen.push(o);
    }
    bekleyen.sort((a, b) => b.son - a.son);
    while (oyun.sahne.length < GORUNEN && bekleyen.length) {
      const o = bekleyen.shift();
      oyun.sahne.push(o.id);
      girisAyarla(o);
    }
    liderGuncelle();
    oyun.aktifSayi = aktif;
    oyun.bekleyenSayi = Math.max(0, aktif - oyun.sahne.length);
  }

  // ------------------------------------------------------------ tempo
  const kademe = (t) => Math.min(4, Math.floor(t / 20));
  function tempoEkle(v) { oyun.tempo = Math.min(100, oyun.tempo + v); }

  // ------------------------------------------------------------ kayit
  function kaydet() {
    const liste = Array.from(oyun.oyuncular.values()).filter((o) => o.jeton > 0)
      .sort((a, b) => b.jeton - a.jeton).slice(0, 500)
      .map((o) => ({ id: o.id, ad: o.ad, jeton: o.jeton }));
    depo.yaz(KAYIT, {
      surum: 1, toplam: oyun.toplam, kasa: oyun.kasa, hedefBaz: oyun.hedefBaz,
      hedef: oyun.hedef, seviye: oyun.seviye, oyuncular: liste,
    });
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    const v = depo.oku(KAYIT);
    if (!v || typeof v !== 'object') return;
    const poz = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : d);
    oyun.toplam = poz(v.toplam, 0);
    oyun.hedefBaz = Math.max(1, poz(v.hedefBaz, 1000));
    oyun.hedef = Math.max(1, poz(v.hedef, oyun.hedefBaz));
    oyun.kasa = Math.min(poz(v.kasa, 0), oyun.hedef);
    oyun.seviye = Math.max(1, Math.floor(poz(v.seviye, 1)));
    if (Array.isArray(v.oyuncular)) {
      for (const k of v.oyuncular) {
        if (!k || typeof k.id !== 'string') continue;
        const o = oyuncuAl({ id: k.id.slice(0, 64), ad: adTemizle(k.ad) });
        o.jeton = poz(k.jeton, 0);
      }
    }
  }

  // ============================================================ olaylar
  function sade(s) {
    return String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '');
  }
  const COSKU = /(^|[^a-z])(he+y+|o+le+y+|ya+l+a+h*)([^a-z]|$)/;

  function olay(e) {
    switch (e.tip) {
      case 'yorum': {
        const o = oyuncuAl(e);
        const sonuc = katil(o);
        if (sonuc === 'vardi') { o.hey = 1.3; o.zip = 0.45; }
        else if (sonuc === 'yeni') efekt.bildir(o.ad, ' halaya katıldı 💃', 'rgba(140,24,60,.88)');
        if (COSKU.test(sade(e.metin)) && oyun.zaman - oyun.sonZipla > 0.8) {
          oyun.zipla = 0.55;
          oyun.sonZipla = oyun.zaman;
        }
        if (sonuc !== 'vardi') bakim();
        break;
      }
      case 'begeni': {
        const o = oyun.oyuncular.get(e.id);
        if (o && aktifMi(o)) o.son = simdi();
        tempoEkle(Math.min(12, e.adet * 0.35));
        break;
      }
      case 'hediye': {
        const o = oyuncuAl(e);
        katil(o);
        const j = e.toplam;
        o.jeton += j;
        oyun.toplam += j;
        oyun.kasa += j;
        oyun.akis.unshift({ ad: o.ad, hediye: e.hediye || 'Hediye', adet: e.adet, jeton: j, t: 0 });
        if (oyun.akis.length > 4) oyun.akis.length = 4;
        yaziEkle(o, j);
        tempoEkle(Math.min(15, 3 + Math.sqrt(j) * 1.5));
        if (j >= 10) {
          tempoEkle(20);
          kivilcimPatlat(rnd(150, 570), rnd(250, 330), j >= 100 ? 60 : 40);
          if (j >= 100) kivilcimPatlat(rnd(150, 570), rnd(250, 330), 50);
        }
        if (j >= 1000) {
          efekt.sarsinti(1);
          efekt.konfeti();
          efekt.pankart(o.ad, `💎 ${sayi(j)} jeton! Halay ÇILGIN tempoda!`, 'mor', 3.4, true);
          paraYagdir(90);
          oyun.tempo = 100;
          oyun.kilit = 20;
        } else if (j >= 100) {
          efekt.pankart(`${o.ad} piste para attı!`, `💎 ${sayi(j)} jeton`, 'altin', 3);
          paraYagdir(50);
        }
        bakim();
        hedefKontrol();
        oyun.kayitGerek = true;
        break;
      }
      case 'takip':
      case 'paylasim': {
        const o = oyun.oyuncular.get(e.id);
        const ad = o ? o.ad : e.ad;
        if (o && sahnede(o.id)) { o.kalp = 1.6; o.son = simdi(); }
        efekt.bildir(ad, e.tip === 'takip' ? ' takip etti ♥' : ' paylaştı ↗', 'rgba(36,14,40,.88)');
        break;
      }
      default:
        break;
    }
  }

  function hedefKontrol() {
    if (oyun.kasa < oyun.hedef) return;
    while (oyun.kasa >= oyun.hedef) {
      oyun.kasa -= oyun.hedef;
      oyun.hedef = Math.min(1e9, oyun.hedef * 2);
      oyun.seviye += 1;
    }
    efekt.konfeti();
    efekt.pankart('HEDEF TAMAM! Halay uzasın!', `Yeni hedef: ${sayi(oyun.hedef)} jeton · Seviye ${oyun.seviye}`, 'yesil', 3.6);
    oyun.kayitGerek = true;
  }

  function yaziEkle(o, j) {
    if (o.yazi && o.yazi.t < 0.9) {
      o.yazi.miktar += j;
      o.yazi.t = Math.min(o.yazi.t, 0.15);
      o.yazi.vurgu = 1;
      return;
    }
    o.yazi = { miktar: j, t: 0, omur: 1.8, vurgu: 1 };
  }

  // ------------------------------------------------------------ parcaciklar
  function kivilcimPatlat(x, y, adet) {
    const renk = sec(KIVILCIM);
    for (let i = 0; i < adet && par.kivilcim.length < 360; i++) {
      const a = (i / adet) * Math.PI * 2 + rnd(-0.1, 0.1);
      const v = rnd(90, 230);
      par.kivilcim.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, omur: rnd(0.9, 1.6),
        renk: Math.random() < 0.6 ? renk : sec(KIVILCIM) });
    }
  }

  function paraYagdir(adet) {
    for (let i = 0; i < adet && par.para.length < 160; i++) {
      par.para.push({ x: rnd(10, W - 10), y: rnd(-300, -20), vy: rnd(110, 210), a: rnd(0, 6), va: rnd(-4, 4),
        faz: rnd(0, 6), t: 0, omur: 7 });
    }
  }

  function notaAt(x, y, yon) {
    if (par.nota.length >= 40) return;
    par.nota.push({ x, y, vx: yon * rnd(10, 40), vy: rnd(-70, -45), t: 0, omur: rnd(1.4, 2.2),
      ch: sec(['♪', '♫', '♬']), renk: sec(['#ffe27a', '#ffffff', '#ff9fcf', '#9fe8ff']) });
  }

  function tozAt(x, y, s) {
    if (par.toz.length >= 90) return;
    par.toz.push({ x: x + rnd(-4, 4), y, r: 3 * s, vx: rnd(-14, 14), t: 0, omur: 0.6 });
  }

  // ============================================================ guncelle
  function guncelle(dt) {
    oyun.zaman += dt;

    // tempo
    if (oyun.kilit > 0) { oyun.kilit -= dt; oyun.tempo = 100; }
    else oyun.tempo = Math.max(0, oyun.tempo - dt * (0.8 + oyun.tempo * 0.018));
    if (oyun.tempo >= 80 && oyun.cilginHazir) {
      oyun.cilginHazir = false;
      efekt.pankart('HALAY ÇILDIRDI!', 'Tempo ÇILGIN · Davul zurna coştu! 🔥', 'kirmizi', 2.8);
    }
    if (oyun.tempo < 65) oyun.cilginHazir = true;
    oyun.tempoG += (oyun.tempo - oyun.tempoG) * Math.min(1, dt * 3);

    // vurus
    const bpm = 64 + oyun.tempoG * 1.2;
    const onceki = Math.floor(oyun.adim);
    oyun.adim += dt * bpm / 60;
    const simdiki = Math.floor(oyun.adim);
    if (simdiki !== onceki) vurus(simdiki);
    if (Math.floor(oyun.adim * 2) !== Math.floor((oyun.adim - dt * bpm / 60) * 2) && oyun.tempoG > 30 && Math.random() < 0.5) {
      notaAt(612, 420, 1); // zurna
    }
    oyun.zipla = Math.max(0, oyun.zipla - dt);
    if (oyun.duyuruT > 0) {
      oyun.duyuruT -= dt;
      const l = oyun.liderId ? oyun.oyuncular.get(oyun.liderId) : null;
      if (oyun.duyuruT <= 0 && l && l.jeton > 0 && l.id !== oyun.bagisLider) {
        oyun.bagisLider = l.id;
        efekt.pankart(`🧣 Mendil: ${l.ad}`, `Yeni halaybaşı · 💎 ${sayi(l.jeton)} jeton`, 'kirmizi', 2.8);
      }
    }

    // zincir yerlesimi
    const liste = listeyiKur();
    const n = liste.length;
    const aralik = n > 1 ? Math.min(72, 580 / (n - 1)) : 0;
    oyun.aralik = n > 1 ? aralik : 140;
    const genislik = aralik * Math.max(0, n - 1);
    const x0 = MERKEZ - genislik / 2;
    const k = Math.min(1, dt * 5);
    liste.forEach((o, i) => {
      const u = n > 1 ? i / (n - 1) : 0.5;
      const d = (1 - (2 * u - 1) * (2 * u - 1)) * Math.min(1, genislik / 500 + 0.15);
      const tx = x0 + i * aralik;
      const ty = ZEMIN_ARKA + d * (ZEMIN_ON - ZEMIN_ARKA);
      const ts = 0.9 + d * 0.12;
      if (o.gx == null) { o.gx = tx; o.gy = ty; o.gs = ts; }
      o.gx += (tx - o.gx) * k;
      o.gy += (ty - o.gy) * k;
      o.gs += (ts - o.gs) * k;
      o.sira = i;
      o.giris = Math.min(1, o.giris + dt * 2.5);
      o.hey = Math.max(0, o.hey - dt);
      o.zip = Math.max(0, o.zip - dt);
      o.kalp = Math.max(0, o.kalp - dt);
      if (o.yazi) {
        o.yazi.t += dt;
        o.yazi.vurgu = Math.max(0, o.yazi.vurgu - dt * 4);
        if (o.yazi.t >= o.yazi.omur) o.yazi = null;
      }
    });

    // parcaciklar
    for (const p of par.kivilcim) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 140 * dt; p.vx *= 1 - dt * 1.2; }
    par.kivilcim = par.kivilcim.filter((p) => p.t < p.omur);
    for (const p of par.para) { p.t += dt; p.y += p.vy * dt; p.x += Math.sin(p.t * 2.4 + p.faz) * 40 * dt; p.a += p.va * dt; }
    par.para = par.para.filter((p) => p.t < p.omur && p.y < H + 30);
    for (const p of par.nota) { p.t += dt; p.x += p.vx * dt + Math.sin(p.t * 5) * 0.6; p.y += p.vy * dt; }
    par.nota = par.nota.filter((p) => p.t < p.omur);
    for (const p of par.toz) { p.t += dt; p.x += p.vx * dt; p.r += dt * 14; }
    par.toz = par.toz.filter((p) => p.t < p.omur);
    for (const a of oyun.akis) a.t += dt;

    oyun.bakimT += dt;
    if (oyun.bakimT >= 1) { oyun.bakimT = 0; bakim(); }
    if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
  }

  function vurus(b) {
    // davul her vurusta nota atar (tempo arttikca daha cok)
    if (Math.random() < 0.35 + oyun.tempoG / 130) notaAt(122, 408, -1);
    // dorduncu vurus: ayak vurma, toz kalkar
    if (b % 4 === 0) {
      for (const o of gorunenListe) tozAt(o.gx + 6 * o.gs, o.gy, o.gs);
    }
  }

  // ============================================================ dekor
  const dekor = {
    yildizlar: Array.from({ length: 60 }, () => ({ x: rnd(0, W), y: rnd(0, 300), r: rnd(0.6, 1.8), faz: rnd(0, 6) })),
    agaclar: [
      { x: 20, y: 380, r: 52 }, { x: 92, y: 360, r: 46 }, { x: 160, y: 392, r: 38 },
      { x: 560, y: 392, r: 38 }, { x: 628, y: 362, r: 48 }, { x: 702, y: 382, r: 50 },
    ],
    cakil: Array.from({ length: 40 }, () => ({ x: rnd(0, W), y: rnd(UFUK + 20, 1010), r: rnd(1.5, 3.5) })),
    cicekler: Array.from({ length: 46 }, () => ({ x: rnd(0, W), y: rnd(1050, 1272), r: rnd(3, 5),
      renk: sec(['#ffffff', '#ffd23f', '#ff8fb1', '#ff5a5f', '#b4a7ff']) })),
    otlar: Array.from({ length: 80 }, () => ({ x: rnd(0, W), y: rnd(1036, 1278), h: rnd(6, 14) })),
    // ampul zincirleri: [x1, y1, x2, y2, sarkma]
    teller: [[-10, 236, 360, 300, 40], [360, 300, 730, 236, 40], [-10, 318, 730, 318, 70]],
  };

  function telNoktasi(t, u) {
    const [x1, y1, x2, y2, s] = t;
    return [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + Math.sin(u * Math.PI) * s];
  }

  function gokyuzuCiz() {
    const g = ctx.createLinearGradient(0, 0, 0, UFUK);
    g.addColorStop(0, '#1d1150');
    g.addColorStop(0.45, '#5a2780');
    g.addColorStop(0.8, '#c04a7a');
    g.addColorStop(1, '#f29a52');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, UFUK + 30);
    for (const y of dekor.yildizlar) {
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(oyun.zaman * 2 + y.faz);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(y.x, y.y, y.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // ay
    ctx.fillStyle = '#fff4c8';
    ctx.beginPath(); ctx.arc(620, 262, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a2278';
    ctx.beginPath(); ctx.arc(630, 255, 18, 0, Math.PI * 2); ctx.fill();
    // uzak tepeler
    ctx.fillStyle = '#6b2f6e';
    ctx.beginPath();
    ctx.moveTo(-10, UFUK);
    ctx.quadraticCurveTo(120, 380, 260, 420);
    ctx.quadraticCurveTo(380, 390, 500, 418);
    ctx.quadraticCurveTo(620, 372, 730, 410);
    ctx.lineTo(730, UFUK); ctx.closePath(); ctx.fill();
  }

  function agaclarCiz() {
    for (const a of dekor.agaclar) {
      ctx.fillStyle = '#3b2216';
      ctx.fillRect(a.x - 5, a.y, 10, UFUK - a.y + 4);
      ctx.fillStyle = '#1f3d2b';
      ctx.beginPath();
      ctx.arc(a.x, a.y - a.r * 0.2, a.r, 0, Math.PI * 2);
      ctx.arc(a.x - a.r * 0.6, a.y + a.r * 0.2, a.r * 0.7, 0, Math.PI * 2);
      ctx.arc(a.x + a.r * 0.6, a.y + a.r * 0.25, a.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,170,110,.16)';
      ctx.beginPath(); ctx.arc(a.x + a.r * 0.25, a.y - a.r * 0.45, a.r * 0.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  function cadirCiz() {
    const x = MERKEZ, tepe = 296, sacak = 372, taban = UFUK + 2;
    // govde
    const gw = 132;
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff6e8' : '#d7263d';
      ctx.fillRect(x - gw + i * (gw * 2 / 8), sacak, gw * 2 / 8 + 0.5, taban - sacak);
    }
    // kapi ve ic isik
    const ig = ctx.createLinearGradient(0, sacak + 10, 0, taban);
    ig.addColorStop(0, '#ffcf6a'); ig.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = ig;
    ctx.beginPath();
    ctx.moveTo(x - 30, taban); ctx.lineTo(x - 18, sacak + 8); ctx.lineTo(x + 18, sacak + 8); ctx.lineTo(x + 30, taban);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(120,40,20,.55)';
    for (let i = 0; i < 3; i++) {
      const sx = x - 14 + i * 14, zz = Math.abs(Math.sin(oyun.adim * Math.PI + i)) * 2;
      ctx.beginPath(); ctx.arc(sx, sacak + 38 - zz, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(sx - 4, sacak + 42 - zz, 8, 14);
    }
    // cati
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff6e8' : '#d7263d';
      const ax = x - gw - 14 + i * ((gw + 14) * 2 / 8), bx = ax + (gw + 14) * 2 / 8;
      ctx.beginPath(); ctx.moveTo(x, tepe); ctx.lineTo(ax, sacak); ctx.lineTo(bx + 0.5, sacak); ctx.closePath(); ctx.fill();
    }
    // sacak dalgasi
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 12; i++) {
      const sx = x - gw - 14 + i * ((gw + 14) * 2 / 12) + (gw + 14) / 12;
      ctx.beginPath(); ctx.arc(sx, sacak, (gw + 14) / 12, 0, Math.PI); ctx.fill();
    }
    // bayrakcik
    ctx.strokeStyle = '#5b3a1e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, tepe); ctx.lineTo(x, tepe - 22); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(x, tepe - 22); ctx.lineTo(x + 18 + Math.sin(oyun.zaman * 4) * 2, tepe - 17); ctx.lineTo(x, tepe - 12); ctx.closePath(); ctx.fill();
  }

  function meydanCiz() {
    const g = ctx.createLinearGradient(0, UFUK, 0, H);
    g.addColorStop(0, '#8a5a35');
    g.addColorStop(0.5, '#7a4b2a');
    g.addColorStop(1, '#5a3620');
    ctx.fillStyle = g;
    ctx.fillRect(-30, UFUK, W + 60, H - UFUK + 30);
    // cadirdan gelen sicak isik
    const r = ctx.createRadialGradient(MERKEZ, UFUK, 10, MERKEZ, UFUK + 60, 360);
    r.addColorStop(0, 'rgba(255,190,90,.35)'); r.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = r;
    ctx.fillRect(-30, UFUK, W + 60, 420);
    // cignenmis meydan
    ctx.fillStyle = 'rgba(214,160,104,.28)';
    ctx.beginPath(); ctx.ellipse(MERKEZ, 735, 390, 92, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(60,30,14,.35)';
    for (const c of dekor.cakil) { ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill(); }
    // alt dekor (TikTok yorumlarinin altinda kalir)
    ctx.fillStyle = '#4c7a2e';
    ctx.beginPath();
    ctx.moveTo(-10, 1046);
    for (let x = 0; x <= W + 20; x += 40) ctx.quadraticCurveTo(x + 20, 1030, x + 40, 1046);
    ctx.lineTo(W + 20, H + 20); ctx.lineTo(-10, H + 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2f5a1c'; ctx.lineWidth = 2;
    for (const o of dekor.otlar) { ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + 2, o.y - o.h); ctx.stroke(); }
    for (const c of dekor.cicekler) {
      ctx.fillStyle = c.renk;
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 0.4;
        ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * c.r, c.r * 0.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r * 0.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function isiklarCiz() {
    // direkler
    ctx.fillStyle = '#4a2c17';
    ctx.fillRect(4, 230, 7, UFUK - 228);
    ctx.fillRect(W - 11, 230, 7, UFUK - 228);
    let sira = 0;
    const vur = Math.floor(oyun.adim);
    for (const t of dekor.teller) {
      ctx.strokeStyle = '#2a1a10';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let u = 0; u <= 1.0001; u += 0.05) {
        const [x, y] = telNoktasi(t, u);
        if (u === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const adet = 15;
      for (let i = 1; i < adet; i++) {
        const [x, y] = telNoktasi(t, i / adet);
        const renk = AMPUL[sira % AMPUL.length];
        const parlak = (sira + vur) % 3 === 0 ? 1 : 0.55 + (oyun.tempoG / 100) * 0.15;
        sira++;
        ctx.globalAlpha = 0.35 * parlak;
        ctx.fillStyle = renk;
        ctx.beginPath(); ctx.arc(x, y + 6, 11, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#3a2a1a';
        ctx.fillRect(x - 2, y, 4, 3);
        ctx.fillStyle = renk;
        ctx.beginPath(); ctx.ellipse(x, y + 7, 4.2, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${0.35 + parlak * 0.5})`;
        ctx.beginPath(); ctx.arc(x - 1.3, y + 5, 1.6, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ============================================================ calgicilar
  function kafaCiz(x, y, r, ten, sac, sapka) {
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sac;
    ctx.beginPath(); ctx.arc(x, y - 2, r, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
    if (sapka) {
      ctx.fillStyle = sapka;
      ctx.beginPath(); ctx.ellipse(x, y - r * 0.75, r * 1.05, r * 0.45, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(x - r * 1.05, y - r * 0.78, r * 2.1, 3);
    }
    ctx.fillStyle = '#2a1a12';
    ctx.beginPath(); ctx.arc(x - r * 0.38, y, 1.6, 0, Math.PI * 2); ctx.arc(x + r * 0.38, y, 1.6, 0, Math.PI * 2); ctx.fill();
  }

  function davulcuCiz() {
    const x = 92, y = UFUK + 22;
    const p = oyun.adim % 1;
    const vur = Math.exp(-p * 7);                         // tokmak vurusu (vurusta 1)
    const cubuk = Math.exp(-((p + 0.5) % 1) * 7);         // cubuk ara vurusta
    const sal = Math.sin(oyun.adim * Math.PI) * 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, 2, 22, 5, 0, 0, Math.PI * 2); ctx.fill();
    // bacaklar
    ctx.strokeStyle = '#2b2236'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(-8, -2); ctx.moveTo(6, -40); ctx.lineTo(8, -2); ctx.stroke();
    // govde: beyaz gomlek, siyah yelek
    ctx.fillStyle = '#f5efe6';
    yuvarlakDortgen(-14, -86 + sal, 28, 48, 9); ctx.fill();
    ctx.fillStyle = '#20202a';
    ctx.fillRect(-14, -84 + sal, 8, 44); ctx.fillRect(6, -84 + sal, 8, 44);
    // davul kayisi
    ctx.strokeStyle = '#7a3b10'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-12, -84 + sal); ctx.lineTo(14, -50); ctx.stroke();
    kafaCiz(0, -98 + sal, 12, '#d9a072', '#1a1410', '#20202a');
    ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-5, -92 + sal); ctx.quadraticCurveTo(0, -95 + sal, 5, -92 + sal); ctx.stroke(); // biyik
    // davul (yandan silindir)
    const dy = -58 + sal * 0.5;
    const dg = ctx.createLinearGradient(0, dy - 22, 0, dy + 22);
    dg.addColorStop(0, '#e2453c'); dg.addColorStop(1, '#8e1b16');
    ctx.fillStyle = dg;
    ctx.fillRect(-30, dy - 22, 60, 44);
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) { const xx = -30 + i * 10; ctx.lineTo(xx, i % 2 ? dy + 20 : dy - 20); }
    ctx.stroke();
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#f3e3c3';
      ctx.beginPath(); ctx.ellipse(s * 30, dy, 7, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#6b3a12'; ctx.lineWidth = 3; ctx.stroke();
    }
    // sag kol + tokmak (sag yuze vurur)
    const elX = 44, elY = -64 + (1 - vur) * -14;
    const basX = 34 + (1 - vur) * 18, basY = dy + (1 - vur) * -44;
    ctx.strokeStyle = '#f5efe6'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(12, -80 + sal); ctx.lineTo(elX, elY); ctx.stroke();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(elX, elY); ctx.lineTo(basX, basY); ctx.stroke();
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath(); ctx.arc(basX, basY, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d9a072';
    ctx.beginPath(); ctx.arc(elX, elY, 4, 0, Math.PI * 2); ctx.fill();
    // sol kol + ince cubuk (sol yuze)
    const sX = -42, sY = -66 + (1 - cubuk) * -8;
    ctx.strokeStyle = '#f5efe6'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-12, -80 + sal); ctx.lineTo(sX, sY); ctx.stroke();
    ctx.strokeStyle = '#d8c39a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(sX, sY); ctx.lineTo(-30 - (1 - cubuk) * 8, dy - 4 - (1 - cubuk) * 18); ctx.stroke();
    ctx.fillStyle = '#d9a072';
    ctx.beginPath(); ctx.arc(sX, sY, 4, 0, Math.PI * 2); ctx.fill();
    // vurus halkasi
    if (vur > 0.4) {
      ctx.globalAlpha = (vur - 0.4) * 1.2;
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(34, dy, 12 + (1 - vur) * 30, -1.2, 1.2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function zurnaciCiz() {
    const x = 632, y = UFUK + 22;
    const sal = Math.sin(oyun.adim * Math.PI * 0.5) * 3;
    const yanak = 1 + Math.abs(Math.sin(oyun.adim * Math.PI)) * 0.25;
    const egim = Math.sin(oyun.adim * Math.PI * 0.25) * 0.12;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, 2, 20, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2b2236'; ctx.lineWidth = 8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -40); ctx.lineTo(-8, -2); ctx.moveTo(6, -40); ctx.lineTo(9, -2); ctx.stroke();
    ctx.translate(sal, 0);
    ctx.fillStyle = '#2e5aa8';
    yuvarlakDortgen(-14, -86, 28, 48, 9); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-14, -46, 28, 5); // kusak
    kafaCiz(0, -98, 12, '#e0ac7e', '#2a1b10', '#7a1f1f');
    // sisik yanaklar
    ctx.fillStyle = '#f0b48c';
    ctx.beginPath(); ctx.arc(-7, -94, 4.5 * yanak, 0, Math.PI * 2); ctx.arc(7, -94, 4.5 * yanak, 0, Math.PI * 2); ctx.fill();
    // zurna: agizdan asagi-sola uzanan koni
    ctx.save();
    ctx.translate(0, -90);
    ctx.rotate(0.55 + egim);
    const zg = ctx.createLinearGradient(-4, 0, 4, 0);
    zg.addColorStop(0, '#6b3a12'); zg.addColorStop(0.5, '#a86a2c'); zg.addColorStop(1, '#6b3a12');
    ctx.fillStyle = zg;
    ctx.beginPath(); ctx.moveTo(-2.5, 0); ctx.lineTo(2.5, 0); ctx.lineTo(7, 50); ctx.lineTo(-7, 50); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.ellipse(0, 52, 12, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a1a10';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 14 + i * 8, 1.4, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // kollar: zurnayi tutan eller
    const ax = -Math.sin(0.55 + egim), ay = Math.cos(0.55 + egim);
    const e1x = ax * 16, e1y = -90 + ay * 16, e2x = ax * 32, e2y = -90 + ay * 32;
    ctx.strokeStyle = '#2e5aa8'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(12, -80); ctx.quadraticCurveTo(14, -60, e2x, e2y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -80); ctx.quadraticCurveTo(-20, -70, e1x, e1y); ctx.stroke();
    ctx.fillStyle = '#e0ac7e';
    ctx.beginPath(); ctx.arc(e1x, e1y, 4, 0, Math.PI * 2); ctx.arc(e2x, e2y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ============================================================ halay zinciri
  // Bir kisinin o anki poz bilgisi (her karede yeniden hesaplanir, nesne uretmez)
  function pozHesapla(o, i) {
    const kat = 0.8 + oyun.tempoG / 100 * 0.7;
    const b = ((Math.floor(oyun.adim) % 4) + 4) % 4;
    const p = oyun.adim % 1;
    const yay = Math.sin(p * Math.PI);
    o.liftR = [6, 0, 16, 10][b] * yay * kat;
    o.liftL = [0, 7, 0, 0][b] * yay * kat;
    o.bob = -Math.abs(Math.sin(oyun.adim * Math.PI)) * 2.5 * kat;
    o.omuz = Math.sin(oyun.adim * Math.PI * 2) * (1 + oyun.tempoG * 0.035);
    let zip = 0;
    if (o.zip > 0) zip = Math.sin((1 - o.zip / 0.45) * Math.PI) * 14;
    if (oyun.zipla > 0) zip = Math.max(zip, Math.sin((1 - oyun.zipla / 0.55) * Math.PI) * 20);
    o.zipY = zip;
    o.dx = Math.sin(oyun.adim * Math.PI * 0.5 - i * 0.35) * (4 + oyun.tempoG * 0.05);
    const s = o.gs * (0.4 + 0.6 * o.giris);
    o.cs = s;
    o.cx = o.gx + o.dx;
    o.cy = o.gy - zip - (1 - o.giris) * 30;
    // omuz noktalari (dunya)
    o.olx = o.cx - 11 * s; o.oly = o.cy + (-66 + o.bob + o.omuz) * s;
    o.orx = o.cx + 11 * s; o.ory = o.cy + (-66 + o.bob - o.omuz) * s;
    o.basY = o.cy + (-90 + o.bob) * s;   // kafa ustu
  }

  function figurCiz(o, lider) {
    const s = o.cs;
    ctx.save();
    ctx.translate(o.cx, o.cy);
    ctx.scale(s, s);
    ctx.globalAlpha = Math.min(1, o.giris * 2);
    // golge (yere)
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(0, 2 + o.zipY / s, 17, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    if (lider) {
      ctx.strokeStyle = 'rgba(255,210,63,.9)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(0, 2 + o.zipY / s, 22, 6, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const bob = o.bob;
    const kalcaY = -40 + bob;
    // bacaklar
    const bacak = o.elbise ? '#3a2433' : '#2f2a40';
    ctx.strokeStyle = bacak; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const yon of [-1, 1]) {
      const lift = yon < 0 ? o.liftL : o.liftR;
      const ayakY = -lift;
      ctx.beginPath();
      ctx.moveTo(yon * 5, kalcaY);
      ctx.lineTo(yon * (7 + lift * 0.15), (kalcaY + ayakY) / 2 - lift * 0.25);
      ctx.lineTo(yon * 6, ayakY - 2);
      ctx.stroke();
      ctx.fillStyle = '#24140c';
      ctx.beginPath(); ctx.ellipse(yon * 7, ayakY - 1, 5, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    const shL = -66 + bob + o.omuz, shR = -66 + bob - o.omuz;
    if (o.elbise) {
      // etek
      const sw = Math.sin(oyun.adim * Math.PI) * 2.5;
      ctx.fillStyle = o.renk1;
      ctx.beginPath();
      ctx.moveTo(-10, kalcaY - 4);
      ctx.lineTo(-17 + sw, -13);
      ctx.quadraticCurveTo(0 + sw, -9, 17 + sw, -13);
      ctx.lineTo(10, kalcaY - 4);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = o.renk2; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-16 + sw, -15); ctx.quadraticCurveTo(sw, -11, 16 + sw, -15); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.arc(k * 5 + sw * 0.6, -24, 1.3, 0, Math.PI * 2); ctx.fill(); }
      // ust
      ctx.fillStyle = o.renk1;
      ctx.beginPath();
      ctx.moveTo(-11, shL); ctx.lineTo(11, shR); ctx.lineTo(9, kalcaY - 2); ctx.lineTo(-9, kalcaY - 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = o.renk2;
      ctx.fillRect(-10, kalcaY - 7, 20, 5); // kusak
    } else {
      // gomlek + yelek
      ctx.fillStyle = '#f7f1e6';
      ctx.beginPath();
      ctx.moveTo(-11, shL); ctx.lineTo(11, shR); ctx.lineTo(10, kalcaY + 1); ctx.lineTo(-10, kalcaY + 1);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = o.renk1;
      ctx.beginPath(); ctx.moveTo(-11, shL); ctx.lineTo(-3, shL + 2); ctx.lineTo(-4, kalcaY); ctx.lineTo(-10, kalcaY); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(11, shR); ctx.lineTo(3, shR + 2); ctx.lineTo(4, kalcaY); ctx.lineTo(10, kalcaY); ctx.closePath(); ctx.fill();
      ctx.fillStyle = o.renk2;
      ctx.fillRect(-10, kalcaY - 4, 20, 5); // kusak
    }
    // boyun + kafa
    const kx = o.omuz * 0.4, ky = -79 + bob;
    ctx.fillStyle = o.ten;
    ctx.fillRect(-2.5 + kx * 0.5, ky + 6, 5, 6);
    ctx.beginPath(); ctx.arc(kx, ky, 10, 0, Math.PI * 2); ctx.fill();
    if (o.elbise && o.yazma) {
      ctx.fillStyle = o.renk2;
      ctx.beginPath(); ctx.arc(kx, ky - 1, 11.5, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
      ctx.beginPath(); ctx.moveTo(kx - 11, ky); ctx.lineTo(kx - 8, ky + 8); ctx.lineTo(kx - 6, ky - 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(kx + 11, ky); ctx.lineTo(kx + 8, ky + 8); ctx.lineTo(kx + 6, ky - 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(kx + k * 5, ky - 7 + Math.abs(k), 1.2, 0, Math.PI * 2); ctx.fill(); }
    } else if (o.elbise) {
      ctx.fillStyle = o.sac;
      ctx.beginPath(); ctx.arc(kx, ky - 2, 10.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.fillRect(kx - 11, ky - 3, 4, 14); ctx.fillRect(kx + 7, ky - 3, 4, 14); // orgu
      ctx.fillStyle = o.renk2;
      ctx.beginPath(); ctx.arc(kx - 9, ky + 11, 2, 0, Math.PI * 2); ctx.arc(kx + 9, ky + 11, 2, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = o.sac;
      ctx.beginPath(); ctx.arc(kx, ky - 2, 10.3, Math.PI * 1.02, Math.PI * 1.98); ctx.fill();
      ctx.fillRect(kx - 10, ky - 4, 3, 4); ctx.fillRect(kx + 7, ky - 4, 3, 4);
    }
    // yuz: mutlu gozler, gulumseme, yanaklar
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    const cos = oyun.tempoG >= 60 || o.hey > 0;
    if (cos) {
      ctx.beginPath(); ctx.arc(kx - 3.6, ky, 2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(kx + 3.6, ky, 2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.fillStyle = '#2a1a12';
      ctx.beginPath(); ctx.arc(kx - 3.6, ky - 0.5, 1.4, 0, Math.PI * 2); ctx.arc(kx + 3.6, ky - 0.5, 1.4, 0, Math.PI * 2); ctx.fill();
    }
    if (!o.elbise && o.biyik) {
      ctx.strokeStyle = o.sac; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(kx - 4, ky + 3.6); ctx.quadraticCurveTo(kx, ky + 2, kx + 4, ky + 3.6); ctx.stroke();
    }
    if (cos || o.zipY > 2) {
      ctx.fillStyle = '#7a1f1f';
      ctx.beginPath(); ctx.arc(kx, ky + 4.2, 3, 0, Math.PI); ctx.fill();
    } else {
      ctx.strokeStyle = '#7a1f1f'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(kx, ky + 2.6, 3.4, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,110,110,.35)';
    ctx.beginPath(); ctx.arc(kx - 6.5, ky + 2.5, 2.2, 0, Math.PI * 2); ctx.arc(kx + 6.5, ky + 2.5, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function kolCiz(sx, sy, hx, hy, s, renk, bukum) {
    // omuzdan ele, dirsek asagi dogru bukulu
    const mx = (sx + hx) / 2, my = (sy + hy) / 2 + bukum * s;
    ctx.strokeStyle = renk;
    ctx.lineWidth = 5 * s;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, hx, hy); ctx.stroke();
  }

  function elCiz(x, y, s, ten) {
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(x, y, 3.3 * s, 0, Math.PI * 2); ctx.fill();
  }

  function kolRengi(o) { return o.elbise ? o.renk1 : '#f7f1e6'; }

  function mendilCiz(hx, hy, s) {
    const a = -Math.PI / 2 - 0.5 + Math.sin(oyun.adim * Math.PI) * 1.1;
    const L = 34 * s;
    const c = Math.cos(a), si = Math.sin(a);
    const nx = -si, ny = c;
    const dal = Math.sin(oyun.zaman * 14) * 3 * s;
    const bx = hx + c * L * 0.85 + nx * L * 0.42, by = hy + si * L * 0.85 + ny * L * 0.42;
    const tx = hx + c * L * 1.25 + nx * dal, ty = hy + si * L * 1.25 + ny * dal;
    const dx = hx + c * L * 0.6 - nx * L * 0.42, dy = hy + si * L * 0.6 - ny * L * 0.42;
    ctx.save();
    ctx.lineJoin = 'round';
    const g = ctx.createLinearGradient(hx, hy, tx, ty);
    g.addColorStop(0, '#ff3b3b'); g.addColorStop(1, '#b30d1e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo((hx + bx) / 2 + dal, (hy + by) / 2 - dal, bx, by);
    ctx.quadraticCurveTo((bx + tx) / 2 - dal, (by + ty) / 2 + dal, tx, ty);
    ctx.quadraticCurveTo((tx + dx) / 2 + dal, (ty + dy) / 2 + dal, dx, dy);
    ctx.quadraticCurveTo((dx + hx) / 2 - dal, (dy + hy) / 2, hx, hy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.6 * s; ctx.stroke();
    ctx.restore();
  }

  function zincirCiz(liste) {
    const n = liste.length;
    liste.forEach((o, i) => pozHesapla(o, i));
    // arkadakiler once (uclar arkada)
    const sirali = liste.slice().sort((a, b) => a.gy - b.gy);
    for (const o of sirali) figurCiz(o, o.id === oyun.liderId);
    ctx.save();
    ctx.lineCap = 'round';
    // el ele tutusan kollar
    for (let i = 0; i < n - 1; i++) {
      const a = liste[i], b = liste[i + 1];
      const s = (a.cs + b.cs) / 2;
      const sal = Math.sin(oyun.adim * Math.PI) * (3 + oyun.tempoG * 0.05);
      const hx = (a.orx + b.olx) / 2;
      const hy = Math.max(a.ory, b.oly) + (18 + sal) * s;
      kolCiz(a.orx, a.ory, hx - 1.5 * s, hy, a.cs, kolRengi(a), 5);
      kolCiz(b.olx, b.oly, hx + 1.5 * s, hy, b.cs, kolRengi(b), 5);
      elCiz(hx - 1.5 * s, hy, a.cs, a.ten);
      elCiz(hx + 1.5 * s, hy, b.cs, b.ten);
    }
    if (n) {
      // halaybasi: sol el yukarida mendil sallar
      const l = liste[0], s = l.cs;
      const don = oyun.adim * Math.PI;
      const hx = l.olx - 14 * s + Math.cos(don) * 3 * s;
      const hy = l.oly - 30 * s + Math.sin(don) * 3 * s;
      kolCiz(l.olx, l.oly, hx, hy, s, kolRengi(l), -6);
      mendilCiz(hx, hy, s);
      elCiz(hx, hy, s, l.ten);
      // son kisi: eli belinde
      const z = liste[n - 1], zs = z.cs;
      const ex = z.orx + 2 * zs, ey = z.ory + 24 * zs;
      ctx.strokeStyle = kolRengi(z); ctx.lineWidth = 5 * zs; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(z.orx, z.ory); ctx.lineTo(z.orx + 10 * zs, z.ory + 12 * zs); ctx.lineTo(ex, ey); ctx.stroke();
      elCiz(ex, ey, zs, z.ten);
    }
    ctx.restore();
  }

  // Ad etiketleri: halaybasi en ustte altin, digerleri 3 seride dagilir
  function etiketlerCiz(liste) {
    const maxW = Math.min(150, oyun.aralik * 3 - 10);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 1;
    const cizEtiket = (o, y, lider) => {
      ctx.font = font(lider ? 15 : 14, 800);
      const metin = sigdir(lider ? `🧣 ${o.ad}` : o.ad, (lider ? Math.max(maxW, 150) : maxW) - 14);
      if (!metin) return;
      const w = ctx.measureText(metin).width + 14;
      const x = sinirla(o.gx, w / 2 + 6, W - w / 2 - 6);
      ctx.globalAlpha = Math.min(1, o.giris * 2);
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.beginPath(); ctx.moveTo(o.cx, y + 11); ctx.lineTo(o.cx, o.basY - 4); ctx.stroke();
      if (lider) {
        const g = ctx.createLinearGradient(0, y - 12, 0, y + 12);
        g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a900');
        ctx.fillStyle = g;
      } else ctx.fillStyle = 'rgba(36,12,40,.85)';
      yuvarlakDortgen(x - w / 2, y - 12, w, 24, 12); ctx.fill();
      ctx.strokeStyle = lider ? '#fff4c0' : o.renk1;
      ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = lider ? '#3a2600' : '#ffffff';
      ctx.fillText(metin, x, y + 1);
    };
    let lider = null;
    liste.forEach((o, i) => {
      if (o.id === oyun.liderId && i === 0) { lider = o; return; }
      cizEtiket(o, SERIT_Y[(i - (lider ? 1 : 0) + 3) % 3], false);
    });
    if (lider) cizEtiket(lider, LIDER_Y, true);
    ctx.restore();
  }

  function kisiEfektleriCiz(liste) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const o of liste) {
      // Hey! baloncugu (kafanin sag ustu)
      if (o.hey > 0) {
        const a = Math.min(1, o.hey * 4, (1.3 - o.hey) * 8);
        const bx = o.cx + 18 * o.cs, by = o.basY - 4;
        ctx.globalAlpha = a;
        ctx.font = font(13, 900);
        const w = ctx.measureText('Hey!').width + 12;
        ctx.fillStyle = '#ffffff';
        yuvarlakDortgen(bx - 4, by - 10, w, 20, 10); ctx.fill();
        ctx.beginPath(); ctx.moveTo(bx, by + 6); ctx.lineTo(bx - 8, by + 14); ctx.lineTo(bx + 6, by + 8); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c2185b';
        ctx.fillText('Hey!', bx - 4 + w / 2, by);
      }
      // takip kalbi
      if (o.kalp > 0) {
        const t = 1.6 - o.kalp;
        ctx.globalAlpha = Math.min(1, o.kalp * 2);
        ctx.font = font(18 + t * 4, 900);
        ctx.fillStyle = '#ff3b6b';
        ctx.fillText('♥', o.cx - 14 * o.cs, o.basY - 6 - t * 24);
      }
      // +N jeton (toplanmis)
      if (o.yazi) {
        const y = o.yazi;
        ctx.globalAlpha = Math.max(0, Math.min(1, y.t * 8, (y.omur - y.t) * 2.5));
        const olc = 1 + y.vurgu * 0.25;
        ctx.save();
        ctx.translate(o.cx, o.basY - 14 - Math.min(y.t, 0.4) * 22);
        ctx.scale(olc, olc);
        ctx.font = font(22, 900);
        ctx.lineWidth = 5;
        ctx.strokeStyle = '#5a1030';
        const m = `+${sayi(y.miktar)}`;
        ctx.strokeText(m, 0, 0);
        ctx.fillStyle = '#ffe27a';
        ctx.fillText(m, 0, 0);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function bekleyenCiz(liste) {
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    if (!liste.length) {
      const s = 1 + Math.sin(oyun.zaman * 3) * 0.03;
      ctx.translate(MERKEZ, 640);
      ctx.scale(s, s);
      ctx.font = font(22, 900);
      const m = 'Yorum yaz, halaya katıl! 💃';
      const w = ctx.measureText(m).width + 36;
      ctx.fillStyle = 'rgba(36,12,40,.85)';
      yuvarlakDortgen(-w / 2, -26, w, 52, 26); ctx.fill();
      ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(m, 0, 1);
    } else if (oyun.bekleyenSayi > 0) {
      ctx.font = font(13, 800);
      const m = `+${sayi(oyun.bekleyenSayi)} kişi daha`;
      const w = ctx.measureText(m).width + 18;
      const x = W - 12 - w / 2;
      ctx.fillStyle = 'rgba(140,24,60,.92)';
      yuvarlakDortgen(x - w / 2, 772, w, 22, 11); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(m, x, 784);
    }
    ctx.restore();
  }

  // ============================================================ ust bilgi
  function kutu(x, y, w, h, dolgu = 'rgba(36,12,40,.80)', kenar = 'rgba(255,255,255,.2)') {
    ctx.fillStyle = dolgu;
    yuvarlakDortgen(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = kenar;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function hap(x, y, metin, hiza) {
    ctx.font = font(13, 800);
    const w = ctx.measureText(metin).width + 18;
    const sol = hiza === 'sag' ? x - w : x;
    ctx.fillStyle = 'rgba(36,12,40,.80)';
    yuvarlakDortgen(sol, y - 13, w, 26, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(metin, sol + w / 2, y + 1);
  }

  function baslikCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const s = 1 + Math.max(0, Math.sin(oyun.adim * Math.PI * 2)) * 0.025;
    ctx.translate(MERKEZ, 34);
    ctx.scale(s, s);
    ctx.font = font(40, 900);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#4a0d22';
    ctx.strokeText('HALAY', 0, 0);
    const g = ctx.createLinearGradient(0, -18, 0, 18);
    g.addColorStop(0, '#fff3b0'); g.addColorStop(1, '#ffb703');
    ctx.fillStyle = g;
    ctx.fillText('HALAY', 0, 0);
    ctx.restore();
    ctx.save();
    ctx.textBaseline = 'middle';
    hap(12, 34, '💬 Yorum yaz, katıl!', 'sol');
    hap(W - 12, 34, `💃 ${sayi(oyun.aktifSayi)} kişi halayda`, 'sag');
    ctx.restore();
  }

  function tempoCiz() {
    const x = 12, y = 62, w = 420, h = 90;
    kutu(x, y, w, h);
    const kd = kademe(oyun.tempoG);
    const K = KADEMELER[kd];
    ctx.save();
    ctx.textBaseline = 'middle';
    // nabiz noktasi (davul)
    const nabiz = Math.exp(-(oyun.adim % 1) * 6);
    ctx.fillStyle = K.renk;
    ctx.beginPath(); ctx.arc(x + 24, y + 20, 6 + nabiz * 3, 0, Math.PI * 2); ctx.fill();
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText('TEMPO', x + 40, y + 20);
    ctx.textAlign = 'right';
    const cs = kd === 4 ? 1 + Math.sin(oyun.zaman * 10) * 0.06 : 1;
    ctx.save();
    ctx.translate(x + w - 14, y + 20);
    ctx.scale(cs, cs);
    ctx.font = font(20, 900);
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.strokeText(K.buyuk + (kd === 4 ? ' 🔥' : ''), 0, 1);
    ctx.fillStyle = K.renk;
    ctx.fillText(K.buyuk + (kd === 4 ? ' 🔥' : ''), 0, 1);
    ctx.restore();
    // 5 parcali bar
    const bx = x + 14, by = y + 38, bw = w - 28, bh = 18;
    const pw = bw / 5;
    for (let i = 0; i < 5; i++) {
      const px = bx + i * pw;
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      yuvarlakDortgen(px + 1.5, by, pw - 3, bh, 6); ctx.fill();
      const dolu = sinirla((oyun.tempoG - i * 20) / 20, 0, 1);
      if (dolu > 0) {
        ctx.fillStyle = KADEMELER[i].renk;
        yuvarlakDortgen(px + 1.5, by, Math.max(8, (pw - 3) * dolu), bh, 6); ctx.fill();
      }
      ctx.font = font(11, i === kd ? 900 : 700);
      ctx.textAlign = 'center';
      ctx.fillStyle = i === kd ? '#ffffff' : 'rgba(255,255,255,.6)';
      ctx.fillText(KADEMELER[i].ad, px + pw / 2, by + bh + 14);
    }
    ctx.restore();
  }

  function liderKutuCiz() {
    const x = 444, y = 62, w = 264, h = 90;
    const lider = oyun.liderId ? oyun.oyuncular.get(oyun.liderId) : null;
    const bagisli = lider && lider.jeton > 0;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, bagisli ? 'rgba(170,20,40,.88)' : 'rgba(36,12,40,.8)');
    g.addColorStop(1, bagisli ? 'rgba(90,8,24,.88)' : 'rgba(36,12,40,.8)');
    kutu(x, y, w, h, g, bagisli ? 'rgba(255,210,63,.7)' : 'rgba(255,255,255,.2)');
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('🧣 HALAYBAŞI', x + 14, y + 20);
    if (lider) {
      sigacakFont(lider.ad, w - 28, 22, 14, 900);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(lider.ad, w - 28), x + 14, y + 48);
      ctx.font = font(14, 800);
      ctx.fillStyle = bagisli ? '#ffe680' : 'rgba(255,255,255,.7)';
      ctx.fillText(bagisli ? `💎 ${sayi(lider.jeton)} jeton` : 'Hediye at, mendili kap!', x + 14, y + 74);
    } else {
      ctx.font = font(18, 800);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('Mendil boşta!', x + 14, y + 48);
      ctx.font = font(14, 700);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.fillText('Hediye at, mendili kap!', x + 14, y + 74);
    }
    ctx.restore();
  }

  function hedefCiz() {
    const x = 12, y = 162, w = 696, h = 52;
    kutu(x, y, w, h);
    const oran = Math.min(1, oyun.kasa / oyun.hedef);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText(`BAĞIŞ HEDEFİ · Seviye ${oyun.seviye}`, x + 14, y + 17);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${sayi(oyun.kasa)} / ${sayi(oyun.hedef)} jeton  ·  %${Math.floor(oran * 100)}`, x + w - 14, y + 17);
    const bx = x + 14, by = y + 31, bw = w - 28, bh = 12;
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    yuvarlakDortgen(bx, by, bw, bh, 6); ctx.fill();
    if (oran > 0) {
      const gg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      gg.addColorStop(0, '#ff5a5f'); gg.addColorStop(0.5, '#ff9f1c'); gg.addColorStop(1, '#ffe34d');
      ctx.fillStyle = gg;
      const dw = Math.max(bh, bw * oran);
      yuvarlakDortgen(bx, by, dw, bh, 6); ctx.fill();
      const px = bx + ((oyun.zaman * 160) % (bw + 80)) - 40;
      ctx.save();
      yuvarlakDortgen(bx, by, dw, bh, 6); ctx.clip();
      const pg = ctx.createLinearGradient(px - 30, 0, px + 30, 0);
      pg.addColorStop(0, 'rgba(255,255,255,0)'); pg.addColorStop(0.5, 'rgba(255,255,255,.55)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - 30, by, 60, bh);
      ctx.restore();
    }
    ctx.restore();
  }

  // ============================================================ alt listeler
  function listelerCiz() {
    let x = 12;
    const y = 800, w = 342, h = 208;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText('🎁 SON HEDİYELER', x + 14, y + 20);
    if (!oyun.akis.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 600);
      ctx.fillText('İlk hediyeyi sen at,', x + 14, y + 56);
      ctx.fillText('mendil senin olsun!', x + 14, y + 80);
    }
    oyun.akis.forEach((a, i) => {
      const yy = y + 58 + i * 38;
      const yeni = Math.max(0, 1 - a.t / 0.6);
      ctx.fillStyle = 'rgba(140,24,60,.55)';
      yuvarlakDortgen(x + 8, yy - 15, w - 16, 30, 8); ctx.fill();
      if (yeni > 0) {
        ctx.globalAlpha = yeni;
        ctx.fillStyle = '#ffffff';
        yuvarlakDortgen(x + 8, yy - 15, w - 16, 30, 8); ctx.fill();
        ctx.globalAlpha = 1;
      }
      const sag = `💎 ${sayi(a.jeton)}`;
      ctx.font = font(14, 800);
      const sagW = ctx.measureText(sag).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe680';
      ctx.fillText(sag, x + w - 18, yy);
      ctx.textAlign = 'left';
      ctx.font = font(12, 600);
      const hd = sigdir(`${a.hediye}${a.adet > 1 ? ' x' + a.adet : ''}`, 100);
      const hdW = ctx.measureText(hd).width;
      ctx.fillStyle = '#ffc2d6';
      ctx.fillText(hd, x + w - 28 - sagW - hdW, yy);
      ctx.font = font(14, 800);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(a.ad, w - 60 - sagW - hdW), x + 18, yy);
    });
    ctx.restore();

    x = 366;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText('🏆 EN CÖMERTLER', x + 14, y + 20);
    const liste = Array.from(oyun.oyuncular.values()).filter((o) => o.jeton > 0)
      .sort((a, b) => b.jeton - a.jeton).slice(0, 5);
    if (!liste.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 600);
      ctx.fillText('Henüz bağış yok', x + 14, y + 56);
    }
    const MADALYA = ['#ffd23f', '#d9e2ea', '#e0995a', '#c9a6d8', '#c9a6d8'];
    liste.forEach((o, i) => {
      const yy = y + 54 + i * 33;
      if (i === 0) {
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        yuvarlakDortgen(x + 8, yy - 14, w - 16, 28, 8); ctx.fill();
      }
      ctx.fillStyle = MADALYA[i];
      ctx.beginPath(); ctx.arc(x + 26, yy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1030';
      ctx.font = font(13, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 26, yy + 1);
      const j = `💎 ${sayi(o.jeton)}`;
      ctx.font = font(15, 800);
      const jw = ctx.measureText(j).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#f1dbe6';
      ctx.fillText(j, x + w - 16, yy);
      ctx.textAlign = 'left';
      ctx.font = font(15, 700);
      ctx.fillStyle = '#ffffff';
      const ad = (o.id === oyun.liderId && o.jeton > 0 ? '🧣 ' : '') + o.ad;
      ctx.fillText(sigdir(ad, w - 60 - jw - 20), x + 46, yy);
    });
    ctx.restore();
  }

  // ============================================================ parcacik cizimi
  function parcaciklarCiz() {
    ctx.save();
    for (const p of par.toz) {
      ctx.globalAlpha = Math.max(0, 0.45 * (1 - p.t / p.omur));
      ctx.fillStyle = '#d9b48a';
      ctx.beginPath(); ctx.arc(p.x, p.y - p.t * 8, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of par.nota) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 5, (p.omur - p.t) * 1.5));
      ctx.font = font(22, 900);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(40,10,40,.6)';
      ctx.strokeText(p.ch, p.x, p.y);
      ctx.fillStyle = p.renk;
      ctx.fillText(p.ch, p.x, p.y);
    }
    for (const p of par.kivilcim) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.omur);
      ctx.strokeStyle = p.renk;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    for (const p of par.para) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.omur - p.t));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      ctx.scale(1, 0.4 + 0.6 * Math.abs(Math.cos(p.t * 3 + p.faz)));
      ctx.fillStyle = '#3fa34d';
      ctx.fillRect(-13, -7, 26, 14);
      ctx.strokeStyle = '#1f6b2a'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-11, -5, 22, 10);
      ctx.fillStyle = '#a8e6a1';
      ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 3.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // ============================================================ ciz
  function ciz() {
    gokyuzuCiz();
    agaclarCiz();
    meydanCiz();
    cadirCiz();
    isiklarCiz();
    davulcuCiz();
    zurnaciCiz();
    const liste = gorunenListe;
    if (liste.length) {
      ctx.save();
      zincirCiz(liste);
      ctx.restore();
    }
    parcaciklarCiz();
    if (liste.length) etiketlerCiz(liste);
    kisiEfektleriCiz(liste);
    bekleyenCiz(liste);
    baslikCiz();
    tempoCiz();
    liderKutuCiz();
    hedefCiz();
    listelerCiz();
  }

  // ============================================================ sifirla / panel / demo
  function sifirla() {
    oyun.oyuncular.clear();
    oyun.sahne = [];
    gorunenListe.length = 0;
    oyun.liderId = null;
    oyun.bagisLider = null;
    oyun.duyuruT = 0;
    oyun.tempo = 15; oyun.tempoG = 15; oyun.kilit = 0; oyun.cilginHazir = true;
    oyun.toplam = 0; oyun.kasa = 0; oyun.hedef = oyun.hedefBaz; oyun.seviye = 1;
    oyun.akis = [];
    oyun.aktifSayi = 0; oyun.bekleyenSayi = 0;
    par.kivilcim = []; par.para = []; par.nota = []; par.toz = [];
    depo.sil(KAYIT);
    kaydet();
  }

  function bilgi() {
    const lider = oyun.liderId ? oyun.oyuncular.get(oyun.liderId) : null;
    return [
      ['Halayda', `${oyun.aktifSayi} kişi`],
      ['Zincirde', `${oyun.sahne.length} / ${GORUNEN}`],
      ['Tempo', `${KADEMELER[kademe(oyun.tempo)].ad} (%${Math.round(oyun.tempo)})`],
      ['Halaybaşı', lider ? lider.ad : '-'],
      ['Toplam bağış', `${sayi(oyun.toplam)} jeton`],
      ['Hedef', `${sayi(oyun.kasa)} / ${sayi(oyun.hedef)} (Sv. ${oyun.seviye})`],
    ];
  }

  function panel(ui) {
    const k = ui.kutu('Halay ayarları');
    const hedef = ui.girdi('Bağış hedefi (jeton)', { type: 'number', min: '1', max: '10000000', step: '1' });
    hedef.girdi.value = String(oyun.hedefBaz);
    const uygula = () => {
      const h = Math.floor(Number(hedef.girdi.value));
      if (Number.isFinite(h) && h >= 1) {
        oyun.hedefBaz = Math.min(10000000, h);
        oyun.hedef = oyun.hedefBaz;
        oyun.seviye = 1;
        hedefKontrol();
      }
      hedef.girdi.value = String(oyun.hedefBaz);
      kaydet();
    };
    k.append(hedef.kap, ui.satir(
      ui.buton('Kaydet', uygula),
      ui.buton('Tempoyu sıfırla', () => { oyun.tempo = 0; oyun.tempoG = 0; oyun.kilit = 0; }, 'kirmizi')));
  }

  const DEMO_ADLAR = [
    'gelin_ayse', 'Damat Mehmet', 'halaybaşı_44', 'Zeynep', 'davulcu_ali', 'Elif_k', 'Kerem',
    'zurna_ustası', 'Selin✨', 'Burak', 'Hatice Teyze', 'Emre', 'mardinli_47', 'Fatma', 'Cem',
    'Defne', 'Oğuz', 'antepli_27', 'Merve', 'Yusuf', 'gece_kuşu', 'Hakan', 'İrem', 'Pınar',
    'diyarbakır21', 'Seda', 'Mustafa Abi', 'Gül', 'Serkan', 'Ahmet Usta Halaybaşı',
  ];
  const DEMO_YORUM = ['selam', 'hey', 'oley', 'yallah', 'halaya ben de', 'davulcu abi hızlan',
    'hey hey hey', 'çok güzel', 'mendil bende olacak', 'oley oley', 'kol kola', '💃💃'];

  function demoAdim(k) {
    const r = Math.random();
    if (r < 0.32) return { tip: 'yorum', ...k, metin: sec(DEMO_YORUM) };
    if (r < 0.66) return { tip: 'begeni', ...k, adet: rndInt(1, 20) };
    if (r < 0.86) return { tip: 'hediye', ...k, jeton: 1, adet: rndInt(1, 5), metin: sec(['Gül', 'TikTok', 'Kalp']) };
    if (r < 0.95) { const h = sec([['Parfüm', 20], ['Donut', 30], ['Kalp', 5], ['Mikrofon', 10]]); return { tip: 'hediye', ...k, jeton: h[1], adet: 1, metin: h[0] }; }
    if (r < 0.962) return { tip: 'hediye', ...k, jeton: 99, adet: rndInt(1, 2), metin: 'Şapka' };
    if (r < 0.9634) return { tip: 'hediye', ...k, jeton: 1000, adet: 1, metin: 'Aslan' };
    return { tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...k };
  }

  // ============================================================ basla
  yukle();
  Canli.baslat({
    id: 'halay',
    ad: 'Halay',
    arkaRenk: '#3a1640',
    olay,
    guncelle,
    ciz,
    sifirla,
    sifirlaSorusu: 'Halaydaki herkes, bağışlar ve hedef sıfırlansın mı?',
    bilgi,
    panel,
    demoAdim,
    demoAdlari: DEMO_ADLAR,
    demoAralik: [350, 1200],
    testYorumu: 'halaya ben de',
    kaydet: () => { if (oyun.kayitGerek) kaydet(); },
    testDurum: () => ({
      zincir: oyun.sahne.length, aktif: oyun.aktifSayi, bekleyen: oyun.bekleyenSayi,
      tempo: Math.round(oyun.tempo), kademe: KADEMELER[kademe(oyun.tempo)].ad,
      lider: oyun.liderId, toplam: oyun.toplam, hedef: oyun.hedef, seviye: oyun.seviye,
    }),
    testAyar: (a) => { if (a && a.tempo != null) oyun.tempo = sinirla(Number(a.tempo) || 0, 0, 100); },
  });
})();
