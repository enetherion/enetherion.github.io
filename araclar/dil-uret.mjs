// Çeviri sözlüklerini sayfaların yüklediği dosyalara böler: sosyal/dil/<dil>/ortak.js ve <deney>.js
// Kaynak: araclar/dil/metinler.json (İngilizce metin listesi) + araclar/dil/<dil>.json ({İngilizce: çeviri})
// Kullanım: node araclar/dil-uret.mjs
import fs from 'node:fs';
const K = JSON.parse(fs.readFileSync('araclar/dil/metinler.json', 'utf8')); let eksik = 0;
// Aynı İngilizce sözcük başka deneyde başka anlama geliyorsa: {deney: {İngilizce: [es, pt, de, fr, ar]}}
const OZEL = JSON.parse(fs.readFileSync('araclar/dil/ozel.json', 'utf8')), DILLER = ['es', 'pt', 'de', 'fr', 'ar'];
for (const d of ['es', 'pt', 'de', 'fr', 'ar']) {
  const f = `araclar/dil/${d}.json`; if (!fs.existsSync(f)) continue;
  const S = JSON.parse(fs.readFileSync(f, 'utf8')), yer = `sosyal/dil/${d}`; fs.rmSync(yer, { recursive: true, force: true }); fs.mkdirSync(yer, { recursive: true });
  const yaz = (ad, l) => { const o = {}; for (const s of l) { if (S[s]) o[s] = S[s]; else eksik++; } for (const [s, c] of Object.entries(OZEL[ad] || {})) o[s] = c[DILLER.indexOf(d)]; fs.writeFileSync(`${yer}/${ad}.js`, 'window.DIL_EKLE(' + JSON.stringify(o) + ');\n'); };
  yaz('ortak', K.ortak); for (const [id, l] of Object.entries(K.deney)) yaz(id, l);
}
// Beş dilde de eksiksiz olan deneyler dil.js'e yazılır; ötekiler İngilizce kalır
const H = ['es', 'pt', 'de', 'fr', 'ar'].map((d) => JSON.parse(fs.readFileSync(`araclar/dil/${d}.json`, 'utf8')));
const hazir = Object.keys(K.deney).filter((id) => K.deney[id].every((s) => H.every((S) => S[s])));
fs.writeFileSync('araclar/dil/hazir.json', JSON.stringify(hazir));
fs.writeFileSync('sosyal/dil.js', fs.readFileSync('sosyal/dil.js', 'utf8').replace(/const HAZIR = \[.*?\]/, () => 'const HAZIR = ' + JSON.stringify(hazir)));
console.log('hazır deney:', hazir.length, '/', Object.keys(K.deney).length);
console.log('metin:', K.ortak.length + Object.values(K.deney).reduce((a, l) => a + l.length, 0), '· eksik çeviri:', eksik);
