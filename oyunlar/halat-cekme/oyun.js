/*
 * Halat Cekme - takimli bagis oyunu (canvas, kutuphanesiz)
 * Sanal sahne 720x1280. Alttaki %20 (y > 1024) TikTok yorumlarinin altinda
 * kalir; oraya sadece dekor cizilir.
 *
 * Guvenlik: izleyici adlari yalnizca canvas fillText ve textContent ile yazilir.
 */
(() => {
  'use strict';

  // ============================================================ sabitler
  const W = 720;
  const H = 1280;
  const ZEMIN = 690;            // ayaklarin bastigi cizgi
  const HALAT_Y = 640;          // halatin yuksekligi
  const MERKEZ = 360;
  const KAZANMA_PX = 130;       // bayrak merkezden bu kadar kayinca tur biter
  const CIFTE_SURE = 30;        // son 30 sn: cifte guc
  const BITIS_SURE = 9;         // kazanma kutlamasi
  const GERI_SAYIM = 3;
  const AKTIF_SURE = 5 * 60 * 1000;
  const KAYIT = 'halatCekme.v1';

  const TAKIM = {
    mavi:    { ad: 'MAVİ',    renk: '#2f7df6', koyu: '#163f9a', acik: '#9cc8ff', yon: -1, tus: '1' },
    kirmizi: { ad: 'KIRMIZI', renk: '#ee3a3a', koyu: '#981818', acik: '#ffa3a3', yon: 1,  tus: '2' },
  };
  const DIGER = { mavi: 'kirmizi', kirmizi: 'mavi' };

  // Ortak cekirdekten gelen yardimcilar (ortak/canli.js)
  const {
    ctx, rnd, rndInt, sec, sinirla, simdi, sayi, karma, font,
    yuvarlakDortgen, sigdir, sigacakFont, metinTemizle, adTemizle, idTemizle,
  } = Canli;

  // Yorumdan takim secimi: "1", "mavi", "blue" / "2", "kirmizi", "red"
  function takimSecimi(metin) {
    const s = String(metin || '').toLocaleLowerCase('tr').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
    if (/(^|[^0-9])1([^0-9]|$)/.test(s) || /\b(mavi|blue)\b/.test(s) || s.includes('🔵') || s.includes('💙')) {
      if (/(^|[^0-9])2([^0-9]|$)/.test(s) || /\b(kirmizi|red)\b/.test(s)) return null; // ikisi birden: belirsiz
      return 'mavi';
    }
    if (/(^|[^0-9])2([^0-9]|$)/.test(s) || /\b(kirmizi|red)\b/.test(s) || s.includes('🔴') || s.includes('❤')) return 'kirmizi';
    return null;
  }

  // ============================================================ guc
  // Hediye toplam jetonuna gore cekis gucu. 1 jeton ~%3, 100 jeton ~%52, 1000 jeton ~%95.
  function cekisGucu(jeton) {
    return Math.min(95, 3 * Math.pow(jeton, 0.62));
  }
  const BEGENI_GUCU = 0.12;

  // ============================================================ oyun durumu
  const oyun = {
    zaman: 0,
    p: 0,                  // -100 (mavi kazanir) ... +100 (kirmizi kazanir)
    bekleyen: 0,           // henuz halata aktarilmamis cekis
    devir: 0,              // kutlama sirasinda gelen hediyeler: sonraki tura
    gorunenOfs: 0,         // yumusatilmis halat kaymasi (px)
    durum: 'geri',         // geri | oyun | bitti
    durumT: 0,
    sure: 180,
    kalan: 180,
    tur: 1,
    hedef: 1000,
    toplam: 0,
    hedefTamam: false,
    galibiyet: { mavi: 0, kirmizi: 0 },
    turJeton: { mavi: 0, kirmizi: 0 },
    hamle: { mavi: 0, kirmizi: 0 },
    oyuncular: new Map(),  // id -> {id, ad, takim, turJeton, toplamJeton, son}
    sonuc: null,           // {kazanan, kahraman}
    sarsinti: 0,
    kayitGerek: false,
    sonKayit: 0,
    durumBilgi: { durum: 'baglaniyor', metin: '' },
  };

  const efekt = {
    yazilar: [],
    pankartlar: [],
    konfeti: [],
    camur: [],
    akis: [],        // son hediyeler
    bildirimler: [],
  };

  // ------------------------------------------------------------ kayit
  function kaydet() {
    try {
      const oyuncular = Array.from(oyun.oyuncular.values())
        .filter((o) => o.toplamJeton > 0)
        .sort((a, b) => b.toplamJeton - a.toplamJeton)
        .slice(0, 500)
        .map((o) => ({ id: o.id, ad: o.ad, takim: o.takim, jeton: o.toplamJeton }));
      Canli.depo.yaz(KAYIT, ({
        surum: 1, hedef: oyun.hedef, sure: oyun.sure, toplam: oyun.toplam,
        hedefTamam: oyun.hedefTamam, galibiyet: oyun.galibiyet, tur: oyun.tur, oyuncular,
      }));
    } catch (_) { /* depolama yoksa oyun yine calisir */ }
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    try {
      const v = Canli.depo.oku(KAYIT);
      if (!v || typeof v !== 'object') return;
      const pozitif = (x, varsayilan) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Number(x) : varsayilan);
      oyun.hedef = Math.max(1, pozitif(v.hedef, 1000));
      oyun.sure = sinirla(pozitif(v.sure, 180), 30, 1800);
      oyun.toplam = pozitif(v.toplam, 0);
      oyun.hedefTamam = !!v.hedefTamam && oyun.toplam >= oyun.hedef;
      oyun.tur = Math.max(1, Math.floor(pozitif(v.tur, 1)));
      if (v.galibiyet) {
        oyun.galibiyet.mavi = Math.floor(pozitif(v.galibiyet.mavi, 0));
        oyun.galibiyet.kirmizi = Math.floor(pozitif(v.galibiyet.kirmizi, 0));
      }
      if (Array.isArray(v.oyuncular)) {
        for (const o of v.oyuncular) {
          if (!o || typeof o.id !== 'string' || !TAKIM[o.takim]) continue;
          const id = o.id.slice(0, 64);
          oyun.oyuncular.set(id, { id, ad: adTemizle(o.ad), takim: o.takim, turJeton: 0, toplamJeton: pozitif(o.jeton, 0), son: 0 });
        }
      }
    } catch (_) { /* bozuk kayit yok sayilir */ }
    oyun.kalan = oyun.sure;
  }

  // ------------------------------------------------------------ takimlar
  function aktifUyeler(takim) {
    const sinir = simdi() - AKTIF_SURE;
    return Array.from(oyun.oyuncular.values()).filter((o) => o.takim === takim && o.son > sinir);
  }

  // Halatta gorunecek siralama: bu turda en cok jeton atan en onde
  function halattakiler(takim) {
    return aktifUyeler(takim).sort((a, b) =>
      b.turJeton - a.turJeton || b.toplamJeton - a.toplamJeton || b.son - a.son);
  }

  function zayifTakim() {
    const m = aktifUyeler('mavi').length, k = aktifUyeler('kirmizi').length;
    if (m !== k) return m < k ? 'mavi' : 'kirmizi';
    if (oyun.turJeton.mavi !== oyun.turJeton.kirmizi) return oyun.turJeton.mavi < oyun.turJeton.kirmizi ? 'mavi' : 'kirmizi';
    return Math.random() < 0.5 ? 'mavi' : 'kirmizi';
  }

  // secim: 'mavi' | 'kirmizi' | null (null: varsa mevcut takim, yoksa zayif takim)
  function katil(id, ad, secim, sessiz) {
    let o = oyun.oyuncular.get(id);
    const yeni = !o;
    if (!o) {
      o = { id, ad, takim: secim || zayifTakim(), turJeton: 0, toplamJeton: 0, son: 0 };
      oyun.oyuncular.set(id, o);
    } else if (ad !== 'misafir') {
      o.ad = ad;
    }
    const aktifDegildi = o.son < simdi() - AKTIF_SURE;
    let degisti = false;
    if (secim && secim !== o.takim) { o.takim = secim; degisti = true; }
    o.son = simdi();
    if (!sessiz && (yeni || degisti || aktifDegildi)) {
      bildir(o.ad, degisti ? ` → ${TAKIM[o.takim].ad} takımına geçti` : ` ${TAKIM[o.takim].ad} takımında`, o.takim);
    }
    oyun.kayitGerek = true;
    return o;
  }

  // ------------------------------------------------------------ cekis
  function ciftGucMu() {
    return oyun.durum === 'oyun' && oyun.kalan <= CIFTE_SURE;
  }

  function cek(takim, guc) {
    const yon = TAKIM[takim].yon;
    if (oyun.durum === 'bitti') {
      oyun.devir = sinirla(oyun.devir + yon * guc * 0.5, -40, 40);
    } else {
      oyun.bekleyen += yon * guc;
    }
    oyun.hamle[takim] = Math.min(1, oyun.hamle[takim] + Math.min(1, guc / 20));
  }

  // ------------------------------------------------------------ olaylar
  function olayIsle(o) {
    if (!o || typeof o !== 'object') return;
    const ad = adTemizle(o.ad || o.id);
    const id = idTemizle(o.id, ad);
    const adet = sinirla(Math.floor(Number(o.adet) || 1), 1, 100000);

    switch (o.tip) {
      case 'yorum': {
        katil(id, ad, takimSecimi(o.metin), false);
        break;
      }
      case 'begeni': {
        const u = katil(id, ad, null, true);
        cek(u.takim, adet * BEGENI_GUCU * (ciftGucMu() ? 2 : 1));
        break;
      }
      case 'hediye': {
        const u = katil(id, ad, null, false);
        const jeton = sinirla(Number(o.jeton) || 1, 1, 1e7) * adet;
        const hediyeAdi = o.hediye || metinTemizle(o.metin, 18) || 'Hediye';
        const cift = ciftGucMu();
        u.turJeton += jeton;
        u.toplamJeton += jeton;
        oyun.turJeton[u.takim] += jeton;
        oyun.toplam += jeton;
        oyun.kayitGerek = true;
        cek(u.takim, cekisGucu(jeton) * (cift ? 2 : 1));

        efekt.akis.unshift({ ad: u.ad, takim: u.takim, hediye: hediyeAdi, adet, jeton, t: 0 });
        if (efekt.akis.length > 5) efekt.akis.length = 5;
        yaziEkle(u.takim, jeton, cift);

        if (jeton >= 1000) {
          oyun.sarsinti = 1;
          konfetiPatlat([TAKIM[u.takim].renk, TAKIM[u.takim].acik, '#ffd23f', '#ffffff']);
          pankart(`${u.ad}`, `${sayi(jeton)} jeton! ${TAKIM[u.takim].ad} uçuyor!`, u.takim, 3.2);
        } else if (jeton >= 100) {
          oyun.sarsinti = Math.max(oyun.sarsinti, 0.5);
          pankart(`${u.ad}`, `${sayi(jeton)} jeton · ${TAKIM[u.takim].ad} güçlendi!`, u.takim, 2.6);
        }
        hedefKontrol();
        break;
      }
      case 'takip':
      case 'paylasim': {
        const u = katil(id, ad, null, true);
        bildir(u.ad, o.tip === 'takip' ? ' takip etti ♥' : ' paylaştı ↗', u.takim);
        break;
      }
      default:
        break;
    }
  }

  function hedefKontrol() {
    if (!oyun.hedefTamam && oyun.toplam >= oyun.hedef) {
      oyun.hedefTamam = true;
      konfetiPatlat(['#ffd23f', '#ffffff', '#3bceac', '#ff9f1c', '#c65bff']);
      pankart('BAĞIŞ HEDEFİ TAMAM!', `${sayi(oyun.toplam)} jeton · Hepinize teşekkürler!`, 'altin', 4);
    }
  }

  // ------------------------------------------------------------ tur akisi
  function turuBitir(kazanan) {
    oyun.durum = 'bitti';
    oyun.durumT = 0;
    let kahraman = null;
    if (kazanan) {
      oyun.galibiyet[kazanan] += 1;
      kahraman = halattakiler(kazanan)[0] || null;
      if (kahraman && kahraman.turJeton <= 0) kahraman = null;
      konfetiPatlat([TAKIM[kazanan].renk, TAKIM[kazanan].acik, '#ffffff', '#ffd23f']);
      pankart(`${TAKIM[kazanan].ad} KAZANDI!`,
        kahraman ? `Kahraman: ${kahraman.ad} · ${sayi(kahraman.turJeton)} jeton` : `Tur ${oyun.tur} bitti`,
        kazanan, BITIS_SURE - 1, true);
      for (let i = 0; i < 40; i++) {
        efekt.camur.push({ x: MERKEZ + rnd(-80, 80), y: ZEMIN + 6, vx: rnd(-120, 120), vy: rnd(-380, -160), r: rnd(3, 8), t: 0, omur: rnd(0.8, 1.4) });
      }
    } else {
      pankart('BERABERE!', `Tur ${oyun.tur} bitti`, 'altin', BITIS_SURE - 1, true);
    }
    oyun.sonuc = { kazanan, kahraman };
    oyun.kayitGerek = true;
  }

  function yeniTur(elle) {
    if (elle && oyun.durum === 'oyun') {
      // elle baslatilan yeni tur: sonuc sayilmaz
      bildir('Tur yeniden başlatıldı', '', null);
    }
    if (oyun.durum === 'bitti') oyun.tur += 1;
    oyun.durum = 'geri';
    oyun.durumT = 0;
    oyun.p = 0;
    oyun.bekleyen = oyun.devir;
    oyun.devir = 0;
    oyun.kalan = oyun.sure;
    oyun.turJeton.mavi = 0;
    oyun.turJeton.kirmizi = 0;
    for (const o of oyun.oyuncular.values()) o.turJeton = 0;
    oyun.sonuc = null;
    efekt.pankartlar = efekt.pankartlar.filter((p) => p.stil === 'altin' && p.baslik.startsWith('BAĞIŞ'));
    oyun.kayitGerek = true;
  }

  // ------------------------------------------------------------ efektler
  function bildir(ad, ek, takim) {
    efekt.bildirimler.unshift({ ad, ek, takim, t: 0, omur: 3.5 });
    if (efekt.bildirimler.length > 2) efekt.bildirimler.length = 2;
  }

  function yaziEkle(takim, jeton, cift) {
    const varOlan = efekt.yazilar.find((y) => y.takim === takim && y.t < 0.9);
    if (varOlan) {
      varOlan.jeton += jeton;
      varOlan.cift = varOlan.cift || cift;
      varOlan.t = Math.min(varOlan.t, 0.15);
      varOlan.vurgu = 1;
      return;
    }
    for (const y of efekt.yazilar) if (y.takim === takim) y.t = Math.max(y.t, y.omur - 0.25);
    efekt.yazilar.push({ takim, jeton, cift, t: 0, omur: 1.8, vurgu: 1 });
  }

  function pankart(baslik, alt, stil, omur = 2.8, oncelikli = false) {
    const p = { baslik, alt, stil, t: 0, omur };
    if (oncelikli) {
      if (efekt.pankartlar[0]) efekt.pankartlar[0].t = efekt.pankartlar[0].omur; // mevcut olani kapat
      efekt.pankartlar.splice(1, 0, p);
      return;
    }
    if (efekt.pankartlar.length > 4) efekt.pankartlar.splice(1, 1);
    efekt.pankartlar.push(p);
  }

  function konfetiPatlat(renkler) {
    for (let i = 0; i < 150; i++) {
      efekt.konfeti.push({
        x: rnd(0, W), y: rnd(-220, -10), vx: rnd(-60, 60), vy: rnd(120, 320),
        a: rnd(0, 6), va: rnd(-8, 8), w: rnd(6, 12), h: rnd(4, 8),
        renk: sec(renkler), t: 0, omur: rnd(3, 4.5),
      });
    }
  }

  // ============================================================ dekor
  const dekor = {
    bulutlar: Array.from({ length: 4 }, () => ({ x: rnd(0, W), y: rnd(420, 520), s: rnd(0.6, 1.0), v: rnd(5, 12) })),
    seyirci: Array.from({ length: 46 }, (_, i) => ({ x: i * 16 + rnd(-4, 4), y: rnd(0, 14), renk: sec(['#2f7df6', '#ee3a3a', '#f2c14e', '#ffffff', '#6c5ce7', '#2ecc71']), faz: rnd(0, 6) })),
    cicekler: Array.from({ length: 40 }, () => ({ x: rnd(0, W), y: rnd(1040, 1270), renk: sec(['#ffffff', '#ffd23f', '#ff8fb1', '#b4a7ff']) })),
    otlar: Array.from({ length: 70 }, () => ({ x: rnd(0, W), y: rnd(720, 1270), h: rnd(6, 14) })),
  };

  // ============================================================ cizim
  function arkaPlanCiz() {
    const g = ctx.createLinearGradient(0, 0, 0, 620);
    g.addColorStop(0, '#2b6fc2');
    g.addColorStop(0.6, '#7ab8ea');
    g.addColorStop(1, '#cfe8f7');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, 650);

    for (const b of dekor.bulutlar) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.s, b.s);
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.arc(26, -9, 30, 0, Math.PI * 2);
      ctx.arc(56, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // tribun
    ctx.fillStyle = '#4b5563';
    ctx.fillRect(-30, 566, W + 60, 52);
    ctx.fillStyle = '#374151';
    for (let y = 572; y < 616; y += 11) ctx.fillRect(-30, y, W + 60, 2);
    for (const s of dekor.seyirci) {
      const zip = Math.max(0, Math.sin(oyun.zaman * 5 + s.faz)) * (oyun.sarsinti > 0.2 || oyun.durum === 'bitti' ? 5 : 1.5);
      ctx.fillStyle = s.renk;
      ctx.beginPath(); ctx.arc(s.x, 582 + s.y - zip, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(s.x - 5, 586 + s.y - zip, 10, 10);
    }

    // cim saha
    const c = ctx.createLinearGradient(0, 618, 0, H);
    c.addColorStop(0, '#6cc04f');
    c.addColorStop(1, '#3f8a34');
    ctx.fillStyle = c;
    ctx.fillRect(-30, 618, W + 60, H - 618 + 30);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 8; i++) if (i % 2 === 0) ctx.fillRect(i * 90, 618, 90, H - 618);
    ctx.strokeStyle = '#2f6e27';
    ctx.lineWidth = 2;
    for (const o of dekor.otlar) {
      ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + 2, o.y - o.h); ctx.stroke();
    }
    for (const c2 of dekor.cicekler) {
      ctx.fillStyle = c2.renk;
      ctx.beginPath(); ctx.arc(c2.x, c2.y, 3, 0, Math.PI * 2); ctx.fill();
    }

    // camur cukuru
    ctx.fillStyle = '#5b3a1e';
    ctx.beginPath(); ctx.ellipse(MERKEZ, ZEMIN + 8, 92, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4f2a';
    ctx.beginPath(); ctx.ellipse(MERKEZ, ZEMIN + 6, 80, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.ellipse(MERKEZ - 25, ZEMIN + 2, 18, 4, 0, 0, Math.PI * 2); ctx.fill();

    // kazanma cizgileri
    for (const takim of ['mavi', 'kirmizi']) {
      const x = MERKEZ + TAKIM[takim].yon * KAZANMA_PX;
      ctx.strokeStyle = TAKIM[takim].renk;
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 7]);
      ctx.beginPath(); ctx.moveTo(x, ZEMIN - 14); ctx.lineTo(x, ZEMIN + 40); ctx.stroke();
      ctx.setLineDash([]);
      // bayrak diregi
      ctx.strokeStyle = '#eeeeee';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x, ZEMIN + 40); ctx.lineTo(x, ZEMIN + 72); ctx.stroke();
      ctx.fillStyle = TAKIM[takim].renk;
      ctx.beginPath();
      ctx.moveTo(x, ZEMIN + 40);
      ctx.lineTo(x + TAKIM[takim].yon * 26, ZEMIN + 48);
      ctx.lineTo(x, ZEMIN + 56);
      ctx.fill();
    }
  }

  function baslikCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(38, 900);
    ctx.lineJoin = 'round';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0f2a4d';
    ctx.strokeText('HALAT ÇEKME', MERKEZ, 34);
    const g = ctx.createLinearGradient(0, 16, 0, 54);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffe38a');
    ctx.fillStyle = g;
    ctx.fillText('HALAT ÇEKME', MERKEZ, 34);
    ctx.restore();
  }

  function kutu(x, y, w, h, dolgu = 'rgba(8,22,40,.78)', kenar = 'rgba(255,255,255,.18)') {
    ctx.fillStyle = dolgu;
    yuvarlakDortgen(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = kenar;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function skorCiz() {
    for (const takim of ['mavi', 'kirmizi']) {
      const t = TAKIM[takim];
      const x = takim === 'mavi' ? 12 : 458;
      const y = 64, w = 250, h = 88;
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, t.renk); g.addColorStop(1, t.koyu);
      kutu(x, y, w, h, g, 'rgba(255,255,255,.45)');
      ctx.save();
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.font = font(24, 900);
      ctx.textAlign = 'left';
      ctx.fillText(t.ad, x + 16, y + 24);
      ctx.font = font(15, 700);
      ctx.textAlign = 'right';
      ctx.fillText(`🏆 ${oyun.galibiyet[takim]}`, x + w - 14, y + 24);
      ctx.textAlign = 'left';
      ctx.font = font(13, 600);
      ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.fillText('Bu tur', x + 16, y + 52);
      ctx.font = font(26, 900);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(`💎 ${sayi(oyun.turJeton[takim])}`, w - 100), x + 16, y + 72);
      ctx.font = font(13, 700);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(`${aktifUyeler(takim).length} kişi`, x + w - 14, y + 72);
      ctx.restore();
    }

    // sure
    const cift = ciftGucMu();
    const nabiz = cift ? 1 + Math.max(0, Math.sin(oyun.zaman * 8)) * 0.06 : 1;
    ctx.save();
    ctx.translate(MERKEZ, 108);
    ctx.scale(nabiz, nabiz);
    ctx.fillStyle = cift ? '#d61f1f' : 'rgba(8,22,40,.85)';
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = cift ? '#ffd23f' : 'rgba(255,255,255,.5)';
    ctx.lineWidth = 3;
    ctx.stroke();
    // kalan sure halkasi
    if (oyun.durum === 'oyun') {
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 42, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (oyun.kalan / oyun.sure));
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let metin;
    if (oyun.durum === 'oyun') {
      const k = Math.max(0, Math.ceil(oyun.kalan));
      metin = `${Math.floor(k / 60)}:${String(k % 60).padStart(2, '0')}`;
    } else if (oyun.durum === 'geri') metin = 'HAZIR';
    else metin = 'BİTTİ';
    sigacakFont(metin, 76, 26, 14, 900);
    ctx.fillText(metin, 0, -2);
    ctx.font = font(11, 700);
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.fillText(`TUR ${oyun.tur}`, 0, 24);
    ctx.restore();
  }

  function hedefCiz() {
    const x = 12, y = 162, w = 696, h = 50;
    kutu(x, y, w, h);
    const oran = Math.min(1, oyun.toplam / oyun.hedef);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText(oyun.hedefTamam ? 'BAĞIŞ HEDEFİ TAMAM ✓' : 'BAĞIŞ HEDEFİ', x + 14, y + 16);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${sayi(oyun.toplam)} / ${sayi(oyun.hedef)} jeton  ·  %${Math.floor(oran * 100)}`, x + w - 14, y + 16);
    const bx = x + 14, by = y + 30, bw = w - 28, bh = 12;
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    yuvarlakDortgen(bx, by, bw, bh, 6); ctx.fill();
    if (oran > 0) {
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#ffb347'); g.addColorStop(1, '#ffe34d');
      ctx.fillStyle = g;
      yuvarlakDortgen(bx, by, Math.max(bh, bw * oran), bh, 6); ctx.fill();
      // parlama
      const px = bx + ((oyun.zaman * 160) % (bw + 80)) - 40;
      ctx.save();
      yuvarlakDortgen(bx, by, Math.max(bh, bw * oran), bh, 6); ctx.clip();
      const pg = ctx.createLinearGradient(px - 30, 0, px + 30, 0);
      pg.addColorStop(0, 'rgba(255,255,255,0)'); pg.addColorStop(0.5, 'rgba(255,255,255,.55)'); pg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = pg;
      ctx.fillRect(px - 30, by, 60, bh);
      ctx.restore();
    }
    ctx.restore();
  }

  function takimListeCiz(takim) {
    const t = TAKIM[takim];
    const x = takim === 'mavi' ? 12 : 470, y = 222, w = 238, h = 170;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = t.acik;
    ctx.font = font(14, 800);
    ctx.textAlign = 'left';
    ctx.fillText(`${t.ad} KAHRAMANLAR`, x + 14, y + 20);
    const liste = halattakiler(takim).filter((o) => o.turJeton > 0).slice(0, 4);
    if (!liste.length) {
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.font = font(14, 500);
      ctx.fillText(`Hediye at, ${t.ad.toLocaleLowerCase('tr')}`, x + 14, y + 54);
      ctx.fillText('takımı öne geçir!', x + 14, y + 76);
    }
    liste.forEach((o, i) => {
      const yy = y + 52 + i * 30;
      if (i === 0) {
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        yuvarlakDortgen(x + 8, yy - 14, w - 16, 28, 8); ctx.fill();
      }
      ctx.fillStyle = i === 0 ? '#ffd23f' : t.renk;
      ctx.beginPath(); ctx.arc(x + 24, yy, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i === 0 ? '#3a2600' : '#ffffff';
      ctx.font = font(12, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 24, yy + 1);
      const j = `💎 ${sayi(o.turJeton)}`;
      ctx.font = font(14, 800);
      const jw = ctx.measureText(j).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#dbe8f5';
      ctx.fillText(j, x + w - 14, yy);
      ctx.textAlign = 'left';
      ctx.font = font(14, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(o.ad, w - 42 - jw - 22), x + 40, yy);
    });
    ctx.restore();
  }

  function kurallarCiz() {
    const x = 258, y = 222, w = 204, h = 170;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText('NASIL OYNANIR', x + w / 2, y + 20);
    // takim secimi rozetleri
    const rozet = (cx, yy, takim) => {
      const t = TAKIM[takim];
      ctx.fillStyle = t.renk;
      yuvarlakDortgen(cx - 44, yy - 15, 88, 30, 15); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = font(14, 800);
      ctx.fillText(`${t.tus} yaz`, cx, yy - 1);
      ctx.font = font(9, 700);
    };
    rozet(x + 52, y + 52, 'mavi');
    rozet(x + w - 52, y + 52, 'kirmizi');
    ctx.font = font(13, 600);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    const satirlar = ['🎁 Hediye: güçlü çekiş', '❤ Beğeni: küçük çekiş', `⏱ Son ${CIFTE_SURE} sn: x2 güç`, '🏁 Çizgiye çeken kazanır'];
    satirlar.forEach((s, i) => ctx.fillText(sigdir(s, w - 24), x + 12, y + 86 + i * 21));
    ctx.restore();
  }

  // ------------------------------------------------------------ halat ve cekenler
  function halatOfs() { return oyun.gorunenOfs; }

  function cekenlerHesapla(takim) {
    const t = TAKIM[takim];
    const liste = halattakiler(takim);
    const n = Math.min(6, liste.length);
    const cx = MERKEZ + halatOfs();
    const bas = cx + t.yon * 52;
    const alan = t.yon < 0 ? bas - 18 : (W - 18) - bas;
    const aralik = n > 1 ? Math.min(50, Math.max(22, alan / (n - 1))) : 0;
    const sonuc = [];
    for (let i = 0; i < n; i++) sonuc.push({ o: liste[i], x: bas + t.yon * i * aralik, i });
    return { kisiler: sonuc, fazla: liste.length - n, aralik };
  }

  function halatCiz(cizim) {
    const cx = MERKEZ + halatOfs();
    const titre = (oyun.hamle.mavi + oyun.hamle.kirmizi) * 1.5;
    ctx.save();
    // golge
    ctx.strokeStyle = 'rgba(0,0,0,.18)';
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-10, ZEMIN + 4); ctx.lineTo(W + 10, ZEMIN + 4); ctx.stroke();
    // halat
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-10, HALAT_Y + 2);
    ctx.quadraticCurveTo(cx, HALAT_Y + 6 + Math.sin(oyun.zaman * 30) * titre, W + 10, HALAT_Y + 2);
    ctx.stroke();
    ctx.strokeStyle = '#c4935a';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -halatOfs();
    ctx.stroke();
    ctx.setLineDash([]);
    // orta isaret (kurdele)
    const ky = HALAT_Y + 6;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#7a5600';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 8, ky - 6);
    ctx.lineTo(cx + 8, ky - 6);
    ctx.lineTo(cx + 6, ky + 30);
    ctx.lineTo(cx, ky + 22);
    ctx.lineTo(cx - 6, ky + 30);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();

    // fazla kisi sayisi
    for (const takim of ['mavi', 'kirmizi']) {
      const c = cizim[takim];
      if (c.fazla <= 0 || !c.kisiler.length) continue;
      const son = c.kisiler[c.kisiler.length - 1];
      const x = sinirla(son.x + TAKIM[takim].yon * 30, 30, W - 30);
      ctx.save();
      ctx.font = font(13, 800);
      const m = `+${c.fazla}`;
      const w = ctx.measureText(m).width + 14;
      ctx.fillStyle = TAKIM[takim].koyu;
      yuvarlakDortgen(x - w / 2, ZEMIN + 14, w, 22, 11); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m, x, ZEMIN + 26);
      ctx.restore();
    }
  }

  function cekenCiz(takim, k) {
    const t = TAKIM[takim];
    const o = k.o;
    const h = karma(o.id);
    const yuz = -t.yon;                 // merkeze bakar
    let egim = 0.42 + oyun.hamle[takim] * 0.25 + Math.sin(oyun.zaman * 6 + k.i) * 0.03;
    let x = k.x, kayma = 0, dusme = 0;

    // kaybeden takim camura dogru kayar ve duser
    if (oyun.durum === 'bitti' && oyun.sonuc && oyun.sonuc.kazanan && oyun.sonuc.kazanan !== takim) {
      const tt = Math.min(1, oyun.durumT / 1.2);
      kayma = yuz * tt * (k.i === 0 ? 36 : 22);
      dusme = Math.min(1.25, oyun.durumT * 2.2) * (k.i === 0 ? 1 : 0.6);
      egim = 0.42 - dusme * 1.4;
    } else if (oyun.durum === 'bitti' && oyun.sonuc && oyun.sonuc.kazanan === takim) {
      egim = 0.1 + Math.abs(Math.sin(oyun.zaman * 7 + k.i)) * 0.15; // sevinc
    }
    x += kayma;
    const ayak = ZEMIN;
    ctx.save();
    ctx.translate(x, ayak);
    // golge
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 16, 4, 0, 0, Math.PI * 2); ctx.fill();
    // govde geriye yaslanir (merkezden uzaga)
    ctx.rotate(-yuz * egim);
    const forma = k.i === 0 && o.turJeton > 0 ? t.renk : (h & 1 ? t.renk : t.koyu);
    // bacaklar
    ctx.strokeStyle = '#2b2f3a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, 0); ctx.lineTo(-3, -26);
    ctx.moveTo(6 * yuz, -2); ctx.lineTo(3, -26);
    ctx.stroke();
    // govde
    ctx.fillStyle = forma;
    yuvarlakDortgen(-11, -62, 22, 38, 8); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(13, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.tus, 0, -44);
    // kafa
    const ten = ['#f3c9a0', '#e0ac7e', '#c68b5e', '#8d5a3b', '#f7d7b5'][(h >>> 3) % 5];
    ctx.fillStyle = ten;
    ctx.beginPath(); ctx.arc(0, -74, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ['#2a1b10', '#6b3e1f', '#d9b46a', '#111111'][(h >>> 6) % 4];
    ctx.beginPath(); ctx.arc(0, -78, 11, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(yuz * 5, -75, 1.6, 0, Math.PI * 2); ctx.fill();
    // kahraman tacı
    if (k.i === 0 && o.turJeton > 0) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-9, -86); ctx.lineTo(-9, -96); ctx.lineTo(-4, -90); ctx.lineTo(0, -98);
      ctx.lineTo(4, -90); ctx.lineTo(9, -96); ctx.lineTo(9, -86);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    // kollar: omuzdan halata
    if (dusme < 0.5) {
      const aci = -yuz * egim;
      const omuzX = x + Math.sin(aci) * 54;
      const omuzY = ayak - Math.cos(aci) * 54;
      ctx.save();
      ctx.strokeStyle = forma;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      const elX = x + yuz * 16;
      ctx.beginPath(); ctx.moveTo(omuzX, omuzY); ctx.lineTo(elX, HALAT_Y + 4); ctx.stroke();
      ctx.fillStyle = ten;
      ctx.beginPath(); ctx.arc(elX, HALAT_Y + 4, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // Ad etiketleri: her takimda ilk 3 kisi, farkli yukseklikte; mavi etiketler sola,
  // kirmizi etiketler saga dogru uzar, boylece iki takim etiketleri cakismaz.
  function etiketlerCiz(takim, c) {
    const t = TAKIM[takim];
    for (const k of c.kisiler.slice(0, 3)) {
      const o = k.o;
      const y = 560 - k.i * 26;
      ctx.save();
      ctx.font = font(14, 800);
      const kahraman = k.i === 0 && o.turJeton > 0;
      const yon = t.yon; // -1: etiket sola uzar
      const kenar = k.x - yon * 20; // ic kenar (merkeze yakin)
      const maxW = Math.min(170, yon < 0 ? kenar - 8 : W - 8 - kenar);
      const metin = sigdir(o.ad, maxW - 14);
      if (!metin) { ctx.restore(); continue; }
      const w = ctx.measureText(metin).width + 14;
      const sol = yon < 0 ? kenar - w : kenar;
      ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(k.x, y + 11); ctx.lineTo(k.x, ZEMIN - 100); ctx.stroke();
      if (kahraman) {
        const g = ctx.createLinearGradient(0, y - 11, 0, y + 11);
        g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a900');
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = t.koyu;
      }
      yuvarlakDortgen(sol, y - 11, w, 22, 11); ctx.fill();
      ctx.strokeStyle = kahraman ? '#fff4c0' : 'rgba(255,255,255,.4)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = kahraman ? '#3a2600' : '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(metin, sol + w / 2, y + 1);
      ctx.restore();
    }
  }

  function yazilarCiz(cizim) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of efekt.yazilar) {
      const t = TAKIM[p.takim];
      // cimde, takimin kendi tarafinda (etiketlerle ve camurla cakismaz)
      const x = MERKEZ + t.yon * 200;
      const y = 742 - Math.min(p.t, 0.3) * 40;
      const metin = `+${sayi(p.jeton)}${p.cift ? ' x2' : ''}`;
      const s = 1 + p.vurgu * 0.25;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.t * 8, (p.omur - p.t) * 2.5));
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.font = font(30, 900);
      ctx.lineWidth = 5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = t.koyu;
      ctx.strokeText(metin, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(metin, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function geriSayimCiz() {
    if (oyun.durum !== 'geri') return;
    const kalan = GERI_SAYIM - oyun.durumT;
    const metin = kalan > 0 ? String(Math.ceil(kalan)) : 'ÇEK!';
    const f = kalan > 0 ? 1 - (kalan % 1) : 1;
    ctx.save();
    ctx.globalAlpha = 1 - f * 0.3;
    ctx.translate(MERKEZ, 490);
    ctx.scale(1.2 - f * 0.2, 1.2 - f * 0.2);
    ctx.font = font(64, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f2a4d';
    ctx.strokeText(metin, 0, 0);
    ctx.fillStyle = '#ffd23f';
    ctx.fillText(metin, 0, 0);
    ctx.restore();
  }

  function ciftGucCiz() {
    if (!ciftGucMu()) return;
    ctx.save();
    ctx.translate(MERKEZ, 474);
    const s = 1 + Math.sin(oyun.zaman * 8) * 0.05;
    ctx.scale(s, s);
    ctx.fillStyle = '#d61f1f';
    yuvarlakDortgen(-110, -18, 220, 36, 18); ctx.fill();
    ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(18, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚡ ÇİFTE GÜÇ x2 ⚡', 0, 1);
    ctx.restore();
  }

  function bildirimCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 700);
    efekt.bildirimler.forEach((b, i) => {
      const a = Math.min(1, b.t * 4, (b.omur - b.t) * 2);
      if (a <= 0) return;
      if (i > 0 && oyun.durum === 'geri') return; // geri sayim rakamiyla cakismasin
      const y = 418 + i * 28;
      const metin = sigdir(b.ad, 300 - ctx.measureText(b.ek).width) + b.ek;
      const w = ctx.measureText(metin).width + 20;
      ctx.globalAlpha = a;
      ctx.fillStyle = b.takim ? TAKIM[b.takim].koyu : 'rgba(8,22,40,.8)';
      yuvarlakDortgen(MERKEZ - w / 2, y - 12, w, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(metin, MERKEZ, y + 1);
    });
    ctx.restore();
  }

  function altPanellerCiz() {
    // son hediyeler
    let x = 12, y = 770, w = 342, h = 214;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText('SON HEDİYELER', x + 14, y + 20);
    if (!efekt.akis.length) {
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.font = font(14, 500);
      ctx.fillText('İlk hediyeyi sen at!', x + 14, y + 54);
    }
    efekt.akis.forEach((a, i) => {
      const yy = y + 52 + i * 34;
      const t = TAKIM[a.takim];
      const yeni = Math.max(0, 1 - a.t / 0.6);
      ctx.fillStyle = t.koyu;
      ctx.globalAlpha = 0.85;
      yuvarlakDortgen(x + 8, yy - 14, w - 16, 28, 8); ctx.fill();
      if (yeni > 0) {
        ctx.globalAlpha = yeni;
        ctx.fillStyle = '#ffffff';
        yuvarlakDortgen(x + 8, yy - 14, w - 16, 28, 8); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const sag = `💎 ${sayi(a.jeton)}`;
      ctx.font = font(14, 800);
      const sagW = ctx.measureText(sag).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ffe680';
      ctx.fillText(sag, x + w - 16, yy);
      ctx.textAlign = 'left';
      const hd = `${a.hediye}${a.adet > 1 ? ' x' + a.adet : ''}`;
      ctx.font = font(12, 600);
      const hdW = Math.min(110, ctx.measureText(hd).width);
      ctx.fillStyle = t.acik;
      ctx.fillText(sigdir(hd, 110), x + w - 24 - sagW - hdW, yy);
      ctx.font = font(14, 800);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(a.ad, w - 52 - sagW - hdW), x + 18, yy);
    });
    ctx.restore();

    // en comertler (tum yayin)
    x = 366; w = 342;
    kutu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.font = font(14, 800);
    ctx.fillStyle = '#ffd23f';
    ctx.textAlign = 'left';
    ctx.fillText('EN CÖMERTLER', x + 14, y + 20);
    const liste = Array.from(oyun.oyuncular.values()).filter((o) => o.toplamJeton > 0)
      .sort((a, b) => b.toplamJeton - a.toplamJeton).slice(0, 5);
    if (!liste.length) {
      ctx.fillStyle = 'rgba(255,255,255,.65)';
      ctx.font = font(14, 500);
      ctx.fillText('Henüz bağış yok', x + 14, y + 54);
    }
    const MADALYA = ['#ffd23f', '#d9e2ea', '#e0995a', '#9fb4c8', '#9fb4c8'];
    liste.forEach((o, i) => {
      const yy = y + 52 + i * 34;
      ctx.fillStyle = MADALYA[i];
      ctx.beginPath(); ctx.arc(x + 26, yy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a2230';
      ctx.font = font(13, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 26, yy + 1);
      ctx.fillStyle = TAKIM[o.takim].renk;
      ctx.beginPath(); ctx.arc(x + 46, yy, 5, 0, Math.PI * 2); ctx.fill();
      const j = `💎 ${sayi(o.toplamJeton)}`;
      ctx.font = font(15, 800);
      const jw = ctx.measureText(j).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#dbe8f5';
      ctx.fillText(j, x + w - 16, yy);
      ctx.textAlign = 'left';
      ctx.font = font(15, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(o.ad, w - 60 - jw - 24), x + 58, yy);
    });
    ctx.restore();
  }

  const PANKART_STIL = {
    mavi: { ust: '#5a9bff', alt: '#163f9a', yazi: '#ffffff', kenar: '#cfe2ff' },
    kirmizi: { ust: '#ff6a6a', alt: '#981818', yazi: '#ffffff', kenar: '#ffd0d0' },
    altin: { ust: '#fff1a6', alt: '#ffb700', yazi: '#4a2c00', kenar: '#ffffff' },
  };
  function pankartCiz() {
    const p = efekt.pankartlar[0];
    if (!p) return;
    const st = PANKART_STIL[p.stil] || PANKART_STIL.altin;
    const giris = Math.min(1, p.t / 0.35);
    const cikis = Math.min(1, (p.omur - p.t) / 0.3);
    const olc = giris < 1 ? 0.5 + 0.5 * (1 - Math.pow(1 - giris, 3)) * 1.08 : 1;
    const w = 640, h = 140;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(giris * 1.5, cikis));
    ctx.translate(MERKEZ, 876);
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
    ctx.fillText(sigdir(p.baslik, w - 40), 0, -h * 0.15);
    sigacakFont(p.alt, w - 40, 26, 16, 700);
    ctx.fillText(sigdir(p.alt, w - 40), 0, h * 0.27);
    ctx.restore();
  }

  function parcaciklarCiz() {
    ctx.save();
    for (const c of efekt.camur) {
      ctx.globalAlpha = Math.max(0, 1 - c.t / c.omur);
      ctx.fillStyle = '#6b4423';
      ctx.beginPath(); ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2); ctx.fill();
    }
    for (const k of efekt.konfeti) {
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

  // ============================================================ dongu
  let oncekiZaman = performance.now();
  let saniyeSayac = 0;

  function guncelle(dt) {
    oyun.zaman += dt;
    oyun.durumT += dt;
    oyun.sarsinti = Math.max(0, oyun.sarsinti - dt * 0.9);
    for (const t of ['mavi', 'kirmizi']) oyun.hamle[t] = Math.max(0, oyun.hamle[t] - dt * 1.5);
    for (const b of dekor.bulutlar) { b.x += b.v * dt; if (b.x > W + 100) { b.x = -100; } }

    if (oyun.durum === 'geri') {
      if (oyun.durumT >= GERI_SAYIM + 0.6) { oyun.durum = 'oyun'; oyun.durumT = 0; }
    } else if (oyun.durum === 'oyun') {
      // bekleyen cekisi halata yumusak aktar
      const d = oyun.bekleyen * Math.min(1, dt * 4);
      oyun.p += d;
      oyun.bekleyen -= d;
      // halat yavasca ortaya doner: ondelik korumak icin hediye gerekir
      if (Math.abs(oyun.p) > 0.01) oyun.p -= Math.sign(oyun.p) * Math.min(Math.abs(oyun.p), 0.25 * dt);
      oyun.kalan -= dt;
      if (oyun.p <= -100) { oyun.p = -100; turuBitir('mavi'); }
      else if (oyun.p >= 100) { oyun.p = 100; turuBitir('kirmizi'); }
      else if (oyun.kalan <= 0) {
        oyun.kalan = 0;
        let kazanan = null;
        if (oyun.p < -0.5) kazanan = 'mavi';
        else if (oyun.p > 0.5) kazanan = 'kirmizi';
        else if (oyun.turJeton.mavi !== oyun.turJeton.kirmizi) kazanan = oyun.turJeton.mavi > oyun.turJeton.kirmizi ? 'mavi' : 'kirmizi';
        turuBitir(kazanan);
      }
    } else if (oyun.durum === 'bitti') {
      if (oyun.durumT >= BITIS_SURE) yeniTur(false);
    }

    const hedefOfs = (oyun.p / 100) * KAZANMA_PX;
    oyun.gorunenOfs += (hedefOfs - oyun.gorunenOfs) * Math.min(1, dt * 6);

    saniyeSayac += dt;
    if (saniyeSayac >= 1) {
      saniyeSayac = 0;
      if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
    }

    for (const p of efekt.yazilar) { p.t += dt; p.vurgu = Math.max(0, p.vurgu - dt * 4); }
    efekt.yazilar = efekt.yazilar.filter((p) => p.t < p.omur);
    for (const b of efekt.bildirimler) b.t += dt;
    efekt.bildirimler = efekt.bildirimler.filter((b) => b.t < b.omur);
    for (const a of efekt.akis) a.t += dt;
    if (efekt.pankartlar.length) {
      efekt.pankartlar[0].t += dt;
      if (efekt.pankartlar[0].t >= efekt.pankartlar[0].omur) efekt.pankartlar.shift();
    }
    for (const k of efekt.konfeti) {
      k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 60 * dt; k.a += k.va * dt;
      k.vx += Math.sin(k.t * 3 + k.a) * 20 * dt;
    }
    efekt.konfeti = efekt.konfeti.filter((k) => k.t < k.omur && k.y < H + 20);
    for (const c of efekt.camur) { c.t += dt; c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 700 * dt; }
    efekt.camur = efekt.camur.filter((c) => c.t < c.omur);
  }

  function ciz() {
    ctx.fillStyle = '#5fa94a';
    ctx.fillRect(0, 0, W, H);
    if (oyun.sarsinti > 0) {
      const s = oyun.sarsinti * oyun.sarsinti * 14;
      ctx.translate(rnd(-s, s), rnd(-s, s));
    }
    arkaPlanCiz();
    baslikCiz();
    skorCiz();
    hedefCiz();
    takimListeCiz('mavi');
    kurallarCiz();
    takimListeCiz('kirmizi');

    const cizim = { mavi: cekenlerHesapla('mavi'), kirmizi: cekenlerHesapla('kirmizi') };
    halatCiz(cizim);
    for (const takim of ['mavi', 'kirmizi']) {
      // arkadakiler once
      for (const k of cizim[takim].kisiler.slice().reverse()) cekenCiz(takim, k);
    }
    for (const takim of ['mavi', 'kirmizi']) etiketlerCiz(takim, cizim[takim]);

    ciftGucCiz();
    bildirimCiz();
    geriSayimCiz();
    yazilarCiz(cizim);
    altPanellerCiz();
    pankartCiz();
    parcaciklarCiz();
  }

  // ============================================================ panel ve demo
  const DEMO_ADLAR = [
    'denizkizi', 'Kaptan Murat', 'pehlivan34', 'Ayşe🌊', 'kuvvetli_ali', 'Zeynep', 'reis34',
    'MehmetBey', 'halatKralı', 'Elif_k', 'Kerem', 'yakamoz', 'güreşçi_06', 'Selin✨', 'Burak',
    'martı_kuşu', 'Ece', 'karadeniz61', 'Cem', 'Defne', 'aslan_yürekli', 'Oğuz', 'sampiyon35',
    'mavi_yolcu', 'Ahmet Kaptan Usta Reis', 'gece_kuşu', 'Hakan', 'İrem', 'tosun', 'Pınar',
  ];
  const HEDIYELER = [['Gül', 1], ['TikTok', 1], ['Parfüm', 20], ['Dondurma', 1], ['Kalp', 5], ['Donut', 30], ['Şapka', 99], ['Aslan', 1000]];

  function demoAdim(k) {
    const r = Math.random();
    if (r < 0.3) return { tip: 'yorum', ...k, metin: sec(['1', '2', '1!!', 'mavi', 'kırmızı', 'hadi', 'çek!', '2 2 2']) };
    if (r < 0.62) return { tip: 'begeni', ...k, adet: rndInt(1, 15) };
    if (r < 0.86) return { tip: 'hediye', ...k, jeton: 1, adet: rndInt(1, 5), metin: sec(['Gül', 'TikTok', 'Dondurma']) };
    if (r < 0.95) { const h = sec(HEDIYELER.slice(2, 6)); return { tip: 'hediye', ...k, jeton: h[1], adet: 1, metin: h[0] }; }
    if (r < 0.962) return { tip: 'hediye', ...k, jeton: 99, adet: rndInt(1, 2), metin: 'Şapka' };
    if (r < 0.9635) return { tip: 'hediye', ...k, jeton: 1000, adet: 1, metin: 'Aslan' };
    return { tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...k };
  }

  function hepsiniSifirla() {
    oyun.oyuncular.clear();
    oyun.toplam = 0;
    oyun.hedefTamam = false;
    oyun.galibiyet.mavi = 0;
    oyun.galibiyet.kirmizi = 0;
    oyun.devir = 0;
    efekt.akis = []; efekt.pankartlar = []; efekt.konfeti = []; efekt.yazilar = []; efekt.bildirimler = [];
    oyun.durum = 'geri';
    yeniTur(false);
    oyun.tur = 1;
    Canli.depo.sil(KAYIT);
    kaydet();
  }

  function bilgi() {
    return [
      ['Mavi takım', `${aktifUyeler('mavi').length} kişi`],
      ['Kırmızı takım', `${aktifUyeler('kirmizi').length} kişi`],
      ['Toplam bağış', `${sayi(oyun.toplam)} jeton`],
      ['Tur', `${oyun.tur} (Mavi ${oyun.galibiyet.mavi} - ${oyun.galibiyet.kirmizi} Kırmızı)`],
    ];
  }

  // Panele oyuna ozel kontroller: bagis hedefi, tur suresi, yeni tur, takim secimi
  function panel(ui) {
    const kutu = ui.kutu('Bağış hedefi ve tur');
    const hedef = ui.girdi('Bağış hedefi (jeton)', { type: 'number', min: '1', max: '10000000', step: '1' });
    const sure = ui.girdi('Tur süresi (saniye)', { type: 'number', min: '30', max: '1800', step: '10' });
    hedef.girdi.value = String(oyun.hedef);
    sure.girdi.value = String(oyun.sure);
    const uygula = () => {
      const h = Math.floor(Number(hedef.girdi.value));
      const s = Math.floor(Number(sure.girdi.value));
      if (Number.isFinite(h) && h >= 1) {
        oyun.hedef = Math.min(10000000, h);
        oyun.hedefTamam = oyun.toplam >= oyun.hedef;
      }
      if (Number.isFinite(s) && s >= 30) {
        oyun.sure = Math.min(1800, s);
        if (oyun.durum !== 'oyun') oyun.kalan = oyun.sure;
      }
      hedef.girdi.value = String(oyun.hedef);
      sure.girdi.value = String(oyun.sure);
      kaydet();
    };
    kutu.append(hedef.kap, sure.kap,
      ui.satir(ui.buton('Kaydet', uygula), ui.buton('Yeni tur', () => yeniTur(true))));

    const takim = ui.kutu('Deneme: takım seç');
    takim.append(
      ui.etiket('Paneldeki izleyiciyi bir takıma sok, sonra hediye/beğeni butonlarını kullan.'),
      ui.satir(
        ui.buton('Mavi (1)', () => ui.olay({ tip: 'yorum', ...ui.sahteKisi(), metin: '1' }), 'mavi'),
        ui.buton('Kırmızı (2)', () => ui.olay({ tip: 'yorum', ...ui.sahteKisi(), metin: '2' }), 'kirmizi')));
  }

  // ============================================================ basla
  yukle();
  Canli.baslat({
    id: 'halat-cekme',
    ad: 'Halat Çekme',
    arkaRenk: '#5fa94a',
    olay: olayIsle,
    guncelle,
    ciz,
    sifirla: hepsiniSifirla,
    sifirlaSorusu: 'Tüm bağışlar, galibiyetler ve oyuncular sıfırlansın mı?',
    bilgi,
    panel,
    demoAdim,
    demoAdlari: DEMO_ADLAR,
    demoAralik: [350, 1300],
    testYorumu: (i) => (i % 2 ? '2' : '1'),
    kaydet: () => { if (oyun.kayitGerek) kaydet(); },
    testDurum: () => ({ p: oyun.p, durum: oyun.durum, kalan: oyun.kalan, tur: oyun.tur, toplam: oyun.toplam, turJeton: { ...oyun.turJeton } }),
    // test araclari icin: halat konumu / sure ayari
    testAyar: (a) => { if (a.p != null) oyun.p = a.p; if (a.kalan != null) oyun.kalan = a.kalan; },
  });
})();
