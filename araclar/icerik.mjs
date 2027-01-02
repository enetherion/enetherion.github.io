// Deneylerin anlatım metinlerini tek nesnede toplar: { id: { bilgi: [[tr, en]…], ipucu: [tr, en] } }. ders-uret.mjs kullanır.
import fs from 'node:fs'; import vm from 'node:vm';
await import('../sosyal/deneyler.js');
export const DENEYLER = globalThis.DENEYLER, ALAN = globalThis.DENEY_ALAN;
const sahte = () => new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? undefined : sahte()), apply: () => sahte(), construct: () => sahte(), set: () => true });
export const ICERIK = {};
for (const d of DENEYLER) {
  const yol = `deneyler/${d.id}.js`;
  if (fs.existsSync(yol)) {
    let T = null; const kap = vm.createContext({ Deney: (x) => { T = x; }, Cizim: sahte(), document: sahte(), window: {}, navigator: sahte(), location: { search: '' }, performance, console });
    vm.runInContext(fs.readFileSync(yol, 'utf8'), kap); if (!T?.bilgi) throw new Error(d.id + ': bilgi yok');
    ICERIK[d.id] = { bilgi: T.bilgi.filter(Array.isArray), ipucu: Array.isArray(T.ipucu) ? T.ipucu : null };
  } else { // ilk 14 deney: metinler sayfanın içindeki tr/en sözlüğünde
    const h = fs.readFileSync(d.id + '/index.html', 'utf8'), al = (n) => [...h.matchAll(new RegExp(`\\b${n}: ("(?:[^"\\\\]|\\\\.)*")`, 'g'))].map((m) => JSON.parse(m[1]));
    const b = []; for (const i of ['', 1, 2, 3, 4, 5]) { const v = al('about' + i); if (v.length === 2) { const en = /[ğışçöü]/.test(v[0]) ? 1 : 0; b.push([v[1 - en], v[en]]); } }
    if (!b.length) throw new Error(d.id + ': about yok'); ICERIK[d.id] = { bilgi: b, ipucu: null };
  }
}
