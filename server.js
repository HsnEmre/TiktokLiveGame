'use strict';
/*
 * TikTok Canli Oyunlar - ortak sunucu
 *
 *   node server.js kullaniciadi           gercek yayina baglanir
 *   node server.js --demo                 sahte izleyicilerle calisir
 *   --oyun halat-cekme                    --ac ile dogrudan bu oyunu acar
 *   --port 8787                           port secimi
 *   --ac                                  tarayiciyi acar
 *
 * Tum oyunlar ayni sunucudan calisir: /oyunlar/<oyun-id>/
 * Tek bagimlilik: tiktok-live-connector (sadece canli modda, tembel yuklenir).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// URL'deki ilk klasor -> diskteki kok klasor. Digerleri anasayfadan sunulur.
const KOKLER = {
  ortak: path.join(__dirname, 'ortak'),
  oyunlar: path.join(__dirname, 'oyunlar'),
};
const ANASAYFA = path.join(__dirname, 'anasayfa');
const OYUNLAR = KOKLER.oyunlar;
const VARSAYILAN_PORT = 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

// ---------------------------------------------------------------- argumanlar

function kullaniciTemizle(girdi) {
  let s = String(girdi || '').trim();
  const link = s.match(/tiktok\.com\/@([^/?#\s]+)/i);
  if (link) s = link[1];
  s = s.replace(/^@+/, '').replace(/[/?#].*$/, '');
  try { s = decodeURIComponent(s); } catch (_) { /* oldugu gibi kalsin */ }
  // TikTok kullanici adlari yalnizca harf, rakam, nokta ve alt cizgi icerir
  return s.replace(/[^A-Za-z0-9._]/g, '');
}

function argumanlariOku(argv) {
  const o = { kullanici: '', demo: false, port: VARSAYILAN_PORT, ac: false, yardim: false, oyun: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--demo') o.demo = true;
    else if (a === '--ac') o.ac = true;
    else if (a === '--help' || a === '-h') o.yardim = true;
    else if (a === '--port') o.port = Number(argv[++i]);
    else if (a.startsWith('--port=')) o.port = Number(a.slice(7));
    else if (a === '--oyun') o.oyun = String(argv[++i] || '');
    else if (a.startsWith('--oyun=')) o.oyun = a.slice(7);
    else if (!a.startsWith('--')) o.kullanici = a;
  }
  if (!Number.isInteger(o.port) || o.port < 1 || o.port > 65535) o.port = VARSAYILAN_PORT;
  o.oyun = o.oyun.toLowerCase().replace(/[^a-z0-9-]/g, '');
  o.kullanici = kullaniciTemizle(o.kullanici);
  if (!o.kullanici) o.demo = true;
  return o;
}

const ayar = argumanlariOku(process.argv.slice(2));

if (ayar.yardim && require.main === module) {
  console.log([
    'Kullanim:',
    '  node server.js kullaniciadi   (gercek yayin)',
    '  node server.js --demo         (sahte izleyici)',
    'Secenekler: --oyun <oyun-id>  --port 8787  --ac (tarayiciyi acar)',
  ].join('\n'));
  process.exit(0);
}

// ---------------------------------------------------------------- SSE

const istemciler = new Set();
let sonDurum = { tip: 'durum', durum: 'baglaniyor', metin: 'Başlatılıyor…', demo: ayar.demo };

function yayinla(nesne) {
  const satir = `data: ${JSON.stringify(nesne)}\n\n`;
  for (const res of istemciler) {
    try { res.write(satir); } catch (_) { istemciler.delete(res); }
  }
}

function durumYolla(durum, metin) {
  sonDurum = { tip: 'durum', durum, metin, demo: ayar.demo, kullanici: ayar.kullanici };
  console.log(`[durum] ${durum}: ${metin}`);
  yayinla(sonDurum);
}

setInterval(() => {
  for (const res of istemciler) {
    try { res.write(': ping\n\n'); } catch (_) { istemciler.delete(res); }
  }
}, 20000).unref();

// ---------------------------------------------------------------- olay donusumu

function metinTemizle(s, max) {
  return String(s == null ? '' : s)
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .slice(0, max);
}

