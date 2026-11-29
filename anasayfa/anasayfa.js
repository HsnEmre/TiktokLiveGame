(() => {
  'use strict';
  const liste = document.getElementById('liste');

  function el(etiket, sinif, metin) {
    const e = document.createElement(etiket);
    if (sinif) e.className = sinif;
    if (metin != null) e.textContent = metin;
    return e;
  }

  fetch('/oyunlar.json')
    .then((r) => r.json())
    .then((oyunlar) => {
      liste.textContent = '';
      if (!Array.isArray(oyunlar) || !oyunlar.length) {
        liste.append(el('p', 'bos', 'Henüz oyun yok.'));
        return;
      }
      for (const o of oyunlar) {
        if (!/^[a-z0-9-]+$/.test(o.id)) continue;
        const a = el('a', 'kart');
        a.href = `/oyunlar/${o.id}/`;
        if (/^#[0-9a-fA-F]{6}$/.test(o.renk)) a.style.setProperty('--renk', o.renk);
        const ust = el('div', 'ust');
        ust.append(el('span', 'ikon', o.ikon || '🎮'), el('h2', '', o.ad));
        const linkler = el('div', 'linkler');
        linkler.append(el('span', '', 'Panel ile aç →'));
        a.append(ust, el('p', '', o.aciklama || ''), linkler);
        liste.append(a);
      }
    })
    .catch(() => {
      liste.textContent = '';
      liste.append(el('p', 'bos', 'Oyun listesi alınamadı. Sunucu çalışıyor mu?'));
    });
})();
