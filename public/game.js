/*
 * Balik Tutma - canvas oyunu (kutuphanesiz)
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
  const ALT_SINIR = H * 0.8;          // 1024: bunun alti dekor
  const YUZEY = 714;                  // deniz yuzeyi
  const ISKELE = 670;                 // iskele ust kenari (ayaklar)
  const MAX_BALIKCI = 12;
  const SESSIZ_SURE = 4 * 60 * 1000;  // 4 dk etkilesim yoksa ayrilir
  const KAYIT = 'balikTutma.v1';
  const YAZI = '"Segoe UI", system-ui, -apple-system, sans-serif';

  const canvas = document.getElementById('sahne');
  const ctx = canvas.getContext('2d');
  let olcek = 1;

  // ============================================================ yardimcilar
  const rnd = (a, b) => a + Math.random() * (b - a);
  const rndInt = (a, b) => Math.floor(rnd(a, b + 1));
  const sec = (dizi) => dizi[Math.floor(Math.random() * dizi.length)];
  const sinirla = (v, a, b) => Math.max(a, Math.min(b, v));
  const simdi = () => Date.now();

  function agirlikliSec(liste) {
    let top = 0;
    for (const [, w] of liste) top += w;
    let r = Math.random() * top;
    for (const [k, w] of liste) { r -= w; if (r <= 0) return k; }
    return liste[liste.length - 1][0];
  }

  function karma(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function kgYazi(kg) {
    if (kg < 1) return kg.toFixed(2).replace('.', ',');
    if (kg < 100) return kg.toFixed(1).replace('.', ',');
    return Math.round(kg).toString();
  }

  function yuvarlakDortgen(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function font(boy, kalinlik = 700) { return `${kalinlik} ${boy}px ${YAZI}`; }

  // Metni verilen genislige sigdirir (sonuna … koyar)
  const sigdirOnbellek = new Map();
  function sigdir(metin, maxW) {
    const anahtar = ctx.font + '|' + maxW + '|' + metin;
    const varOlan = sigdirOnbellek.get(anahtar);
    if (varOlan !== undefined) return varOlan;
    let sonuc = metin;
    if (ctx.measureText(metin).width > maxW) {
      const parca = harfler(metin);
      let n = parca.length;
      while (n > 1 && ctx.measureText(parca.slice(0, n).join('') + '…').width > maxW) n--;
      sonuc = parca.slice(0, n).join('') + '…';
    }
    if (sigdirOnbellek.size > 3000) sigdirOnbellek.clear();
    sigdirOnbellek.set(anahtar, sonuc);
    return sonuc;
  }

  const bolucu = typeof Intl !== 'undefined' && Intl.Segmenter
    ? new Intl.Segmenter('tr', { granularity: 'grapheme' }) : null;
  function harfler(s) {
    if (bolucu) return Array.from(bolucu.segment(s), (p) => p.segment);
    return Array.from(s);
  }

  // ============================================================ ad temizleme
  const KUFURLER = [
    'orospu', 'orspu', 'oruspu', 'amcik', 'amck', 'aminakoy', 'aminako', 'amina', 'amk', 'sikerim',
    'sikeyim', 'siktir', 'sikik', 'sikis', 'sikim', 'yarrak', 'yarak', 'yarram', 'pezevenk',
    'kahpe', 'ibne', 'kaltak', 'gotveren', 'gotunu', 'serefsiz', 'pust', 'kancik', 'dalyarak',
    'fuck', 'fuk', 'shit', 'bitch', 'cunt', 'nigger', 'nigga', 'whore', 'slut', 'pussy',
    'dick', 'cock', 'faggot', 'porn', 'porno', 'sex', 'seks',
  ];
  const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i' };
  function sadelestir(s) {
    return s.toLocaleLowerCase('tr')
      .replace(/ı/g, 'i')
      .normalize('NFKD').replace(/[̀-ͯ]/g, '')
      .replace(/[0134578@$!]/g, (c) => LEET[c])
      .replace(/[^a-z]/g, '')
      .replace(/(.)\1+/g, '$1');
  }
  const KUFUR_SADE = KUFURLER.map(sadelestir);
  function kufurlu(s) {
    const sade = sadelestir(s);
    return KUFUR_SADE.some((k) => sade.includes(k));
  }

  function adTemizle(ham) {
    let s = String(ham == null ? '' : ham);
    s = s.replace(/\p{C}/gu, '')                 // kontrol, bicim (bidi), ozel alan
      .replace(/(\p{M}{2})\p{M}+/gu, '$1')       // zalgo
      .replace(/\s+/g, ' ')
      .trim();
    if (!s || kufurlu(s)) return 'misafir';
    const p = harfler(s);
    if (p.length > 16) s = p.slice(0, 16).join('').trim();
    return s || 'misafir';
  }

  function idTemizle(ham, ad) {
    const s = String(ham == null ? '' : ham).replace(/\p{C}/gu, '').slice(0, 64);
    return s || 'ad:' + ad;
  }

  // ============================================================ baliklar
  const TURLER = {
    hamsi:      { ad: 'Hamsi',        kg: [0.02, 0.06], govde: '#b8cad6', sirt: '#3e6a8a', uzun: 1.0, yuk: 0.30 },
    istavrit:   { ad: 'İstavrit',     kg: [0.08, 0.40], govde: '#c6dade', sirt: '#2f7b84', uzun: 1.0, yuk: 0.36, cizgi: '#e0c050' },
    cipura:     { ad: 'Çipura',       kg: [0.30, 1.60], govde: '#dfe3e6', sirt: '#7b8996', uzun: 1.0, yuk: 0.56, bant: '#e6b93a' },
    levrek:     { ad: 'Levrek',       kg: [0.50, 3.20], govde: '#cfd6dc', sirt: '#55667a', uzun: 1.0, yuk: 0.40 },
    lufer:      { ad: 'Lüfer',        kg: [1.20, 5.50], govde: '#8dbfd2', sirt: '#226b8e', uzun: 1.0, yuk: 0.38 },
    orkinos:    { ad: 'Orkinos',      kg: [25, 90],     govde: '#b4c2d4', sirt: '#1a2c58', uzun: 1.0, yuk: 0.42, orkinos: true },
    kalkan:     { ad: 'Kalkan',       kg: [2.0, 8.0],   govde: '#a8895e', sirt: '#6a5030', uzun: 0.8, yuk: 0.85, yassi: true },
    altin:      { ad: 'Altın Balık',  kg: [15, 40],     govde: '#ffd34d', sirt: '#e08a00', uzun: 1.0, yuk: 0.55, altin: true },
    kopekbaligi:{ ad: 'Köpekbalığı',  kg: [180, 420],   govde: '#a3b0bc', sirt: '#4f5d6a', uzun: 1.0, yuk: 0.30, kopek: true },
  };
  // [tur, agirlik, bereketle buyume]
  const DOGAL = [
    ['hamsi', 34, -0.6], ['istavrit', 28, -0.3], ['cipura', 17, 0.6],
    ['levrek', 15, 0.9], ['lufer', 5, 2.5], ['orkinos', 0.7, 3.5],
  ];

  function balikYap(tur, kgCarpani = 1) {
    const t = TURLER[tur];
    const kg = rnd(t.kg[0], t.kg[1]) * kgCarpani;
    return { tur, kg: Math.round(kg * 100) / 100 };
  }

  function dogalBalik() {
    const b = oyun.bereket;
    const liste = DOGAL.map(([tur, w, buyu]) => [tur, Math.max(0.2, w * (1 + buyu * b))]);
    return balikYap(agirlikliSec(liste), 1 + 0.6 * b);
  }

  function balikBoyu(kg) {
    return sinirla(16 + Math.log2(1 + kg * 4) * 9, 16, 90);
  }

  // Balik cizimi: (x,y) merkez, boy = uzunluk, yon 1 saga bakar
  function balikCiz(x, y, boy, tur, yon, kanat = 0, alfa = 1) {
    const t = TURLER[tur] || TURLER.hamsi;
    const L = boy * t.uzun;
    const Hh = boy * t.yuk;
    ctx.save();
    ctx.globalAlpha *= alfa;
    ctx.translate(x, y);
    ctx.scale(yon, 1);

    if (t.yassi) {
      // kalkan: elmas bicimli yassi balik
      ctx.fillStyle = t.sirt;
      ctx.beginPath();
      ctx.moveTo(-L * 0.62, 0);
      ctx.lineTo(-L * 0.82, -Hh * 0.22 + kanat * 3);
      ctx.lineTo(-L * 0.82, Hh * 0.22 + kanat * 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = t.govde;
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.55, Hh * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(80,55,25,.45)';
      for (let i = 0; i < 7; i++) {
        const a = i * 2.3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * L * 0.3, Math.sin(a) * Hh * 0.25, boy * 0.04, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(L * 0.3, -Hh * 0.12, boy * 0.05, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(L * 0.31, -Hh * 0.12, boy * 0.027, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    if (t.kopek) {
      // kopekbaligi
      ctx.fillStyle = t.sirt;
      ctx.beginPath(); // kuyruk
      ctx.moveTo(-L * 0.42, 0);
      ctx.lineTo(-L * 0.62, -Hh * 1.1 + kanat * 4);
      ctx.lineTo(-L * 0.55, 0);
      ctx.lineTo(-L * 0.6, Hh * 0.7 + kanat * 4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath(); // sirt yuzgeci
      ctx.moveTo(-L * 0.05, -Hh * 0.45);
      ctx.lineTo(-L * 0.12, -Hh * 1.25);
      ctx.lineTo(L * 0.1, -Hh * 0.42);
      ctx.closePath();
      ctx.fill();
      const g = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
      g.addColorStop(0, t.sirt); g.addColorStop(0.55, t.govde); g.addColorStop(1, '#eef2f5');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(L * 0.5, 0);
      ctx.quadraticCurveTo(L * 0.35, -Hh * 0.6, -L * 0.1, -Hh * 0.5);
      ctx.quadraticCurveTo(-L * 0.4, -Hh * 0.3, -L * 0.48, 0);
      ctx.quadraticCurveTo(-L * 0.4, Hh * 0.35, -L * 0.1, Hh * 0.5);
      ctx.quadraticCurveTo(L * 0.35, Hh * 0.55, L * 0.5, 0);
      ctx.fill();
      ctx.fillStyle = t.sirt; // yan yuzgec
      ctx.beginPath();
      ctx.moveTo(L * 0.12, Hh * 0.3);
      ctx.lineTo(-L * 0.05, Hh * 0.95);
      ctx.lineTo(L * 0.02, Hh * 0.32);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,50,60,.6)'; ctx.lineWidth = Math.max(1, boy * 0.006);
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(L * (0.24 - i * 0.03), -Hh * 0.12);
        ctx.lineTo(L * (0.22 - i * 0.03), Hh * 0.12);
        ctx.stroke();
      }
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(L * 0.36, -Hh * 0.12, boy * 0.018, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3a2228'; ctx.lineWidth = Math.max(1.5, boy * 0.008);
      ctx.beginPath(); ctx.moveTo(L * 0.44, Hh * 0.1); ctx.quadraticCurveTo(L * 0.36, Hh * 0.22, L * 0.28, Hh * 0.14); ctx.stroke();
      ctx.restore();
      return;
    }

    // normal balik
    ctx.fillStyle = t.sirt;
    ctx.beginPath(); // kuyruk
    ctx.moveTo(-L * 0.38, 0);
    ctx.lineTo(-L * 0.58, -Hh * 0.55 + kanat * Hh * 0.25);
    ctx.lineTo(-L * 0.52, 0);
    ctx.lineTo(-L * 0.58, Hh * 0.55 + kanat * Hh * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath(); // sirt yuzgeci
    ctx.moveTo(-L * 0.15, -Hh * 0.42);
    ctx.lineTo(-L * 0.02, -Hh * 0.72);
    ctx.lineTo(L * 0.12, -Hh * 0.42);
    ctx.closePath();
    ctx.fill();
    const g = ctx.createLinearGradient(0, -Hh / 2, 0, Hh / 2);
    g.addColorStop(0, t.sirt); g.addColorStop(0.5, t.govde); g.addColorStop(1, t.altin ? '#fff2b0' : '#f4f7f9');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.45, Hh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    if (t.bant) {
      ctx.fillStyle = t.bant;
      ctx.fillRect(L * 0.16, -Hh * 0.28, L * 0.05, Hh * 0.18);
    }
    if (t.cizgi) {
      ctx.strokeStyle = t.cizgi; ctx.lineWidth = Math.max(1, boy * 0.025);
      ctx.beginPath(); ctx.moveTo(-L * 0.35, 0); ctx.lineTo(L * 0.3, -Hh * 0.05); ctx.stroke();
    }
    if (t.orkinos) {
      ctx.fillStyle = '#e8c33a';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-L * (0.18 + i * 0.05), Hh * 0.45);
        ctx.lineTo(-L * (0.2 + i * 0.05), Hh * 0.6);
        ctx.lineTo(-L * (0.22 + i * 0.05), Hh * 0.45);
        ctx.fill();
      }
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(L * 0.28, -Hh * 0.1, Math.max(1.6, boy * 0.06), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(L * 0.295, -Hh * 0.1, Math.max(1, boy * 0.032), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // ============================================================ oyun durumu
  const oyun = {
    zaman: 0,
    bereket: 0,
    oyuncular: new Map(),   // id -> {id, ad, kg, adet}
    balikcilar: [],         // iskeledekiler
    sira: [],               // iskele doluyken bekleyenler
    sonAvlar: [],
    reisId: null,
    sarsinti: 0,
    sonKayit: 0,
    kayitGerek: false,
    durum: { durum: 'baglaniyor', metin: 'Sunucuya bağlanılıyor…' },
  };

  const efekt = {
    yazilar: [],      // +1.8 kg Levrek
    pankartlar: [],   // buyuk duyurular (sirali)
    konfeti: [],
    parilti: [],
    kalpler: [],
    bildirimler: [],  // gokyuzu ortasindaki kucuk bildirimler
    kopekbaligi: null,
  };

  // ------------------------------------------------------------ kayit
  function kaydet() {
    try {
      const liste = Array.from(oyun.oyuncular.values())
        .filter((o) => o.kg > 0)
        .sort((a, b) => b.kg - a.kg)
        .slice(0, 500)
        .map((o) => ({ id: o.id, ad: o.ad, kg: Math.round(o.kg * 100) / 100, adet: o.adet }));
      localStorage.setItem(KAYIT, JSON.stringify({ surum: 1, oyuncular: liste }));
    } catch (_) { /* depolama yoksa oyun yine calisir */ }
    oyun.kayitGerek = false;
    oyun.sonKayit = simdi();
  }

  function yukle() {
    try {
      const veri = JSON.parse(localStorage.getItem(KAYIT) || 'null');
      if (!veri || !Array.isArray(veri.oyuncular)) return;
      for (const o of veri.oyuncular) {
        if (!o || typeof o.id !== 'string') continue;
        const kg = Number(o.kg);
        if (!Number.isFinite(kg) || kg < 0) continue;
        const ad = adTemizle(o.ad);
        oyun.oyuncular.set(o.id.slice(0, 64), { id: o.id.slice(0, 64), ad, kg, adet: Number(o.adet) || 0 });
      }
    } catch (_) { /* bozuk kayit yok sayilir */ }
    const ilk = siralama()[0];
    oyun.reisId = ilk ? ilk.id : null;
  }

  function siralama() {
    return Array.from(oyun.oyuncular.values())
      .filter((o) => o.kg > 0)
      .sort((a, b) => b.kg - a.kg);
  }

  function oyuncu(id, ad) {
    let o = oyun.oyuncular.get(id);
    if (!o) { o = { id, ad, kg: 0, adet: 0 }; oyun.oyuncular.set(id, o); }
    else if (ad && ad !== 'misafir') o.ad = ad;
    return o;
  }

  // ------------------------------------------------------------ balikcilar
  const TENLER = ['#f3c9a0', '#e0ac7e', '#c68b5e', '#8d5a3b', '#f7d7b5', '#b07850'];

  function balikciBul(id) { return oyun.balikcilar.find((b) => b.id === id && !b.ayriliyor); }
  function aktifBalikcilar() { return oyun.balikcilar.filter((b) => !b.ayriliyor); }

  function balikciEkle(id, ad) {
    const h = karma(id);
    const b = {
      id, ad,
      x: 360, hedefX: 360, yon: 1, slot: 0, serit: 0, etiketW: 120,
      durum: 'atiyor', t: 0, bekle: 0,
      bobOfs: rnd(6, 18), bobX: 0, bobY: YUZEY, atBasX: 0, atBasY: 0,
      av: null, bekleyenAv: [], ucY: 0,
      alfa: 0, ayriliyor: false,
      gomlek: `hsl(${h % 360}, 70%, 52%)`,
      pantolon: `hsl(${(h >> 9) % 360}, 30%, 28%)`,
      ten: TENLER[(h >> 5) % TENLER.length],
      sapka: `hsl(${(h >> 13) % 360}, 55%, 45%)`,
      katildi: simdi(),
      sonEtkilesim: simdi(),
      faz: Math.random() * 10,
    };
    oyun.balikcilar.push(b);
    oyuncu(id, ad);
    yerlesimHesapla();
    b.x = b.hedefX;
    b.ucY = ISKELE - 96;
    b.atBasX = b.x + b.yon * 40;
    b.atBasY = ISKELE - 96;
    return b;
  }

  function ayril(b, sebep) {
    if (b.ayriliyor) return;
    b.ayriliyor = true;
    if (sebep) bildir(b.ad, ' ' + sebep);
    yerlesimHesapla();
  }

  function siradanAl() {
    const sinir = simdi() - SESSIZ_SURE;
    oyun.sira = oyun.sira.filter((s) => s.zaman > sinir && !balikciBul(s.id));
    while (aktifBalikcilar().length < MAX_BALIKCI && oyun.sira.length) {
      const s = oyun.sira.shift();
      const b = balikciEkle(s.id, s.ad);
      b.sonEtkilesim = s.zaman;
      bildir(s.ad, ' iskeleye geldi');
    }
  }

  // Lider ortada, digerleri puana gore ortadan kenarlara
  function yerlesimHesapla(hemen = false) {
    oyun.yerlesimGerek = false;
    oyun.sonYerlesim = simdi();
    const liste = aktifBalikcilar().sort((a, b) => {
      const ka = oyuncu(a.id).kg, kb = oyuncu(b.id).kg;
      return kb - ka || a.katildi - b.katildi;
    });
    const n = liste.length;
    if (!n) return;
    const aralik = n > 1 ? Math.min(150, 640 / (n - 1)) : 0;
    const orta = (n - 1) / 2;
    const slotlar = [];
    for (let i = 0; i < n; i++) slotlar.push(i);
    slotlar.sort((a, b) => Math.abs(a - orta) - Math.abs(b - orta) || b - a);
    const serit = aralik === 0 || aralik >= 118 ? 1 : aralik >= 80 ? 2 : 3;
    liste.forEach((b, sira) => {
      const s = slotlar[sira];
      b.slot = s;
      b.hedefX = 360 + (s - orta) * aralik;
      b.yon = s < orta ? -1 : 1;
      b.serit = serit === 1 ? 0 : (s % serit);
      b.etiketW = Math.min(170, n === 1 ? 200 : aralik * serit - 10);
      if (hemen) b.x = b.hedefX;
    });
    oyun.seritSayisi = serit;
  }

  function etiketY(serit) { return ISKELE - 122 - serit * 25; }

  function ucNoktasi(b) {
    return { x: b.x + b.yon * 40, y: b.ucY };
  }

  // ------------------------------------------------------------ avlanma
  function yeniBekleme() {
    return rnd(10, 22) * (1 - 0.5 * oyun.bereket);
  }

  function avHazirla(b, balik) {
    b.bekleyenAv.push(balik);
    if (b.durum === 'bekliyor') b.bekle = Math.min(b.bekle, 0.25);
  }

  function yakala(b) {
    const av = b.av;
    b.av = null;
    if (!av) return;
    const t = TURLER[av.tur];
    const o = oyuncu(b.id, b.ad);
    o.kg += av.kg;
    o.adet += 1;
    oyun.kayitGerek = true;

    const metin = `+${kgYazi(av.kg)} kg ${t.ad}`;
    yaziEkle(b, metin, t.altin || t.kopek ? '#ffd84a' : av.kg >= 5 ? '#7fe3ff' : '#ffffff');
    oyun.sonAvlar.unshift({ ad: b.ad, kg: av.kg, tur: av.tur });
    if (oyun.sonAvlar.length > 4) oyun.sonAvlar.length = 4;

    if (t.altin) {
      konfetiPatlat();
      pankart('ALTIN BALIK!', `${b.ad} · ${kgYazi(av.kg)} kg`, 'altin');
    }
    if (t.kopek) {
      pankart('KÖPEKBALIĞI!', `${b.ad} · ${kgYazi(av.kg)} kg`, 'kopek', 3.6);
      konfetiPatlat();
    }
    oyun.yerlesimGerek = true; // siralama degisimi toplu yapilir (yazilar kaymasin)
    reisKontrol();
  }

  function reisKontrol() {
    const ilk = siralama()[0];
    if (!ilk) return;
    if (ilk.id !== oyun.reisId) {
      oyun.reisId = ilk.id;
      pankart(`Yeni reis: ${ilk.ad}`, `${kgYazi(ilk.kg)} kg`, 'reis');
    }
  }

  function balikciGuncelle(b, dt) {
    b.faz += dt;
    b.x += (b.hedefX - b.x) * Math.min(1, dt * 5);
    if (b.ayriliyor) b.alfa = Math.max(0, b.alfa - dt * 1.4);
    else b.alfa = Math.min(1, b.alfa + dt * 2);

    const tabanUcY = ISKELE - 96;
    const uc = ucNoktasi(b);
    b.t += dt;

    switch (b.durum) {
      case 'atiyor': {
        b.ucY = tabanUcY - Math.sin(Math.min(1, b.t / 0.8) * Math.PI) * 12;
        const p = Math.min(1, b.t / 0.8);
        const hedefX = uc.x + b.yon * b.bobOfs;
        b.bobX = b.atBasX + (hedefX - b.atBasX) * p;
        b.bobY = b.atBasY + (YUZEY - b.atBasY) * p - Math.sin(p * Math.PI) * 50;
        if (p >= 1) {
          b.durum = 'bekliyor';
          b.t = 0;
          b.bekle = b.bekleyenAv.length ? 0.4 : yeniBekleme();
        }
        break;
      }
      case 'bekliyor': {
        b.ucY = tabanUcY;
        b.bobX = uc.x + b.yon * b.bobOfs;
        b.bobY = YUZEY + Math.sin(b.faz * 2.2) * 2;
        b.bekle -= dt;
        if (b.bekle <= 0) {
          b.durum = 'vurdu';
          b.t = 0;
          b.av = b.bekleyenAv.shift() || dogalBalik();
        }
        break;
      }
      case 'vurdu': {
        b.ucY = tabanUcY + 6 + Math.sin(b.t * 40) * 3;
        b.bobX = uc.x + b.yon * b.bobOfs + Math.sin(b.t * 30) * 2;
        b.bobY = YUZEY + 9 + Math.sin(b.t * 25) * 4;
        if (b.t >= 0.7) { b.durum = 'cekiyor'; b.t = 0; b.cekBasX = b.bobX; }
        break;
      }
      case 'cekiyor': {
        const p = Math.min(1, b.t / 1.3);
        const e = 1 - Math.pow(1 - p, 2);
        b.ucY = tabanUcY - 14 * Math.sin(p * Math.PI);
        const hx = uc.x;
        const hy = b.ucY + 34;
        b.bobX = b.cekBasX + (hx - b.cekBasX) * e;
        b.bobY = (YUZEY + 40) + (hy - (YUZEY + 40)) * e;
        if (p >= 1) {
          yakala(b);
          b.durum = 'atiyor';
          b.t = 0;
          b.bobOfs = rnd(6, 18);
          b.atBasX = b.bobX; b.atBasY = b.bobY;
        }
        break;
      }
    }
  }

  // ------------------------------------------------------------ olaylar
  function katil(id, ad, oncelikli) {
    let b = balikciBul(id);
    if (b) { b.sonEtkilesim = simdi(); if (ad !== 'misafir') b.ad = ad; return b; }
    const aktif = aktifBalikcilar();
    if (aktif.length < MAX_BALIKCI) {
      oyun.sira = oyun.sira.filter((s) => s.id !== id);
      b = balikciEkle(id, ad);
      bildir(ad, ' iskeleye geldi');
      return b;
    }
    if (oncelikli) {
      // en az puanli ve uzun suredir sessiz olanin yerini al
      const reis = oyun.reisId;
      const adaylar = aktif.filter((x) => x.id !== reis)
        .sort((a, c) => a.sonEtkilesim - c.sonEtkilesim);
      const sessizler = adaylar.slice(0, Math.max(1, Math.ceil(adaylar.length / 2)));
      sessizler.sort((a, c) => oyuncu(a.id).kg - oyuncu(c.id).kg || a.sonEtkilesim - c.sonEtkilesim);
      const giden = sessizler[0];
      if (giden) {
        ayril(giden, 'yerini bir hediyeciye verdi');
        oyun.sira = oyun.sira.filter((s) => s.id !== id);
        b = balikciEkle(id, ad);
        return b;
      }
    }
    const varOlan = oyun.sira.find((s) => s.id === id);
    if (varOlan) varOlan.zaman = simdi();
    else if (oyun.sira.length < 50) {
      oyun.sira.push({ id, ad, zaman: simdi() });
      bildir(ad, ` sırada (${oyun.sira.length}.)`);
    }
    return null;
  }

  function olayIsle(o) {
    if (!o || typeof o !== 'object') return;
    if (o.tip === 'durum') { durumGuncelle(o); return; }
    const ad = adTemizle(o.ad || o.id);
    const id = idTemizle(o.id, ad);
    const adet = sinirla(Math.floor(Number(o.adet) || 1), 1, 100000);

    switch (o.tip) {
      case 'yorum': {
        const b = katil(id, ad, false);
        if (b && b.durum === 'bekliyor') b.bekle = Math.max(0.5, b.bekle - 4);
        break;
      }
      case 'begeni': {
        oyun.bereket = Math.min(1, oyun.bereket + adet * 0.008);
        const b = balikciBul(id);
        if (b) b.sonEtkilesim = simdi();
        for (let i = 0; i < Math.min(adet, 6); i++) {
          efekt.kalpler.push({ x: rnd(30, 230), y: 236, vy: rnd(-60, -30), vx: rnd(-15, 15), omur: rnd(1, 1.6), t: 0 });
        }
        break;
      }
      case 'hediye': {
        const jeton = sinirla(Number(o.jeton) || 1, 1, 1e7);
        const toplam = jeton * adet;
        const b = katil(id, ad, true);
        if (!b) break;
        b.sonEtkilesim = simdi();
        oyun.bereket = Math.min(1, oyun.bereket + Math.min(0.3, toplam * 0.002));
        if (toplam >= 1000) {
          kopekbaligiGetir(b.ad);
          avHazirla(b, balikYap('kopekbaligi'));
        } else if (toplam >= 100) {
          avHazirla(b, balikYap('altin'));
          parlat(b);
        } else if (toplam >= 10) {
          avHazirla(b, balikYap(Math.random() < 0.5 ? 'lufer' : 'kalkan', 1.2));
          bildir(b.ad, ': büyük av geliyor!');
        } else {
          avHazirla(b, balikYap(Math.random() < 0.5 ? 'cipura' : 'levrek'));
        }
        break;
      }
      case 'takip':
      case 'paylasim': {
        oyun.bereket = Math.min(1, oyun.bereket + 0.05);
        const b = balikciBul(id);
        if (b) b.sonEtkilesim = simdi();
        bildir(ad, o.tip === 'takip' ? ' takip etti ♥' : ' paylaştı ↗');
        break;
      }
      default:
        break;
    }
  }

  // ------------------------------------------------------------ efektler
  function bildir(ad, ek = '') {
    efekt.bildirimler.unshift({ ad, ek, t: 0, omur: 4 });
    if (efekt.bildirimler.length > 4) efekt.bildirimler.length = 4;
  }

  // "+1.8 kg Levrek" yazisi: balikciyi takip eder, yerlesimi her karede
  // yazilarYerlestir() cakismayacak sekilde hesaplar.
  function yaziEkle(b, metin, renk) {
    const kalabalik = aktifBalikcilar().length > 8;
    const boyut = kalabalik ? 15 : 18;
    ctx.font = font(boyut, 800);
    const w = Math.min(240, ctx.measureText(metin).width + 16);
    const h = kalabalik ? 22 : 26;
    efekt.yazilar.push({ b, x: b.x, y: null, w, h, boyut, metin, renk, t: 0, omur: 2.8, sira: yaziSayac++ });
  }
  let yaziSayac = 0;

  function yazilarYerlestir() {
    const taban = etiketY((oyun.seritSayisi || 1) - 1) - 11 - 5; // en ust etiketin ustu
    const yerlesen = [];
    // once gelen yerini korur (titremez), yeni gelen bos ilk yere, gerekirse ustune konur
    const liste = efekt.yazilar.slice().sort((a, c) => a.sira - c.sira);
    for (const p of liste) {
      p.x = sinirla(p.b.x, p.w / 2 + 4, W - p.w / 2 - 4);
      let alt = taban - p.t * 6;
      for (let tur = 0; tur < 20; tur++) {
        const cakisan = yerlesen.find((q) =>
          Math.abs(q.x - p.x) < (q.w + p.w) / 2 + 4 && alt > q.ust - 3 && alt - p.h < q.alt + 3);
        if (!cakisan) break;
        alt = cakisan.ust - 3;
      }
      const hedef = alt - p.h / 2;
      p.y = hedef;
      yerlesen.push({ x: p.x, w: p.w, ust: hedef - p.h / 2, alt: hedef + p.h / 2 });
    }
  }

  const PANKART_STIL = {
    reis: { ust: '#ffe27a', alt: '#f0a800', yazi: '#3a2600', kenar: '#fff6c8' },
    altin: { ust: '#fff1a6', alt: '#ffb700', yazi: '#4a2c00', kenar: '#ffffff' },
    kopek: { ust: '#ff5a4e', alt: '#a3121a', yazi: '#ffffff', kenar: '#ffd0c8' },
  };
  function pankart(baslik, alt, stil, omur = 2.8) {
    if (efekt.pankartlar.length > 5) efekt.pankartlar.splice(1, 1);
    efekt.pankartlar.push({ baslik, alt, stil, t: 0, omur });
  }

  const KONFETI_RENK = ['#ff5a5f', '#ffd23f', '#3bceac', '#4f9dff', '#c65bff', '#ffffff', '#ff9f1c'];
  function konfetiPatlat() {
    for (let i = 0; i < 140; i++) {
      efekt.konfeti.push({
        x: rnd(0, W), y: rnd(-200, -10), vx: rnd(-60, 60), vy: rnd(120, 320),
        a: rnd(0, 6), va: rnd(-8, 8), w: rnd(6, 12), h: rnd(4, 8),
        renk: sec(KONFETI_RENK), t: 0, omur: rnd(3, 4.5),
      });
    }
  }

  function parlat(b) {
    for (let i = 0; i < 24; i++) {
      efekt.parilti.push({ b, ox: rnd(-40, 40), oy: rnd(-90, 20), t: 0, omur: rnd(0.8, 2.2), r: rnd(3, 7) });
    }
  }

  function kopekbaligiGetir(ad) {
    const yon = Math.random() < 0.5 ? 1 : -1;
    efekt.kopekbaligi = { yon, x: yon > 0 ? -320 : W + 320, y: 880, t: 0, sure: 3.4 };
    oyun.sarsinti = 1;
    pankart('DEV KÖPEKBALIĞI GELİYOR!', ad, 'kopek', 2.6);
  }

  // ============================================================ dekor
  const dekor = {
    bulutlar: Array.from({ length: 5 }, (_, i) => ({ x: rnd(0, W), y: rnd(70, 330), s: rnd(0.7, 1.3), v: rnd(6, 14), i })),
    baliklar: Array.from({ length: 11 }, () => yeniDekorBalik(true)),
    kabarciklar: Array.from({ length: 34 }, () => yeniKabarcik(true)),
    yosunlar: Array.from({ length: 16 }, (_, i) => ({ x: 20 + i * 45 + rnd(-12, 12), h: rnd(70, 190), faz: rnd(0, 6), renk: sec(['#2f8f4e', '#3aa35a', '#24733f', '#4cae5d']) })),
    taslar: Array.from({ length: 9 }, () => ({ x: rnd(0, W), r: rnd(10, 28), renk: sec(['#6b6457', '#7d7464', '#5a554b']) })),
  };

  function yeniDekorBalik(ilk) {
    const tur = agirlikliSec([['hamsi', 4], ['istavrit', 3], ['cipura', 2], ['levrek', 2], ['lufer', 1], ['kalkan', 0.6]]);
    const yon = Math.random() < 0.5 ? 1 : -1;
    const boy = tur === 'hamsi' ? rnd(18, 26) : rnd(26, 46);
    return {
      tur, yon, boy,
      x: ilk ? rnd(0, W) : (yon > 0 ? -60 : W + 60),
      y: tur === 'kalkan' ? rnd(1180, 1215) : rnd(YUZEY + 50, 1180),
      v: rnd(25, 60) * (tur === 'kalkan' ? 0.4 : 1),
      faz: rnd(0, 6),
    };
  }
  function yeniKabarcik(ilk) {
    return { x: rnd(0, W), y: ilk ? rnd(YUZEY, H) : rnd(H - 40, H), r: rnd(2, 6), v: rnd(25, 70), faz: rnd(0, 6) };
  }

  function dekorGuncelle(dt) {
    for (const b of dekor.bulutlar) { b.x += b.v * dt; if (b.x > W + 140) { b.x = -140; b.y = rnd(70, 330); } }
    for (let i = 0; i < dekor.baliklar.length; i++) {
      const f = dekor.baliklar[i];
      f.x += f.v * f.yon * dt;
      f.faz += dt;
      if (f.x < -80 || f.x > W + 80) dekor.baliklar[i] = yeniDekorBalik(false);
    }
    for (let i = 0; i < dekor.kabarciklar.length; i++) {
      const k = dekor.kabarciklar[i];
      k.y -= k.v * dt; k.faz += dt;
      if (k.y < YUZEY + 4) dekor.kabarciklar[i] = yeniKabarcik(false);
    }
  }

  // ============================================================ cizim
  function gokyuzuCiz() {
    const g = ctx.createLinearGradient(0, 0, 0, YUZEY);
    g.addColorStop(0, '#3f8fd6');
    g.addColorStop(0.55, '#8cc9ef');
    g.addColorStop(1, '#ffd7a3');
    ctx.fillStyle = g;
    ctx.fillRect(-30, -30, W + 60, YUZEY + 30);

    // gunes
    const gx = 360, gy = 150;
    const gg = ctx.createRadialGradient(gx, gy, 10, gx, gy, 110);
    gg.addColorStop(0, 'rgba(255,240,180,.9)');
    gg.addColorStop(1, 'rgba(255,240,180,0)');
    ctx.fillStyle = gg;
    ctx.beginPath(); ctx.arc(gx, gy, 110, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe58a';
    ctx.beginPath(); ctx.arc(gx, gy, 42, 0, Math.PI * 2); ctx.fill();

    for (const b of dekor.bulutlar) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.s, b.s);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.arc(28, -10, 32, 0, Math.PI * 2);
      ctx.arc(60, 0, 24, 0, Math.PI * 2);
      ctx.arc(30, 10, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // uzak tepeler
    ctx.fillStyle = '#6f9bb5';
    ctx.beginPath();
    ctx.moveTo(0, YUZEY);
    ctx.lineTo(0, YUZEY - 50);
    ctx.quadraticCurveTo(90, YUZEY - 90, 180, YUZEY - 52);
    ctx.quadraticCurveTo(260, YUZEY - 75, 330, YUZEY - 45);
    ctx.quadraticCurveTo(480, YUZEY - 102, 600, YUZEY - 54);
    ctx.quadraticCurveTo(670, YUZEY - 70, 720, YUZEY - 58);
    ctx.lineTo(720, YUZEY);
    ctx.fill();
    ctx.fillStyle = '#5a87a3';
    ctx.beginPath();
    ctx.moveTo(0, YUZEY);
    ctx.lineTo(0, YUZEY - 25);
    ctx.quadraticCurveTo(140, YUZEY - 50, 260, YUZEY - 22);
    ctx.quadraticCurveTo(420, YUZEY - 44, 560, YUZEY - 20);
    ctx.quadraticCurveTo(650, YUZEY - 32, 720, YUZEY - 24);
    ctx.lineTo(720, YUZEY);
    ctx.fill();
  }

  function denizCiz() {
    const g = ctx.createLinearGradient(0, YUZEY, 0, H);
    g.addColorStop(0, '#2b93c9');
    g.addColorStop(0.45, '#17689e');
    g.addColorStop(1, '#0a2f57');
    ctx.fillStyle = g;
    ctx.fillRect(-30, YUZEY, W + 60, H - YUZEY + 30);

    // isik huzmeleri
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) {
      const x = 80 + i * 150 + Math.sin(oyun.zaman * 0.3 + i) * 30;
      ctx.beginPath();
      ctx.moveTo(x, YUZEY);
      ctx.lineTo(x + 50, YUZEY);
      ctx.lineTo(x - 60, H);
      ctx.lineTo(x - 160, H);
      ctx.fill();
    }
    ctx.restore();

    // kum ve taslar
    ctx.fillStyle = '#c9b27a';
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, 1225);
    for (let x = 0; x <= W; x += 60) ctx.quadraticCurveTo(x + 30, 1212 + (x % 120 ? 8 : -6), x + 60, 1226);
    ctx.lineTo(W, H);
    ctx.fill();
    for (const t of dekor.taslar) {
      ctx.fillStyle = t.renk;
      ctx.beginPath(); ctx.ellipse(t.x, 1240, t.r, t.r * 0.6, 0, Math.PI, 0); ctx.fill();
    }

    // yosunlar
    for (const y of dekor.yosunlar) {
      ctx.strokeStyle = y.renk;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(y.x, 1235);
      const s = Math.sin(oyun.zaman * 1.3 + y.faz) * 16;
      ctx.bezierCurveTo(y.x + s, 1235 - y.h * 0.35, y.x - s, 1235 - y.h * 0.7, y.x + s * 0.8, 1235 - y.h);
      ctx.stroke();
    }

    // dekor baliklar
    for (const f of dekor.baliklar) {
      balikCiz(f.x, f.y + Math.sin(f.faz * 2) * 4, f.boy, f.tur, f.yon, Math.sin(f.faz * 8), 0.9);
    }

    // kabarciklar
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 1.5;
    for (const k of dekor.kabarciklar) {
      ctx.beginPath();
      ctx.arc(k.x + Math.sin(k.faz * 3) * 3, k.y, k.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // kopekbaligi gecisi
    const kb = efekt.kopekbaligi;
    if (kb) {
      const p = kb.t / kb.sure;
      const bas = kb.yon > 0 ? -320 : W + 320;
      const son = kb.yon > 0 ? W + 320 : -320;
      kb.x = bas + (son - bas) * p;
      balikCiz(kb.x, kb.y + Math.sin(kb.t * 3) * 14, 560, 'kopekbaligi', kb.yon, Math.sin(kb.t * 6), 1);
    }
  }

  function iskeleCiz() {
    // direkler
    for (let x = 30; x < W; x += 110) {
      ctx.fillStyle = '#5b3b22';
      ctx.fillRect(x - 8, ISKELE + 20, 16, 240);
      ctx.fillStyle = 'rgba(0,0,0,.15)';
      ctx.fillRect(x + 2, ISKELE + 20, 6, 240);
    }
    // yuzey dalgasi (direklerin onunde)
    ctx.fillStyle = 'rgba(160,220,255,.35)';
    ctx.beginPath();
    ctx.moveTo(0, YUZEY + 10);
    for (let x = 0; x <= W; x += 20) ctx.lineTo(x, YUZEY + Math.sin(x * 0.04 + oyun.zaman * 2) * 3);
    ctx.lineTo(W, YUZEY + 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 20) {
      const y = YUZEY + Math.sin(x * 0.04 + oyun.zaman * 2) * 3;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // tahta zemin
    const g = ctx.createLinearGradient(0, ISKELE, 0, ISKELE + 24);
    g.addColorStop(0, '#b07a45');
    g.addColorStop(1, '#7a4e28');
    ctx.fillStyle = g;
    ctx.fillRect(0, ISKELE, W, 24);
    ctx.strokeStyle = 'rgba(60,35,15,.5)';
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath(); ctx.moveTo(x, ISKELE); ctx.lineTo(x, ISKELE + 24); ctx.stroke();
    }
    ctx.fillStyle = '#d29a5c';
    ctx.fillRect(0, ISKELE, W, 3);
  }

  function oltaCiz(b) {
    if (b.alfa <= 0) return;
    ctx.save();
    ctx.globalAlpha = b.alfa;
    const uc = ucNoktasi(b);
    // misina
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(uc.x, uc.y);
    if (b.durum === 'cekiyor' || b.durum === 'vurdu') {
      ctx.lineTo(b.bobX, b.bobY);
    } else {
      const sarkma = b.durum === 'bekliyor' ? 18 : 0;
      ctx.quadraticCurveTo((uc.x + b.bobX) / 2 + b.yon * 6, (uc.y + b.bobY) / 2 + sarkma, b.bobX, b.bobY);
    }
    ctx.stroke();

    if (b.durum === 'cekiyor' && b.av) {
      const kanat = Math.sin(b.faz * 22);
      const boy = balikBoyu(b.av.kg);
      ctx.save();
      ctx.translate(b.bobX, b.bobY + boy * 0.5);
      ctx.rotate(Math.PI / 2 + Math.sin(b.faz * 14) * 0.35);
      balikCiz(0, 0, boy, b.av.tur, -1, kanat, 1);
      ctx.restore();
      if (TURLER[b.av.tur].altin && Math.random() < 0.6) {
        efekt.parilti.push({ b: null, ax: b.bobX + rnd(-20, 20), ay: b.bobY + rnd(0, boy), t: 0, omur: 0.7, r: rnd(2, 5) });
      }
    } else {
      // olta altindaki misina + sandal (samandira)
      if (b.durum === 'bekliyor' || b.durum === 'vurdu') {
        ctx.strokeStyle = 'rgba(255,255,255,.35)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(b.bobX, b.bobY); ctx.lineTo(b.bobX, YUZEY + 55); ctx.stroke();
        ctx.strokeStyle = '#ddd';
        ctx.beginPath(); ctx.arc(b.bobX - 3, YUZEY + 55, 3, 0, Math.PI); ctx.stroke();
      }
      ctx.fillStyle = '#e8352b';
      ctx.beginPath(); ctx.arc(b.bobX, b.bobY, 5.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(b.bobX, b.bobY, 5.5, 0, Math.PI); ctx.fill();
      if (b.durum === 'vurdu') {
        ctx.strokeStyle = 'rgba(255,255,255,.8)';
        ctx.lineWidth = 2;
        const r = 8 + (b.t % 0.35) * 40;
        ctx.globalAlpha = b.alfa * (1 - (b.t % 0.35) / 0.35);
        ctx.beginPath(); ctx.ellipse(b.bobX, YUZEY + 4, r, r * 0.35, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function balikciCiz(b) {
    if (b.alfa <= 0) return;
    const x = b.x, y = ISKELE;
    const reis = b.id === oyun.reisId;
    const nefes = Math.sin(b.faz * 2) * 0.8;
    const geri = b.durum === 'cekiyor' ? -b.yon * 3 : 0;
    ctx.save();
    ctx.globalAlpha = b.alfa;

    // golge
    ctx.fillStyle = 'rgba(0,0,0,.25)';
    ctx.beginPath(); ctx.ellipse(x, y + 2, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
    // bacaklar
    ctx.strokeStyle = b.pantolon;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 2); ctx.lineTo(x - 4 + geri, y - 26);
    ctx.moveTo(x + 5, y - 2); ctx.lineTo(x + 4 + geri, y - 26);
    ctx.stroke();
    // govde
    ctx.fillStyle = b.gomlek;
    yuvarlakDortgen(x - 11 + geri, y - 62 + nefes, 22, 38, 8);
    ctx.fill();
    // kol + olta
    const uc = ucNoktasi(b);
    const elX = x + b.yon * 12 + geri, elY = y - 42;
    ctx.strokeStyle = '#4a2e14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(elX - b.yon * 8, elY + 10);
    const bukul = b.durum === 'cekiyor' || b.durum === 'vurdu' ? 10 : 2;
    ctx.quadraticCurveTo((elX + uc.x) / 2, (elY + uc.y) / 2 - bukul, uc.x, uc.y);
    ctx.stroke();
    ctx.strokeStyle = b.gomlek;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(x + geri, y - 54 + nefes); ctx.lineTo(elX, elY); ctx.stroke();
    ctx.fillStyle = b.ten;
    ctx.beginPath(); ctx.arc(elX, elY, 4, 0, Math.PI * 2); ctx.fill();
    // kafa
    const kx = x + geri, ky = y - 74 + nefes;
    ctx.fillStyle = b.ten;
    ctx.beginPath(); ctx.arc(kx, ky, 11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#222';
    ctx.beginPath(); ctx.arc(kx + b.yon * 5, ky - 1, 1.6, 0, Math.PI * 2); ctx.fill();
    // sapka
    if (reis) {
      ctx.fillStyle = '#ffffff';
      yuvarlakDortgen(kx - 12, ky - 20, 24, 10, 4); ctx.fill();
      ctx.fillStyle = '#1b2433';
      ctx.fillRect(kx - 12, ky - 11, 24, 4);
      ctx.beginPath(); ctx.ellipse(kx + b.yon * 9, ky - 8, 9, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f5b400';
      ctx.beginPath(); ctx.arc(kx, ky - 15, 3, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = b.sapka;
      ctx.beginPath(); ctx.arc(kx, ky - 5, 11, Math.PI, 0); ctx.fill();
      ctx.fillRect(kx - 15, ky - 6, 30, 3);
    }
    ctx.restore();
  }

  function etiketCiz(b) {
    if (b.alfa <= 0) return;
    const reis = b.id === oyun.reisId;
    const y = etiketY(b.serit);
    ctx.save();
    ctx.globalAlpha = b.alfa;
    ctx.font = font(15, 800);
    const metin = sigdir(b.ad, b.etiketW - 14);
    const w = ctx.measureText(metin).width + 14;
    const x = sinirla(b.x, w / 2 + 4, W - w / 2 - 4);
    // etiketten kafaya ince cizgi (ayni seritte degilse kimin oldugu belli olsun)
    if (b.serit > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,.45)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(b.x, y + 11); ctx.lineTo(b.x, ISKELE - 88); ctx.stroke();
    }
    if (reis) {
      const g = ctx.createLinearGradient(0, y - 11, 0, y + 11);
      g.addColorStop(0, '#ffe680'); g.addColorStop(1, '#f2a900');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = 'rgba(10,25,40,.72)';
    }
    yuvarlakDortgen(x - w / 2, y - 11, w, 22, 11);
    ctx.fill();
    if (reis) { ctx.strokeStyle = '#fff4c0'; ctx.lineWidth = 1.5; ctx.stroke(); }
    ctx.fillStyle = reis ? '#3a2600' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(metin, x, y + 1);
    ctx.restore();
  }

  function unlemCiz(b) {
    if (b.durum !== 'vurdu' || b.alfa <= 0) return;
    const x = b.x, y = ISKELE - 98 - Math.abs(Math.sin(b.t * 12)) * 4;
    ctx.save();
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = '#7a4b00';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a2200';
    ctx.font = font(19, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', x, y + 1);
    ctx.restore();
  }

  function panelKutusu(x, y, w, h) {
    ctx.fillStyle = 'rgba(8,24,42,.74)';
    yuvarlakDortgen(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function baslikCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(40, 900);
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#0d3557';
    ctx.lineJoin = 'round';
    ctx.strokeText('BALIK TUTMA', 360, 38);
    const g = ctx.createLinearGradient(0, 18, 0, 58);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#bfe6ff');
    ctx.fillStyle = g;
    ctx.fillText('BALIK TUTMA', 360, 38);
    ctx.restore();
  }

  function solPanelCiz() {
    const x = 12, y = 72, w = 238, h = 318;
    panelKutusu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(14, 800);
    ctx.fillText('NASIL OYNANIR', x + 14, y + 20);
    const kurallar = [
      ['💬', 'Yorum yaz: olta at'],
      ['❤', 'Beğen: bereket artar'],
      ['🎁', 'Hediye: büyük av'],
      ['👑', 'En çok kg: REİS'],
    ];
    ctx.font = font(15, 600);
    kurallar.forEach(([ikon, metin], i) => {
      const yy = y + 44 + i * 22;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(ikon, x + 14, yy);
      ctx.fillText(metin, x + 40, yy);
    });

    // bereket bari
    const by = y + 140;
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(14, 800);
    ctx.fillText('BEREKET', x + 14, by);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`%${Math.round(oyun.bereket * 100)}`, x + w - 14, by);
    ctx.textAlign = 'left';
    const bx = x + 14, bw = w - 28, bh = 16, byy = by + 12;
    ctx.fillStyle = 'rgba(255,255,255,.15)';
    yuvarlakDortgen(bx, byy, bw, bh, 8); ctx.fill();
    if (oyun.bereket > 0.005) {
      const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      g.addColorStop(0, '#ff6f91'); g.addColorStop(0.5, '#ffb347'); g.addColorStop(1, '#ffe34d');
      ctx.fillStyle = g;
      yuvarlakDortgen(bx, byy, Math.max(bh, bw * oyun.bereket), bh, 8); ctx.fill();
      if (oyun.bereket > 0.6) {
        ctx.globalAlpha = 0.35 + Math.sin(oyun.zaman * 6) * 0.25;
        ctx.strokeStyle = '#fff3a0'; ctx.lineWidth = 2;
        yuvarlakDortgen(bx - 1, byy - 1, bw + 2, bh + 2, 9); ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }

    // son avlar
    const sy = y + 196;
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(14, 800);
    ctx.fillText('SON AVLAR', x + 14, sy);
    if (!oyun.sonAvlar.length) {
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.font = font(14, 500);
      ctx.fillText('Henüz av yok', x + 14, sy + 26);
    }
    oyun.sonAvlar.forEach((a, i) => {
      const yy = sy + 26 + i * 24;
      const sag = `${kgYazi(a.kg)} kg ${TURLER[a.tur].ad}`;
      ctx.font = font(13, 600);
      const sagW = ctx.measureText(sag).width;
      ctx.fillStyle = TURLER[a.tur].altin || TURLER[a.tur].kopek ? '#ffd84a' : '#bfe6ff';
      ctx.textAlign = 'right';
      ctx.fillText(sag, x + w - 14, yy);
      ctx.textAlign = 'left';
      ctx.font = font(14, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(a.ad, w - 28 - sagW - 8), x + 14, yy);
    });
    ctx.restore();
  }

  function sagPanelCiz() {
    const x = 470, y = 72, w = 238, h = 222;
    panelKutusu(x, y, w, h);
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd23f';
    ctx.font = font(14, 800);
    ctx.textAlign = 'left';
    ctx.fillText('İLK 5 REİS', x + 14, y + 20);
    const ilk5 = siralama().slice(0, 5);
    const MADALYA = ['#ffd23f', '#d9e2ea', '#e0995a', '#7fb7e0', '#7fb7e0'];
    if (!ilk5.length) {
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.font = font(14, 500);
      ctx.fillText('Yorum yaz, ilk sen ol!', x + 14, y + 52);
    }
    ilk5.forEach((o, i) => {
      const yy = y + 52 + i * 34;
      if (i === 0) {
        ctx.fillStyle = 'rgba(255,210,63,.16)';
        yuvarlakDortgen(x + 8, yy - 15, w - 16, 30, 8); ctx.fill();
      }
      ctx.fillStyle = MADALYA[i];
      ctx.beginPath(); ctx.arc(x + 24, yy, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a2230';
      ctx.font = font(13, 900);
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x + 24, yy + 1);
      const kg = `${kgYazi(o.kg)} kg`;
      ctx.font = font(14, 800);
      const kgW = ctx.measureText(kg).width;
      ctx.textAlign = 'right';
      ctx.fillStyle = i === 0 ? '#ffe680' : '#bfe6ff';
      ctx.fillText(kg, x + w - 14, yy);
      ctx.textAlign = 'left';
      ctx.font = font(15, 700);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(sigdir(o.ad, w - 46 - kgW - 22), x + 42, yy);
    });
    ctx.restore();

    // balikci sayisi
    const n = aktifBalikcilar().length;
    const s = oyun.sira.length;
    ctx.save();
    panelKutusu(x, y + h + 10, w, 34);
    ctx.font = font(14, 700);
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(`İskele ${n}/${MAX_BALIKCI}${s ? `  ·  Sırada ${s}` : ''}`, x + w / 2, y + h + 27);
    ctx.restore();
  }

  function bildirimCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = font(13, 700);
    efekt.bildirimler.forEach((b, i) => {
      const a = Math.min(1, b.t * 4, (b.omur - b.t) * 2);
      if (a <= 0) return;
      const y = 228 + i * 30;
      const metin = sigdir(b.ad, 196 - ctx.measureText(b.ek).width) + b.ek;
      const w = ctx.measureText(metin).width + 18;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgba(8,24,42,.7)';
      yuvarlakDortgen(360 - w / 2, y - 12, w, 24, 12); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(metin, 360, y + 1);
    });
    ctx.restore();
  }

  function yazilarCiz() {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // eskiler once, yeniler ustte cizilir
    for (const p of efekt.yazilar) {
      if (p.y == null) continue;
      const a = Math.min(1, p.t * 6, (p.omur - p.t) * 2.5);
      const s = p.t < 0.2 ? 0.6 + p.t * 2 : 1;
      ctx.globalAlpha = Math.max(0, a);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(s, s);
      ctx.fillStyle = 'rgba(5,20,35,.86)';
      yuvarlakDortgen(-p.w / 2, -p.h / 2, p.w, p.h, p.h / 2); ctx.fill();
      ctx.font = font(p.boyut, 800);
      ctx.fillStyle = p.renk;
      ctx.fillText(sigdir(p.metin, p.w - 12), 0, 1);
      ctx.restore();
    }
    ctx.restore();
  }

  function pankartCiz() {
    const p = efekt.pankartlar[0];
    if (!p) return;
    const st = PANKART_STIL[p.stil] || PANKART_STIL.reis;
    const giris = Math.min(1, p.t / 0.35);
    const cikis = Math.min(1, (p.omur - p.t) / 0.3);
    const olc = giris < 1 ? 0.5 + 0.5 * (1 - Math.pow(1 - giris, 3)) * 1.08 : 1;
    const buyuk = p.stil === 'kopek';
    const w = buyuk ? 660 : 580, h = buyuk ? 150 : 120;
    const cy = 870;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(giris * 1.5, cikis));
    ctx.translate(360, cy);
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
    let boyut = buyuk ? 50 : 42;
    ctx.font = font(boyut, 900);
    while (boyut > 24 && ctx.measureText(p.baslik).width > w - 40) { boyut -= 2; ctx.font = font(boyut, 900); }
    ctx.fillText(sigdir(p.baslik, w - 40), 0, -h * 0.14);
    ctx.font = font(buyuk ? 28 : 24, 700);
    ctx.fillText(sigdir(p.alt, w - 40), 0, h * 0.27);
    ctx.restore();
  }

  function parcaciklarCiz() {
    ctx.save();
    for (const k of efekt.konfeti) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (k.omur - k.t));
      ctx.translate(k.x, k.y);
      ctx.rotate(k.a);
      ctx.fillStyle = k.renk;
      ctx.fillRect(-k.w / 2, -k.h / 2, k.w, k.h * Math.abs(Math.cos(k.a * 1.7)) + 1);
      ctx.restore();
    }
    for (const p of efekt.parilti) {
      const x = p.b ? p.b.x + p.ox : p.ax;
      const y = p.b ? ISKELE - 70 + p.oy - p.t * 20 : p.ay;
      const a = Math.sin((p.t / p.omur) * Math.PI);
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6b0';
      ctx.beginPath();
      ctx.moveTo(x, y - p.r * 2); ctx.lineTo(x + p.r * 0.5, y); ctx.lineTo(x, y + p.r * 2); ctx.lineTo(x - p.r * 0.5, y);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - p.r * 2, y); ctx.lineTo(x, y + p.r * 0.5); ctx.lineTo(x + p.r * 2, y); ctx.lineTo(x, y - p.r * 0.5);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.font = font(18, 700);
    ctx.textAlign = 'center';
    for (const k of efekt.kalpler) {
      ctx.globalAlpha = Math.max(0, 1 - k.t / k.omur);
      ctx.fillStyle = '#ff5c8a';
      ctx.fillText('❤', k.x, k.y);
    }
    ctx.restore();
  }

  // ============================================================ dongu
  let oncekiZaman = performance.now();
  let saniyeSayac = 0;

  function guncelle(dt) {
    oyun.zaman += dt;
    oyun.bereket = Math.max(0, oyun.bereket - dt * 0.01);  // ~100 sn'de tamamen soner
    oyun.sarsinti = Math.max(0, oyun.sarsinti - dt * 0.7);
    dekorGuncelle(dt);

    for (const b of oyun.balikcilar) balikciGuncelle(b, dt);
    oyun.balikcilar = oyun.balikcilar.filter((b) => !(b.ayriliyor && b.alfa <= 0));

    saniyeSayac += dt;
    if (saniyeSayac >= 1) {
      saniyeSayac = 0;
      const sinir = simdi() - SESSIZ_SURE;
      for (const b of aktifBalikcilar()) {
        if (b.sonEtkilesim < sinir && b.durum !== 'cekiyor' && b.durum !== 'vurdu') ayril(b, 'iskeleden ayrıldı');
      }
      siradanAl();
      if (oyun.yerlesimGerek && simdi() - (oyun.sonYerlesim || 0) > 5000) yerlesimHesapla();
      if (oyun.kayitGerek && simdi() - oyun.sonKayit > 3000) kaydet();
      panelGuncelle();
    }

    for (const p of efekt.yazilar) p.t += dt;
    efekt.yazilar = efekt.yazilar.filter((p) => p.t < p.omur);
    yazilarYerlestir();
    for (const b of efekt.bildirimler) b.t += dt;
    efekt.bildirimler = efekt.bildirimler.filter((b) => b.t < b.omur);
    if (efekt.pankartlar.length) {
      efekt.pankartlar[0].t += dt;
      if (efekt.pankartlar[0].t >= efekt.pankartlar[0].omur) efekt.pankartlar.shift();
    }
    for (const k of efekt.konfeti) {
      k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; k.vy += 60 * dt; k.a += k.va * dt;
      k.vx += Math.sin(k.t * 3 + k.a) * 20 * dt;
    }
    efekt.konfeti = efekt.konfeti.filter((k) => k.t < k.omur && k.y < H + 20);
    for (const p of efekt.parilti) p.t += dt;
    efekt.parilti = efekt.parilti.filter((p) => p.t < p.omur && (!p.b || p.b.alfa > 0));
    for (const k of efekt.kalpler) { k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; }
    efekt.kalpler = efekt.kalpler.filter((k) => k.t < k.omur);
    if (efekt.kopekbaligi) {
      efekt.kopekbaligi.t += dt;
      if (efekt.kopekbaligi.t < 1.6) oyun.sarsinti = Math.max(oyun.sarsinti, 0.8);
      if (efekt.kopekbaligi.t >= efekt.kopekbaligi.sure) efekt.kopekbaligi = null;
    }
  }

  function ciz() {
    ctx.setTransform(olcek, 0, 0, olcek, 0, 0);
    ctx.fillStyle = '#3f8fd6';
    ctx.fillRect(0, 0, W, H);
    if (oyun.sarsinti > 0) {
      const s = oyun.sarsinti * oyun.sarsinti * 16;
      ctx.translate(rnd(-s, s), rnd(-s, s));
    }
    gokyuzuCiz();
    denizCiz();
    iskeleCiz();
    solPanelCiz();
    sagPanelCiz();
    baslikCiz();
    bildirimCiz();

    const sirali = oyun.balikcilar.slice().sort((a, b) => a.x - b.x);
    for (const b of sirali) oltaCiz(b);
    for (const b of sirali) balikciCiz(b);
    // reis etiketi en uste
    const etiketler = sirali.slice().sort((a, b) => (a.id === oyun.reisId) - (b.id === oyun.reisId) || b.serit - a.serit);
    for (const b of etiketler) etiketCiz(b);
    for (const b of sirali) unlemCiz(b);

    yazilarCiz();
    pankartCiz();
    parcaciklarCiz();
  }

  function dongu(t) {
    const dt = Math.min(0.05, Math.max(0, (t - oncekiZaman) / 1000));
    oncekiZaman = t;
    guncelle(dt);
    ciz();
    requestAnimationFrame(dongu);
  }

  // ============================================================ ekran boyutu
  function boyutla() {
    const alan = document.getElementById('sahneAlan');
    const r = alan.getBoundingClientRect();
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

  // ============================================================ panel
  const $ = (id) => document.getElementById(id);
  const DURUM_METIN = {
    baglaniyor: 'Bağlanıyor', bagli: 'Bağlı', yayin_bekleniyor: 'Yayın bekleniyor',
    hata: 'Hata', demo: 'Demo', sunucu_yok: 'Sunucu yok',
  };

  function durumGuncelle(d) {
    oyun.durum = d;
    const nokta = $('durumNokta');
    nokta.className = 'nokta ' + String(d.durum || '').replace(/[^a-z_]/g, '');
    const baslik = DURUM_METIN[d.durum] || 'Durum';
    $('durumMetin').textContent = `${baslik}: ${String(d.metin || '').slice(0, 200)}`;
    if (d.demo && !demo.elleKapatildi && !demo.acik) demoAc(true);
  }

  function panelGuncelle() {
    $('bilgiBalikci').textContent = `${aktifBalikcilar().length}/${MAX_BALIKCI}`;
    $('bilgiSira').textContent = String(oyun.sira.length);
    $('bilgiBereket').textContent = `%${Math.round(oyun.bereket * 100)}`;
    const reis = oyun.reisId && oyun.oyuncular.get(oyun.reisId);
    $('bilgiReis').textContent = reis ? `${reis.ad} (${kgYazi(reis.kg)} kg)` : '-';
  }

  // ------------------------------------------------------------ demo
  const DEMO_ADLAR = [
    'denizkizi', 'Kaptan Murat', 'olta_ustasi', 'Ayşe🌊', 'balikci_ali', 'Zeynep', 'reis34',
    'MehmetBey', 'hamsi.sever', 'Elif_k', 'Kerem', 'yakamoz', 'lufer_avcisi', 'Selin✨', 'Burak',
    'martı_kuşu', 'Ece', 'karadeniz61', 'Cem', 'Defne', 'istavritKralı', 'Oğuz', 'çipuracı',
    'mavi_yolcu', 'Ahmet Kaptan Usta Reis', 'gece_balikcisi',
  ];
  const DEMO_YORUMLAR = ['selam', 'merhaba', 'olta at!', 'hadi balık', 'vay be', '🐟🐟', 'reis olacağım', 'süper'];
  const demo = { acik: false, elleKapatildi: false, zamanlayici: null };

  function demoKisi(havuz = DEMO_ADLAR.length) {
    const i = Math.floor(Math.random() * havuz);
    return { id: 'demo_' + i, ad: DEMO_ADLAR[i] };
  }

  function demoAdim() {
    const r = Math.random();
    const mevcut = aktifBalikcilar();
    const k = mevcut.length && Math.random() < 0.55
      ? (() => { const b = sec(mevcut); return { id: b.id, ad: b.ad }; })()
      : demoKisi();
    if (r < 0.55) olayIsle({ tip: 'yorum', ...k, metin: sec(DEMO_YORUMLAR) });
    else if (r < 0.82) olayIsle({ tip: 'begeni', ...k, adet: rndInt(1, 15) });
    else if (r < 0.93) olayIsle({ tip: 'hediye', ...k, jeton: 1, adet: rndInt(1, 5) });
    else if (r < 0.965) olayIsle({ tip: 'hediye', ...k, jeton: sec([5, 10, 20, 30]), adet: 1 });
    else if (r < 0.973) olayIsle({ tip: 'hediye', ...k, jeton: sec([100, 199, 299]), adet: 1 });
    else if (r < 0.9745) olayIsle({ tip: 'hediye', ...k, jeton: 1000, adet: 1 });
    else olayIsle({ tip: Math.random() < 0.6 ? 'takip' : 'paylasim', ...k });
  }

  function demoDongu() {
    if (!demo.acik) return;
    demoAdim();
    demo.zamanlayici = setTimeout(demoDongu, rnd(500, 1900));
  }

  function demoAc(ac) {
    demo.acik = ac;
    clearTimeout(demo.zamanlayici);
    const btn = $('btnDemo');
    btn.textContent = `Otomatik demo: ${ac ? 'Açık' : 'Kapalı'}`;
    btn.setAttribute('aria-pressed', String(ac));
    if (ac) demo.zamanlayici = setTimeout(demoDongu, 300);
  }

  function sahteKisi() {
    const girilen = $('sahteAd').value.trim();
    if (girilen) return { id: 'panel:' + girilen.slice(0, 40), ad: girilen };
    return demoKisi();
  }

  function sifirla() {
    oyun.oyuncular.clear();
    oyun.balikcilar = [];
    oyun.sira = [];
    oyun.sonAvlar = [];
    oyun.reisId = null;
    oyun.bereket = 0;
    efekt.yazilar = []; efekt.pankartlar = []; efekt.konfeti = []; efekt.parilti = [];
    efekt.bildirimler = []; efekt.kalpler = []; efekt.kopekbaligi = null;
    try { localStorage.removeItem(KAYIT); } catch (_) {}
    panelGuncelle();
  }

  function panelBagla() {
    $('btnYorum').addEventListener('click', () => {
      const k = sahteKisi();
      olayIsle({ tip: 'yorum', ...k, metin: $('sahteYorum').value || 'selam' });
    });
    $('btnBegeni').addEventListener('click', () => {
      const k = sahteKisi();
      olayIsle({ tip: 'begeni', ...k, adet: 20 });
    });
    document.querySelectorAll('button.hediye').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = sahteKisi();
        olayIsle({ tip: 'hediye', ...k, jeton: Number(btn.dataset.jeton) || 1, adet: 1, metin: 'Test' });
      });
    });
    $('btnDemo').addEventListener('click', () => {
      demo.elleKapatildi = demo.acik;
      demoAc(!demo.acik);
    });
    $('btnSifirla').addEventListener('click', () => {
      if (window.confirm('Tüm puanlar ve iskele sıfırlansın mı?')) sifirla();
    });
  }

  function yayinModu() {
    document.body.classList.toggle('yayin', location.hash === '#yayin');
    boyutla();
  }

  // ============================================================ sunucu olaylari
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
        durumGuncelle({ durum: 'sunucu_yok', metin: 'Sunucuya ulaşılamıyor, tekrar deneniyor…', demo: oyun.durum.demo });
      }
    };
  }

  // ============================================================ basla
  yukle();
  panelBagla();
  window.addEventListener('resize', boyutla);
  window.addEventListener('hashchange', yayinModu);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && location.hash === '#yayin') {
      history.replaceState(null, '', location.pathname + location.search);
      yayinModu();
    }
  });
  window.addEventListener('beforeunload', () => { if (oyun.kayitGerek) kaydet(); });
  yayinModu();
  panelGuncelle();
  sunucuyaBaglan();
  requestAnimationFrame(dongu);

  // test ve hata ayiklama icin (yalnizca yerel sayfa)
  window.balikOyun = {
    olay: olayIsle,
    sifirla,
    demo: demoAc,
    durum: () => ({
      balikci: aktifBalikcilar().map((b) => ({ ad: b.ad, x: Math.round(b.x), serit: b.serit, durum: b.durum })),
      sira: oyun.sira.length,
      bereket: oyun.bereket,
      reis: oyun.reisId,
    }),
  };
})();