function sayi(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

// 1.x: alanlar dogrudan olayda (uniqueId, nickname)
// 2.x: alanlar user altinda (user.uniqueId, user.nickname)
function kisi(d) {
  const u = (d && typeof d.user === 'object' && d.user) || {};
  const id = u.uniqueId || d.uniqueId || u.userId || d.userId || '';
  const ad = u.nickname || d.nickname || u.uniqueId || d.uniqueId || '';
  return { id: metinTemizle(id, 64), ad: metinTemizle(ad, 64) };
}

function olayCevir(tip, d) {
  if (!d || typeof d !== 'object') return null;
  const { id, ad } = kisi(d);
  if (!id && !ad) return null;
  const temel = { tip, id: id || ad, ad: ad || id, metin: '', adet: 1, jeton: 0 };

  if (tip === 'yorum') {
    temel.metin = metinTemizle(d.comment ?? d.text ?? '', 200);
    return temel;
  }
  if (tip === 'begeni') {
    temel.adet = Math.max(1, Math.min(1000, sayi(d.likeCount ?? d.count) || 1));
    return temel;
  }
  if (tip === 'hediye') {
    // 2.x: giftDetails, bazi surumler: gift, 1.x: alanlar dogrudan olayda
    const g = (d.giftDetails && typeof d.giftDetails === 'object' && d.giftDetails) ||
              (d.gift && typeof d.gift === 'object' && d.gift) || {};
    const ext = (d.extendedGiftInfo && typeof d.extendedGiftInfo === 'object' && d.extendedGiftInfo) || {};
    const giftType = sayi(g.giftType ?? g.type ?? d.giftType ?? ext.type);
    const repeatEnd = d.repeatEnd === true || d.repeatEnd === 1 || d.repeatEnd === '1' || d.repeatEnd === 'true';
    // Seri hediye (giftType 1): seri bitene kadar her adimda olay gelir. Sadece sonu say.
    if (giftType === 1 && !repeatEnd) return null;
    temel.jeton = Math.max(1, sayi(g.diamondCount ?? g.diamond_count ?? d.diamondCount ?? ext.diamond_count) || 1);
    temel.adet = Math.max(1, Math.min(10000, sayi(d.repeatCount ?? d.comboCount) || 1));
    temel.metin = metinTemizle(g.giftName ?? g.name ?? d.giftName ?? ext.name ?? 'Hediye', 40);
    return temel;
  }
  if (tip === 'takip' || tip === 'paylasim') return temel;
  return null;
}

// ---------------------------------------------------------------- TikTok baglantisi

let kutuphane = null;
function kutuphaneYukle() {
  if (!kutuphane) kutuphane = require('tiktok-live-connector'); // tembel: demo modda hic yuklenmez
  return kutuphane;
}

function baglantiOlustur(kullanici) {
  const L = kutuphaneYukle();
  const secenek = { processInitialData: false, enableExtendedGiftInfo: false };
  if (typeof L.TikTokLiveConnection === 'function') return new L.TikTokLiveConnection(kullanici, secenek); // 2.x
  if (typeof L.WebcastPushConnection === 'function') return new L.WebcastPushConnection(kullanici, secenek); // 1.x
  throw new Error('tiktok-live-connector surumu taninmadi');
}

let baglanti = null;
let denemeSayisi = 0;
let tekrarZamanlayici = null;
let kapaniyor = false;

function baglantiyiBirak() {
  if (!baglanti) return;
  const b = baglanti;
  baglanti = null;
  try { b.removeAllListeners(); } catch (_) {}
  b.on('error', () => {}); // gec gelen hatalar sureci dusurmesin
  try { const p = b.disconnect(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
}

function yenidenDene(sebep, durum) {
  if (kapaniyor || tekrarZamanlayici) return;
  baglantiyiBirak();
  const bekle = Math.min(60000, 5000 * Math.pow(2, denemeSayisi));
  denemeSayisi = Math.min(denemeSayisi + 1, 10);
  const sn = Math.round(bekle / 1000);
  durumYolla(durum || 'hata', `${sebep} ${sn} sn sonra tekrar denenecek.`);
  tekrarZamanlayici = setTimeout(() => { tekrarZamanlayici = null; baglan(); }, bekle);
}

function yayinKapaliMi(hata) {
  const m = `${hata && hata.name} ${hata && hata.message} ${hata && hata.constructor && hata.constructor.name}`;
  return /offline|not online|isn't online|is not live|LIVE has ended|UserOffline|room_?id/i.test(m);
}

function olaylariBagla(b) {
  const esle = [
    ['chat', 'yorum'], ['like', 'begeni'], ['gift', 'hediye'],
    ['follow', 'takip'], ['share', 'paylasim'],
  ];
  for (const [kaynak, tip] of esle) {
    b.on(kaynak, (d) => {
      try {
        const olay = olayCevir(tip, d);
        if (olay) yayinla(olay);
      } catch (e) {
        console.error('[olay] donusturulemedi:', e && e.message);
      }
    });
  }
  b.on('error', (e) => console.error('[tiktok] hata:', e && (e.message || e)));
  b.on('streamEnd', () => { if (b === baglanti) yenidenDene('Yayın sona erdi.', 'yayin_bekleniyor'); });
  b.on('disconnected', () => { if (b === baglanti) yenidenDene('Bağlantı koptu.', 'hata'); });
}

async function baglan() {
  if (kapaniyor) return;
  durumYolla('baglaniyor', `@${ayar.kullanici} yayınına bağlanılıyor…`);
  let b;
  try {
    b = baglantiOlustur(ayar.kullanici);
  } catch (e) {
    const yok = e && e.code === 'MODULE_NOT_FOUND';
    durumYolla('hata', yok
      ? 'tiktok-live-connector kurulu değil. Klasörde "npm install" çalıştırın ya da --demo kullanın.'
      : `Kütüphane hatası: ${e && e.message}`);
    return;
  }
  baglanti = b;
  olaylariBagla(b);
  try {
    await b.connect();
    if (b !== baglanti) return;
    denemeSayisi = 0;
    durumYolla('bagli', `@${ayar.kullanici} yayınına bağlı.`);
  } catch (e) {
    if (b !== baglanti) return;
    console.error('[tiktok] baglanamadi:', e && (e.message || e));
    if (yayinKapaliMi(e)) yenidenDene(`@${ayar.kullanici} şu an yayında değil.`, 'yayin_bekleniyor');
    else yenidenDene(`Bağlanılamadı (${metinTemizle(e && e.message, 80)}).`, 'hata');
  }
}

// ---------------------------------------------------------------- HTTP

function hostGecerli(host) {
  return typeof host === 'string' && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/i.test(host);
}

function hataYaz(res, kod, metin) {
  res.writeHead(kod, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
  res.end(metin);
}

const GUVENLIK_BASLIKLARI = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'",
};

// Oyun listesi: oyunlar/<id>/oyun.json dosyalarindan
function oyunListesi() {
  let klasorler = [];
  try { klasorler = fs.readdirSync(OYUNLAR, { withFileTypes: true }); } catch (_) { return []; }
  const liste = [];
  for (const k of klasorler) {
    if (!k.isDirectory() || !/^[a-z0-9-]{1,40}$/.test(k.name)) continue;
    try {
      const m = JSON.parse(fs.readFileSync(path.join(OYUNLAR, k.name, 'oyun.json'), 'utf8'));
      if (!fs.existsSync(path.join(OYUNLAR, k.name, 'index.html'))) continue;
      liste.push({
        id: k.name,
        ad: metinTemizle(m.ad || k.name, 40),
        aciklama: metinTemizle(m.aciklama || '', 200),
        renk: /^#[0-9a-fA-F]{6}$/.test(m.renk || '') ? m.renk : '#2f7df6',
        ikon: metinTemizle(m.ikon || '🎮', 4),
        sira: Number.isFinite(Number(m.sira)) ? Number(m.sira) : 99,
      });
    } catch (_) { /* gecersiz oyun.json: listelenmez */ }
  }
  return liste.sort((a, b) => a.sira - b.sira || a.ad.localeCompare(b.ad, 'tr'));
}

function dosyaSun(req, res, yol) {
  let cozuk;
  try { cozuk = decodeURIComponent(yol); } catch (_) { return hataYaz(res, 400, 'Gecersiz adres'); }
  if (cozuk.includes('\0') || cozuk.includes('\\')) return hataYaz(res, 400, 'Gecersiz adres');
  const temiz = path.posix.normalize('/' + cozuk);
  const parcalar = temiz.split('/').filter(Boolean);
  if (parcalar.some((p) => p.startsWith('.'))) return hataYaz(res, 404, 'Bulunamadi');

  let kok = ANASAYFA;
  let alt = parcalar;
  if (parcalar.length && KOKLER[parcalar[0]]) { kok = KOKLER[parcalar[0]]; alt = parcalar.slice(1); }

  // /oyunlar/halay -> /oyunlar/halay/ (goreli yollar dogru cozulsun)
  const sondaEgik = temiz.endsWith('/') || yol.endsWith('/');
  let tam = path.resolve(kok, ...alt);
  if (tam !== kok && !tam.startsWith(kok + path.sep)) return hataYaz(res, 403, 'Yasak');

  fs.stat(tam, (err, st) => {
    if (!err && st.isDirectory()) {
      if (!sondaEgik) {
        res.writeHead(301, { Location: temiz.replace(/\/?$/, '/') });
        return res.end();
      }
      tam = path.join(tam, 'index.html');
      return fs.stat(tam, (err2, st2) => dosyaGonder(req, res, tam, err2, st2));
    }
    dosyaGonder(req, res, tam, err, st);
  });
}

function dosyaGonder(req, res, tam, err, st) {
  const tur = MIME[path.extname(tam).toLowerCase()];
  if (err || !st.isFile() || !tur) return hataYaz(res, 404, 'Bulunamadi');
  res.writeHead(200, {
    ...GUVENLIK_BASLIKLARI,
    'Content-Type': tur,
    'Content-Length': st.size,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(tam).on('error', () => res.destroy()).pipe(res);
}

function olaylarAkisi(req, res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
    'X-Content-Type-Options': 'nosniff',
  });
  res.write('retry: 3000\n\n');
  res.write(`data: ${JSON.stringify(sonDurum)}\n\n`);
  istemciler.add(res);
  req.on('close', () => istemciler.delete(res));
}

const sunucu = http.createServer((req, res) => {
  if (!hostGecerli(req.headers.host)) return hataYaz(res, 403, 'Host izinli degil');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return hataYaz(res, 405, 'Yontem desteklenmiyor');
  }
  let url;
  try { url = new URL(req.url, 'http://127.0.0.1'); } catch (_) { return hataYaz(res, 400, 'Gecersiz adres'); }
  if (url.pathname === '/olaylar') return olaylarAkisi(req, res);
  if (url.pathname === '/oyunlar.json') {
    const govde = JSON.stringify(oyunListesi());
    res.writeHead(200, { ...GUVENLIK_BASLIKLARI, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(req.method === 'HEAD' ? undefined : govde);
  }
  return dosyaSun(req, res, url.pathname);
});

function tarayiciAc(adres) {
  let komut, args;
  if (process.platform === 'win32') { komut = 'cmd.exe'; args = ['/c', 'start', '', adres]; }
  else if (process.platform === 'darwin') { komut = 'open'; args = [adres]; }
  else { komut = 'xdg-open'; args = [adres]; }
  try {
    const p = spawn(komut, args, { detached: true, stdio: 'ignore' });
    p.on('error', () => console.log(`Tarayici acilamadi, elle acin: ${adres}`));
    p.unref();
  } catch (_) {
    console.log(`Tarayici acilamadi, elle acin: ${adres}`);
  }
}

sunucu.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${ayar.port} kullanimda. Baska bir port deneyin: --port 8788`);
  else console.error('Sunucu hatasi:', e.message);
  process.exit(1);
});

function baslat() {
sunucu.listen(ayar.port, '127.0.0.1', () => {
  const adres = `http://127.0.0.1:${ayar.port}/`;
  const oyunlar = oyunListesi();
  console.log('');
  console.log('  TikTok Canli Oyunlar hazir!');
  console.log(`  Oyun listesi : ${adres}`);
  for (const o of oyunlar) console.log(`    - ${o.id.padEnd(16)} ${adres}oyunlar/${o.id}/`);
  console.log('  Yayin gorunumu icin oyun adresinin sonuna #yayin ekleyin.');
  console.log(ayar.demo ? '  Mod: DEMO (sahte izleyiciler)' : `  Mod: CANLI  @${ayar.kullanici}`);
  console.log('  Kapatmak icin Ctrl+C');
  console.log('');
  if (ayar.demo) durumYolla('demo', 'Demo modu: sahte izleyiciler oynuyor.');
  else baglan();
  let acilacak = adres;
  if (ayar.oyun) {
    if (oyunlar.some((o) => o.id === ayar.oyun)) acilacak = `${adres}oyunlar/${ayar.oyun}/`;
    else console.log(`  Uyari: "${ayar.oyun}" adli oyun yok, oyun listesi aciliyor.`);
  }
  if (ayar.ac) tarayiciAc(acilacak);
});

function kapat() {
  kapaniyor = true;
  clearTimeout(tekrarZamanlayici);
  baglantiyiBirak();
  for (const res of istemciler) { try { res.end(); } catch (_) {} }
  sunucu.close();
  setTimeout(() => process.exit(0), 300).unref();
}
process.on('SIGINT', kapat);
process.on('SIGTERM', kapat);
}

if (require.main === module) baslat();

module.exports = { kullaniciTemizle, olayCevir, hostGecerli };
