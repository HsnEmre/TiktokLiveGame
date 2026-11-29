#!/usr/bin/env node
'use strict';
/*
 * Fabrika kalite kontrolu: oyunlar/ altindaki her oyunu (ya da verileni) denetler.
 *
 *   node fabrika/kontrol.js            tum oyunlar
 *   node fabrika/kontrol.js halay      tek oyun
 *
 * HATA olursa cikis kodu 1'dir. UYARI'lar bilgi amaclidir.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KOK = path.join(__dirname, '..');
const OYUNLAR = path.join(KOK, 'oyunlar');
const istenen = process.argv[2];

const YASAK = [
  [/\.innerHTML\s*[+]?=/, 'innerHTML kullanilmis (izleyici adlari icin guvenlik acigi)'],
  [/\.outerHTML\s*=/, 'outerHTML kullanilmis'],
  [/insertAdjacentHTML/, 'insertAdjacentHTML kullanilmis'],
  [/document\.write/, 'document.write kullanilmis'],
  [/\beval\s*\(/, 'eval kullanilmis'],
  [/new\s+Function\s*\(/, 'new Function kullanilmis'],
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket\s*\(|EventSource\s*\(/, 'oyun kendi ag istegi yapiyor (olaylar cekirdekten gelir)'],
  [/\bimport\s*\(|\brequire\s*\(/, 'modul yukleme kullanilmis (oyun tek dosya olmali)'],
  [/https?:\/\/(?!127\.0\.0\.1|localhost)/, 'dis adres var (dis kaynak/kutuphane yuklenmez)'],
];

function kodSatirlari(kaynak) {
  // yorumlari kabaca temizle ki yorumdaki ornekler hata sayilmasin
  return kaynak.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).split('\n').map((s) => s.replace(/(^|[^:'"`])\/\/.*$/, '$1'));
}

function denetle(id) {
  const klasor = path.join(OYUNLAR, id);
  const hatalar = [];
  const uyarilar = [];
  const dosya = (ad) => path.join(klasor, ad);

  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) hatalar.push('klasor adi kucuk harf/rakam/tire olmali');
  for (const gerekli of ['index.html', 'oyun.js', 'oyun.json', 'OYUN.md']) {
    if (!fs.existsSync(dosya(gerekli))) hatalar.push(`${gerekli} eksik`);
  }

  if (fs.existsSync(dosya('oyun.json'))) {
    try {
      const m = JSON.parse(fs.readFileSync(dosya('oyun.json'), 'utf8'));
      if (!m.ad || typeof m.ad !== 'string') hatalar.push('oyun.json: "ad" eksik');
      if (!m.aciklama || /Kısa açıklama:/.test(m.aciklama)) uyarilar.push('oyun.json: "aciklama" doldurulmamis');
      if (m.renk && !/^#[0-9a-fA-F]{6}$/.test(m.renk)) hatalar.push('oyun.json: "renk" #rrggbb olmali');
    } catch (e) {
      hatalar.push('oyun.json gecerli JSON degil: ' + e.message);
    }
  }

  if (fs.existsSync(dosya('index.html'))) {
    const html = fs.readFileSync(dosya('index.html'), 'utf8');
    if (!html.includes('src="/ortak/canli.js"')) hatalar.push('index.html /ortak/canli.js yuklemiyor');
    if (!html.includes('src="oyun.js"')) hatalar.push('index.html oyun.js yuklemiyor');
    const scriptler = html.match(/<script[^>]*src="([^"]+)"/g) || [];
    if (scriptler.length !== 2) hatalar.push('index.html sadece canli.js ve oyun.js yuklemeli');
    if (/<script(?![^>]*src=)[^>]*>/.test(html)) hatalar.push('index.html icinde satir ici <script> var (CSP engeller)');
    if (/\son[a-z]+\s*=/.test(html)) hatalar.push('index.html icinde satir ici olay (onclick=) var');
    if (/https?:\/\//.test(html)) hatalar.push('index.html dis adres iceriyor');
  }

  if (fs.existsSync(dosya('oyun.js'))) {
    const kaynak = fs.readFileSync(dosya('oyun.js'), 'utf8');
    try { new vm.Script(kaynak, { filename: `${id}/oyun.js` }); } catch (e) { hatalar.push('oyun.js sozdizimi hatasi: ' + e.message); }
    kodSatirlari(kaynak).forEach((satir, i) => {
      for (const [desen, mesaj] of YASAK) if (desen.test(satir)) hatalar.push(`oyun.js:${i + 1} ${mesaj}`);
    });
    if (!/Canli\.baslat\s*\(/.test(kaynak)) hatalar.push('oyun.js Canli.baslat cagirmiyor');
    const idEslesme = kaynak.match(/Canli\.baslat\s*\(\s*\{[\s\S]*?\bid:\s*'([^']+)'/);
    if (idEslesme && idEslesme[1] !== id) hatalar.push(`Canli.baslat id ('${idEslesme[1]}') klasor adiyla ayni olmali`);
    if (/localStorage/.test(kaynak)) uyarilar.push('localStorage dogrudan kullanilmis; Canli.depo tercih edin');
    if (/__AD__|__ID__/.test(kaynak)) hatalar.push('sablon yer tutuculari (__AD__/__ID__) kalmis');
    if (!/testYorumu/.test(kaynak)) uyarilar.push('testYorumu tanimli degil (ekran araci varsayilan "selam" yollar)');
  }

  if (fs.existsSync(dosya('OYUN.md'))) {
    const md = fs.readFileSync(dosya('OYUN.md'), 'utf8');
    if (md.trim().length < 200) uyarilar.push('OYUN.md cok kisa; istek dosyasi doldurulmali');
  }
  return { hatalar, uyarilar };
}

let klasorler = [];
try { klasorler = fs.readdirSync(OYUNLAR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch (_) {}
if (istenen) klasorler = klasorler.filter((k) => k === istenen);
if (!klasorler.length) { console.error(istenen ? `oyunlar/${istenen} bulunamadi` : 'oyunlar/ bos'); process.exit(1); }

let toplamHata = 0;
for (const id of klasorler.sort()) {
  const { hatalar, uyarilar } = denetle(id);
  toplamHata += hatalar.length;
  console.log(`${hatalar.length ? 'HATA ' : 'TAMAM'}  ${id}`);
  for (const h of hatalar) console.log(`    hata  : ${h}`);
  for (const u of uyarilar) console.log(`    uyari : ${u}`);
}
process.exit(toplamHata ? 1 : 0);
