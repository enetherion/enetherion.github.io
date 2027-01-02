// araclar/soru/*.txt -> sosyal/sorular.js (site ve uygulama aynı dosyayı kullanır)
// Biçim: 1. satır deney kimliği, 2. Türkçe, 3. İngilizce: soru|şık|*doğru şık|şık|açıklama
import fs from 'node:fs';
await import('../sosyal/deneyler.js');
export const SORU = {};
const satir = fs.readdirSync('araclar/soru').sort().flatMap((f) => fs.readFileSync('araclar/soru/' + f, 'utf8').split(/\r?\n/).filter(Boolean));
const coz = (s, id) => { const p = s.split('|'); if (p.length !== 5) throw new Error(id + ': 5 parça olmalı: ' + s); const d = p.slice(1, 4).findIndex((x) => x[0] === '*'); if (d < 0 || p.slice(1, 4).filter((x) => x[0] === '*').length !== 1) throw new Error(id + ': tek doğru şık olmalı'); return { s: p[0], c: p.slice(1, 4).map((x) => x.replace(/^\*/, '')), d, a: p[4] }; };
for (let i = 0; i < satir.length; i += 3) {
  const id = satir[i], t = coz(satir[i + 1], id), e = coz(satir[i + 2], id);
  if (!globalThis.DENEYLER.some((d) => d.id === id)) throw new Error('deney yok: ' + id); if (SORU[id]) throw new Error('iki kez: ' + id); if (t.d !== e.d) throw new Error(id + ': doğru şık iki dilde farklı');
  // Doğru şıkkın yeri tahmin edilemesin: kimlikten türeyen sabit bir kaydırma
  const k = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 3, kay = (c) => [0, 1, 2].map((j) => c[(j + k) % 3]);
  const sayi = t.c.every((x) => /^%?\d/.test(x)); // sayılı şıklar küçükten büyüğe yazıldı, yerinde kalsın
  SORU[id] = { s: [t.s, e.s], c: sayi ? t.c.map((x, j) => [x, e.c[j]]) : kay(t.c).map((x, j) => [x, kay(e.c)[j]]), d: sayi ? t.d : (t.d - k + 3) % 3, a: [t.a, e.a] };
}
const eksik = globalThis.DENEYLER.filter((d) => !SORU[d.id]).map((d) => d.id); if (eksik.length) throw new Error('sorusu olmayan: ' + eksik);
fs.writeFileSync('sosyal/sorular.js', '// araclar/soru-uret.mjs üretir, elle değiştirme. { s: soru, c: şıklar, d: doğru şık, a: açıklama } · [Türkçe, İngilizce]\nglobalThis.SORULAR = ' + JSON.stringify(SORU) + ';\n');
const say = [0, 0, 0]; for (const q of Object.values(SORU)) say[q.d]++; console.log('soru:', Object.keys(SORU).length, '· doğru şıkkın yeri', say.join('/'));
