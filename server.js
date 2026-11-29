'use strict';
/*
 * Balik Tutma - TikTok canli yayin oyunu sunucusu
 *
 *   node server.js kullaniciadi      gercek yayina baglanir
 *   node server.js --demo            sahte izleyicilerle calisir
 *   --port 8787                      port secimi
 *   --ac                             tarayiciyi acar
 *
 * Tek bagimlilik: tiktok-live-connector (sadece canli modda, tembel yuklenir).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const PUBLIC = path.join(__dirname, 'public');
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
  const o = { kullanici: '', demo: false, port: VARSAYILAN_PORT, ac: false, yardim: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--demo') o.demo = true;
    else if (a === '--ac') o.ac = true;
    else if (a === '--help' || a === '-h') o.yardim = true;
    else if (a === '--port') o.port = Number(argv[++i]);
    else if (a.startsWith('--port=')) o.port = Number(a.slice(7));
    else if (!a.startsWith('--')) o.kullanici = a;
  }
  if (!Number.isInteger(o.port) || o.port < 1 || o.port > 65535) o.port = VARSAYILAN_PORT;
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
    'Secenekler: --port 8787  --ac (tarayiciyi acar)',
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

function dosyaSun(req, res, yol) {
  let cozuk;
  try { cozuk = decodeURIComponent(yol); } catch (_) { return hataYaz(res, 400, 'Gecersiz adres'); }
  if (cozuk.includes('\0')) return hataYaz(res, 400, 'Gecersiz adres');
  if (cozuk === '/' || cozuk === '') cozuk = '/index.html';
  const tam = path.resolve(PUBLIC, '.' + path.posix.normalize('/' + cozuk.replace(/\\/g, '/')));
  if (!tam.startsWith(PUBLIC + path.sep)) return hataYaz(res, 403, 'Yasak');
  fs.stat(tam, (err, st) => {
    if (err || !st.isFile()) return hataYaz(res, 404, 'Bulunamadi');
    res.writeHead(200, {
      ...GUVENLIK_BASLIKLARI,
      'Content-Type': MIME[path.extname(tam).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(tam).on('error', () => res.destroy()).pipe(res);
  });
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
  console.log('');
  console.log('  Balik Tutma hazir!');
  console.log(`  Oyun + panel : ${adres}`);
  console.log(`  Yayin gorunumu: ${adres}#yayin`);
  console.log(ayar.demo ? '  Mod: DEMO (sahte izleyiciler)' : `  Mod: CANLI  @${ayar.kullanici}`);
  console.log('  Kapatmak icin Ctrl+C');
  console.log('');
  if (ayar.demo) durumYolla('demo', 'Demo modu: sahte izleyiciler oynuyor.');
  else baglan();
  if (ayar.ac) tarayiciAc(adres);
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
