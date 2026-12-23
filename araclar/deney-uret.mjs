// deneyler/<id>.js tanımlarından yayımlanan /<id>/index.html sayfalarını üretir. Kullanım: node araclar/deney-uret.mjs
import fs from 'node:fs';
await import('../sosyal/deneyler.js');
const kacis = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
let n = 0;
for (const d of globalThis.DENEYLER.filter((x) => x.yeni)) {
  const y = `deneyler/${d.id}.js`; if (!fs.existsSync(y)) { console.warn('eksik:', y); continue; }
  const kod = fs.readFileSync(y, 'utf8').replace(/\r\n/g, '\n'), dunya = /drawPlanet|Cizim\.sun/.test(kod);
  fs.mkdirSync(d.id, { recursive: true });
  fs.writeFileSync(`${d.id}/index.html`, `<!doctype html>
<html lang="en">
<head>
<!-- Bu sayfa deneyler/${d.id}.js dosyasından üretildi (araclar/deney-uret.mjs); elle değiştirme. -->
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${kacis(d.ad[1])} · Enetherion</title>
<meta name="description" content="${kacis(d.oz[1])} ${kacis(d.oz[0])}">
<meta property="og:title" content="${kacis(d.ad[1])} · ${kacis(d.ad[0])}">
<meta property="og:description" content="${kacis(d.oz[1])}">
<meta property="og:type" content="website">
<meta property="og:image" content="https://enetherion.github.io/kapak/${d.id}.webp">
<meta name="theme-color" content="#05070d">
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="apple-touch-icon" href="/ikon-192.png">
<link rel="stylesheet" href="/sosyal/deney.css">
<link rel="stylesheet" href="/sosyal/tema.css">
</head>
<body>
<script src="/sosyal/deneyler.js"></script>
${dunya ? '<script src="/sosyal/dunya.js"></script>\n' : ''}<script src="/sosyal/cizim.js"></script>
<script src="/sosyal/deney.js"></script>
<script>
${kod}</script>
<script src="/sosyal/paylas.js"></script>
<script src="/sosyal/uygulama.js"></script>
<script src="/sosyal/tema.js"></script>
</body>
</html>
`); n++;
}
// Listenin geçtiği öteki dosyalar: ana sayfa kartları, sayfa numarası, çevrimdışı önbellek
const D = globalThis.DENEYLER, A = globalThis.DENEY_ALAN, ids = JSON.stringify(D.map((d) => d.id));
const degis = (f, a, b) => { const h = fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); if (!a.test(h)) throw new Error(f + ': yer bulunamadı'); fs.writeFileSync(f, h.replace(a, () => b)); };
const sira = [...D].sort((a, b) => (a.vi || 99) - (b.vi || 99) || (b.yeni || 0) - (a.yeni || 0));
degis('index.html', /<!--LAB-->[\s\S]*<!--\/LAB-->/, '<!--LAB-->\n  <div class="grid">\n' + sira.map((d, i) => `    <a class="card" data-id="${d.id}" href="${d.id}/"><div class="thumb"><img src="kapak/${d.id}.webp" alt="" width="640" height="400"${i > 3 ? ' loading="lazy"' : ''}>${d.yeni ? '<span class="yeni"></span>' : ''}</div><h3>${kacis(d.ad[1])}</h3><p>${kacis(d.oz[1])}</p><span class="tag">${kacis(A[d.al][1])}</span></a>`).join('\n') + '\n  </div>\n  <!--/LAB-->');
degis('sosyal/tema.js', /const SIMS = \[[^\]]*\];/, `const SIMS = ${ids};`);
degis('sw.js', /const SIMS = \[[^\]]*\];/, `const SIMS = ${ids};`);
degis('cevrimdisi.html', /const S=\[\[[\s\S]*?\]\];/, 'const S=' + JSON.stringify(D.map((d) => [d.id, ...d.ad])) + ';');
degis('sosyal/video-bilgi.js', /export const SIMLER = \[\[[\s\S]*?\]\];/, 'export const SIMLER = ' + JSON.stringify(D.map((d) => [d.id, ...d.ad])) + ';');
console.log(n, 'sayfa üretildi;', D.length, 'deney listelendi');
