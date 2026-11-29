/*
 * Düğün Konvoyu - TikTok canli yayin oyunu (canvas, kutuphanesiz)
 * Istek dosyasi: OYUN.md (bu klasorde)
 *
 * Gun batiminda sehir disi yol. Onde (sagda) gelin arabasi, arkasinda izleyicilerin
 * arabalari iki seritte zikzak dizilir. Yorum: konvoya katil / korna. Begeni: hiz.
 * Hediye: gelin arabasina altin takilir, arac seviyesi yukselir (susllu, otobus, limuzin).
 *
 * Sanal sahne 720x1280. y > 1024 bolgesine sadece dekor cizilir.
 * Guvenlik: izleyici adlari yalnizca ctx.fillText ile yazilir.
 */
(() => {
  'use strict';

  const {
    W, H, ctx, rnd, rndInt, sec, sinirla, simdi, sayi, font, karma,
    yuvarlakDortgen, sigdir, sigacakFont, metinTemizle, adTemizle, efekt, depo,
  } = Canli;

  // ============================================================ sabitler
  const KAYIT = 'dugun-konvoyu.v1';
  const AKTIF_SURE = 4 * 60 * 1000;   // 4 dk sessiz kalan konvoydan ayrilir
  const MAX_ARAC = 10;                // gorunen arac sayisi (gelin arabasi haric)
  const SIRA_ARALIK = 5;              // siralama en fazla 5 sn'de bir
  const TABAN_HIZ = 60;
  const MAX_HIZ = 180;

  // yol ve seritler
  const YOL_UST = 596;
  const YOL_ALT = 800;
  const SERIT_ORTA = 708;
  const Y_ON = 756;                   // on serit (tekerlek tabani)
  const Y_ARKA = 664;                 // arka serit
  const ETIKET_ARKA = 556;            // arka serit etiketleri araclarin ustunde
  const ETIKET_ON = 780;              // on serit etiketleri araclarin altinda
  const GELIN_X = 578;                // gelin arabasinin sol kenari
  const GELIN_OLCEK = 1.25;
  const ON_BAS = GELIN_X - 12;        // on seritte ilk aracin sag kenari
  const ARKA_BAS = 560;               // arka seritte ilk aracin sag kenari (plaketin solunda)
  const ARALIK = 12;

  const SEVIYE_AD = ['Binek', 'Süslü', 'Otobüs', 'Limuzin'];
  const SEVIYE_IKON = ['🚗', '🎀', '🚌', '👑'];
  const GENISLIK = [100, 100, 150, 172];
  const seviye = (j) => (j >= 1000 ? 3 : j >= 100 ? 2 : j >= 10 ? 1 : 0);

  // ============================================================ durum
  const oyun = {
    zaman: 0,
    yol: 0,                  // kat edilen sanal mesafe (px)
    hiz: TABAN_HIZ,
    taban: 500,              // takı hedefi (gram) adimi
    hedefSeviye: 1,          // hedef = taban * hedefSeviye
    toplam: 0,               // takilan toplam gram
    cift: '',
    oyuncular: new Map(),    // id -> {id, ad, jeton, son, bayrak, katilim, renk...}
    araclar: new Map(),      // id -> {o, x, y, serit, slot, parla, korna, kornaMetin, ayriliyor, giris}
    sira: [],                // gorunen araclarin konvoy sirasi (id)
    siraT: 0,
    siraZorla: false,
    katilimSayac: 0,
    kornalar: [],            // {id, t}
    sonKonser: -99,
    sonTakilar: [],          // {ad, hediye, adet, gram, renk, t}
    kayitGerek: false,
    sonKayit: 0,
  };

  const parca = {
    fisek: [],      // havai fisek parcaciklari
    flas: [],       // patlama parlamasi
    altin: [],      // altin yagmuru (para)
    kalp: [],       // gelin arabasindan yukselen kalpler
    gram: [],       // gelin arabasi ustunde "+N gr" yazilari
    kalpT: 0,
  };

  // ------------------------------------------------------------ oyuncular
  function renkler(id) {
    const h = karma(id) % 360;
    return {
      renk: `hsl(${h}, 72%, 52%)`,
      acik: `hsl(${h}, 85%, 70%)`,
      koyu: `hsl(${h}, 62%, 32%)`,
    };
  }

  function oyuncuAl(e) {
    let o = oyun.oyuncular.get(e.id);
    if (!o) {
      o = { id: e.id, ad: e.ad, jeton: 0, son: 0, bayrak: false, katilim: ++oyun.katilimSayac, ...renkler(e.id) };
      oyun.oyuncular.set(e.id, o);
    } else if (e.ad !== 'misafir') {
      o.ad = e.ad;
    }
    o.son = simdi();
    return o;
  }

  const aktifMi = (o) => o.son > simdi() - AKTIF_SURE;
  const gorunenler = () => oyun.sira.map((id) => oyun.araclar.get(id)).filter((a) => a && !a.ayriliyor);
  const aktifSayisi = () => { let n = 0; for (const o of oyun.oyuncular.values()) if (aktifMi(o)) n++; return n; };
  const bekleyenSayisi = () => { const n = gorunenler().length; return n < MAX_ARAC ? 0 : Math.max(0, aktifSayisi() - n); };
  const comertler = () => Array.from(oyun.oyuncular.values()).filter((o) => o.jeton > 0)
    .sort((a, b) => b.jeton - a.jeton || a.katilim - b.katilim);

  function aracEkle(o) {
    const a = {
      o, x: -200 - rnd(0, 60), y: oyun.sira.length % 2 ? Y_ARKA : Y_ON, serit: oyun.sira.length % 2,
      hedefX: 0, slot: 100, parla: 0, korna: 0, kornaMetin: '', ayriliyor: false, faz: rnd(0, 6),
    };
    oyun.araclar.set(o.id, a);
    oyun.sira.push(o.id);
    return a;
  }

  function aracCikar(a) {
    a.ayriliyor = true;
    oyun.sira = oyun.sira.filter((id) => id !== a.o.id);
  }

  // Kisi konvoyda degilse arabasini ekler. Doluysa en sessiz ve en az jetonlunun yerini alir.
  function katil(o) {
    const var1 = oyun.araclar.get(o.id);
    if (var1 && !var1.ayriliyor) return { arac: var1, yeni: false };
    if (var1 && var1.ayriliyor) oyun.araclar.delete(o.id);
    const gorunen = gorunenler();
    if (gorunen.length < MAX_ARAC) return { arac: aracEkle(o), yeni: true };
    const lider = comertler()[0];
    const adaylar = gorunen.filter((a) => !lider || a.o.id !== lider.id)
      .sort((a, b) => a.o.jeton - b.o.jeton || a.o.son - b.o.son);
    const kurban = adaylar[0];
    if (!kurban) return { arac: null, yeni: false };
    const uzunSessiz = kurban.o.son < simdi() - 60 * 1000;
    if (kurban.o.jeton > o.jeton && !uzunSessiz) return { arac: null, yeni: false };
    aracCikar(kurban);
    return { arac: aracEkle(o), yeni: true };
  }

  // Siralama: gelin arabasinin arkasinda en cok jetondan aza. Bos yerleri bekleyenlerle doldurur.
  function siraGuncelle() {
    for (const a of gorunenler()) if (!aktifMi(a.o)) aracCikar(a);
    let gorunen = gorunenler();
    if (gorunen.length < MAX_ARAC) {
      const bekleyen = Array.from(oyun.oyuncular.values())
        .filter((o) => aktifMi(o) && !(oyun.araclar.get(o.id) && !oyun.araclar.get(o.id).ayriliyor))
        .sort((a, b) => b.jeton - a.jeton || b.son - a.son);
      for (const o of bekleyen.slice(0, MAX_ARAC - gorunen.length)) {
        if (oyun.araclar.has(o.id)) oyun.araclar.delete(o.id);
        aracEkle(o);
      }
      gorunen = gorunenler();
    }
    gorunen.sort((a, b) => b.o.jeton - a.o.jeton || a.o.katilim - b.o.katilim);
    oyun.sira = gorunen.map((a) => a.o.id);
    oyun.siraT = 0;
    oyun.siraZorla = false;
  }

  // ------------------------------------------------------------ korna
  const KORNA_DESEN = /korna|\bd[iu]+t|\bb[iu]+p|📯|🚗|🎺/;
  function kornaYorumu(metin) {
    const s = String(metin || '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFKD').replace(/[̀-ͯ]/g, '');
    return KORNA_DESEN.test(s);
  }

  function kornaCal(a, kisa) {
    if (!a) return;
    if (kisa && a.korna > 0.2) return;
    a.korna = kisa ? 0.6 : 1.0;
    a.kornaMetin = kisa ? sec(['DIT!', 'DIIT!', 'BİP!']) : sec(['DIIT!', 'DIIT DIIT!', 'DIIIT!', 'BİİP BİİP!']);
    if (kisa) return;   // korna konserini yalnizca yorum kornalari sayar
    oyun.kornalar.push({ id: a.o.id, t: oyun.zaman });
    if (oyun.kornalar.length > 60) oyun.kornalar.splice(0, oyun.kornalar.length - 60);
    const farkli = new Set(oyun.kornalar.filter((k) => oyun.zaman - k.t < 3).map((k) => k.id));
    if (farkli.size >= 5 && oyun.zaman - oyun.sonKonser > 15) {
      oyun.sonKonser = oyun.zaman;
      efekt.pankart('KORNA KONSERİ!', 'Bütün konvoy korna çalıyor! 🎉', 'pembe', 2.4);
      for (const g of gorunenler()) if (g.korna <= 0) { g.korna = rnd(0.5, 1); g.kornaMetin = sec(['DIIT!', 'DIT DIT!', 'BİİP!']); }
    }
  }

  // ------------------------------------------------------------ efektler
  function gramYazi(gram) {
    const v = parca.gram.find((g) => g.t < 0.9);
    if (v) { v.gram += gram; v.t = Math.min(v.t, 0.15); v.vurgu = 1; return; }
    for (const g of parca.gram) g.t = Math.max(g.t, g.omur - 0.25);
    parca.gram.push({ gram, t: 0, omur: 1.9, vurgu: 1 });
  }

  const FISEK_RENK = ['#ffd23f', '#ff5fa2', '#7ef0ff', '#ffffff', '#b98cff', '#7dff9a', '#ff9f43'];
  function fisekPatlat(adet = 3) {
    for (let k = 0; k < adet; k++) {
      const x = rnd(80, W - 80), y = rnd(250, 420), renk = sec(FISEK_RENK), n = 34;
      parca.flas.push({ x, y, renk, t: -k * 0.18, omur: 0.35 });
      for (let i = 0; i < n; i++) {
        if (parca.fisek.length > 360) break;
        const aci = (i / n) * Math.PI * 2 + rnd(-0.08, 0.08);
        const v = rnd(110, 190);
        parca.fisek.push({ x, y, vx: Math.cos(aci) * v, vy: Math.sin(aci) * v, renk, t: -k * 0.18, omur: rnd(0.9, 1.4) });
      }
    }
  }

  function altinYagmuru(adet = 70) {
    for (let i = 0; i < adet && parca.altin.length < 140; i++) {
      parca.altin.push({ x: rnd(10, W - 10), y: rnd(-300, -10), vy: rnd(180, 320), a: rnd(0, 6), va: rnd(4, 9), r: rnd(8, 13), t: 0 });
    }
  }

  // ------------------------------------------------------------ hedef
  const hedef = () => oyun.taban * oyun.hedefSeviye;
  function hedefKontrol() {
    if (oyun.toplam < hedef()) return;
    while (oyun.toplam >= hedef()) oyun.hedefSeviye += 1;
    efekt.konfeti(['#ffd23f', '#ffffff', '#ff5fa2', '#ffe680', '#ff9fcf'], 170);
    fisekPatlat(4);
    efekt.pankart('GELİN ALTINA BOĞULDU!', `${sayi(oyun.toplam)} gram altın · Yeni hedef ${sayi(hedef())} gr`, 'altin', 4, true);
  }

  // ============================================================ olaylar
  function olay(e) {
    switch (e.tip) {
      case 'yorum': {
        const o = oyuncuAl(e);
        const { arac, yeni } = katil(o);
        if (yeni) {
          efekt.bildir(o.ad, ' konvoya katıldı 🚗', 'rgba(150,30,90,.85)');
          if (kornaYorumu(e.metin)) ilkKornaIsaretle(arac);
        } else if (arac) {
          kornaCal(arac, false);
        }
        break;
      }
      case 'begeni': {
        oyun.hiz = Math.min(MAX_HIZ, oyun.hiz + Math.min(30, 2 + e.adet * 0.7));
        const o = oyun.oyuncular.get(e.id);
        if (o) {
          o.son = simdi();
          if (e.ad !== 'misafir') o.ad = e.ad;
          const a = oyun.araclar.get(o.id);
          if (a && !a.ayriliyor) kornaCal(a, true);
        }
        break;
      }
      case 'hediye': {
        const o = oyuncuAl(e);
        const once = seviye(o.jeton);
        o.jeton += e.toplam;
        oyun.toplam += e.toplam;
        const simdiki = seviye(o.jeton);
        const { arac } = katil(o);
        if (arac) { arac.parla = 1; kornaCal(arac, true); }
        oyun.sonTakilar.unshift({ ad: o.ad, hediye: e.hediye, adet: e.adet, gram: e.toplam, renk: o.renk, t: 0 });
        if (oyun.sonTakilar.length > 4) oyun.sonTakilar.length = 4;
        gramYazi(e.toplam);

        if (simdiki === 3 && once < 3) oyun.siraZorla = true;   // limuzin gelinin arkasina gecer
        if (e.toplam >= 1000 || (simdiki === 3 && once < 3)) {
          efekt.sarsinti(1);
          efekt.konfeti(['#ffd23f', '#ffe680', '#fff5c0', '#ffb700', '#ffffff', '#ff5fa2'], 180);
          altinYagmuru(80);
          fisekPatlat(4);
          efekt.pankart('ALTIN YAĞMURU!', simdiki === 3 && once < 3
            ? `${o.ad} limuzinle geldi! · ${sayi(e.toplam)} gr`
            : `${o.ad} · ${sayi(e.toplam)} gram altın taktı!`, 'altin', 3.6);
        } else if (simdiki === 2 && once < 2) {
          efekt.sarsinti(0.4);
          fisekPatlat(3);
          efekt.pankart(`${o.ad} otobüsle geldi!`, `${sayi(e.toplam)} gram altın takıldı 🚌`, 'pembe', 3);
        } else if (e.toplam >= 100) {
          fisekPatlat(3);
          efekt.pankart(o.ad, `${sayi(e.toplam)} gram altın taktı!`, 'altin', 2.8);
        } else if (e.toplam >= 10 || (simdiki === 1 && once < 1)) {
          fisekPatlat(e.toplam >= 10 ? 2 : 1);
          if (simdiki === 1 && once < 1) efekt.bildir(o.ad, ' arabasını süsledi 🎀', 'rgba(150,30,90,.85)');
        }
        hedefKontrol();
        oyun.kayitGerek = true;
        break;
      }
      case 'takip': {
        // takip konvoya sokmaz; konvoydaysa sessiz kalma suresini yeniler
        const o = oyun.oyuncular.get(e.id);
        if (o) o.son = simdi();
        efekt.bildir(e.ad, ' takip etti ♥', 'rgba(150,30,90,.85)');
        break;
      }
      case 'paylasim': {
        const o = oyuncuAl(e);
        o.bayrak = true;
        katil(o);
        efekt.bildir(o.ad, ' paylaştı, bayrak taktı 🚩', 'rgba(150,30,90,.85)');
        oyun.kayitGerek = true;
        break;
      }
      default:
        break;
    }
  }

  // Yeni katilan "korna" yazdiysa arabasi gelir gelmez korna calar
  function ilkKornaIsaretle(a) { if (a) a.ilkKorna = true; }

  // ============================================================ kayit
  function kaydet() {
    const liste = Array.from(oyun.oyuncular.values()).filter((o) => o.jeton > 0 || o.bayrak)
      .sort((a, b) => b.jeton - a.jeton).slice(0, 400)
      .map((o) => ({ id: o.id, ad: o.ad, jeton: o.jeton, bayrak: o.bayrak }));
    depo.yaz(KAYIT, {
      surum: 1, taban: oyun.taban, hedefSeviye: oyun.hedefSeviye, toplam: oyun.toplam, cift: oyun.cift, oyuncular: liste,
    });
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    const v = depo.oku(KAYIT);
    if (!v || typeof v !== 'object') return;
    const sayiMi = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : d);
    oyun.taban = sinirla(Math.floor(sayiMi(v.taban, 500)), 10, 10000000);
    oyun.toplam = sayiMi(v.toplam, 0);
    oyun.hedefSeviye = Math.max(Math.floor(oyun.toplam / oyun.taban) + 1, Math.floor(sayiMi(v.hedefSeviye, 1)));
    oyun.cift = metinTemizle(v.cift || '', 30);
    if (Array.isArray(v.oyuncular)) {
      for (const k of v.oyuncular) {
        if (!k || typeof k.id !== 'string') continue;
        const id = k.id.slice(0, 64);
        oyun.oyuncular.set(id, {
          id, ad: adTemizle(k.ad), jeton: sayiMi(k.jeton, 0), son: 0, bayrak: !!k.bayrak,
          katilim: ++oyun.katilimSayac, ...renkler(id),
        });
      }
    }
  }

  function sifirla() {
    oyun.oyuncular.clear();
    oyun.araclar.clear();
    oyun.sira = [];
    oyun.toplam = 0;
    oyun.hedefSeviye = 1;
    oyun.hiz = TABAN_HIZ;
    oyun.kornalar = [];
    oyun.sonTakilar = [];
    oyun.katilimSayac = 0;
    oyun.siraT = 0;
    parca.fisek = []; parca.flas = []; parca.altin = []; parca.gram = []; parca.kalp = [];
    depo.sil(KAYIT);
    kaydet();   // yalnizca ayarlar (hedef, cift adi) kalir
  }

  // ============================================================ guncelle
  function guncelle(dt) {
    oyun.zaman += dt;
    oyun.hiz += (TABAN_HIZ - oyun.hiz) * Math.min(1, dt * 0.12);
    oyun.yol += oyun.hiz * 5.5 * dt;

    oyun.siraT += dt;
    if (oyun.siraZorla || oyun.siraT >= SIRA_ARALIK) siraGuncelle();

    yerlesim();
    for (const a of oyun.araclar.values()) {
      if (a.ayriliyor) {
        a.x -= (120 + oyun.hiz) * dt;
      } else {
        a.x += (a.hedefX - a.x) * Math.min(1, dt * 2.6);
        a.y += (a.hedefY - a.y) * Math.min(1, dt * 3);
        if (a.ilkKorna && a.x > -60) { a.ilkKorna = false; kornaCal(a, false); }
      }
      a.parla = Math.max(0, a.parla - dt * 0.6);
      a.korna = Math.max(0, a.korna - dt);
    }
    for (const [id, a] of oyun.araclar) if (a.ayriliyor && a.x < -260) oyun.araclar.delete(id);
    oyun.kornalar = oyun.kornalar.filter((k) => oyun.zaman - k.t < 4);

    for (const s of oyun.sonTakilar) s.t += dt;

    // parcaciklar
    for (const p of parca.fisek) {
      p.t += dt;
      if (p.t < 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 1 - dt * 1.4; p.vy = p.vy * (1 - dt * 1.4) + 70 * dt;
    }
    parca.fisek = parca.fisek.filter((p) => p.t < p.omur);
    for (const f of parca.flas) f.t += dt;
    parca.flas = parca.flas.filter((f) => f.t < f.omur);
    for (const c of parca.altin) { c.t += dt; c.y += c.vy * dt; c.a += c.va * dt; }
    parca.altin = parca.altin.filter((c) => c.y < 1060);
    for (const g of parca.gram) { g.t += dt; g.vurgu = Math.max(0, g.vurgu - dt * 3); }
    parca.gram = parca.gram.filter((g) => g.t < g.omur);
    parca.kalpT -= dt;
    if (parca.kalpT <= 0 && parca.kalp.length < 10) {
      parca.kalpT = rnd(0.5, 0.9);
      parca.kalp.push({ x: GELIN_X + rnd(30, 110), y: Y_ON - 70, vx: rnd(-30, -10), t: 0, omur: rnd(1.4, 2), r: rnd(5, 8) });
    }
    for (const k of parca.kalp) { k.t += dt; k.x += k.vx * dt; k.y -= 38 * dt; }
    parca.kalp = parca.kalp.filter((k) => k.t < k.omur);

    if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
  }

  // Hedef konumlar: siradaki i. arac serit i % 2; her serit sagdan sola dizilir.
  // Seritlerden biri tasarsa hepsi ayni oranda kuculur.
  const yer = { olcek: 1, rozet: null };
  function yerlesim() {
    const liste = gorunenler();
    const fazla = bekleyenSayisi();
    const seritler = [[], []];
    liste.forEach((a, i) => seritler[i % 2].push({ a, w: GENISLIK[seviye(a.o.jeton)] }));
    const rozetSerit = liste.length % 2;
    if (fazla > 0) seritler[rozetSerit].push({ rozet: true, w: 118 });
    const bas = [ON_BAS, ARKA_BAS];
    let olcek = 1;
    for (let s = 0; s < 2; s++) {
      const gerek = seritler[s].reduce((t, k) => t + k.w + ARALIK, 0);
      if (gerek > 0) olcek = Math.min(olcek, (bas[s] - 6) / gerek);
    }
    yer.olcek = olcek;
    yer.rozet = null;
    for (let s = 0; s < 2; s++) {
      let imlec = bas[s];
      for (const k of seritler[s]) {
        const w = k.w * olcek;
        const sol = imlec - w;
        if (k.rozet) yer.rozet = { x: sol + w / 2, y: s ? Y_ARKA : Y_ON, n: fazla, w };
        else {
          k.a.hedefX = sol;
          k.a.hedefY = s ? Y_ARKA : Y_ON;
          k.a.serit = s;
          k.a.slot = w + ARALIK * olcek;
        }
        imlec = sol - ARALIK * olcek;
      }
    }
  }

  // ============================================================ arka plan
  // Onceden uretilen dekor verisi (her karede nesne uretmemek icin)
  const DAG = Array.from({ length: 13 }, (_, i) => 400 + Math.sin(i * 1.7) * 26 + (i % 3) * 14);
  const BINALAR = (() => {
    const liste = [];
    let x = 0;
    while (x < 960) {
      const w = rndInt(34, 70), h = rndInt(36, 120);
      const pencere = [];
      for (let py = 560 - h + 10; py < 548; py += 13) {
        for (let px = x + 6; px < x + w - 8; px += 11) if (Math.random() < 0.38) pencere.push(px, py);
      }
      liste.push({ x, w, h, pencere, kubbe: Math.random() < 0.12 });
      x += w + rndInt(2, 12);
    }
    return liste;
  })();
  const AGACLAR = Array.from({ length: 9 }, (_, i) => ({ x: i * 120 + rnd(0, 60), tip: Math.random() < 0.5 ? 'servi' : 'yuvarlak', h: rnd(40, 64) }));
  const CICEKLER = Array.from({ length: 46 }, () => ({ x: rnd(0, 960), y: rnd(850, 1270), renk: sec(['#ffffff', '#ffd23f', '#ff8fb1', '#c9a7ff', '#ff6b6b']) }));
  const OTLAR = Array.from({ length: 70 }, () => ({ x: rnd(0, 960), y: rnd(846, 1275), h: rnd(6, 13) }));
  const AMPUL = ['#ff5fa2', '#ffd23f', '#7ef0ff', '#7dff9a', '#ffffff'];

  // kayan katman: fn(x0) her doseme icin cagrilir
  function katman(hiz, doseme, fn) {
    const ofs = (oyun.yol * hiz) % doseme;
    for (let x0 = -ofs; x0 < W + 20; x0 += doseme) fn(x0);
  }

  function arkaPlanCiz() {
    // gun batimi gokyuzu
    const g = ctx.createLinearGradient(0, 0, 0, 600);
    g.addColorStop(0, '#2c1654');
    g.addColorStop(0.3, '#8b2f6e');
    g.addColorStop(0.58, '#f0605d');
    g.addColorStop(0.8, '#ffa552');
    g.addColorStop(1, '#ffe08a');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, 640);

    // yildizlar (ust kisim)
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 26; i++) {
      const x = (i * 97) % W, y = 18 + ((i * 53) % 140);
      const p = 0.5 + 0.5 * Math.sin(oyun.zaman * 2 + i);
      ctx.globalAlpha = 0.25 + p * 0.5;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;

    // gunes
    const gx = 168, gy = 468;
    const hale = ctx.createRadialGradient(gx, gy, 20, gx, gy, 230);
    hale.addColorStop(0, 'rgba(255,240,180,.75)');
    hale.addColorStop(0.35, 'rgba(255,190,110,.35)');
    hale.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.fillStyle = hale;
    ctx.fillRect(gx - 240, gy - 240, 480, 480);
    const gd = ctx.createLinearGradient(0, gy - 62, 0, gy + 62);
    gd.addColorStop(0, '#fff6c8'); gd.addColorStop(1, '#ffb347');
    ctx.fillStyle = gd;
    ctx.beginPath(); ctx.arc(gx, gy, 62, 0, Math.PI * 2); ctx.fill();
    // gunesin onunden gecen ince bulut cizgileri
    ctx.fillStyle = 'rgba(255,120,120,.35)';
    for (let i = 0; i < 3; i++) {
      const bx = ((-oyun.yol * 0.02 + i * 300) % 900 + 900) % 900 - 120;
      yuvarlakDortgen(bx, 360 + i * 34, 220 - i * 30, 9, 5); ctx.fill();
    }

    // uzak daglar
    ctx.fillStyle = '#9a4a7c';
    katman(0.04, 720, (x0) => {
      ctx.beginPath();
      ctx.moveTo(x0, 600);
      DAG.forEach((h, i) => ctx.lineTo(x0 + i * 60, h + 60));
      ctx.lineTo(x0 + 720, DAG[0] + 60);
      ctx.lineTo(x0 + 720, 600);
      ctx.closePath();
      ctx.fill();
    });

    // sehir silueti
    katman(0.12, 960, (x0) => {
      for (const b of BINALAR) {
        const bx = x0 + b.x;
        if (bx > W || bx + b.w < 0) continue;
        ctx.fillStyle = '#4a2350';
        ctx.fillRect(bx, 560 - b.h, b.w, b.h + 40);
        if (b.kubbe) {
          ctx.beginPath(); ctx.arc(bx + b.w / 2, 560 - b.h, b.w / 2.4, Math.PI, 0); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,214,120,.85)';
        for (let i = 0; i < b.pencere.length; i += 2) ctx.fillRect(x0 + b.pencere[i], b.pencere[i + 1], 4, 6);
      }
    });

    // yakin tepeler
    const tg = ctx.createLinearGradient(0, 520, 0, 600);
    tg.addColorStop(0, '#7b8a3c'); tg.addColorStop(1, '#4f6a2c');
    ctx.fillStyle = tg;
    katman(0.25, 480, (x0) => {
      ctx.beginPath();
      ctx.moveTo(x0, 600);
      ctx.quadraticCurveTo(x0 + 120, 528, x0 + 240, 566);
      ctx.quadraticCurveTo(x0 + 360, 600, x0 + 480, 548);
      ctx.lineTo(x0 + 480, 600);
      ctx.closePath();
      ctx.fill();
    });
    ctx.fillStyle = '#5d7d32';
    ctx.fillRect(-30, 576, W + 60, 24);

    // yol kenari agaclar ve isikli direkler
    katman(0.55, 1080, (x0) => {
      for (const a of AGACLAR) {
        const x = x0 + a.x;
        if (x < -40 || x > W + 40) continue;
        ctx.fillStyle = '#5a3a22';
        ctx.fillRect(x - 2, 588 - 10, 4, 12);
        if (a.tip === 'servi') {
          ctx.fillStyle = '#2f5a2a';
          ctx.beginPath(); ctx.ellipse(x, 588 - a.h / 2 - 6, 9, a.h / 2, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,170,90,.25)';
          ctx.beginPath(); ctx.ellipse(x - 3, 588 - a.h / 2 - 8, 4, a.h / 2.4, 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = '#3d6b2c';
          ctx.beginPath(); ctx.arc(x, 588 - 26, 18, 0, Math.PI * 2); ctx.arc(x + 12, 588 - 18, 13, 0, Math.PI * 2); ctx.arc(x - 12, 588 - 18, 13, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,170,90,.22)';
          ctx.beginPath(); ctx.arc(x - 6, 588 - 32, 9, 0, Math.PI * 2); ctx.fill();
        }
      }
    });
    // isikli direkler ve aralarindaki ampul zinciri
    katman(0.8, 240, (x0) => {
      ctx.strokeStyle = '#3a2a3a';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x0, 600); ctx.lineTo(x0, 520); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(40,20,40,.6)';
      ctx.beginPath(); ctx.moveTo(x0, 524); ctx.quadraticCurveTo(x0 + 120, 560, x0 + 240, 524); ctx.stroke();
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const bx = x0 + 240 * t;
        const by = (1 - t) * (1 - t) * 524 + 2 * (1 - t) * t * 560 + t * t * 524;
        const yan = 0.6 + 0.4 * Math.sin(oyun.zaman * 5 + i * 1.3 + x0 * 0.01);
        ctx.globalAlpha = yan;
        ctx.fillStyle = AMPUL[i % AMPUL.length];
        ctx.beginPath(); ctx.arc(bx, by + 3, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    });

    // yol
    const yg = ctx.createLinearGradient(0, YOL_UST, 0, YOL_ALT);
    yg.addColorStop(0, '#4a4352'); yg.addColorStop(1, '#2f2b38');
    ctx.fillStyle = yg;
    ctx.fillRect(-30, YOL_UST, W + 60, YOL_ALT - YOL_UST);
    // gun batimi yansimasi
    ctx.fillStyle = 'rgba(255,170,110,.08)';
    ctx.fillRect(-30, YOL_UST, W + 60, 30);
    ctx.fillStyle = '#e8e3d6';
    ctx.fillRect(-30, YOL_UST + 4, W + 60, 3);
    ctx.fillRect(-30, YOL_ALT - 8, W + 60, 3);
    ctx.fillStyle = '#f2e9c9';
    katman(1, 90, (x0) => { ctx.fillRect(x0, SERIT_ORTA - 2, 46, 5); });

    // hiz cizgileri
    const hizOran = sinirla((oyun.hiz - 75) / 80, 0, 1);
    if (hizOran > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${0.22 * hizOran})`;
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const uz = 60 + hizOran * 80;
        const x = W - ((oyun.yol * 1.6 + i * 157) % (W + uz + 60));
        const y = YOL_UST + 18 + ((i * 47) % (YOL_ALT - YOL_UST - 30));
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + uz, y); ctx.stroke();
      }
    }
  }

  function onPlanCiz() {
    // bariyer
    ctx.fillStyle = '#6f8a3a';
    ctx.fillRect(-30, YOL_ALT, W + 60, H - YOL_ALT + 30);
    const cg = ctx.createLinearGradient(0, YOL_ALT, 0, H);
    cg.addColorStop(0, '#6f9a3d'); cg.addColorStop(1, '#3d6a2a');
    ctx.fillStyle = cg;
    ctx.fillRect(-30, YOL_ALT + 4, W + 60, H - YOL_ALT);
    katman(1, 80, (x0) => {
      ctx.fillStyle = '#7c8290';
      ctx.fillRect(x0 + 4, YOL_ALT + 6, 6, 30);
    });
    ctx.fillStyle = '#c9ced6';
    ctx.fillRect(-30, YOL_ALT + 10, W + 60, 9);
    ctx.fillStyle = '#9aa1ad';
    ctx.fillRect(-30, YOL_ALT + 19, W + 60, 3);
    ctx.fillStyle = 'rgba(255,255,255,.6)';
    ctx.fillRect(-30, YOL_ALT + 11, W + 60, 2);

    // cimen ve cicekler (yolla ayni hizda kayar)
    ctx.strokeStyle = '#2f5a22';
    ctx.lineWidth = 2;
    katman(1, 960, (x0) => {
      for (const o of OTLAR) {
        const x = x0 + o.x;
        if (x < -10 || x > W + 10) continue;
        ctx.beginPath(); ctx.moveTo(x, o.y); ctx.lineTo(x + 2, o.y - o.h); ctx.stroke();
      }
      for (const c of CICEKLER) {
        const x = x0 + c.x;
        if (x < -10 || x > W + 10) continue;
        ctx.fillStyle = c.renk;
        ctx.beginPath(); ctx.arc(x, c.y, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath(); ctx.arc(x, c.y, 1.2, 0, Math.PI * 2); ctx.fill();
      }
    });
  }

  // ============================================================ araclar
  function teker(x, y, r) {
    const aci = oyun.yol / r;
    ctx.fillStyle = '#18171d';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a7afba';
    ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b7380';
    ctx.lineWidth = Math.max(1.5, r * 0.15);
    ctx.beginPath();
    for (let k = 0; k < 5; k++) {
      const a = aci + k * Math.PI * 0.4;
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55);
    }
    ctx.stroke();
    ctx.fillStyle = '#e8ecf1';
    ctx.beginPath(); ctx.arc(x, y, r * 0.18, 0, Math.PI * 2); ctx.fill();
  }

  function cam(x1, y1, x2, y2, x3, y3, x4, y4) {
    const g = ctx.createLinearGradient(0, Math.min(y2, y3), 0, Math.max(y1, y4));
    g.addColorStop(0, '#cdeaff'); g.addColorStop(1, '#5a86b8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4); ctx.closePath(); ctx.fill();
    // yansima seridi
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.beginPath();
    const mx = (x1 + x4) / 2;
    ctx.moveTo(mx - 4, Math.max(y1, y4)); ctx.lineTo(mx + 4, Math.max(y1, y4)); ctx.lineTo(mx + 14, Math.min(y2, y3)); ctx.lineTo(mx + 6, Math.min(y2, y3));
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function far(x, y) {
    // sicak far isigi (gun batimi: farlar acik)
    const g = ctx.createLinearGradient(x, 0, x + 30, 0);
    g.addColorStop(0, 'rgba(255,240,180,.45)'); g.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x, y - 2); ctx.lineTo(x + 30, y - 9); ctx.lineTo(x + 30, y + 9); ctx.lineTo(x, y + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff7c9';
    ctx.beginPath(); ctx.ellipse(x - 1, y, 3, 4, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Binek araba, 100 genislik, (0,0) sol alt (tekerlek tabani), saga bakar
  function sedanCiz(renk, acik, koyu) {
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(50, 1, 52, 5, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(0, -58, 0, -10);
    g.addColorStop(0, acik); g.addColorStop(0.45, renk); g.addColorStop(1, koyu);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.lineTo(2, -30);
    ctx.quadraticCurveTo(3, -38, 14, -39);
    ctx.lineTo(24, -40);
    ctx.lineTo(34, -55);
    ctx.quadraticCurveTo(37, -58, 41, -58);
    ctx.lineTo(63, -58);
    ctx.quadraticCurveTo(68, -58, 71, -55);
    ctx.lineTo(81, -41);
    ctx.lineTo(92, -38);
    ctx.quadraticCurveTo(99, -36, 99, -28);
    ctx.lineTo(99, -12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // camlar
    cam(28, -40, 36, -53, 50, -53, 50, -40);
    cam(53, -40, 53, -53, 64, -53, 76, -40);
    // kapi cizgileri ve kollar
    ctx.strokeStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.moveTo(51.5, -40); ctx.lineTo(51.5, -16); ctx.moveTo(26, -40); ctx.lineTo(26, -18); ctx.moveTo(78, -40); ctx.lineTo(78, -18); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.fillRect(41, -34, 6, 2); ctx.fillRect(66, -34, 6, 2);
    // krom serit
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(6, -31, 88, 1.5);
    // tamponlar, stop, far
    ctx.fillStyle = '#2a2a33';
    yuvarlakDortgen(93, -21, 8, 7, 3); ctx.fill();
    yuvarlakDortgen(-1, -21, 8, 7, 3); ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.fillRect(1, -33, 4, 6);
    far(98, -30);
    // camurluk bosluklari ve tekerler
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath(); ctx.arc(24, -11, 14, Math.PI, 0); ctx.arc(77, -11, 14, Math.PI, 0); ctx.fill();
    teker(24, -11, 11);
    teker(77, -11, 11);
  }

  // Otobus, 150 genislik: uzun ve yuksek, pencere sirasi, renkli serit
  function otobusCiz(renk, acik, koyu, sallanma) {
    ctx.fillStyle = 'rgba(0,0,0,.28)';
    ctx.beginPath(); ctx.ellipse(75, 1, 78, 6, 0, 0, Math.PI * 2); ctx.fill();
    // govde: ust krem, alt oyuncu rengi
    ctx.fillStyle = '#fff4dc';
    yuvarlakDortgen(2, -86, 146, 74, 12); ctx.fill();
    ctx.save();
    yuvarlakDortgen(2, -86, 146, 74, 12); ctx.clip();
    const g = ctx.createLinearGradient(0, -44, 0, -12);
    g.addColorStop(0, renk); g.addColorStop(1, koyu);
    ctx.fillStyle = g;
    ctx.fillRect(0, -44, 150, 34);
    ctx.fillStyle = acik;
    ctx.fillRect(0, -47, 150, 4);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0,0,0,.3)';
    ctx.lineWidth = 1.2;
    yuvarlakDortgen(2, -86, 146, 74, 12); ctx.stroke();
    // pencere sirasi
    for (let i = 0; i < 5; i++) cam(10 + i * 23, -52, 10 + i * 23, -76, 30 + i * 23, -76, 30 + i * 23, -52);
    // on cam (sag)
    cam(127, -50, 127, -80, 140, -80, 147, -50);
    // kapi
    ctx.fillStyle = 'rgba(40,60,90,.75)';
    yuvarlakDortgen(112, -48, 12, 34, 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.moveTo(118, -46); ctx.lineTo(118, -16); ctx.stroke();
    // tabela
    ctx.fillStyle = '#c2185b';
    yuvarlakDortgen(36, -98, 78, 14, 5); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(10, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DÜĞÜN', 75, -90.5);
    // flama sirasi
    ctx.strokeStyle = 'rgba(80,40,60,.6)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(6, -84); ctx.quadraticCurveTo(75, -76 + sallanma, 144, -84); ctx.stroke();
    for (let i = 0; i < 9; i++) {
      const t = (i + 0.5) / 9;
      const x = 6 + 138 * t;
      const y = (1 - t) * (1 - t) * -84 + 2 * (1 - t) * t * (-76 + sallanma) + t * t * -84;
      ctx.fillStyle = FISEK_RENK[i % FISEK_RENK.length];
      ctx.beginPath(); ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 7); ctx.closePath(); ctx.fill();
    }
    // tampon, stop, far
    ctx.fillStyle = '#2a2a33';
    yuvarlakDortgen(143, -22, 8, 8, 3); ctx.fill();
    yuvarlakDortgen(-1, -22, 8, 8, 3); ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.fillRect(2, -40, 4, 10);
    far(148, -28);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath(); ctx.arc(32, -11, 15, Math.PI, 0); ctx.arc(118, -11, 15, Math.PI, 0); ctx.fill();
    teker(32, -11, 12);
    teker(118, -11, 12);
  }

  // Limuzin, 172 genislik: alcak, uzun, siyah, altin serit
  function limuzinCiz() {
    ctx.fillStyle = 'rgba(0,0,0,.3)';
    ctx.beginPath(); ctx.ellipse(86, 1, 90, 5, 0, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createLinearGradient(0, -52, 0, -10);
    g.addColorStop(0, '#5a5a66'); g.addColorStop(0.4, '#1d1d24'); g.addColorStop(1, '#0a0a0e');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(2, -12);
    ctx.lineTo(2, -28);
    ctx.quadraticCurveTo(3, -35, 14, -36);
    ctx.lineTo(30, -37);
    ctx.lineTo(40, -50);
    ctx.quadraticCurveTo(43, -52, 47, -52);
    ctx.lineTo(132, -52);
    ctx.quadraticCurveTo(137, -52, 140, -49);
    ctx.lineTo(151, -37);
    ctx.lineTo(164, -35);
    ctx.quadraticCurveTo(171, -33, 171, -26);
    ctx.lineTo(171, -12);
    ctx.closePath();
    ctx.fill();
    // koyu camlar
    const camlar = [[34, 47, 64], [67, 67, 96], [99, 99, 122], [125, 125, 146]];
    for (const [a, b, c] of camlar) {
      const cg = ctx.createLinearGradient(0, -49, 0, -37);
      cg.addColorStop(0, '#7a8aa8'); cg.addColorStop(1, '#1f2838');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.moveTo(a, -37); ctx.lineTo(a === 34 ? 44 : b, -49); ctx.lineTo(c === 146 ? 136 : c, -49); ctx.lineTo(c, -37);
      ctx.closePath(); ctx.fill();
    }
    // altin serit ve krom
    ctx.fillStyle = '#ffcf4a';
    ctx.fillRect(6, -29, 162, 3);
    ctx.fillStyle = 'rgba(255,255,255,.45)';
    ctx.fillRect(46, -51, 86, 1.5);
    // tavanda altin tac
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(80, -52); ctx.lineTo(80, -61); ctx.lineTo(85, -56); ctx.lineTo(90, -63);
    ctx.lineTo(95, -56); ctx.lineTo(100, -61); ctx.lineTo(100, -52);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#9a6a00'; ctx.lineWidth = 1; ctx.stroke();
    // tampon, stop, far
    ctx.fillStyle = '#c9ced6';
    yuvarlakDortgen(165, -20, 9, 6, 3); ctx.fill();
    yuvarlakDortgen(-2, -20, 9, 6, 3); ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.fillRect(1, -31, 4, 6);
    far(170, -29);
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.beginPath(); ctx.arc(30, -11, 14, Math.PI, 0); ctx.arc(144, -11, 14, Math.PI, 0); ctx.fill();
    teker(30, -11, 11);
    teker(144, -11, 11);
    // beyaz yanak lastik
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(30, -11, 8.5, 0, Math.PI * 2); ctx.moveTo(152.5, -11); ctx.arc(144, -11, 8.5, 0, Math.PI * 2); ctx.stroke();
  }

  function kurdele(x1, y1, x2, y2, renk = '#ff5fa2') {
    ctx.strokeStyle = renk;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2, Math.min(y1, y2) - 2, x2, y2); ctx.stroke();
    ctx.lineCap = 'butt';
  }

  function fiyonk(x, y, r, renk = '#ff5fa2') {
    ctx.fillStyle = renk;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - r * 1.6, y - r); ctx.lineTo(x - r * 1.6, y + r); ctx.closePath();
    ctx.moveTo(x, y); ctx.lineTo(x + r * 1.6, y - r); ctx.lineTo(x + r * 1.6, y + r); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }

  function balonlar(x, y, faz) {
    const renkler2 = ['#ff5fa2', '#ffd23f', '#7ef0ff'];
    for (let i = 0; i < 3; i++) {
      const bx = x - 10 + i * 9 + Math.sin(oyun.zaman * 2.5 + faz + i) * 2;
      const by = y - 22 - (i % 2) * 5;
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(bx, by + 6); ctx.stroke();
      ctx.fillStyle = renkler2[i];
      ctx.beginPath(); ctx.ellipse(bx, by, 5.5, 6.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.arc(bx - 2, by - 2.5, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }

  function bayrak(x, y) {
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 24); ctx.stroke();
    const dal = Math.sin(oyun.zaman * 9) * 1.5;
    ctx.fillStyle = '#e30a17';
    ctx.beginPath();
    ctx.moveTo(x, y - 24);
    ctx.quadraticCurveTo(x - 9, y - 26 + dal, x - 18, y - 24);
    ctx.lineTo(x - 18, y - 13);
    ctx.quadraticCurveTo(x - 9, y - 15 + dal, x, y - 13);
    ctx.closePath(); ctx.fill();
    // ay yildiz (bayrak arkaya dogru dalgalanir)
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x - 7, y - 18.5, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e30a17';
    ctx.beginPath(); ctx.arc(x - 6.1, y - 18.5, 2.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x - 11.5, y - 18.5, 1.1, 0, Math.PI * 2); ctx.fill();
  }

  function aracCiz(a) {
    const o = a.o;
    const sv = seviye(o.jeton);
    const s = yer.olcek;
    const hizTitre = 0.6 + (oyun.hiz - TABAN_HIZ) / 90;
    const zip = Math.abs(Math.sin(oyun.zaman * 9 + a.faz)) * hizTitre;
    ctx.save();
    if (a.ayriliyor) ctx.globalAlpha = sinirla((a.x + 260) / 160, 0, 1);
    ctx.translate(a.x, a.y);
    ctx.scale(s, s);
    // bagis parlamasi
    if (a.parla > 0) {
      const w = GENISLIK[sv];
      const pg = ctx.createRadialGradient(w / 2, -34, 10, w / 2, -34, w * 0.8);
      pg.addColorStop(0, `rgba(255,220,90,${0.75 * a.parla})`);
      pg.addColorStop(1, 'rgba(255,220,90,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(-w * 0.3, -34 - w * 0.8, w * 1.6, w * 1.6);
    }
    ctx.translate(0, -zip);
    if (sv === 3) limuzinCiz();
    else if (sv === 2) otobusCiz(o.renk, o.acik, o.koyu, Math.sin(oyun.zaman * 4 + a.faz) * 2);
    else sedanCiz(o.renk, o.acik, o.koyu);

    if (sv === 1) {
      // susllu araba: kaputtan tavana kurdele, kaputta fiyonk, arkada balonlar
      kurdele(96, -34, 66, -58);
      kurdele(4, -34, 36, -58, '#ffffff');
      fiyonk(90, -40, 5);
      balonlar(30, -56, a.faz);
    }
    if (o.bayrak) bayrak(sv === 2 ? 14 : sv === 3 ? 50 : 38, sv === 2 ? -86 : sv === 3 ? -52 : -58);
    ctx.restore();
  }

  // Gelin arabasi: beyaz, kurdeleli, kaputu cicekli, sagda en onde
  function gelinCiz() {
    const zip = Math.abs(Math.sin(oyun.zaman * 8)) * 0.8;
    ctx.save();
    ctx.translate(GELIN_X, Y_ON - zip);
    ctx.scale(GELIN_OLCEK, GELIN_OLCEK);
    sedanCiz('#f4f4f8', '#ffffff', '#c9cbd6');
    // kurdeleler: kaputtan tavana capraz
    kurdele(97, -33, 60, -58, '#ff5fa2');
    kurdele(6, -33, 40, -58, '#ff5fa2');
    // tavanda buyuk fiyonk
    fiyonk(52, -60, 7, '#ff5fa2');
    // kaputta cicek demeti
    const cicek = [['#ff4f7e', 86, -42], ['#ffffff', 91, -44], ['#ff9fcf', 81, -43], ['#ff4f7e', 95, -40], ['#ffd23f', 88, -46], ['#ffffff', 84, -47]];
    ctx.fillStyle = '#3d8b3d';
    ctx.beginPath(); ctx.ellipse(88, -40, 12, 4, 0, 0, Math.PI * 2); ctx.fill();
    for (const [r, x, y] of cicek) {
      ctx.fillStyle = r;
      ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    // kapida kalp
    ctx.fillStyle = '#ff5fa2';
    kalpYolu(64, -27, 5);
    ctx.fill();
    ctx.restore();
  }

  function kalpYolu(x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * 0.9);
    ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.5, x, y - r * 0.5);
    ctx.bezierCurveTo(x + r * 0.7, y - r * 1.5, x + r * 1.6, y - r * 0.2, x, y + r * 0.9);
    ctx.closePath();
  }

  function ciftPlaketCiz() {
    const ad = oyun.cift || 'Gelin & Damat';
    const cx = GELIN_X + 62, cy = 646;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    sigacakFont(ad, 124, 17, 9, 900);
    const w = Math.min(142, ctx.measureText(ad).width + 22);
    const g = ctx.createLinearGradient(0, cy - 15, 0, cy + 15);
    g.addColorStop(0, '#ff8cc0'); g.addColorStop(1, '#d81b72');
    ctx.fillStyle = g;
    yuvarlakDortgen(cx - w / 2, cy - 15, w, 30, 15); ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
    // kucuk kalpler
    ctx.fillStyle = '#ffffff';
    kalpYolu(cx - w / 2 + 2, cy - 14, 4); ctx.fill();
    kalpYolu(cx + w / 2 - 2, cy - 14, 4); ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(120,0,50,.55)';
    ctx.strokeText(sigdir(ad, 124), cx, cy + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sigdir(ad, 124), cx, cy + 1);
    // plaketten arabaya ince ip
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx, cy + 15); ctx.lineTo(cx, Y_ON - 74); ctx.stroke();
    ctx.restore();
  }

  function etiketCiz(a, lider) {
    const s = yer.olcek;
    const merkez = a.x + (GENISLIK[seviye(a.o.jeton)] * s) / 2;
    const ust = a.serit === 1;
    const y = ust ? ETIKET_ARKA + (a.y - Y_ARKA) : ETIKET_ON + (a.y - Y_ON);
    ctx.save();
    if (a.ayriliyor) ctx.globalAlpha = sinirla((a.x + 260) / 160, 0, 1);
    ctx.font = font(lider ? 14 : a.slot < 90 ? 12 : 13, 800);
    const maxW = sinirla(a.slot - 6, 50, 170);
    const ikon = lider ? '👑 ' : '';
    let metin = ikon + sigdir(a.o.ad, maxW - 14 - (lider ? ctx.measureText(ikon).width : 0));
    let w = Math.min(maxW, ctx.measureText(metin).width + 14);
    let x = sinirla(merkez, w / 2 + 4, W - w / 2 - 4);
    if (lider && oyun.sira[0] === a.o.id) {
      // lider gelinin hemen arkasinda: sagi bos, etiket saga dogru genisleyebilir
      const genis = 160;
      metin = ikon + sigdir(a.o.ad, genis - 14 - ctx.measureText(ikon).width);
      w = Math.min(genis, ctx.measureText(metin).width + 14);
      x = Math.min(Math.max(x, a.x + w / 2), W - 8 - w / 2);
    }
    if (ust) {
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(merkez, y + 11); ctx.lineTo(merkez, a.y - 60 * s); ctx.stroke();
    }
    if (lider) {
      const g = ctx.createLinearGradient(0, y - 11, 0, y + 11);
      g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a900');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(20,10,30,.78)';
    }
    yuvarlakDortgen(x - w / 2, y - 11, w, 22, 11); ctx.fill();
    ctx.strokeStyle = lider ? '#fff4c0' : a.o.renk;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = lider ? '#3a2600' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(metin, x, y + 1);
    ctx.restore();
  }

  function kornaCiz(a) {
    if (a.korna <= 0 || a.ayriliyor) return;
    const s = yer.olcek;
    const w0 = GENISLIK[seviye(a.o.jeton)] * s;
    const cx = a.x + w0 * 0.7;
    const tepe = a.y - (seviye(a.o.jeton) === 2 ? 96 : 60) * s;
    const giris = Math.min(1, (1 - a.korna) * 8 + 0.3);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a.korna * 4);
    ctx.translate(cx, tepe - 18);
    ctx.scale(giris, giris);
    ctx.font = font(14, 900);
    const w = ctx.measureText(a.kornaMetin).width + 16;
    ctx.fillStyle = '#ffffff';
    yuvarlakDortgen(-w / 2, -13, w, 24, 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(4, 10); ctx.lineTo(-4, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff5fa2';
    ctx.lineWidth = 2;
    yuvarlakDortgen(-w / 2, -13, w, 24, 12); ctx.stroke();
    ctx.fillStyle = '#d81b72';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(a.kornaMetin, 0, 0);
    ctx.restore();
  }

  function konvoyCiz() {
    const liste = Array.from(oyun.araclar.values()).sort((a, b) => a.y - b.y);
    let gelinCizildi = false;
    for (const a of liste) {
      if (!gelinCizildi && a.y > (Y_ARKA + Y_ON) / 2) { gelinCiz(); gelinCizildi = true; }
      aracCiz(a);
    }
    if (!gelinCizildi) gelinCiz();

    // "+N arac daha" rozeti konvoyun sonunda
    if (yer.rozet) {
      const r = yer.rozet;
      ctx.save();
      ctx.font = font(12, 800);
      const uzun = `+${sayi(r.n)} araç daha`;
      const m = sigdir(ctx.measureText(uzun).width <= r.w - 16 ? uzun : `+${sayi(r.n)} araç`, Math.max(60, r.w - 12));
      const w = ctx.measureText(m).width + 16;
      ctx.fillStyle = 'rgba(216,27,114,.9)';
      yuvarlakDortgen(r.x - w / 2, r.y - 40, w, 26, 13); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m, r.x, r.y - 26);
      ctx.restore();
    }

    if (!gorunenler().length) {
      ctx.save();
      ctx.font = font(17, 800);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const m = 'Yorum yaz, arabanla konvoya katıl! 🚗';
      const w = ctx.measureText(m).width + 30;
      const nabiz = 1 + Math.sin(oyun.zaman * 3) * 0.03;
      ctx.translate(290, Y_ARKA - 34);
      ctx.scale(nabiz, nabiz);
      ctx.fillStyle = 'rgba(20,10,30,.8)';
      yuvarlakDortgen(-w / 2, -20, w, 40, 20); ctx.fill();
      ctx.strokeStyle = '#ff8cc0';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(m, 0, 1);
      ctx.restore();
    }

    ciftPlaketCiz();
    // etiketler: once digerleri, lider en son (en ustte kalsin)
    const lider = comertler()[0];
    let liderArac = null;
    for (const a of liste) {
      if (lider && a.o.id === lider.id && !a.ayriliyor) { liderArac = a; continue; }
      etiketCiz(a, false);
    }
    if (liderArac) etiketCiz(liderArac, true);
    for (const a of liste) kornaCiz(a);
  }

  // ============================================================ ust bilgi
  function kutu(x, y, w, h, dolgu = 'rgba(42,12,52,.8)', kenar = 'rgba(255,255,255,.2)') {
    ctx.fillStyle = dolgu;
    yuvarlakDortgen(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = kenar;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function baslikCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(40, 900);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#5a0f3a';
    ctx.strokeText('DÜĞÜN KONVOYU', W / 2, 34);
    const g = ctx.createLinearGradient(0, 14, 0, 56);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffc2df');
    ctx.fillStyle = g;
    ctx.fillText('DÜĞÜN KONVOYU', W / 2, 34);
    // yanlarda kalpler
    const atis = 1 + Math.max(0, Math.sin(oyun.zaman * 4)) * 0.12;
    for (const yon of [-1, 1]) {
      ctx.save();
      ctx.translate(W / 2 + yon * 190, 34);
      ctx.scale(atis, atis);
      ctx.fillStyle = '#ff5fa2';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      kalpYolu(0, 0, 10); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function hedefCiz() {
    const x = 12, y = 62, w = 696, h = 66;
    kutu(x, y, w, h);
    const alt = oyun.taban * (oyun.hedefSeviye - 1);
    const oran = sinirla((oyun.toplam - alt) / oyun.taban, 0, 1);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(15, 900);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText(oyun.hedefSeviye > 1 ? `TAKILAN ALTIN · ${oyun.hedefSeviye}. HEDEF` : 'TAKILAN ALTIN', x + 16, y + 19);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = font(15, 800);
    ctx.fillText(`${sayi(oyun.toplam)} / ${sayi(hedef())} gram  ·  %${Math.floor(oran * 100)}`, x + w - 16, y + 19);
    const bx = x + 16, by = y + 36, bw = w - 32, bh = 18;
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    yuvarlakDortgen(bx, by, bw, bh, 9); ctx.fill();
    if (oran > 0) {
      const bg = ctx.createLinearGradient(0, by, 0, by + bh);
      bg.addColorStop(0, '#fff1a6'); bg.addColorStop(0.5, '#ffc53d'); bg.addColorStop(1, '#e09a00');
      ctx.fillStyle = bg;
      const dw = Math.max(bh, bw * oran);
      yuvarlakDortgen(bx, by, dw, bh, 9); ctx.fill();
      ctx.save();
      yuvarlakDortgen(bx, by, dw, bh, 9); ctx.clip();
      const px = bx + ((oyun.zaman * 170) % (bw + 80)) - 40;
      const pg = ctx.createLinearGradient(px - 30, 0, px + 30, 0);
      pg.addColorStop(0, 'rgba(255,255,255,0)'); pg.addColorStop(0.5, 'rgba(255,255,255,.6)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - 30, by, 60, bh);
      ctx.restore();
    }
    // bar ucunda altin para
    const ux = bx + Math.max(bh, bw * oran) - 2;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#9a6a00';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(sinirla(ux, bx + 12, bx + bw - 12), by + bh / 2, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#9a6a00';
    ctx.font = font(11, 900);
    ctx.textAlign = 'center';
    ctx.fillText('gr', sinirla(ux, bx + 12, bx + bw - 12), by + bh / 2 + 1);
    ctx.restore();
  }

  function istatistikCiz() {
    const kutular = [
      ['HIZ', `${Math.round(oyun.hiz)} km/s`, '#7ef0ff'],
      ['KONVOY', `${sayi(gorunenler().length + bekleyenSayisi())} araç`, '#ff9fcf'],
      ['ALTIN TAKAN', `${comertler().length} kişi`, '#ffd23f'],
    ];
    kutular.forEach(([baslik, deger, renk], i) => {
      const x = 12 + i * 236, y = 136, w = 224, h = 52;
      kutu(x, y, w, h);
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = font(13, 800);
      ctx.fillStyle = renk;
      ctx.fillText(baslik, x + 14, y + 17);
      ctx.font = font(20, 900);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(deger, w - 28), x + 14, y + 37);
      if (i === 0) {
        // kucuk hiz gostergesi
        const cx = x + w - 34, cy = y + 34;
        ctx.strokeStyle = 'rgba(255,255,255,.25)';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(cx, cy, 18, Math.PI, 0); ctx.stroke();
        const oran = sinirla((oyun.hiz - 40) / (MAX_HIZ - 40), 0, 1);
        ctx.strokeStyle = oran > 0.5 ? '#ff5fa2' : '#7ef0ff';
        ctx.beginPath(); ctx.arc(cx, cy, 18, Math.PI, Math.PI + Math.PI * oran); ctx.stroke();
        const ib = Math.PI + Math.PI * oran;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ib) * 14, cy + Math.sin(ib) * 14); ctx.stroke();
      }
      ctx.restore();
    });

    // kisa kurallar seridi
    ctx.save();
    ctx.font = font(13, 700);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const m = '💬 Yorum: katıl / korna  ·  ❤ Beğeni: hız  ·  🎁 Hediye: altın tak';
    const w = Math.min(696, ctx.measureText(m).width + 24);
    ctx.fillStyle = 'rgba(20,10,34,.55)';
    yuvarlakDortgen(W / 2 - w / 2, 198, w, 24, 12); ctx.fill();
    ctx.fillStyle = '#ffe3f0';
    ctx.fillText(sigdir(m, 680), W / 2, 210.5);
    ctx.restore();
  }

  // ============================================================ alt listeler
  function listelerCiz() {
    const y = 842, h = 178;
    // son takilar
    let x = 12, w = 342;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = font(14, 900);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('SON TAKILAR', x + 14, y + 20);
    if (!oyun.sonTakilar.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 600);
      ctx.fillText('İlk altını sen tak! 💍', x + 14, y + 56);
    }
    oyun.sonTakilar.forEach((s, i) => {
      const yy = y + 54 + i * 32;
      const yeni = Math.max(0, 1 - s.t / 0.6);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      yuvarlakDortgen(x + 8, yy - 13, w - 16, 26, 8); ctx.fill();
      if (yeni > 0) {
        ctx.globalAlpha = yeni * 0.6;
        ctx.fillStyle = '#ffd23f';
        yuvarlakDortgen(x + 8, yy - 13, w - 16, 26, 8); ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = s.renk;
      ctx.beginPath(); ctx.arc(x + 22, yy, 5, 0, Math.PI * 2); ctx.fill();
      const sag = `${sayi(s.gram)} gr`;
      ctx.font = font(14, 900);
      const sagW = ctx.measureText(sag).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe680';
      ctx.fillText(sag, x + w - 16, yy);
      const hd = `${s.hediye}${s.adet > 1 ? ' x' + s.adet : ''}`;
      ctx.font = font(12, 600);
      const hdMet = sigdir(hd, 96);
      const hdW = ctx.measureText(hdMet).width;
      ctx.fillStyle = '#ffc2df';
      ctx.fillText(hdMet, x + w - 24 - sagW, yy);
      ctx.textAlign = 'left';
      ctx.font = font(14, 800);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(s.ad, w - 66 - sagW - hdW), x + 34, yy);
    });
    ctx.restore();

    // altin takanlar
    x = 366; w = 342;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = font(14, 900);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('ALTIN TAKANLAR', x + 14, y + 20);
    const liste = comertler().slice(0, 5);
    if (!liste.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 600);
      ctx.fillText('Henüz altın takan yok', x + 14, y + 56);
    }
    const MADALYA = ['#ffd23f', '#d9e2ea', '#e0995a', '#c9a7d8', '#c9a7d8'];
    liste.forEach((o, i) => {
      const yy = y + 50 + i * 26;
      if (i === 0) {
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        yuvarlakDortgen(x + 8, yy - 12, w - 16, 24, 8); ctx.fill();
      }
      ctx.fillStyle = MADALYA[i];
      ctx.beginPath(); ctx.arc(x + 24, yy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1830';
      ctx.font = font(12, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 24, yy + 1);
      ctx.font = font(13, 700);
      ctx.fillText(SEVIYE_IKON[seviye(o.jeton)], x + 46, yy + 1);
      const j = `${sayi(o.jeton)} gr`;
      ctx.font = font(14, 900);
      const jw = ctx.measureText(j).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#f2e6ee';
      ctx.fillText(j, x + w - 16, yy);
      ctx.textAlign = 'left';
      ctx.font = font(14, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(o.ad, w - 64 - jw - 24), x + 60, yy);
    });
    ctx.restore();
  }

  // ============================================================ parcaciklar
  function parcaciklarCiz() {
    ctx.save();
    for (const f of parca.flas) {
      if (f.t < 0) continue;
      const a = 1 - f.t / f.omur;
      const r = 10 + f.t * 120;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r);
      g.addColorStop(0, `rgba(255,255,255,${0.8 * a})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
    }
    for (const p of parca.fisek) {
      if (p.t < 0) continue;
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.omur);
      ctx.fillStyle = p.renk;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    ctx.restore();
  }

  function onParcacikCiz() {
    ctx.save();
    // gelinden yukselen kalpler
    for (const k of parca.kalp) {
      ctx.globalAlpha = Math.max(0, Math.min(1, k.t * 4, (k.omur - k.t) * 2)) * 0.9;
      ctx.fillStyle = '#ff5fa2';
      kalpYolu(k.x, k.y, k.r); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // "+N gr" yazilari gelin arabasinin ustunde
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (const g of parca.gram) {
      ctx.globalAlpha = Math.max(0, Math.min(1, g.t * 8, (g.omur - g.t) * 2.5));
      const y = 600 - Math.min(g.t, 0.6) * 50;
      ctx.save();
      ctx.translate(GELIN_X + 64, y);
      const s = 1 + g.vurgu * 0.25;
      ctx.scale(s, s);
      const m = `+${sayi(g.gram)} gr`;
      sigacakFont(m, 138, 30, 16, 900);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#7a4a00';
      ctx.strokeText(m, 0, 0);
      ctx.fillStyle = '#ffe14d';
      ctx.fillText(m, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    // altin yagmuru
    for (const c of parca.altin) {
      const sx = Math.abs(Math.cos(c.a));
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = '#a77400';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(c.x, c.y, Math.max(1.5, c.r * sx), c.r, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (sx > 0.5) {
        ctx.fillStyle = 'rgba(255,255,255,.6)';
        ctx.beginPath(); ctx.arc(c.x - c.r * 0.3 * sx, c.y - c.r * 0.3, c.r * 0.25, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  // ============================================================ ciz
  function ciz() {
    arkaPlanCiz();
    parcaciklarCiz();
    konvoyCiz();
    onPlanCiz();
    baslikCiz();
    hedefCiz();
    istatistikCiz();
    listelerCiz();
    onParcacikCiz();
  }

  // ============================================================ panel ve demo
  const DEMO_ADLAR = [
    'gelin_ayse', 'damat_mehmet', 'Zeynep', 'halay_basi', 'Kerem', 'Elif_k', 'davulcu_ali',
    'Selin✨', 'Burak', 'sağdıç_emre', 'Ece', 'zurna_usta', 'Cem', 'Defne', 'nedime_irem',
    'Oğuz', 'kına_gecesi', 'Hakan', 'Pınar', 'efe_57', 'Ahmet Kaptan Usta Reis', 'tosun',
    'MehmetBey', 'yakamoz', 'Gülşen', 'reis34', 'Merve💍', 'karadeniz61', 'Ayşe🌸', 'Can',
  ];
  const DEMO_YORUM = ['korna', 'dıt dıt', 'maşallah', 'allah mesut etsin', 'gelin çok güzel', 'selam', 'bip bip', 'Allah bir yastıkta kocatsın'];
  const HEDIYELER = [['Gül', 1], ['TikTok', 1], ['Kalp', 5], ['Parfüm', 20], ['Donut', 30], ['Şapka', 99], ['Aslan', 1000]];

  function demoAdim(k) {
    const r = Math.random();
    if (r < 0.36) return { tip: 'yorum', ...k, metin: sec(DEMO_YORUM) };
    if (r < 0.68) return { tip: 'begeni', ...k, adet: rndInt(2, 15) };
    if (r < 0.87) return { tip: 'hediye', ...k, jeton: 1, adet: rndInt(1, 5), metin: sec(['Gül', 'TikTok']) };
    if (r < 0.955) { const h = sec(HEDIYELER.slice(2, 5)); return { tip: 'hediye', ...k, jeton: h[1], adet: 1, metin: h[0] }; }
    if (r < 0.965) return { tip: 'hediye', ...k, jeton: 99, adet: rndInt(1, 2), metin: 'Şapka' };
    if (r < 0.9665) return { tip: 'hediye', ...k, jeton: 1000, adet: 1, metin: 'Aslan' };
    return { tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...k };
  }

  function panel(ui) {
    const k = ui.kutu('Düğün ayarları');
    const hedefG = ui.girdi('Takı hedefi (gram)', { type: 'number', min: '10', max: '10000000', step: '10' });
    const ciftG = ui.girdi('Çiftin adları', { maxlength: '40', placeholder: 'Gelin & Damat' });
    hedefG.girdi.value = String(oyun.taban);
    ciftG.girdi.value = oyun.cift;
    const uygula = () => {
      const h = Math.floor(Number(hedefG.girdi.value));
      if (Number.isFinite(h) && h >= 10) {
        oyun.taban = Math.min(10000000, h);
        oyun.hedefSeviye = Math.floor(oyun.toplam / oyun.taban) + 1;
      }
      oyun.cift = metinTemizle(ciftG.girdi.value, 30);
      hedefG.girdi.value = String(oyun.taban);
      ciftG.girdi.value = oyun.cift;
      kaydet();
    };
    k.append(hedefG.kap, ciftG.kap, ui.satir(ui.buton('Kaydet', uygula)));

    const d = ui.kutu('Deneme: korna');
    d.append(
      ui.etiket('Paneldeki izleyici konvoya katılır ya da korna çalar.'),
      ui.satir(
        ui.buton('Korna (yorum)', () => ui.olay({ tip: 'yorum', ...ui.sahteKisi(), metin: 'korna' })),
        ui.buton('Korna konseri', () => { for (let i = 0; i < 6; i++) ui.olay({ tip: 'yorum', id: 'demo_' + i, ad: DEMO_ADLAR[i], metin: 'dıt dıt' }); }, 'mavi')));
  }

  function bilgi() {
    return [
      ['Konvoyda', `${gorunenler().length} araç${bekleyenSayisi() ? ` (+${bekleyenSayisi()} sırada)` : ''}`],
      ['Takılan altın', `${sayi(oyun.toplam)} gram`],
      ['Hedef', `${sayi(hedef())} gram`],
      ['Hız', `${Math.round(oyun.hiz)} km/s`],
      ['Altın takan', `${comertler().length} kişi`],
    ];
  }

  // ============================================================ basla
  yukle();
  Canli.ayar.pankartY = 930;
  Canli.ayar.bildirimY = 246;
  Canli.baslat({
    id: 'dugun-konvoyu',
    ad: 'Düğün Konvoyu',
    arkaRenk: '#2c1654',
    olay,
    guncelle,
    ciz,
    sifirla,
    sifirlaSorusu: 'Konvoy, takılan altınlar ve tüm oyuncular sıfırlansın mı? (Hedef ve çift adı kalır)',
    bilgi,
    panel,
    demoAdim,
    demoAdlari: DEMO_ADLAR,
    demoAralik: [350, 1300],
    testYorumu: (i) => (i % 3 === 0 ? 'maşallah' : 'selam'),
    kaydet: () => { if (oyun.kayitGerek) kaydet(); },
    testDurum: () => ({
      gorunen: gorunenler().length, bekleyen: bekleyenSayisi(), toplam: oyun.toplam, hedef: hedef(),
      hiz: Math.round(oyun.hiz), olcek: yer.olcek, sira: gorunenler().map((a) => [a.o.ad, a.o.jeton, SEVIYE_AD[seviye(a.o.jeton)]]),
    }),
    testAyar: (a) => {
      if (a.cift != null) oyun.cift = metinTemizle(a.cift, 30);
      if (a.taban != null) { oyun.taban = Math.max(10, Math.floor(a.taban)); oyun.hedefSeviye = Math.floor(oyun.toplam / oyun.taban) + 1; }
      if (a.hiz != null) oyun.hiz = a.hiz;
      if (a.sirala) siraGuncelle();
    },
  });
})();
