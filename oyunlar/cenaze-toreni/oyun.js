/*
 * Cenaze Toreni - mizahi "veda" toreni (canvas, kutuphanesiz)
 * Istek dosyasi: OYUN.md (bu klasorde)
 *
 * Bekarligin, eski telefonun, yayincinin sansinin... cenazesi. Yorum yazan torene
 * katilir, en comert 6 kisi tabutu omuzlar, begeniler agit yaktirir, hediyeler
 * cicek ve celenk getirir. Ton tamamen sakadir: gercek olum, korku, din sembolu yok.
 *
 * Sanal sahne 720x1280. y > Canli.ALT_SINIR (1024) bolgesine sadece dekor cizilir.
 * Guvenlik: izleyici adlari yalnizca ctx.fillText ile yazilir.
 */
(() => {
  'use strict';

  const {
    W, H, ALT_SINIR, ctx, rnd, rndInt, sec, sinirla, simdi, sayi, font, karma,
    yuvarlakDortgen, sigdir, sigacakFont, metinTemizle, adTemizle, efekt, depo, ayar,
  } = Canli;

  // ============================================================ sabitler
  const KAYIT = 'cenaze-toreni.v1';
  const AKTIF_SURE = 4 * 60 * 1000;   // 4 dk sessiz kalan sahneden iner
  const SAHNE_ARALIK = 5;             // tasiyici sirasi en fazla 5 sn'de bir guncellenir
  const MAX_TASIYICI = 6;
  const MAX_KALABALIK = 10;
  const MAX_CELENK = 8;
  const VARSAYILAN_KIMIN = 'YAYINCININ ŞANSININ';
  const VARSAYILAN_HEDEF = 1000;

  const KALABALIK_AYAK = 540;         // yas tutan kalabaligin ayak cizgisi
  const ON_AYAK = 742;                // on sira tasiyicilar
  const ARKA_AYAK = 720;              // arka sira tasiyicilar
  const TABUT_ALT = 662;              // tabutun omuza oturan alt kenari
  const TABUT_SEHPA_ALT = 698;        // kimse yokken sehpada
  const TABUT_X = 360;
  const TABUT_YARIM = 168;

  // Tasiyici yerleri: 0 = on orta (bas yas tutan), sonra on sol/sag, arka sira
  const TASIYICI_YER = [
    { x: 360, ayak: ON_AYAK, on: true },
    { x: 255, ayak: ON_AYAK, on: true },
    { x: 465, ayak: ON_AYAK, on: true },
    { x: 360, ayak: ARKA_AYAK, on: false },
    { x: 212, ayak: ARKA_AYAK, on: false },
    { x: 508, ayak: ARKA_AYAK, on: false },
  ];
  // Celenk yerleri: once on sira, sonra arka sira (iki yanda ikiser sutun)
  const CELENK_YER = [
    [52, 702], [668, 702], [138, 702], [582, 702],
    [52, 602], [668, 602], [138, 602], [582, 602],
  ];
  const KALABALIK_ARALIK = 69;
  const kalabalikX = (slot) => 50 + slot * KALABALIK_ARALIK;

  const HAZIR_KIMIN = [
    'YAYINCININ ŞANSININ', 'BEKARLIĞIN', 'ESKİ TELEFONUN', 'DİYETİN',
    'PAZARTESİ MOTİVASYONUNUN', 'MAAŞIN', 'WİFİ ŞİFRESİNİN', 'UYKU DÜZENİNİN',
  ];
  const OZEL_SAKA = {
    'BEKARLIĞIN': 'Elveda bekarlık, seni hiç unutmayacağız',
    'ESKİ TELEFONUN': "Pil %1'di, dayanamadı",
    'YAYINCININ ŞANSININ': 'Son görülme: dünkü yayın',
    'DİYETİN': 'Bir dilim pastaya yenik düştü',
    'PAZARTESİ MOTİVASYONUNUN': 'Pazar akşamı aramızdan ayrıldı',
    'MAAŞIN': 'Ayın 3\'ünü göremedi',
    'WİFİ ŞİFRESİNİN': 'Kimse onu hatırlamadı',
    'UYKU DÜZENİNİN': 'Saat 04:00\'te bizi terk etti',
  };
  const GENEL_SAKA = ['Çok gençti...', 'Yerini kimse dolduramaz', "Saygı için F'ye bas", 'Hepimizi ağlattı (gülmekten)'];
  const BALONLAR = ['hıçk!', 'çok gençti...', 'neden?!', 'yapma be...', 'elveda dostum', 'sniff...'];

  // ============================================================ durum
  const oyun = {
    zaman: 0,
    kimin: VARSAYILAN_KIMIN,
    taban: VARSAYILAN_HEDEF,  // panelden girilen hedef adimi
    hedef: VARSAYILAN_HEDEF,  // mevcut hedef (dolunca taban kadar buyur)
    seviye: 1,
    toplam: 0,
    fSayaci: 0,
    fVurgu: 0,
    agit: 0,                  // 0..100
    agitDoruk: false,
    oyuncular: new Map(),     // id -> kisi
    katilmaSayac: 0,
    tasiyicilar: [],          // kisi dizisi (index = TASIYICI_YER)
    kalabalik: [],            // { o, slot }
    fazla: 0,
    sahneT: 99,
    sahneKirli: true,
    liderId: null,
    liderPankartT: -99,
    celenkler: [],            // { id, ad, jeton, slot, t, buyuk }
    sonHediyeler: [],         // { ad, hediye, adet, jeton, t }
    tabutCicek: [],           // { x, renk, r, a }
    tabutY: TABUT_SEHPA_ALT,
    tabutAltin: 0,
    dans: 0,
    faz: 0,
    sakaIdx: 0,
    sakaT: 0,
    kayitGerek: false,
    sonKayit: 0,
  };

  const par = {
    ucanCicek: [],   // { x0, y0, x1, t, sure, renk }
    damla: [],       // gozyasi yagmuru
    fisek: [],       // havai fisek parcaciklari
    fisekSira: [],   // { gecikme }
    yazilar: [],     // +N toplu yazilar { id, jeton, t, omur, vurgu }
  };

  // ============================================================ yardimcilar
  function sade(s) {
    return String(s || '').toLocaleLowerCase('tr').replace(/ı/g, 'i')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '');
  }
  const AGLAMA = /(^|[^a-z])rip([^a-z]|$)|elveda|bas(in|iniz)\s*sag\s*ol|agl|hick|cok gencti|neden/;
  const F_DESEN = /^[f]+[\sf!.]*$/;

  // "Zeynep" -> "'ten", "Ali" -> "'den"; Turkce harfle bitmiyorsa null
  function ayrilmaEki(ad) {
    const k = Array.from(String(ad).toLocaleLowerCase('tr'));
    const son = k[k.length - 1];
    if (!son || !/[a-zçğıöşü]/.test(son)) return null;
    let unlu = null;
    for (let i = k.length - 1; i >= 0; i--) if ('aeıioöuü'.includes(k[i])) { unlu = k[i]; break; }
    if (!unlu) return null;
    const a = 'aıou'.includes(unlu) ? 'a' : 'e';
    const d = 'fstkçşhp'.includes(son) ? 't' : 'd';
    return `'${d}${a}n`;
  }

  function cizgiliKutu(x, y, w, h, dolgu = 'rgba(28,10,48,.78)', kenar = 'rgba(255,220,180,.28)') {
    ctx.fillStyle = dolgu;
    yuvarlakDortgen(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = kenar;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // ============================================================ kisiler
  function kisi(id, ad) {
    let o = oyun.oyuncular.get(id);
    if (!o) {
      o = { id, ad, jeton: 0, son: 0, katilma: ++oyun.katilmaSayac, balon: '', balonT: 0, aglaT: 0, gx: null, gy: null };
      oyun.oyuncular.set(id, o);
      oyun.sahneKirli = true;
    } else if (ad !== 'misafir') {
      o.ad = ad;
    }
    if (o.son < simdi() - AKTIF_SURE) oyun.sahneKirli = true;
    o.son = simdi();
    return o;
  }

  const aktifler = () => {
    const sinir = simdi() - AKTIF_SURE;
    return Array.from(oyun.oyuncular.values()).filter((o) => o.son > sinir);
  };
  const siralama = () => Array.from(oyun.oyuncular.values()).filter((o) => o.jeton > 0)
    .sort((a, b) => b.jeton - a.jeton || a.katilma - b.katilma);

  // Tasiyicilar ve kalabalik; en fazla 5 sn'de bir (ya da bos yer varken hemen)
  // tam: siralamayi bastan kur (5 sn'de bir); degilse mevcut tasiyicilar yerinde kalir,
  // sadece bos yerler doldurulur (kimse gereksiz yere yer degistirmesin)
  function sahneGuncelle(tam) {
    if (tam) oyun.sahneT = 0;
    oyun.sahneKirli = false;
    const akt = aktifler();
    const aktSet = new Set(akt);
    const sirali = akt.slice().sort((a, b) => b.jeton - a.jeton || a.katilma - b.katilma);
    let tas;
    if (tam) {
      tas = sirali.slice(0, MAX_TASIYICI);
    } else {
      tas = oyun.tasiyicilar.filter((o) => aktSet.has(o));
      for (const o of sirali) {
        if (tas.length >= MAX_TASIYICI) break;
        if (!tas.includes(o)) tas.push(o);
      }
    }
    const tasSet = new Set(tas.map((o) => o.id));
    oyun.tasiyicilar = tas;

    const digerleri = akt.filter((o) => !tasSet.has(o.id)).sort((a, b) => b.son - a.son).slice(0, MAX_KALABALIK);
    const yeniSet = new Set(digerleri.map((o) => o.id));
    // eski yerini koru, yenileri bos yerlere koy
    const kalan = oyun.kalabalik.filter((k) => yeniSet.has(k.o.id));
    const dolu = new Set(kalan.map((k) => k.slot));
    const varOlan = new Set(kalan.map((k) => k.o.id));
    // ortadan disa dogru doldur
    const sira = [4, 5, 3, 6, 2, 7, 1, 8, 0, 9];
    for (const o of digerleri) {
      if (varOlan.has(o.id)) continue;
      const slot = sira.find((s) => !dolu.has(s));
      if (slot === undefined) break;
      dolu.add(slot);
      kalan.push({ o, slot });
    }
    oyun.kalabalik = kalan;
    oyun.fazla = Math.max(0, akt.length - tas.length - kalan.length);
  }

  function hedefKonum(o) {
    const ti = oyun.tasiyicilar.indexOf(o);
    if (ti >= 0) return [TASIYICI_YER[ti].x, TASIYICI_YER[ti].ayak];
    const k = oyun.kalabalik.find((q) => q.o === o);
    if (k) return [kalabalikX(k.slot), KALABALIK_AYAK];
    return null;
  }

  // ============================================================ kayit
  function kaydet() {
    const oyuncular = siralama().slice(0, 400).map((o) => ({ id: o.id, ad: o.ad, jeton: o.jeton }));
    depo.yaz(KAYIT, {
      surum: 1, kimin: oyun.kimin, taban: oyun.taban, hedef: oyun.hedef, seviye: oyun.seviye,
      toplam: oyun.toplam, f: oyun.fSayaci, oyuncular,
      celenkler: oyun.celenkler.map((c) => ({ id: c.id, ad: c.ad, jeton: c.jeton, slot: c.slot })),
      sonHediyeler: oyun.sonHediyeler.map((h) => ({ ad: h.ad, hediye: h.hediye, adet: h.adet, jeton: h.jeton })),
    });
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    const v = depo.oku(KAYIT);
    if (!v || typeof v !== 'object') return;
    const poz = (x, d) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : d);
    if (typeof v.kimin === 'string' && v.kimin.trim()) oyun.kimin = metinTemizle(v.kimin, 40).toLocaleUpperCase('tr');
    oyun.taban = Math.max(1, Math.floor(poz(v.taban, VARSAYILAN_HEDEF)));
    oyun.hedef = Math.max(1, Math.floor(poz(v.hedef, oyun.taban)));
    oyun.seviye = Math.max(1, Math.floor(poz(v.seviye, 1)));
    oyun.toplam = poz(v.toplam, 0);
    oyun.fSayaci = Math.floor(poz(v.f, 0));
    if (Array.isArray(v.oyuncular)) {
      for (const o of v.oyuncular) {
        if (!o || typeof o.id !== 'string') continue;
        const id = o.id.slice(0, 64);
        oyun.oyuncular.set(id, { id, ad: adTemizle(o.ad), jeton: poz(o.jeton, 0), son: 0, katilma: ++oyun.katilmaSayac, balon: '', balonT: 0, aglaT: 0, gx: null, gy: null });
      }
    }
    if (Array.isArray(v.celenkler)) {
      const dolu = new Set();
      for (const c of v.celenkler.slice(0, MAX_CELENK)) {
        if (!c || typeof c.id !== 'string') continue;
        let slot = Math.floor(poz(c.slot, -1));
        if (slot < 0 || slot >= MAX_CELENK || dolu.has(slot)) slot = [...Array(MAX_CELENK).keys()].find((s) => !dolu.has(s));
        if (slot === undefined) break;
        dolu.add(slot);
        const jeton = poz(c.jeton, 10);
        oyun.celenkler.push({ id: c.id.slice(0, 64), ad: adTemizle(c.ad), jeton, slot, t: 1, buyuk: jeton >= 100, sira: 0 });
      }
    }
    if (Array.isArray(v.sonHediyeler)) {
      for (const h of v.sonHediyeler.slice(0, 4)) {
        if (!h) continue;
        oyun.sonHediyeler.push({ ad: adTemizle(h.ad), hediye: metinTemizle(h.hediye, 18) || 'Hediye', adet: Math.max(1, Math.floor(poz(h.adet, 1))), jeton: poz(h.jeton, 1), t: 9 });
      }
    }
    const lider = siralama()[0];
    oyun.liderId = lider ? lider.id : null;
  }

  // ============================================================ olaylar
  function olay(e) {
    switch (e.tip) {
      case 'yorum': yorum(e); break;
      case 'begeni': begeni(e); break;
      case 'hediye': hediye(e); break;
      case 'takip':
        kisi(e.id, e.ad);
        efekt.bildir(e.ad, ' taziyelerini iletti ♥', 'rgba(60,20,90,.88)');
        break;
      case 'paylasim':
        kisi(e.id, e.ad);
        efekt.bildir(e.ad, ' taziyelerini iletti ↗', 'rgba(60,20,90,.88)');
        break;
      default: break;
    }
  }

  function yorum(e) {
    const o = kisi(e.id, e.ad);
    const s = sade(e.metin).trim();
    if (F_DESEN.test(s)) {
      oyun.fSayaci += 1;
      oyun.fVurgu = 1;
      oyun.kayitGerek = true;
      const p = konum(o);
      if (p) efekt.yazi(p[0], p[1] - 70, 'F', '#e9ddff', 22, 'rgba(40,10,70,.8)');
    } else if (AGLAMA.test(s)) {
      o.aglaT = 3.2;
      o.balon = sec(BALONLAR);
      o.balonT = 2.6;
    }
  }

  function begeni(e) {
    kisi(e.id, e.ad);
    oyun.agit = Math.min(100, oyun.agit + e.adet * 0.9);
    if (!oyun.agitDoruk && oyun.agit >= 100) {
      oyun.agitDoruk = true;
      efekt.pankart('AĞIT DORUKTA!', 'Mendiller havada, gözyaşları sel oldu', 'mavi', 2.8);
      gozyasiYagmuru(130);
    }
  }

  function hediye(e) {
    const o = kisi(e.id, e.ad);
    const jeton = e.toplam;
    o.jeton += jeton;
    oyun.toplam += jeton;
    oyun.kayitGerek = true;

    oyun.sonHediyeler.unshift({ ad: o.ad, hediye: e.hediye, adet: e.adet, jeton, t: 0 });
    if (oyun.sonHediyeler.length > 4) oyun.sonHediyeler.length = 4;

    // 1+: tabuta cicek
    cicekAt(o, Math.min(4, 1 + Math.floor(Math.log10(jeton + 1))));
    yaziEkle(o.id, jeton);

    // 10+: celenk (kisi basina tek celenk, buyudukce yenilenir)
    if (jeton >= 10 || oyun.celenkler.some((c) => c.id === o.id)) celenkKoy(o, jeton);

    if (jeton >= 1000) {
      efekt.sarsinti(1);
      efekt.konfeti(['#9b5cff', '#ffd23f', '#ffe9a8', '#6a2fd0', '#ffffff'], 170);
      efekt.pankart('ŞATAFATLI TÖREN!', `${o.ad} · ${sayi(jeton)} jeton`, { ust: '#b06cff', alt: '#4a148c', yazi: '#ffe27a', kenar: '#ffd23f' }, 3.6);
      for (let i = 0; i < 5; i++) par.fisekSira.push({ gecikme: i * 0.35 });
      oyun.tabutAltin = 6;
      oyun.dans = Math.max(oyun.dans, 6);
    } else if (jeton >= 100) {
      efekt.sarsinti(0.4);
      efekt.pankart(`${o.ad} dev çelenk yolladı!`, `${e.hediye} · ${sayi(jeton)} jeton · taşıyıcılar coştu`, 'mor', 2.8);
      oyun.dans = Math.max(oyun.dans, 4);
    }

    // yeni bas yas tutan
    const lider = siralama()[0];
    if (lider && lider.id !== oyun.liderId) {
      oyun.liderId = lider.id;
      // ardarda lider degisiminde pankart yigilmasin
      if (lider.jeton >= 10 && oyun.zaman - oyun.liderPankartT > 6) {
        oyun.liderPankartT = oyun.zaman;
        efekt.pankart('YENİ BAŞ YAS TUTAN', `${lider.ad} · ${sayi(lider.jeton)} jeton`, 'siyah', 2.6);
      }
      oyun.sahneT = Math.max(oyun.sahneT, SAHNE_ARALIK - 1.2);
    }
    hedefKontrol();
  }

  function hedefKontrol() {
    let doldu = false;
    while (oyun.toplam >= oyun.hedef) { oyun.hedef += oyun.taban; oyun.seviye += 1; doldu = true; }
    if (doldu) {
      efekt.konfeti(['#ffd23f', '#ff9f43', '#c38bff', '#ffffff'], 150);
      efekt.pankart('TÖREN EFSANE OLDU!', `${sayi(oyun.toplam)} jeton · yeni hedef ${sayi(oyun.hedef)}`, 'altin', 3.6, true);
      oyun.kayitGerek = true;
    }
  }

  function konum(o) {
    if (o.gx != null) return [o.gx, o.gy];
    return hedefKonum(o);
  }

  function cicekAt(o, adet) {
    const p = konum(o);
    for (let i = 0; i < adet && par.ucanCicek.length < 40; i++) {
      const x0 = p ? p[0] : sec([-20, W + 20]);
      const y0 = p ? p[1] - 60 : rnd(620, 760);
      par.ucanCicek.push({
        x0, y0, x1: TABUT_X + rnd(-TABUT_YARIM + 30, TABUT_YARIM - 30),
        t: -i * 0.12, sure: rnd(0.7, 1.0), renk: sec(['#ff6b8b', '#ffd23f', '#ffffff', '#c38bff', '#ff9f43']),
      });
    }
  }

  function celenkKoy(o, jeton) {
    let c = oyun.celenkler.find((q) => q.id === o.id);
    if (c) {
      c.jeton += jeton;
      c.ad = o.ad;
      c.t = 0;
      c.buyuk = c.jeton >= 100;
      return;
    }
    let slot = [...Array(MAX_CELENK).keys()].find((s) => !oyun.celenkler.some((q) => q.slot === s));
    if (slot === undefined) {
      // en kucuk (ve en eski) celenk yerini yeniye birakir
      const aday = oyun.celenkler.slice().sort((a, b) => a.jeton - b.jeton || a.sira - b.sira)[0];
      if (aday.jeton > jeton && jeton < 100) return;
      slot = aday.slot;
      oyun.celenkler = oyun.celenkler.filter((q) => q !== aday);
    }
    c = { id: o.id, ad: o.ad, jeton, slot, t: 0, buyuk: jeton >= 100, sira: simdi() };
    oyun.celenkler.push(c);
  }

  function yaziEkle(id, jeton) {
    const varOlan = par.yazilar.find((y) => y.id === id && y.t < 0.9);
    if (varOlan) {
      varOlan.jeton += jeton;
      varOlan.t = Math.min(varOlan.t, 0.15);
      varOlan.vurgu = 1;
      return;
    }
    par.yazilar.push({ id, jeton, t: 0, omur: 1.8, vurgu: 1 });
    const canli = par.yazilar.filter((y) => y.t < y.omur - 0.25);
    if (canli.length > 3) canli[0].t = canli[0].omur - 0.25;
  }

  function gozyasiYagmuru(adet) {
    for (let i = 0; i < adet && par.damla.length < 180; i++) {
      par.damla.push({ x: rnd(0, W), y: rnd(-300, -10), vy: rnd(380, 620), t: 0 });
    }
  }

  function fisekPatlat() {
    const cx = rnd(110, 610), cy = rnd(260, 400);
    const renk = sec(['#ffd23f', '#c38bff', '#ff9f43', '#ffffff', '#ff6b8b']);
    for (let i = 0; i < 46 && par.fisek.length < 400; i++) {
      const a = (i / 46) * Math.PI * 2, v = rnd(90, 190);
      par.fisek.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, omur: rnd(1.1, 1.6), renk });
    }
  }

  // ============================================================ guncelle
  function guncelle(dt) {
    oyun.zaman += dt;
    oyun.sahneT += dt;
    if (oyun.sahneT >= SAHNE_ARALIK) sahneGuncelle(true);
    else if (oyun.sahneKirli && (oyun.tasiyicilar.length < MAX_TASIYICI || oyun.kalabalik.length < MAX_KALABALIK)) sahneGuncelle(false);

    oyun.agit = Math.max(0, oyun.agit - dt * 1.6);
    if (oyun.agitDoruk && oyun.agit < 60) oyun.agitDoruk = false;
    oyun.fVurgu = Math.max(0, oyun.fVurgu - dt * 2.5);
    oyun.dans = Math.max(0, oyun.dans - dt);
    oyun.tabutAltin = Math.max(0, oyun.tabutAltin - dt);
    const agit = oyun.agit / 100;
    oyun.faz += dt * (4.2 + agit * 4 + (oyun.dans > 0 ? 3 : 0));

    oyun.sakaT += dt;
    if (oyun.sakaT > 5) { oyun.sakaT = 0; oyun.sakaIdx += 1; }

    // kisiler: yumusak yurume
    const gorunen = new Set();
    for (const o of oyun.tasiyicilar) gorunen.add(o);
    for (const k of oyun.kalabalik) gorunen.add(k.o);
    for (const o of oyun.oyuncular.values()) {
      if (o.balonT > 0) o.balonT -= dt;
      if (o.aglaT > 0) o.aglaT -= dt;
      if (!gorunen.has(o)) { o.gx = null; o.gy = null; continue; }
      const h = hedefKonum(o);
      if (!h) continue;
      if (o.gx == null) { o.gx = h[0]; o.gy = h[1]; continue; }
      const k = Math.min(1, dt * 4);
      o.gx += (h[0] - o.gx) * k;
      o.gy += (h[1] - o.gy) * k;
    }

    // tabut yuksekligi
    const hedefY = oyun.tasiyicilar.length ? TABUT_ALT : TABUT_SEHPA_ALT;
    oyun.tabutY += (hedefY - oyun.tabutY) * Math.min(1, dt * 4);

    for (const c of oyun.celenkler) c.t += dt;
    for (const h of oyun.sonHediyeler) h.t += dt;

    // ucan cicekler
    for (const c of par.ucanCicek) c.t += dt;
    for (const c of par.ucanCicek) {
      if (c.t >= c.sure) {
        oyun.tabutCicek.push({ x: c.x1 - TABUT_X, renk: c.renk, r: rnd(4, 6.5), a: rnd(0, 6) });
        if (oyun.tabutCicek.length > 22) oyun.tabutCicek.shift();
      }
    }
    par.ucanCicek = par.ucanCicek.filter((c) => c.t < c.sure);

    for (const d of par.damla) { d.t += dt; d.y += d.vy * dt; }
    par.damla = par.damla.filter((d) => d.y < ALT_SINIR + 40);

    for (const f of par.fisekSira) f.gecikme -= dt;
    for (const f of par.fisekSira) if (f.gecikme <= 0) fisekPatlat();
    par.fisekSira = par.fisekSira.filter((f) => f.gecikme > 0);
    for (const p of par.fisek) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; p.vx *= 1 - dt; }
    par.fisek = par.fisek.filter((p) => p.t < p.omur);

    for (const y of par.yazilar) { y.t += dt; y.vurgu = Math.max(0, y.vurgu - dt * 4); }
    par.yazilar = par.yazilar.filter((y) => y.t < y.omur);

    if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
  }

  // ============================================================ dekor
  const dekor = {
    yildiz: Array.from({ length: 26 }, () => ({ x: rnd(0, W), y: rnd(0, 260), r: rnd(0.8, 1.8), f: rnd(0, 6) })),
    bulut: Array.from({ length: 4 }, (_, i) => ({ x: rnd(0, W), y: 270 + i * 40 + rnd(-10, 10), s: rnd(0.7, 1.1), v: rnd(4, 9) })),
    ot: Array.from({ length: 80 }, () => ({ x: rnd(0, W), y: rnd(550, 1270), h: rnd(5, 12) })),
    cicek: Array.from({ length: 46 }, () => ({ x: rnd(0, W), y: rnd(1040, 1265), r: rnd(2.5, 4.5), renk: sec(['#ffffff', '#ffd23f', '#ff8fb1', '#c9b2ff', '#ff9f43']) })),
  };

  function serviCiz(x, taban, h, w, renk) {
    ctx.fillStyle = '#3a2416';
    ctx.fillRect(x - 3, taban - 10, 6, 12);
    ctx.fillStyle = renk;
    ctx.beginPath();
    ctx.moveTo(x, taban - h);
    ctx.bezierCurveTo(x + w * 0.9, taban - h * 0.62, x + w * 0.75, taban - h * 0.05, x, taban - 6);
    ctx.bezierCurveTo(x - w * 0.75, taban - h * 0.05, x - w * 0.9, taban - h * 0.62, x, taban - h);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,170,90,.12)';
    ctx.beginPath();
    ctx.moveTo(x, taban - h);
    ctx.bezierCurveTo(x + w * 0.9, taban - h * 0.62, x + w * 0.75, taban - h * 0.05, x, taban - 6);
    ctx.lineTo(x + 2, taban - h * 0.5);
    ctx.fill();
  }

  function arkaPlanCiz() {
    const g = ctx.createLinearGradient(0, 0, 0, 520);
    g.addColorStop(0, '#2a1250');
    g.addColorStop(0.38, '#5e2a7e');
    g.addColorStop(0.68, '#c0527a');
    g.addColorStop(0.88, '#f08a4b');
    g.addColorStop(1, '#ffc36b');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, 560);

    for (const y of dekor.yildiz) {
      ctx.globalAlpha = 0.35 + 0.35 * Math.sin(oyun.zaman * 1.5 + y.f);
      ctx.fillStyle = '#fff4dc';
      ctx.beginPath(); ctx.arc(y.x, y.y, y.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // batan gunes
    const gx = 500, gy = 498;
    const gg = ctx.createRadialGradient(gx, gy, 10, gx, gy, 170);
    gg.addColorStop(0, 'rgba(255,230,150,.75)');
    gg.addColorStop(1, 'rgba(255,170,90,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(gx - 170, gy - 170, 340, 340);
    ctx.fillStyle = '#ffd77a';
    ctx.beginPath(); ctx.arc(gx, gy, 62, 0, Math.PI * 2); ctx.fill();

    // bulutlar
    for (const b of dekor.bulut) {
      const x = ((b.x + oyun.zaman * b.v) % (W + 200)) - 100;
      ctx.save();
      ctx.translate(x, b.y);
      ctx.scale(b.s, b.s * 0.6);
      ctx.fillStyle = 'rgba(255,190,200,.35)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2); ctx.arc(30, -8, 32, 0, Math.PI * 2); ctx.arc(62, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // uzak tepeler
    ctx.fillStyle = '#6a3a7a';
    ctx.beginPath();
    ctx.moveTo(-30, 510);
    ctx.quadraticCurveTo(120, 450, 260, 498);
    ctx.quadraticCurveTo(420, 540, 560, 480);
    ctx.quadraticCurveTo(660, 450, W + 30, 490);
    ctx.lineTo(W + 30, 530); ctx.lineTo(-30, 530);
    ctx.fill();

    // uzakta cadir
    ctx.save();
    ctx.translate(168, 510);
    ctx.fillStyle = '#efe2f5';
    ctx.beginPath(); ctx.moveTo(-46, 0); ctx.lineTo(0, -40); ctx.lineTo(46, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9b6cc0';
    for (let i = -2; i <= 1; i += 2) {
      ctx.beginPath(); ctx.moveTo(i * 11.5, 0); ctx.lineTo(0, -40); ctx.lineTo((i + 1) * 11.5, 0); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3b2050';
    ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(0, -16); ctx.lineTo(8, 0); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -52); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(10, -48); ctx.lineTo(0, -44); ctx.fill();
    ctx.restore();

    // arka servi ağaçları
    serviCiz(30, 528, 150, 34, '#2b3a2a');
    serviCiz(82, 524, 110, 26, '#33452f');
    serviCiz(640, 528, 160, 36, '#2b3a2a');
    serviCiz(694, 526, 116, 26, '#33452f');
    serviCiz(286, 516, 70, 16, '#3c4f36');
    serviCiz(588, 516, 82, 18, '#3c4f36');

    // cimen
    const c = ctx.createLinearGradient(0, 518, 0, H);
    c.addColorStop(0, '#5f9a48');
    c.addColorStop(0.4, '#467d38');
    c.addColorStop(1, '#2c5a28');
    ctx.fillStyle = c;
    ctx.fillRect(-30, 518, W + 60, H - 518 + 30);
    ctx.fillStyle = 'rgba(255,190,110,.10)';
    ctx.fillRect(-30, 518, W + 60, 24);
    // yol (patika)
    ctx.fillStyle = 'rgba(214,180,130,.35)';
    ctx.beginPath();
    ctx.moveTo(300, 518); ctx.lineTo(420, 518); ctx.lineTo(580, 1030); ctx.lineTo(140, 1030); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2f6227';
    ctx.lineWidth = 2;
    for (const o of dekor.ot) {
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + 2, o.y - o.h); ctx.stroke();
    }
    // alt dekor: cicekli cali
    for (const f of dekor.cicek) {
      ctx.fillStyle = f.renk;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe680';
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.35, 0, Math.PI * 2); ctx.fill();
    }
    for (let x = -10; x < W + 40; x += 48) {
      ctx.fillStyle = '#234c22';
      ctx.beginPath(); ctx.arc(x, 1270, 34, Math.PI, 0); ctx.fill();
    }
  }

  // ============================================================ ust bilgi
  function baslikCiz() {
    const metin = `${oyun.kimin} CENAZESİ`;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const boy = sigacakFont(metin, 680, 40, 18, 900);
    ctx.lineWidth = Math.max(4, boy / 5.5);
    ctx.strokeStyle = '#1c0833';
    ctx.strokeText(metin, W / 2, 36);
    const g = ctx.createLinearGradient(0, 16, 0, 56);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffd9a0');
    ctx.fillStyle = g;
    ctx.fillText(metin, W / 2, 36);

    const sakalar = [OZEL_SAKA[oyun.kimin] || 'Elveda, seni çok seviyorduk', ...GENEL_SAKA];
    const saka = sakalar[oyun.sakaIdx % sakalar.length];
    const a = Math.min(1, oyun.sakaT * 3, (5 - oyun.sakaT) * 3);
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = font(17, 700);
    const s = sigdir(`“${saka}”`, 640);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(28,8,51,.85)';
    ctx.strokeText(s, W / 2, 71);
    ctx.fillStyle = '#ffe3b8';
    ctx.fillText(s, W / 2, 71);
    ctx.restore();
  }

  function barCiz(x, y, w, h, oran, renk1, renk2, parilti) {
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    yuvarlakDortgen(x, y, w, h, h / 2); ctx.fill();
    if (oran <= 0) return;
    const bw = Math.max(h, w * Math.min(1, oran));
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, renk1); g.addColorStop(1, renk2);
    ctx.fillStyle = g;
    yuvarlakDortgen(x, y, bw, h, h / 2); ctx.fill();
    if (parilti) {
      ctx.save();
      yuvarlakDortgen(x, y, bw, h, h / 2); ctx.clip();
      const px = x + ((oyun.zaman * 170) % (w + 80)) - 40;
      const pg = ctx.createLinearGradient(px - 30, 0, px + 30, 0);
      pg.addColorStop(0, 'rgba(255,255,255,0)'); pg.addColorStop(0.5, 'rgba(255,255,255,.5)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - 30, y, 60, h);
      ctx.restore();
    }
  }

  function barlarCiz() {
    const x = 12, y = 92, w = 584, h = 102;
    cizgiliKutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    const agit = oyun.agit / 100;
    const durum = oyun.agitDoruk ? 'DORUKTA!' : agit > 0.66 ? 'sel gibi' : agit > 0.33 ? 'hıçkırık' : agit > 0.02 ? 'burun çekme' : 'sessiz';
    ctx.font = font(14, 800);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fd8ff';
    ctx.fillText('😭 AĞIT', x + 14, y + 18);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${durum} · %${Math.floor(oyun.agit)}`, x + w - 14, y + 18);
    barCiz(x + 14, y + 30, w - 28, 12, agit, '#6ec6ff', '#b18cff', oyun.agitDoruk);

    const onceki = oyun.hedef - oyun.taban;
    const oran = (oyun.toplam - onceki) / Math.max(1, oyun.taban);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(oyun.seviye > 1 ? `💐 TÖREN ŞATAFATI · SEVİYE ${oyun.seviye}` : '💐 TÖREN ŞATAFATI', x + 14, y + 64);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${sayi(oyun.toplam)} / ${sayi(oyun.hedef)} jeton`, x + w - 14, y + 64);
    barCiz(x + 14, y + 76, w - 28, 12, oran, '#ff9f43', '#ffe34d', true);
    ctx.restore();

    // F sayaci
    const fx = 606, fw = 102;
    const s = 1 + oyun.fVurgu * 0.18;
    cizgiliKutu(fx, y, fw, h);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(12, 800);
    ctx.fillStyle = '#d9c6ff';
    ctx.fillText('SAYGI', fx + fw / 2, y + 16);
    ctx.save();
    ctx.translate(fx + fw / 2, y + 48);
    ctx.scale(s, s);
    ctx.font = font(40, 900);
    ctx.fillStyle = oyun.fVurgu > 0 ? '#ffffff' : '#e9ddff';
    ctx.fillText('F', 0, 0);
    ctx.restore();
    sigacakFont(sayi(oyun.fSayaci), fw - 16, 18, 11, 900);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(sayi(oyun.fSayaci), fx + fw / 2, y + 84);
    ctx.restore();
  }

  function nasilCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 700);
    const metin = '💬 Yorum: katıl  ·  ❤ Beğeni: ağıt  ·  🎁 Hediye: çelenk  ·  F: saygı';
    const m = sigdir(metin, 680);
    const w = ctx.measureText(m).width + 24;
    ctx.fillStyle = 'rgba(28,10,48,.62)';
    yuvarlakDortgen(W / 2 - w / 2, 204, w, 26, 13); ctx.fill();
    ctx.fillStyle = '#f3e6ff';
    ctx.fillText(m, W / 2, 218);
    ctx.restore();
  }

  // ============================================================ figurler
  const TENLER = ['#f3c9a0', '#e0ac7e', '#c68b5e', '#8d5a3b', '#f7d7b5'];
  const SACLAR = ['#2a1b10', '#6b3e1f', '#d9b46a', '#111111', '#8a8a8a'];
  const KIYAFET = ['#2d2d3a', '#3b2a4f', '#1f2c44', '#40303a', '#2a3a34'];

  function gozyasiCiz(x, y, siddet, faz) {
    ctx.fillStyle = 'rgba(140,210,255,.95)';
    for (let i = 0; i < 2; i++) {
      const p = ((oyun.zaman * (1.2 + siddet) + faz + i * 0.5) % 1);
      const yy = y + p * 22;
      const xx = x + (i ? 4 : -4);
      ctx.globalAlpha = 1 - p;
      ctx.beginPath();
      ctx.moveTo(xx, yy - 3.5);
      ctx.quadraticCurveTo(xx + 2.6, yy + 1, xx, yy + 2.5);
      ctx.quadraticCurveTo(xx - 2.6, yy + 1, xx, yy - 3.5);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Yas tutan kalabaliktan biri (kucuk figur)
  function yasTutanCiz(o, x, ayak) {
    const h = karma(o.id);
    const agit = oyun.agit / 100;
    const agliyor = o.aglaT > 0 || agit > 0.3 + ((h >>> 4) % 5) * 0.08;
    const siddet = o.aglaT > 0 ? 1 : agit;
    const sallan = agliyor ? Math.sin(oyun.zaman * (5 + siddet * 4) + (h % 7)) * 2.5 : Math.sin(oyun.zaman * 1.5 + (h % 7)) * 0.8;
    ctx.save();
    ctx.translate(x, ayak);
    ctx.fillStyle = 'rgba(0,0,0,.2)';
    ctx.beginPath(); ctx.ellipse(0, 1, 12, 3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(0, agliyor ? -Math.abs(sallan) : 0);
    // bacaklar
    ctx.strokeStyle = '#1b1b22';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-3, -16); ctx.moveTo(4, 0); ctx.lineTo(3, -16); ctx.stroke();
    // govde
    const kiyafet = KIYAFET[h % KIYAFET.length];
    ctx.fillStyle = kiyafet;
    yuvarlakDortgen(-10, -44, 20, 30, 7); ctx.fill();
    // mendil sallayan kol
    const mendil = agliyor && (siddet > 0.5 || o.aglaT > 0) && (h & 2);
    ctx.strokeStyle = kiyafet;
    ctx.lineWidth = 5;
    ctx.beginPath();
    if (mendil) {
      const s = Math.sin(oyun.zaman * 9 + h) * 0.5;
      const ex = 8 + Math.sin(s) * 6, ey = -58;
      ctx.moveTo(8, -40); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(s);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(10, -4); ctx.lineTo(12, 6); ctx.lineTo(2, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else if (agliyor) {
      ctx.moveTo(8, -40); ctx.lineTo(5, -52); ctx.stroke();   // el yuzde
    } else {
      ctx.moveTo(8, -40); ctx.lineTo(10, -22); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-8, -40); ctx.lineTo(-10, -22); ctx.stroke();
    // kafa
    const ten = TENLER[(h >>> 3) % TENLER.length];
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(0, -53, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SACLAR[(h >>> 6) % SACLAR.length];
    ctx.beginPath(); ctx.arc(0, -56, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    // yuz
    ctx.strokeStyle = '#2a1a12';
    ctx.lineWidth = 1.5;
    if (agliyor) {
      ctx.beginPath(); ctx.moveTo(-5, -54); ctx.lineTo(-2, -53); ctx.moveTo(2, -53); ctx.lineTo(5, -54); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -47, 2.6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.fillStyle = '#2a1a12';
      ctx.beginPath(); ctx.arc(-3, -54, 1.2, 0, Math.PI * 2); ctx.arc(3, -54, 1.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (agliyor) gozyasiCiz(x, ayak - 52 - (agliyor ? Math.abs(sallan) : 0), siddet, (h % 10) / 10);
  }

  // Tasiyici: takim elbise, gunes gozlugu; tempo ile ziplar
  function tasiyiciCiz(o, x, ayak, yer, zip, lider) {
    const h = karma(o.id);
    const dans = oyun.dans > 0;
    const adim = Math.sin(oyun.faz * 2 + (yer.on ? 0 : 1.6));
    const yan = dans ? Math.sin(oyun.faz) * 7 : 0;
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x + yan, ayak + 2, 18, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(x + yan, ayak - zip);
    // bacaklar
    ctx.strokeStyle = '#111116';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, -30); ctx.lineTo(-7 + adim * 5, -2);
    ctx.moveTo(6, -30); ctx.lineTo(7 - adim * 5, -2);
    ctx.stroke();
    ctx.fillStyle = '#050507';
    ctx.beginPath(); ctx.ellipse(-9 + adim * 5, 0, 7, 3.5, 0, 0, Math.PI * 2); ctx.ellipse(9 - adim * 5, 0, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    // ceket
    const g = ctx.createLinearGradient(0, -76, 0, -26);
    g.addColorStop(0, '#2b2b34'); g.addColorStop(1, '#101014');
    ctx.fillStyle = g;
    yuvarlakDortgen(-15, -76, 30, 50, 9); ctx.fill();
    // gomlek ve kravat
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-7, -76); ctx.lineTo(7, -76); ctx.lineTo(0, -58); ctx.closePath(); ctx.fill();
    ctx.fillStyle = lider ? '#7b5cd6' : '#0a0a0d';
    ctx.beginPath(); ctx.moveTo(-2, -74); ctx.lineTo(2, -74); ctx.lineTo(3, -62); ctx.lineTo(0, -58); ctx.lineTo(-3, -62); ctx.closePath(); ctx.fill();
    // kollar: biri tabuta uzanir, digeri sallanir / dans eder
    ctx.strokeStyle = '#1c1c24';
    ctx.lineWidth = 7;
    const elY = (oyun.tabutY - 34) - ayak + zip; // tabutun yan yuzu
    ctx.beginPath(); ctx.moveTo(-12, -70); ctx.lineTo(-20, -84); ctx.lineTo(-16, Math.min(-92, elY)); ctx.stroke();
    const ten = TENLER[(h >>> 3) % TENLER.length];
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(-16, Math.min(-92, elY), 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1c1c24';
    ctx.beginPath();
    if (dans) {
      const s = Math.sin(oyun.faz * 2 + h) * 10;
      ctx.moveTo(12, -70); ctx.lineTo(26, -84 + s); ctx.stroke();
      ctx.fillStyle = ten; ctx.beginPath(); ctx.arc(28, -86 + s, 4.5, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.moveTo(12, -70); ctx.lineTo(16 + adim * 2, -42); ctx.stroke();
      ctx.fillStyle = ten; ctx.beginPath(); ctx.arc(16 + adim * 2, -40, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    // kafa
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(0, -88, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = SACLAR[(h >>> 6) % SACLAR.length];
    ctx.beginPath(); ctx.arc(0, -92, 13, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    // gunes gozlugu
    ctx.fillStyle = '#050507';
    yuvarlakDortgen(-11, -93, 10, 7, 3); ctx.fill();
    yuvarlakDortgen(1, -93, 10, 7, 3); ctx.fill();
    ctx.fillRect(-2, -92, 4, 2);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.fillRect(-9, -92, 3, 1.5); ctx.fillRect(3, -92, 3, 1.5);
    // gulumseme (havali)
    ctx.strokeStyle = '#3a1f14';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(1, -82, 4, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
    // bas yas tutan: siyah silindir sapka
    if (lider) {
      ctx.fillStyle = '#0b0b0f';
      ctx.fillRect(-15, -102, 30, 4);
      ctx.fillRect(-10, -124, 20, 23);
      ctx.fillStyle = '#7b5cd6';
      ctx.fillRect(-10, -107, 20, 4);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(6, -105, 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (o.aglaT > 0 || oyun.agit > 70) gozyasiCiz(x + yan, ayak - zip - 86, o.aglaT > 0 ? 1 : oyun.agit / 100, (h % 10) / 10);
  }

  // ============================================================ tabut
  function tabutCiz(zip, egim) {
    const alt = oyun.tabutY - zip;
    const L = TABUT_YARIM;
    ctx.save();
    ctx.translate(TABUT_X, alt);
    ctx.rotate(egim);
    const altin = oyun.tabutAltin > 0 ? Math.min(1, oyun.tabutAltin) : 0;
    if (altin > 0) {
      ctx.shadowColor = `rgba(255,215,80,${0.9 * altin})`;
      ctx.shadowBlur = 30 + Math.sin(oyun.zaman * 8) * 10;
    }
    // govde (yan gorunus, kenarlari pahli)
    const g = ctx.createLinearGradient(0, -64, 0, 0);
    g.addColorStop(0, '#a66a35'); g.addColorStop(1, '#5e3519');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-L, -12); ctx.lineTo(-L + 14, 0); ctx.lineTo(L - 14, 0); ctx.lineTo(L, -12);
    ctx.lineTo(L, -46); ctx.lineTo(-L, -46); ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // kapak
    const k = ctx.createLinearGradient(0, -62, 0, -44);
    k.addColorStop(0, '#c88a4e'); k.addColorStop(1, '#8a5428');
    ctx.fillStyle = k;
    yuvarlakDortgen(-L - 6, -60, L * 2 + 12, 16, 6); ctx.fill();
    // ahsap damarlari
    ctx.strokeStyle = 'rgba(60,30,10,.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-L + 10, -36 + i * 10); ctx.quadraticCurveTo(0, -40 + i * 10, L - 10, -34 + i * 10); ctx.stroke();
    }
    // altin kulplar
    ctx.fillStyle = '#e8b84a';
    for (const kx of [-L + 30, -L / 3, L / 3, L - 30]) {
      yuvarlakDortgen(kx - 14, -22, 28, 6, 3); ctx.fill();
    }
    // plaka
    ctx.fillStyle = '#f1d27a';
    yuvarlakDortgen(-93, -42, 76, 18, 5); ctx.fill();
    ctx.strokeStyle = '#8a6a1c'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#4a2c00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(12, 900);
    ctx.fillText('ELVEDA', -55, -32.5);
    if (altin > 0) {
      ctx.globalAlpha = 0.45 * altin;
      ctx.fillStyle = '#ffd23f';
      yuvarlakDortgen(-L - 6, -60, L * 2 + 12, 60, 8); ctx.fill();
      ctx.globalAlpha = 1;
    }
    // kapak ustundeki cicekler: sabit buket + atilanlar
    ctx.fillStyle = '#3f7a35';
    ctx.beginPath(); ctx.ellipse(0, -62, 44, 7, 0, 0, Math.PI * 2); ctx.fill();
    const buket = [[-26, '#ff6b8b'], [-12, '#ffffff'], [0, '#ffd23f'], [13, '#c38bff'], [27, '#ff6b8b']];
    for (const [bx, r] of buket) cicekCiz(bx, -66 - (bx === 0 ? 4 : 0), 6.5, r);
    for (const c of oyun.tabutCicek) cicekCiz(c.x, -63, c.r, c.renk);
    ctx.restore();
  }

  function cicekCiz(x, y, r, renk) {
    ctx.fillStyle = renk;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffe680';
    ctx.beginPath(); ctx.arc(x, y, r * 0.35, 0, Math.PI * 2); ctx.fill();
  }

  function sehpaCiz() {
    const a = 1 - sinirla((TABUT_SEHPA_ALT - oyun.tabutY) / (TABUT_SEHPA_ALT - TABUT_ALT), 0, 1);
    if (a <= 0.02) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#4a2d16';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const sx of [-110, 110]) {
      const x = TABUT_X + sx;
      ctx.beginPath();
      ctx.moveTo(x - 22, ON_AYAK); ctx.lineTo(x + 6, oyun.tabutY);
      ctx.moveTo(x + 22, ON_AYAK); ctx.lineTo(x - 6, oyun.tabutY);
      ctx.moveTo(x - 14, ON_AYAK - 18); ctx.lineTo(x + 14, ON_AYAK - 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ============================================================ celenkler
  const CELENK_RENK = [
    ['#ff6b8b', '#ffffff'], ['#ffd23f', '#ff9f43'], ['#c38bff', '#ffffff'],
    ['#ff9f43', '#ffd23f'], ['#ffffff', '#ff6b8b'], ['#8fd3ff', '#ffffff'],
  ];

  function celenkCiz(c) {
    const [x, ayak] = CELENK_YER[c.slot];
    const buyuk = c.buyuk;
    const r = buyuk ? 36 : 28;
    const cy = ayak - 54 - (buyuk ? 6 : 0);
    const giris = Math.min(1, c.t / 0.45);
    const olc = giris < 1 ? 0.3 + 0.7 * (1 - Math.pow(1 - giris, 3)) * 1.1 : 1;
    const renk = CELENK_RENK[karma(c.id) % CELENK_RENK.length];
    ctx.save();
    // sehpa ayaklari
    ctx.strokeStyle = '#3a2414';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 18, ayak); ctx.lineTo(x, cy);
    ctx.moveTo(x + 18, ayak); ctx.lineTo(x, cy);
    ctx.moveTo(x, cy); ctx.lineTo(x, ayak);
    ctx.stroke();
    ctx.translate(x, cy);
    ctx.scale(olc, olc);
    ctx.rotate(Math.sin(oyun.zaman * 1.4 + c.slot) * 0.02);
    // yaprak halkasi
    ctx.strokeStyle = '#2e6b34';
    ctx.lineWidth = r * 0.42;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#3f8a43';
    ctx.lineWidth = r * 0.18;
    ctx.beginPath(); ctx.arc(0, 0, r - r * 0.1, 0, Math.PI * 2); ctx.stroke();
    // cicekler
    const n = buyuk ? 14 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2;
      cicekCiz(Math.cos(a) * r, Math.sin(a) * r, buyuk ? 7.5 : 6, i % 2 ? renk[1] : renk[0]);
    }
    if (buyuk) {
      // dev celenk: altin parilti halkasi
      ctx.strokeStyle = `rgba(255,215,80,${0.5 + 0.3 * Math.sin(oyun.zaman * 4)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r + r * 0.32, 0, Math.PI * 2); ctx.stroke();
    }
    // kurdele (bagiscinin adi)
    const kw = 82, kh = 20, ky = r * 0.45;
    ctx.fillStyle = buyuk ? '#6a1fb0' : '#4b2a78';
    ctx.beginPath();
    ctx.moveTo(-14, ky + kh); ctx.lineTo(-20, ky + kh + 14); ctx.lineTo(-10, ky + kh + 10); ctx.lineTo(-4, ky + kh + 16); ctx.lineTo(-2, ky + kh);
    ctx.moveTo(14, ky + kh); ctx.lineTo(20, ky + kh + 14); ctx.lineTo(10, ky + kh + 10); ctx.lineTo(4, ky + kh + 16); ctx.lineTo(2, ky + kh);
    ctx.fill();
    yuvarlakDortgen(-kw / 2, ky, kw, kh, 5); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const ek = ayrilmaEki(c.ad);
    const tam = ek ? c.ad + ek : c.ad;
    sigacakFont(tam, kw - 8, 12, 10, 800);
    let yazi = tam;
    if (ctx.measureText(tam).width > kw - 8) {
      sigacakFont(c.ad, kw - 8, 12, 10, 800);
      yazi = sigdir(c.ad, kw - 8);
    }
    ctx.fillText(yazi, 0, ky + kh / 2 + 0.5);
    ctx.restore();
  }

  // ============================================================ etiketler
  // Yerine oturmus mu? Yuruyen kisinin etiketi cizilmez (gecis sirasinda cakismasin)
  function yerinde(o) {
    const h = hedefKonum(o);
    return h && Math.abs(o.gx - h[0]) < 8 && Math.abs(o.gy - h[1]) < 8;
  }

  function hap(metin, x, y, maxW, altin, boy = 14) {
    ctx.font = font(boy, 800);
    const m = sigdir(metin, maxW - 14);
    if (!m) return;
    const w = ctx.measureText(m).width + 14;
    const cx = sinirla(x, w / 2 + 6, W - w / 2 - 6);
    if (altin) {
      const g = ctx.createLinearGradient(0, y - 11, 0, y + 11);
      g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a900');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(22,8,40,.8)';
    }
    yuvarlakDortgen(cx - w / 2, y - 11, w, 22, 11); ctx.fill();
    ctx.strokeStyle = altin ? '#fff4c0' : 'rgba(255,255,255,.32)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = altin ? '#3a2600' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m, cx, y + 1);
  }

  // Baloncuk; bu karede cizilmis baska bir baloncukla cakisirsa cizilmez
  const balonAlan = [];
  function balonCiz(o, x, y) {
    if (!(o.balonT > 0) || !o.balon) return;
    const a = Math.min(1, o.balonT * 3, (2.6 - o.balonT) * 6);
    ctx.save();
    ctx.font = font(13, 800);
    const w = ctx.measureText(o.balon).width + 16;
    const bx = sinirla(x + 14, 6, W - w - 6);
    if (balonAlan.some((r) => bx < r[0] + r[2] + 4 && r[0] < bx + w + 4 && Math.abs(r[1] - y) < 30)) { ctx.restore(); return; }
    balonAlan.push([bx, y, w]);
    ctx.globalAlpha = Math.max(0, a);
    ctx.fillStyle = '#ffffff';
    yuvarlakDortgen(bx, y - 12, w, 24, 12); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx + 6, y + 8); ctx.lineTo(x + 4, y + 16); ctx.lineTo(bx + 16, y + 10); ctx.fill();
    ctx.fillStyle = '#4b2a78';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(o.balon, bx + 8, y + 1);
    ctx.restore();
  }

  // ============================================================ sahne
  function sahneCiz() {
    const agit = oyun.agit / 100;
    const genlik = 4 + agit * 5 + (oyun.dans > 0 ? 9 : 0);
    const zipOrt = oyun.tasiyicilar.length ? Math.abs(Math.sin(oyun.faz)) * genlik : 0;
    const egim = oyun.tasiyicilar.length ? Math.sin(oyun.faz * 0.5) * (oyun.dans > 0 ? 0.06 : 0.015) : 0;

    // yas tutan kalabalik (soldan saga)
    const kal = oyun.kalabalik.slice().sort((a, b) => a.slot - b.slot);
    for (const k of kal) if (k.o.gx != null) yasTutanCiz(k.o, k.o.gx, k.o.gy);
    if (!kal.length && !oyun.tasiyicilar.length) {
      ctx.save();
      hap('Yorum yaz, törene katıl!', W / 2, 450, 400, false, 16);
      ctx.restore();
    }

    // celenkler (once arka sira)
    for (const c of oyun.celenkler.slice().sort((a, b) => b.slot - a.slot)) celenkCiz(c);

    // arka sira tasiyicilar, tabut, on sira
    const tas = oyun.tasiyicilar;
    const tasCiz = (on) => {
      tas.forEach((o, i) => {
        const yer = TASIYICI_YER[i];
        if (yer.on !== on || o.gx == null) return;
        const zip = Math.abs(Math.sin(oyun.faz + (on ? 0 : 0.35))) * genlik;
        tasiyiciCiz(o, o.gx, o.gy, yer, zip, i === 0 && o.jeton > 0);
      });
    };
    sehpaCiz();
    tasCiz(false);
    tabutCiz(zipOrt, egim);
    // on siradakiler: once yanlar, bas yas tutan en son
    tas.forEach((o, i) => {
      const yer = TASIYICI_YER[i];
      if (!yer.on || i === 0 || o.gx == null) return;
      tasiyiciCiz(o, o.gx, o.gy, yer, Math.abs(Math.sin(oyun.faz)) * genlik, false);
    });
    if (tas[0] && tas[0].gx != null) tasiyiciCiz(tas[0], tas[0].gx, tas[0].gy, TASIYICI_YER[0], Math.abs(Math.sin(oyun.faz)) * genlik, tas[0].jeton > 0);

    // ucan cicekler
    for (const c of par.ucanCicek) {
      if (c.t < 0) continue;
      const p = c.t / c.sure;
      const x = c.x0 + (c.x1 - c.x0) * p;
      const yHedef = oyun.tabutY - zipOrt - 64;
      const y = c.y0 + (yHedef - c.y0) * p - Math.sin(p * Math.PI) * 120;
      cicekCiz(x, y, 6, c.renk);
    }

    // kalabalik etiketleri (3 serit)
    ctx.save();
    for (const k of kal) {
      if (k.o.gx == null || !yerinde(k.o)) continue;
      const serit = k.slot % 3;
      const y = KALABALIK_AYAK - 82 - serit * 24;
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(k.o.gx, y + 11); ctx.lineTo(k.o.gx, KALABALIK_AYAK - 64); ctx.stroke();
      hap(k.o.ad, k.o.gx, y, Math.min(150, KALABALIK_ARALIK * 3 - 10), false);
    }
    if (oyun.fazla > 0) {
      ctx.font = font(13, 800);
      const m = `+${sayi(oyun.fazla)} kişi daha`;
      const w = ctx.measureText(m).width + 18;
      ctx.fillStyle = 'rgba(123,92,214,.92)';
      yuvarlakDortgen(250 - w / 2, KALABALIK_AYAK + 6, w, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m, 250, KALABALIK_AYAK + 19);
    }
    ctx.restore();

    // tasiyici etiketleri: on sira serit 1, arka sira serit 2; bas yas tutan en son
    ctx.save();
    const sirali = tas.map((o, i) => ({ o, i })).filter((q) => q.o.gx != null && yerinde(q.o)).sort((a, b) => (a.i === 0) - (b.i === 0));
    for (const { o, i } of sirali) {
      // serit 1: on yanlar + arka orta; serit 2: bas yas tutan (genis) + arka yanlar
      const ust = i === 1 || i === 2 || i === 3;
      const y = ust ? ON_AYAK + 14 : ON_AYAK + 38;
      const maxW = i === 0 ? 186 : 100;
      hap(i === 0 && o.jeton > 0 ? `👑 ${o.ad}` : o.ad, o.gx, y, maxW, i === 0 && o.jeton > 0);
    }
    ctx.restore();

    // baloncuklar en ustte (once baslayan once cizilir, yer kapar)
    balonAlan.length = 0;
    tas.forEach((o) => { if (o.gx != null) balonCiz(o, o.gx, o.gy - 104); });
    for (const k of kal.slice().sort((p, q) => p.o.balonT - q.o.balonT)) if (k.o.gx != null) balonCiz(k.o, k.o.gx, k.o.gy - 56);
  }

  function yazilarCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    let sira = 0;
    for (const p of par.yazilar) {
      const y = oyun.tabutY - 92 - sira * 32 - Math.min(p.t, 0.3) * 30;
      sira++;
      const s = 1 + p.vurgu * 0.25;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 8, (p.omur - p.t) * 2.5));
      ctx.save();
      ctx.translate(TABUT_X + 120, y);
      ctx.scale(s, s);
      ctx.font = font(28, 900);
      const m = `+${sayi(p.jeton)} 💐`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#3b1468';
      ctx.strokeText(m, 0, 0);
      ctx.fillStyle = '#ffe680';
      ctx.fillText(m, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function parcaciklarCiz() {
    ctx.save();
    ctx.fillStyle = 'rgba(150,215,255,.85)';
    for (const d of par.damla) {
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - 7);
      ctx.quadraticCurveTo(d.x + 4, d.y + 1, d.x, d.y + 4);
      ctx.quadraticCurveTo(d.x - 4, d.y + 1, d.x, d.y - 7);
      ctx.fill();
    }
    for (const p of par.fisek) {
      ctx.globalAlpha = Math.max(0, 1 - p.t / p.omur);
      ctx.fillStyle = p.renk;
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // ============================================================ alt listeler
  function listelerCiz() {
    const y = 812, h = 180;
    // son celenkler
    let x = 12, w = 342;
    cizgiliKutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('💐 SON ÇELENKLER', x + 14, y + 20);
    if (!oyun.sonHediyeler.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 500);
      ctx.fillText('İlk çiçeği sen at!', x + 14, y + 54);
    }
    oyun.sonHediyeler.forEach((a, i) => {
      const yy = y + 50 + i * 31;
      const yeni = Math.max(0, 1 - a.t / 0.6);
      ctx.fillStyle = 'rgba(123,92,214,.38)';
      yuvarlakDortgen(x + 8, yy - 13, w - 16, 26, 8); ctx.fill();
      if (yeni > 0) {
        ctx.globalAlpha = yeni;
        ctx.fillStyle = '#ffffff';
        yuvarlakDortgen(x + 8, yy - 13, w - 16, 26, 8); ctx.fill();
        ctx.globalAlpha = 1;
      }
      const sag = `💎 ${sayi(a.jeton)}`;
      ctx.font = font(14, 800);
      const sagW = ctx.measureText(sag).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe680';
      ctx.fillText(sag, x + w - 16, yy);
      const hd = `${a.hediye}${a.adet > 1 ? ' x' + a.adet : ''}`;
      ctx.font = font(12, 600);
      const hdS = sigdir(hd, 96);
      const hdW = ctx.measureText(hdS).width;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#d9c6ff';
      ctx.fillText(hdS, x + w - 24 - sagW - hdW, yy);
      ctx.font = font(14, 800);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(a.ad, w - 56 - sagW - hdW), x + 18, yy);
    });
    ctx.restore();

    // bas yas tutanlar
    x = 366; w = 342;
    cizgiliKutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('🎩 BAŞ YAS TUTANLAR', x + 14, y + 20);
    const liste = siralama().slice(0, 5);
    if (!liste.length) {
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      ctx.font = font(14, 500);
      ctx.fillText('Hediye atan tabutu omuzlar', x + 14, y + 54);
    }
    const MADALYA = ['#ffd23f', '#d9e2ea', '#e0995a', '#b7a6d9', '#b7a6d9'];
    liste.forEach((o, i) => {
      const yy = y + 48 + i * 27;
      if (i === 0) {
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        yuvarlakDortgen(x + 8, yy - 12, w - 16, 24, 8); ctx.fill();
      }
      ctx.fillStyle = MADALYA[i];
      ctx.beginPath(); ctx.arc(x + 26, yy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1228';
      ctx.font = font(12, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 26, yy + 1);
      const j = `💎 ${sayi(o.jeton)}`;
      ctx.font = font(14, 800);
      const jw = ctx.measureText(j).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#e6dcf5';
      ctx.fillText(j, x + w - 16, yy);
      ctx.textAlign = 'left';
      ctx.font = font(14, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(o.ad, w - 46 - jw - 24), x + 44, yy);
    });
    ctx.restore();
  }

  function ciz() {
    arkaPlanCiz();
    sahneCiz();
    yazilarCiz();
    baslikCiz();
    barlarCiz();
    nasilCiz();
    listelerCiz();
    parcaciklarCiz();
  }

  // ============================================================ panel
  function kiminAyarla(metin) {
    const s = metinTemizle(metin, 40).toLocaleUpperCase('tr');
    oyun.kimin = s || VARSAYILAN_KIMIN;
    oyun.sakaIdx = 0;
    oyun.sakaT = 0;
    kaydet();
  }

  function panel(ui) {
    const k = ui.kutu('Kimin cenazesi');
    const girdi = ui.girdi('Başlık (… CENAZESİ)', { maxlength: '40', placeholder: VARSAYILAN_KIMIN });
    girdi.girdi.value = oyun.kimin;
    const hazir = ui.secim('Hazır seçimler', [['', 'Seç…'], ...HAZIR_KIMIN.map((s) => [s, s])]);
    hazir.secim.addEventListener('change', () => {
      if (!hazir.secim.value) return;
      girdi.girdi.value = hazir.secim.value;
      kiminAyarla(hazir.secim.value);
    });
    k.append(girdi.kap, hazir.kap, ui.satir(
      ui.buton('Uygula', () => { kiminAyarla(girdi.girdi.value); girdi.girdi.value = oyun.kimin; }),
      ui.buton('Varsayılan', () => { girdi.girdi.value = VARSAYILAN_KIMIN; kiminAyarla(VARSAYILAN_KIMIN); })));

    const s = ui.kutu('Tören şatafatı');
    const hedef = ui.girdi('Şatafat hedefi (jeton)', { type: 'number', min: '1', max: '10000000', step: '1' });
    hedef.girdi.value = String(oyun.taban);
    s.append(hedef.kap, ui.satir(ui.buton('Kaydet', () => {
      const v = Math.floor(Number(hedef.girdi.value));
      if (Number.isFinite(v) && v >= 1) {
        oyun.taban = Math.min(10000000, v);
        oyun.hedef = oyun.taban;
        oyun.seviye = 1;
        while (oyun.toplam >= oyun.hedef) { oyun.hedef += oyun.taban; oyun.seviye += 1; }
      }
      hedef.girdi.value = String(oyun.taban);
      kaydet();
    })));

    const d = ui.kutu('Deneme: tören');
    d.append(ui.satir(
      ui.buton('F yaz', () => ui.olay({ tip: 'yorum', ...ui.sahteKisi(), metin: 'F' })),
      ui.buton('RIP yaz', () => ui.olay({ tip: 'yorum', ...ui.sahteKisi(), metin: 'rip' }))),
    ui.satir(ui.buton('Ağıt doldur', () => ui.olay({ tip: 'begeni', ...ui.sahteKisi(), adet: 120 }), 'mavi')));
  }

  function bilgi() {
    const lider = siralama()[0];
    return [
      ['Törende', `${aktifler().length} kişi`],
      ['Taşıyıcı', `${oyun.tasiyicilar.length}/${MAX_TASIYICI}`],
      ['Toplam bağış', `${sayi(oyun.toplam)} jeton`],
      ['Şatafat hedefi', sayi(oyun.hedef)],
      ['Seviye', String(oyun.seviye)],
      ['Ağıt', `%${Math.floor(oyun.agit)}`],
      ['F sayacı', sayi(oyun.fSayaci)],
      ['Baş yas tutan', lider ? `${lider.ad} (${sayi(lider.jeton)})` : '-'],
    ];
  }

  function sifirla() {
    oyun.oyuncular.clear();
    oyun.tasiyicilar = [];
    oyun.kalabalik = [];
    oyun.fazla = 0;
    oyun.celenkler = [];
    oyun.sonHediyeler = [];
    oyun.tabutCicek = [];
    oyun.toplam = 0;
    oyun.hedef = oyun.taban;
    oyun.seviye = 1;
    oyun.fSayaci = 0;
    oyun.agit = 0;
    oyun.agitDoruk = false;
    oyun.liderId = null;
    oyun.dans = 0;
    oyun.tabutAltin = 0;
    oyun.sahneKirli = true;
    par.ucanCicek = []; par.damla = []; par.fisek = []; par.fisekSira = []; par.yazilar = [];
    depo.sil(KAYIT);
    kaydet();
  }

  // ============================================================ demo
  const DEMO_ADLAR = [
    'yaslı_teyze', 'Kerem', 'bekar_ahmet', 'Ayşe🌸', 'telefoncu_ali', 'Zeynep', 'reis34',
    'MehmetBey', 'ağlayan_kedi', 'Elif_k', 'Selin✨', 'yakamoz', 'Burak', 'Ece', 'Cem',
    'Defne', 'sniff_sniff', 'Oğuz', 'İrem', 'Hakan', 'şanssız_efe', 'Pınar', 'tosun',
    'Ahmet Usta Gözyaşı', 'gece_kuşu', 'mendilci', 'Kaan', 'Nehir',
  ];
  const DEMO_YORUMLAR = ['rip', 'F', 'elveda', 'çok gençti', 'başın sağolsun', 'ağla', 'selam', 'dans edin', 'F', 'rip 😭'];
  const DEMO_HEDIYE = [['Gül', 1], ['TikTok', 1], ['Kalp', 5], ['Parfüm', 20], ['Donut', 30], ['Şapka', 99]];

  function demoAdim(k) {
    const mevcut = aktifler();
    const kisiSec = mevcut.length > 4 && Math.random() < 0.5 ? (() => { const o = sec(mevcut); return { id: o.id, ad: o.ad }; })() : k;
    const r = Math.random();
    if (r < 0.38) return { tip: 'yorum', ...kisiSec, metin: sec(DEMO_YORUMLAR) };
    if (r < 0.72) return { tip: 'begeni', ...kisiSec, adet: rndInt(2, 18) };
    if (r < 0.88) return { tip: 'hediye', ...kisiSec, jeton: 1, adet: rndInt(1, 5), metin: sec(['Gül', 'TikTok']) };
    if (r < 0.955) { const h = sec(DEMO_HEDIYE.slice(2, 5)); return { tip: 'hediye', ...kisiSec, jeton: h[1], adet: 1, metin: h[0] }; }
    if (r < 0.966) return { tip: 'hediye', ...kisiSec, jeton: 99, adet: rndInt(1, 2), metin: 'Şapka' };
    if (r < 0.9675) return { tip: 'hediye', ...kisiSec, jeton: 1000, adet: 1, metin: 'Aslan' };
    return { tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...kisiSec };
  }

  // ============================================================ basla
  ayar.pankartY = 328;   // bos gokyuzu: listeleri ve tasiyicilari kapatmasin
  ayar.bildirimY = 252;
  yukle();
  Canli.baslat({
    id: 'cenaze-toreni',
    ad: 'Cenaze Töreni',
    arkaRenk: '#2a1250',
    olay,
    guncelle,
    ciz,
    sifirla,
    sifirlaSorusu: 'Tüm bağışlar, çelenkler, F sayacı ve katılımcılar sıfırlansın mı?',
    bilgi,
    panel,
    demoAdim,
    demoAdlari: DEMO_ADLAR,
    demoAralik: [350, 1200],
    testYorumu: (i) => ['rip', 'F', 'elveda', 'selam'][i % 4],
    kaydet: () => { if (oyun.kayitGerek) kaydet(); },
    testDurum: () => ({
      tasiyici: oyun.tasiyicilar.map((o) => o.ad),
      kalabalik: oyun.kalabalik.length,
      fazla: oyun.fazla,
      celenk: oyun.celenkler.map((c) => ({ ad: c.ad, jeton: c.jeton, slot: c.slot })),
      agit: Math.round(oyun.agit),
      toplam: oyun.toplam,
      hedef: oyun.hedef,
      f: oyun.fSayaci,
      kimin: oyun.kimin,
    }),
    testAyar: (a) => {
      if (a && typeof a.kimin === 'string') kiminAyarla(a.kimin);
      if (a && Number.isFinite(a.agit)) oyun.agit = sinirla(a.agit, 0, 100);
    },
  });
})();
