#!/usr/bin/env node
'use strict';
/*
 * Bir oyunun test ekran goruntulerini alir (Playwright gerekir, istege bagli).
 *
 *   node fabrika/ekran.js <oyun-id> [--hizli] [--port 8790] [--tarayici <chrome.exe>]
 *
 * Sunucuyu kendisi baslatir (--demo), oyunu 720x1280 #yayin gorunumunde acar ve
 * 0, 1, 5, 12 izleyici, buyuk hediyeler, otomatik demo ve panel goruntulerini
 * ekranlar/<oyun-id>/ klasorune kaydeder. Sayfada JS hatasi varsa cikis kodu 1 olur.
 *
 * Playwright kurulu degilse:  npm install --no-save playwright-core
 * ve Chromium icin:          npx playwright install chromium
 */
const path = require('path');
const fs = require('fs');
const http = require('http');
const { spawn } = require('child_process');

const KOK = path.join(__dirname, '..');
const args = process.argv.slice(2);
const oyunId = (args.find((a) => !a.startsWith('--')) || '').toLowerCase();
const hizli = args.includes('--hizli');
const deger = (ad, v) => { const i = args.indexOf(ad); return i >= 0 ? args[i + 1] : v; };
const port = Number(deger('--port', 8790));

if (!/^[a-z0-9-]+$/.test(oyunId) || !fs.existsSync(path.join(KOK, 'oyunlar', oyunId, 'index.html'))) {
  console.error('Kullanim: node fabrika/ekran.js <oyun-id>   (oyunlar/<oyun-id>/index.html bulunamadi)');
  process.exit(2);
}

function playwrightYukle() {
  for (const ad of ['playwright', 'playwright-core']) {
    try { return require(ad); } catch (_) { /* sonrakini dene */ }
  }
  console.error('Playwright bulunamadi. Kurmak icin: npm install --no-save playwright-core');
  process.exit(3);
}

function chromiumBul() {
  const elle = deger('--tarayici', process.env.TARAYICI || '');
  if (elle) return elle;
  const kok = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'ms-playwright') : '';
  if (!kok || !fs.existsSync(kok)) return undefined;
  for (const d of fs.readdirSync(kok).filter((x) => x.startsWith('chromium-')).sort().reverse()) {
    for (const alt of ['chrome-win64', 'chrome-win']) {
      const exe = path.join(kok, d, alt, 'chrome.exe');
      if (fs.existsSync(exe)) return exe;
    }
  }
  return undefined;
}

function sunucuHazirMi() {
  return new Promise((ok) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/oyunlar.json', timeout: 800 }, (res) => { res.resume(); ok(res.statusCode === 200); });
    req.on('error', () => ok(false));
    req.on('timeout', () => { req.destroy(); ok(false); });
  });
}

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { chromium } = playwrightYukle();
  let sunucu = null;
  if (!(await sunucuHazirMi())) {
    sunucu = spawn(process.execPath, [path.join(KOK, 'server.js'), '--demo', '--port', String(port)], { stdio: 'ignore' });
    for (let i = 0; i < 40 && !(await sunucuHazirMi()); i++) await bekle(150);
  }

  const cikti = path.join(KOK, 'ekranlar', oyunId);
  fs.mkdirSync(cikti, { recursive: true });
  for (const f of fs.readdirSync(cikti)) if (f.endsWith('.png')) fs.unlinkSync(path.join(cikti, f));

  const tarayici = await chromium.launch({ executablePath: chromiumBul() });
  const sayfa = await tarayici.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
  const hatalar = [];
  sayfa.on('pageerror', (e) => hatalar.push(e.message));
  sayfa.on('console', (m) => { if (m.type() === 'error') hatalar.push(m.text()); });

  const adres = `http://127.0.0.1:${port}/oyunlar/${oyunId}/`;
  await sayfa.goto(adres + '#yayin');
  await sayfa.waitForTimeout(600);
  const T = (kod, arg) => sayfa.evaluate(kod, arg);
  const cek = async (ad) => { await sayfa.screenshot({ path: path.join(cikti, ad + '.png') }); console.log('  ' + ad + '.png'); };
  const kur = (n) => T((n) => { Canli.test.demo(false); Canli.test.sifirla(); Canli.test.kisiler(n); }, n);

  console.log(`${oyunId}: ekran goruntuleri -> ${path.relative(KOK, cikti)}`);
  await kur(0);
  await sayfa.waitForTimeout(1500);
  await cek('0_bos');

  await kur(1);
  await sayfa.waitForTimeout(1500);
  await T(() => Canli.test.hediye(0, 1));
  await sayfa.waitForTimeout(1200);
  await cek('1_kisi');

  await kur(5);
  await T(() => Canli.test.begeni(0, 40));
  await sayfa.waitForTimeout(1500);
  await T(() => { [1, 10, 1, 5, 1].forEach((j, i) => Canli.test.hediye(i, j)); });
  await sayfa.waitForTimeout(1200);
  await cek('5_kisi');

  await kur(12);
  await sayfa.waitForTimeout(1500);
  await T(() => { for (let i = 0; i < 12; i++) Canli.test.hediye(i, [1, 5, 10, 1, 30, 1, 1, 20, 1, 2, 1, 1][i]); });
  await sayfa.waitForTimeout(1200);
  await cek('12_kisi');
  await sayfa.waitForTimeout(3500);
  await cek('12_kisi_sonra');

  await T(() => Canli.test.hediye(2, 100));
  await sayfa.waitForTimeout(1300);
  await cek('hediye_100');
  await T(() => Canli.test.hediye(3, 1000));
  await sayfa.waitForTimeout(1500);
  await cek('hediye_1000');
  await sayfa.waitForTimeout(4000);
  await cek('hediye_1000_sonra');

  await T(() => { Canli.test.sifirla(); Canli.test.demo(true); });
  await sayfa.waitForTimeout(hizli ? 8000 : 25000);
  await cek('demo');

  await sayfa.setViewportSize({ width: 1280, height: 860 });
  await sayfa.goto(adres);
  await sayfa.waitForTimeout(1500);
  await cek('panel');

  await tarayici.close();
  if (sunucu) sunucu.kill();
  if (hatalar.length) {
    console.error('Sayfa hatalari:\n  ' + [...new Set(hatalar)].join('\n  '));
    process.exit(1);
  }
  console.log('Sayfa hatasi yok. Goruntulere bakip ust uste binen yazilari kontrol edin.');
})().catch((e) => { console.error(e); process.exit(1); });
