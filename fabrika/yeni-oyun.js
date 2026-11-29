#!/usr/bin/env node
'use strict';
/*
 * Yeni oyun iskeleti olusturur.
 *
 *   node fabrika/yeni-oyun.js <oyun-id> "Oyun Adı" [istek.md]
 *
 *   ornek: node fabrika/yeni-oyun.js balon-patlat "Balon Patlat" istekler/balon.md
 *
 * oyunlar/<oyun-id>/ altina index.html, oyun.js (calisan sablon), oyun.json ve
 * OYUN.md (istek dosyasinin kopyasi) yazar. Var olan bir oyunun ustune yazmaz.
 */
const fs = require('fs');
const path = require('path');

const KOK = path.join(__dirname, '..');
const [id, ad, istek] = process.argv.slice(2);

function hata(mesaj) {
  console.error(mesaj);
  console.error('Kullanim: node fabrika/yeni-oyun.js <oyun-id> "Oyun Adı" [istek.md]');
  process.exit(1);
}

if (!id || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) || id.length > 40) {
  hata('oyun-id sadece kucuk harf, rakam ve tire icermeli (ornek: balon-patlat).');
}
if (!ad || !ad.trim()) hata('Oyun adi gerekli.');
const temizAd = ad.trim().replace(/[\u0000-\u001f<>"'`\\]/g, '').slice(0, 40);

const hedef = path.join(KOK, 'oyunlar', id);
if (fs.existsSync(hedef)) hata(`oyunlar/${id} zaten var, ustune yazilmadi.`);

const sablon = path.join(__dirname, 'sablon');
fs.mkdirSync(hedef, { recursive: true });

const doldur = (metin) => metin.replace(/__ID__/g, id).replace(/__AD__/g, temizAd);
for (const dosya of ['index.html', 'oyun.js']) {
  fs.writeFileSync(path.join(hedef, dosya), doldur(fs.readFileSync(path.join(sablon, dosya), 'utf8')));
}

// Istek dosyasinin "1. Kimlik" bolumunden ikon, renk ve aciklamayi oku.
const kimlik = { ikon: '🎮', renk: '#7c4dff', aciklama: 'Kısa açıklama: izleyici ne yapar, ne olur?' };
if (istek && fs.existsSync(path.resolve(istek))) {
  const md = fs.readFileSync(path.resolve(istek), 'utf8');
  const alan = (etiket) => {
    const satir = md.split('\n').find((s) => s.includes('**' + etiket + ':**'));
    if (!satir) return '';
    const deger = satir.split('**' + etiket + ':**')[1].trim();
    return deger.startsWith('[') ? '' : deger;
  };
  const ikon = alan('İkon').replace(/`/g, '');
  if (ikon) kimlik.ikon = Array.from(ikon)[0] + (ikon.includes('️') ? '️' : '');
  const renk = (alan('Ana renk').match(/#[0-9a-fA-F]{6}/) || [])[0];
  if (renk) kimlik.renk = renk;
  const aciklama = alan('Kısa açıklama').replace(/[\u0000-\u001f<>]/g, '').slice(0, 200);
  if (aciklama) kimlik.aciklama = aciklama;
}

const mevcutSira = fs.readdirSync(path.join(KOK, 'oyunlar')).map((d) => {
  try { return Number(JSON.parse(fs.readFileSync(path.join(KOK, 'oyunlar', d, 'oyun.json'), 'utf8')).sira) || 0; } catch (_) { return 0; }
});
fs.writeFileSync(path.join(hedef, 'oyun.json'), JSON.stringify({
  ad: temizAd,
  ikon: kimlik.ikon,
  renk: kimlik.renk,
  sira: Math.max(0, ...mevcutSira) + 1,
  aciklama: kimlik.aciklama,
}, null, 2) + '\n');

if (istek) {
  const kaynak = path.resolve(istek);
  if (!fs.existsSync(kaynak)) hata(`Istek dosyasi bulunamadi: ${istek}`);
  fs.copyFileSync(kaynak, path.join(hedef, 'OYUN.md'));
} else {
  fs.copyFileSync(path.join(__dirname, 'SABLON.md'), path.join(hedef, 'OYUN.md'));
}

console.log(`Olusturuldu: oyunlar/${id}/`);
console.log('  index.html  oyun.js  oyun.json  OYUN.md');
console.log(`Deneme: node server.js --demo --ac --oyun ${id}`);
